// Shared Square API access. The product list itself lives in Square and is
// read by lib/catalog.js.

// Custom blends are one-of-one, so they are sold as an ad hoc line item.
export const BESPOKE_PRICE_CENTS = 8900;

const SQUARE_VERSION = "2025-01-23";

export function squareBaseUrl() {
  return process.env.SQUARE_ENVIRONMENT === "production"
    ? "https://connect.squareup.com"
    : "https://connect.squareupsandbox.com";
}

export async function squareFetch(path, { method = "GET", body, timeoutMs = 20000 } = {}) {
  const res = await fetch(squareBaseUrl() + path, {
    method,
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`,
      "Square-Version": SQUARE_VERSION,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.errors?.map((e) => e.detail || e.code).join("; ");
    throw new Error(`Square ${method} ${path} failed (${res.status}): ${detail}`);
  }
  return data;
}
