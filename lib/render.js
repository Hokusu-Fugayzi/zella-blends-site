// Server-side rendering of the parts of the pages that come from the
// catalog. Pages carry <!--zella:...--> markers; server.js swaps them for
// the output of these functions, so the shop arrives fully rendered.
import { EXTRA_CARDS } from "./storefront.js";
import { publicCatalog } from "./catalog.js";

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

const money = (n) => "$" + (Number.isInteger(n) ? n : n.toFixed(2));

function priceRange(sizes) {
  const prices = sizes.map((s) => s.price);
  const lo = Math.min(...prices), hi = Math.max(...prices);
  return lo === hi ? money(lo) : `${money(lo)} – ${money(hi)}`;
}

function media({ thumb, img, alt, badge, plate }) {
  if (thumb) {
    return `<div class="img-wrap">${badge ? `\n            <span class="badge">${esc(badge)}</span>` : ""}
            <img src="${esc(thumb)}" srcset="${esc(thumb)} 640w, ${esc(img)} 1200w" sizes="(max-width: 720px) 50vw, (max-width: 1100px) 33vw, 25vw" alt="${esc(alt)}" loading="lazy" decoding="async">
          </div>`;
  }
  return `<div class="plate">
            <span class="mark">${esc(plate.mark)}</span>
            <span class="sub">${esc(plate.sub)}</span>
          </div>`;
}

function card(c, i) {
  return `
        <a class="product-card${c.soldOut ? " sold-out" : ""}" href="${esc(c.href)}" data-series="${esc(c.seriesKey)}" style="--i:${i}">
          ${media(c)}
          <div class="series">${esc(c.series)}</div><div class="name">${esc(c.name)}</div>
          <div class="desc">${esc(c.blurb)}</div>
          <div class="notes">${esc(c.notes)}</div>
          <div class="price">${esc(c.price)}</div><span class="card-cta">${esc(c.cta)}</span>
        </a>`;
}

// Every card in the shop grid, in display order.
export function shopCards(catalog) {
  const titles = new Map(catalog.series.map((s) => [s.key, s.title]));
  const cards = [];
  for (const s of catalog.series) {
    const extras = EXTRA_CARDS.filter((c) => c.series === s.key).map((c) => ({
      href: c.href, seriesKey: s.key, series: titles.get(s.key), name: c.name,
      blurb: c.blurb, notes: c.notes, price: c.price, cta: c.cta,
      plate: c.plate, thumb: c.thumb || "", img: c.img || "", alt: c.name, position: c.position,
    }));
    const products = catalog.products.filter((p) => p.seriesKey === s.key).map((p) => ({
      href: `product.html?id=${encodeURIComponent(p.id)}`,
      seriesKey: p.seriesKey, series: p.series, name: p.cardName,
      blurb: p.blurb, notes: p.notes, price: priceRange(p.sizes),
      cta: p.soldOut ? "Sold out" : "View",
      badge: p.soldOut ? "Sold out" : p.badge,
      plate: p.plate || { mark: p.cardName, sub: p.blend },
      thumb: p.thumb, img: p.img, alt: p.name, soldOut: p.soldOut,
    }));
    cards.push(
      ...extras.filter((c) => c.position === "first"),
      ...products,
      ...extras.filter((c) => c.position !== "first"),
    );
  }
  return cards;
}

function filters(catalog, total) {
  const btn = (key, label, n, pressed) =>
    `<button class="filter-btn" data-filter="${esc(key)}" aria-pressed="${pressed}">${esc(label)}<span class="n">${n}</span></button>`;
  return [
    btn("all", "All", total, true),
    ...catalog.series.map((s) => btn(s.key, s.label, s.count, false)),
  ].join("\n        ");
}

// Safe to drop inside a <script> tag.
const inlineJson = (value) =>
  JSON.stringify(value).replace(/[<\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

// Fill a page's markers. `url` is the request URL (for product.html?id=...).
export function renderPage(html, catalog, url) {
  const cards = shopCards(catalog);
  let out = html
    .replace("<!--zella:filters-->", () => filters(catalog, cards.length))
    .replace("<!--zella:grid-->", () => cards.map(card).join("\n"))
    .replace(/<!--zella:count-->/g, () => String(cards.length))
    .replace("<!--zella:catalog-->", () =>
      `<script>window.ZELLA_CATALOG = ${inlineJson(publicCatalog(catalog))};</script>`);

  // Give each product page its own title and description for search and
  // link previews; the page script fills in the rest.
  if (url.pathname.endsWith("/product.html")) {
    const p = catalog.bySlug.get(url.searchParams.get("id") || "");
    if (p) {
      out = out
        .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(p.name)} — Zella Blends</title>`)
        .replace(/(<meta name="description" content=")[^"]*(")/, (m, a, b) =>
          a + esc((p.blurb || p.desc).slice(0, 200)) + b);
    }
  }
  return out;
}
