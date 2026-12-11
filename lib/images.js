// Product photos come straight from Square, where they are stored as large
// originals (around 3000px, 700KB). This serves them resized for the page:
//   /img/<square image id>?w=640
// Only images that belong to products in the current catalog are served.
import { getCatalog } from "./catalog.js";

const WIDTHS = [640, 1200];
const MAX_ORIGINAL = 30 * 1024 * 1024;
const MAX_CACHED = 120;

const cache = new Map(); // "id:w" -> Buffer (webp)
const pending = new Map();

let sharpPromise;
function loadSharp() {
  sharpPromise ||= import("sharp")
    .then((m) => {
      m.default.cache(false);
      m.default.concurrency(1);
      return m.default;
    })
    .catch((err) => {
      console.error("images: sharp unavailable, serving originals —", err.message);
      return null;
    });
  return sharpPromise;
}

// One resize at a time. Some originals are 26-megapixel progressive JPEGs
// that take ~160MB to decode, so two at once could exhaust the machine.
// Photos a visitor is waiting for go ahead of the start-up warm-up.
let busy = false;
const urgent = [];
const background = [];
function pump() {
  if (busy) return;
  const next = urgent.shift() || background.shift();
  if (!next) return;
  busy = true;
  next.job().then(next.resolve, next.reject).finally(() => {
    busy = false;
    pump();
  });
}
function enqueue(job, isUrgent, key) {
  return new Promise((resolve, reject) => {
    (isUrgent ? urgent : background).push({ job, resolve, reject, key });
    pump();
  });
}

async function resize(url, width) {
  const sharp = await loadSharp();
  if (!sharp) return null;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`image fetch ${res.status}`);
  const original = Buffer.from(await res.arrayBuffer());
  if (original.length > MAX_ORIGINAL) throw new Error("image too large");
  return sharp(original)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
}

function get(id, url, width, isUrgent = true) {
  const key = `${id}:${width}`;
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  // A visitor asking for a photo still waiting in the warm-up line moves it up.
  if (isUrgent && pending.has(key)) {
    const at = background.findIndex((entry) => entry.key === key);
    if (at >= 0) urgent.push(...background.splice(at, 1));
  }
  if (!pending.has(key)) {
    pending.set(
      key,
      enqueue(() => resize(url, width), isUrgent, key)
        .then((buf) => {
          if (buf) {
            if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value);
            cache.set(key, buf);
          }
          return buf;
        })
        .finally(() => pending.delete(key))
    );
  }
  return pending.get(key);
}

// Resize the shop-grid photos ahead of the first visitor asking for them.
export function prewarmImages(catalog) {
  for (const [id, url] of Object.entries(catalog.images || {})) {
    get(id, url, WIDTHS[0], false).catch(() => {});
  }
}

export async function handleImage(req, res, url) {
  const id = decodeURIComponent(url.pathname.slice("/img/".length));
  const asked = Number(url.searchParams.get("w"));
  const width = WIDTHS.includes(asked) ? asked : WIDTHS[WIDTHS.length - 1];

  let source;
  try {
    source = (await getCatalog()).images?.[id];
  } catch {
    source = null;
  }
  if (!source) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    return res.end("Not found");
  }

  try {
    const buf = await get(id, source, width);
    if (buf) {
      res.writeHead(200, {
        "Content-Type": "image/webp",
        "Content-Length": buf.length,
        // A changed photo in Square is a new image id, so this never goes stale.
        "Cache-Control": "public, max-age=2592000, immutable",
      });
      return res.end(req.method === "HEAD" ? undefined : buf);
    }
  } catch (err) {
    console.error("images:", id, err.message);
  }
  // Could not resize: let the browser load the original from Square.
  res.writeHead(302, { Location: source, "Cache-Control": "no-store" });
  res.end();
}
