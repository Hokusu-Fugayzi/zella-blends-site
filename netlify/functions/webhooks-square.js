import crypto from "node:crypto";
import { invalidateCatalog } from "../../lib/catalog.js";

export default async (req, context) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const { SQUARE_WEBHOOK_SIGNATURE_KEY } = process.env;
  const publicUrl = process.env.PUBLIC_URL || process.env.URL;

  if (!SQUARE_WEBHOOK_SIGNATURE_KEY || !publicUrl) {
    return new Response("Webhook key or PUBLIC_URL not configured", { status: 500 });
  }

  const signature = req.headers.get("x-square-hmacsha256-signature");
  const body = await req.text();
  const notificationUrl = `${publicUrl}/api/webhooks/square`;

  const expected = crypto
    .createHmac("sha256", SQUARE_WEBHOOK_SIGNATURE_KEY)
    .update(notificationUrl + body)
    .digest("base64");

  if (!signature || signature.length !== expected.length) {
    return new Response("Invalid signature", { status: 401 });
  }
  const valid = crypto.timingSafeEqual(
    Buffer.from(expected),
    Buffer.from(signature)
  );
  if (!valid) {
    return new Response("Invalid signature", { status: 401 });
  }

  const event = JSON.parse(body);

  // Phase 3: payment.updated → if status COMPLETED, fire Meta CAPI Purchase
  console.log("square webhook", event.type, event.event_id);

  // Something changed in Square: rebuild the shop on the next request
  // instead of waiting out the cache.
  if (event.type === "catalog.version.updated" || event.type === "inventory.count.updated") {
    invalidateCatalog();
  }

  return new Response("ok", { status: 200 });
};

export const config = {
  path: "/api/webhooks/square",
};
