import crypto from "node:crypto";
import { BESPOKE_PRICE_CENTS, squareFetch } from "../../lib/square.js";
import { getCatalog } from "../../lib/catalog.js";

const MAX_LINES = 25;
const MAX_QTY = 20;

const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const names = (list) =>
  Array.isArray(list) ? list.map((x) => clip(x?.name, 60)).filter(Boolean).join(", ") : "";

function bespokeNote(recipe = {}) {
  return [
    `For: ${clip(recipe.recipientName, 80)} <${clip(recipe.recipientEmail, 120)}>`,
    `Blend: ${clip(recipe.blendName, 120)}`,
    `Intention: ${clip(recipe.intention, 200)}`,
    `Stones: ${names(recipe.stones)}`,
    `Oils: ${names(recipe.oils)}`,
  ]
    .join(" | ")
    .slice(0, 2000);
}

// The bag holds something that can no longer be bought; the message is safe
// to show the shopper.
class Unavailable extends Error {}

// Builds Square order line items from the storefront cart. Only variations
// in the live storefront catalog can be bought, and prices come from Square,
// never from the browser.
function buildLineItems(items, catalog) {
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_LINES) {
    throw new Error("Cart is empty or too large");
  }
  return items.map((item) => {
    const qty = Number(item?.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      throw new Error("Invalid quantity");
    }
    const id = String(item?.id ?? "");

    // Monthly lines (The Circle, subscribe-and-save) need Square subscription
    // plans and a separate checkout; refuse rather than charge them one time.
    if (item?.recurring || id === "circle") {
      throw new Error("Subscriptions are not available yet");
    }

    if (id.startsWith("bespoke")) {
      return {
        name: clip(`${item.recipe?.blendName || "Custom"} (Custom Blend, 10ml)`, 255),
        quantity: String(qty),
        base_price_money: { amount: BESPOKE_PRICE_CENTS, currency: "USD" },
        note: bespokeNote(item.recipe),
      };
    }

    const entry = catalog.variations.get(String(item?.variationId ?? ""));
    if (!entry) {
      throw new Unavailable(
        "Something in your bag is no longer available. Refresh the page and try again."
      );
    }
    if (entry.size.soldOut) {
      throw new Unavailable(`${entry.product.name} (${entry.size.label}) is sold out.`);
    }
    return { catalog_object_id: entry.size.vid, quantity: String(qty) };
  });
}

export default async (req, context) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const { SQUARE_ACCESS_TOKEN, SQUARE_LOCATION_ID } = process.env;
  if (!SQUARE_ACCESS_TOKEN || !SQUARE_LOCATION_ID) {
    return Response.json({ error: "Square credentials not configured" }, { status: 500 });
  }

  let catalog;
  try {
    catalog = await getCatalog();
  } catch (err) {
    console.error("checkout catalog error", err.message);
    return Response.json({ error: "Could not start checkout" }, { status: 502 });
  }

  let lineItems;
  try {
    const body = await req.json();
    lineItems = buildLineItems(body?.items, catalog);
  } catch (err) {
    if (err instanceof Unavailable) {
      return Response.json({ error: err.message, code: "unavailable" }, { status: 409 });
    }
    return Response.json({ error: err.message || "Invalid cart" }, { status: 400 });
  }

  // Behind Fly's proxy the request arrives as http; trust the forwarded scheme.
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  const origin = process.env.PUBLIC_URL || `${proto}://${url.host}`;
  const shippingCents = Number(process.env.SQUARE_SHIPPING_FEE_CENTS) || 0;

  const checkoutOptions = {
    ask_for_shipping_address: true,
    redirect_url: `${origin}/?order=complete`,
  };
  if (shippingCents > 0) {
    checkoutOptions.shipping_fee = {
      name: "Shipping",
      charge: { amount: shippingCents, currency: "USD" },
    };
  }

  try {
    const data = await squareFetch("/v2/online-checkout/payment-links", {
      method: "POST",
      body: {
        idempotency_key: crypto.randomUUID(),
        order: {
          location_id: SQUARE_LOCATION_ID,
          line_items: lineItems,
          pricing_options: {
            auto_apply_taxes: process.env.SQUARE_AUTO_APPLY_TAXES === "true",
          },
        },
        checkout_options: checkoutOptions,
      },
    });
    return Response.json({ url: data.payment_link.url });
  } catch (err) {
    console.error("checkout error", err.message);
    return Response.json({ error: "Could not start checkout" }, { status: 502 });
  }
};

export const config = {
  path: "/api/checkout",
};
