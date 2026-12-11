// The storefront catalog, built live from Square.
//
// Square is the source of truth for what is sold: items, sizes, prices,
// photos, descriptions and stock. lib/storefront.js layers presentation on
// top. The result is cached for a few minutes; if Square cannot be reached
// the last good copy is served, and on a cold start with Square down the
// snapshot in lib/catalog-fallback.json is used so the shop is never blank.
import { readFile } from "node:fs/promises";
import { squareFetch } from "./square.js";
import { SERIES, DEFAULT_SERIES, ITEMS, EXTRA_CARDS } from "./storefront.js";

const TTL_MS = 5 * 60 * 1000;
const FALLBACK = new URL("./catalog-fallback.json", import.meta.url);
const STUB_DESC = 40; // Square descriptions shorter than this are treated as notes, not copy

const slugify = (s) =>
  String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "item";

const collapse = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

// "Fire Blend (Elemental Series)" -> "Fire Blend"
const cleanName = (s) => collapse(s).replace(/\s*\([^)]*series[^)]*\)\s*$/i, "");

const titleCase = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

// Square variation name -> the wording used on the site.
//   "10 ml" -> "10ml" (+ suffix)   "2 oz spray" -> "2oz Spray"
//   "10ml rollerbottle" -> "10ml Roller"   "Regular" -> format or "One size"
export function sizeLabel(squareName, { sizeSuffix, format } = {}) {
  const raw = collapse(squareName);
  if (!raw || /^regular$/i.test(raw)) return format || "One size";
  let label = raw
    .replace(/(\d)\s+(ml|oz)\b/gi, "$1$2")
    .replace(/roller\s*bottle/gi, "roller");
  const bareMeasure = /^\d+(\.\d+)?(ml|oz)$/i.test(label);
  label = titleCase(label).replace(/(\d)(Ml|Oz)\b/g, (m, d, u) => d + u.toLowerCase());
  return bareMeasure && sizeSuffix ? `${label} ${sizeSuffix}` : label;
}

function firstSentence(text, max = 130) {
  const t = collapse(text);
  if (!t) return "";
  const m = /^(.+?[.!?])(\s|$)/.exec(t);
  const s = m ? m[1] : t;
  return s.length <= max ? s : "";
}

const presentAt = (obj, locationId) =>
  obj.present_at_all_locations !== false
    ? !(obj.absent_at_location_ids || []).includes(locationId)
    : (obj.present_at_location_ids || []).includes(locationId);

// Whether inventory is tracked / flagged sold out for this variation here.
function stockState(variation, locationId, now) {
  const data = variation.item_variation_data || {};
  const here = (data.location_overrides || []).find((o) => o.location_id === locationId) || {};
  let flagged = here.sold_out === true;
  if (flagged && here.sold_out_valid_until && Date.parse(here.sold_out_valid_until) <= now) {
    flagged = false;
  }
  return { flagged, tracked: here.track_inventory ?? data.track_inventory ?? false };
}

// Variation ids whose stock count has to be looked up.
export function trackedVariationIds(objects, locationId) {
  const ids = [];
  for (const obj of objects) {
    if (obj.type !== "ITEM") continue;
    for (const v of obj.item_data?.variations || []) {
      if (stockState(v, locationId, Date.now()).tracked) ids.push(v.id);
    }
  }
  return ids;
}

// Pure: Square catalog objects (+ stock counts) -> storefront catalog.
//   objects: ITEM, IMAGE and CATEGORY catalog objects
//   counts:  Map(variationId -> units in stock), only for tracked variations
export function buildCatalog({ objects, counts = new Map(), locationId, now = Date.now() }) {
  const imageUrl = new Map();
  const categoryName = new Map();
  const items = [];
  for (const obj of objects) {
    if (obj.is_deleted) continue;
    if (obj.type === "IMAGE" && obj.image_data?.url) imageUrl.set(obj.id, obj.image_data.url);
    else if (obj.type === "CATEGORY") categoryName.set(obj.id, collapse(obj.category_data?.name));
    else if (obj.type === "ITEM") items.push(obj);
  }

  const series = SERIES.map((s) => ({ ...s }));
  const seriesByCategory = new Map();
  for (const s of series) for (const c of s.categories || []) seriesByCategory.set(c.toLowerCase(), s.key);

  function seriesFor(item, preset) {
    if (preset?.series) return preset.series;
    const data = item.item_data;
    const ids = [data.reporting_category?.id, ...(data.categories || []).map((c) => c.id), data.category_id];
    for (const id of ids) {
      const name = categoryName.get(id);
      if (!name) continue;
      const known = seriesByCategory.get(name.toLowerCase());
      if (known) return known;
      // A Square category the site has not seen before gets its own section.
      const key = slugify(name.replace(/\s*series$/i, ""));
      if (!series.some((s) => s.key === key)) {
        const label = name.replace(/\s*series$/i, "");
        const at = series.findIndex((s) => s.key === DEFAULT_SERIES);
        series.splice(at < 0 ? series.length : at, 0, { key, label, title: name });
      }
      seriesByCategory.set(name.toLowerCase(), key);
      return key;
    }
    return DEFAULT_SERIES;
  }

  function sizesOf(item, preset) {
    const out = [];
    for (const v of item.item_data.variations || []) {
      const data = v.item_variation_data || {};
      if (v.is_deleted || !presentAt(v, locationId) || data.sellable === false) continue;
      const here = (data.location_overrides || []).find((o) => o.location_id === locationId);
      const fixed = (here?.pricing_type || data.pricing_type) !== "VARIABLE_PRICING";
      const cents = here?.price_money?.amount ?? data.price_money?.amount;
      if (!fixed || cents == null) continue;
      const stock = stockState(v, locationId, now);
      const inStock = counts.get(v.id);
      out.push({
        vid: v.id,
        squareName: collapse(data.name),
        label: sizeLabel(data.name, preset),
        price: Number(cents) / 100,
        soldOut: stock.flagged || (stock.tracked && inStock != null && inStock <= 0),
        ordinal: data.ordinal ?? 0,
      });
    }
    return out;
  }

  const presetOrder = Object.keys(ITEMS);
  const bySquareId = new Map();
  const merges = [];

  for (const item of items) {
    const data = item.item_data || {};
    const preset = ITEMS[item.id];
    if (preset?.hidden || data.is_archived || !presentAt(item, locationId)) continue;
    if (preset?.mergeInto) { merges.push({ item, preset }); continue; }
    // Items with no entry in storefront.js are listed when they are ordinary
    // retail items Square has not hidden from online sales.
    if (!preset?.include) {
      if ((data.product_type || "REGULAR") !== "REGULAR") continue;
      if (data.ecom_visibility === "HIDDEN") continue;
    }
    const sizes = sizesOf(item, preset);
    if (!sizes.length) continue;

    const name = preset?.name || cleanName(data.name);
    const squareDesc = collapse(data.description_plaintext ?? data.description);
    const desc = squareDesc.length >= STUB_DESC ? squareDesc : preset?.desc || squareDesc;
    const seriesKey = seriesFor(item, preset);
    const imageId = (data.image_ids || []).find((id) => imageUrl.has(id)) || null;

    bySquareId.set(item.id, {
      squareId: item.id,
      slug: preset?.slug || slugify(name),
      name,
      cardName: preset?.cardName || name,
      seriesKey,
      blend: preset?.blend || "",
      desc,
      blurb: preset?.blurb ?? firstSentence(desc),
      notes: preset?.notes ?? null,
      badge: preset?.badge || null,
      plate: preset?.plate || null,
      imageId,
      sizes,
      sizeOrder: preset?.sizeOrder || null,
      rank: presetOrder.indexOf(item.id),
    });
  }

  for (const { item, preset } of merges) {
    const target = bySquareId.get(preset.mergeInto);
    if (!target) continue;
    target.sizes.push(...sizesOf(item, preset));
  }

  const seriesIndex = new Map(series.map((s, i) => [s.key, i]));
  const usedSlugs = new Set(["circle", "bespoke"]);
  const images = {};
  const products = [...bySquareId.values()]
    .sort((a, b) =>
      (seriesIndex.get(a.seriesKey) ?? 99) - (seriesIndex.get(b.seriesKey) ?? 99) ||
      (a.rank < 0 ? 1e9 : a.rank) - (b.rank < 0 ? 1e9 : b.rank) ||
      a.name.localeCompare(b.name))
    .map((p) => {
      const order = (p.sizeOrder || []).map((n) => n.toLowerCase());
      const pos = (s) => {
        const i = order.indexOf(s.squareName.toLowerCase());
        return i < 0 ? order.length : i;
      };
      const sizes = p.sizes
        .sort((a, b) => pos(a) - pos(b) || a.price - b.price || a.ordinal - b.ordinal)
        .map(({ vid, label, price, soldOut }) => ({ vid, label, price, soldOut }));

      let slug = p.slug;
      for (let n = 2; usedSlugs.has(slug); n++) slug = `${p.slug}-${n}`;
      usedSlugs.add(slug);

      const s = series[seriesIndex.get(p.seriesKey)] || series.find((x) => x.key === DEFAULT_SERIES);
      if (p.imageId) images[p.imageId] = imageUrl.get(p.imageId);
      return {
        id: slug,
        name: p.name,
        cardName: p.cardName,
        series: s.title,
        seriesKey: s.key,
        blend: p.blend,
        desc: p.desc,
        blurb: p.blurb,
        notes: p.notes ?? sizes.map((x) => x.label).join(" · "),
        badge: p.badge || s.badge || null,
        plate: p.plate,
        img: p.imageId ? `/img/${p.imageId}?w=1200` : "",
        thumb: p.imageId ? `/img/${p.imageId}?w=640` : "",
        sizes,
        soldOut: sizes.every((x) => x.soldOut),
      };
    });

  const cardCount = (key) =>
    products.filter((p) => p.seriesKey === key).length +
    EXTRA_CARDS.filter((c) => c.series === key).length;

  return {
    products,
    series: series
      .map((s) => ({ key: s.key, label: s.label, title: s.title, count: cardCount(s.key) }))
      .filter((s) => s.count > 0),
    images,
    updatedAt: new Date(now).toISOString(),
  };
}

async function fetchFromSquare() {
  const locationId = process.env.SQUARE_LOCATION_ID;
  const objects = [];
  let cursor;
  do {
    const qs = new URLSearchParams({ types: "ITEM,IMAGE,CATEGORY" });
    if (cursor) qs.set("cursor", cursor);
    const page = await squareFetch(`/v2/catalog/list?${qs}`, { timeoutMs: 8000 });
    objects.push(...(page.objects || []));
    cursor = page.cursor;
  } while (cursor);

  const counts = new Map();
  const tracked = trackedVariationIds(objects, locationId);
  for (let i = 0; i < tracked.length; i += 100) {
    let next;
    do {
      const page = await squareFetch("/v2/inventory/counts/batch-retrieve", {
        method: "POST",
        timeoutMs: 8000,
        body: {
          catalog_object_ids: tracked.slice(i, i + 100),
          location_ids: [locationId],
          states: ["IN_STOCK"],
          cursor: next,
        },
      });
      for (const c of page.counts || []) {
        counts.set(c.catalog_object_id, (counts.get(c.catalog_object_id) || 0) + Number(c.quantity));
      }
      next = page.cursor;
    } while (next);
  }
  return buildCatalog({ objects, counts, locationId });
}

let cache = null; // { at, catalog }
let inflight = null;

function index(catalog) {
  const variations = new Map();
  const bySlug = new Map();
  for (const p of catalog.products) {
    bySlug.set(p.id, p);
    for (const s of p.sizes) variations.set(s.vid, { product: p, size: s });
  }
  return { ...catalog, variations, bySlug };
}

// The current catalog. Never throws once any copy (live, cached or the
// bundled snapshot) is available.
export async function getCatalog() {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.catalog;
  inflight ||= (async () => {
    try {
      const fresh = await fetchFromSquare();
      cache = { at: Date.now(), catalog: index(fresh) };
    } catch (err) {
      console.error("catalog: Square unavailable —", err.message);
      if (cache) {
        // Keep serving the last good copy; try Square again in a minute.
        cache.at = Date.now() - TTL_MS + 60 * 1000;
      } else {
        const snapshot = JSON.parse(await readFile(FALLBACK, "utf8"));
        console.error("catalog: serving bundled snapshot from", snapshot.updatedAt);
        cache = { at: Date.now() - TTL_MS + 60 * 1000, catalog: index({ ...snapshot, stale: true }) };
      }
    } finally {
      inflight = null;
    }
    return cache.catalog;
  })();
  return inflight;
}

// Forget the cached copy (called when Square tells us something changed).
export function invalidateCatalog() {
  if (cache) cache.at = 0;
}

// What the browser is given: no Square image URLs, no internal indexes.
export function publicCatalog(catalog) {
  return { products: catalog.products, series: catalog.series, updatedAt: catalog.updatedAt };
}
