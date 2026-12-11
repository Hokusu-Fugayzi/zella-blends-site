import { getCatalog, publicCatalog } from "../../lib/catalog.js";

// The storefront catalog, built from Square (see lib/catalog.js):
//   { products: [{ id, name, series, desc, img, sizes: [{ vid, label, price, soldOut }], ... }], series, updatedAt }
export default async (req, context) => {
  if (!process.env.SQUARE_ACCESS_TOKEN || !process.env.SQUARE_LOCATION_ID) {
    return Response.json({ error: "Square credentials not configured" }, { status: 500 });
  }
  try {
    return Response.json(publicCatalog(await getCatalog()), {
      headers: { "Cache-Control": "no-cache" },
    });
  } catch (err) {
    console.error("catalog error", err.message);
    return Response.json({ error: "Catalog unavailable" }, { status: 502 });
  }
};

export const config = {
  path: "/api/catalog",
};
