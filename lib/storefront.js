// How the Square catalog is presented on the storefront.
//
// Square decides WHAT is for sale: the items, their sizes, prices, photos,
// descriptions and stock. Nothing in this file is needed for a new Square
// item to appear in the shop. This file only adds polish on top of it:
// the short names and notes on the shop cards, the size wording, and copy
// for items whose Square description is empty.

// Shop sections, in display order. A Square item lands in the section whose
// `categories` include its Square category. Items in a Square category not
// listed here get a section of their own, named after the category. Items
// with no category land in DEFAULT_SERIES.
export const SERIES = [
  { key: "elemental", label: "Elemental", title: "Elemental Series", categories: ["Elemental Series"] },
  { key: "signature", label: "Signature", title: "Signature Series", categories: ["Signature Series"] },
  { key: "body", label: "Body & Home", title: "Body & Home", categories: ["Body Oils", "Therapeutic Series"] },
  { key: "seasonal", label: "Seasonal", title: "Seasonal", categories: ["Festive Series"], badge: "Seasonal" },
  { key: "apothecary", label: "Apothecary", title: "Apothecary" },
  { key: "bespoke", label: "Create", title: "Create", categories: ["Zella Experience"] },
];
export const DEFAULT_SERIES = "apothecary";

// Optional presentation for individual Square items, keyed by Square item id.
//
//   slug       id used in product.html?id=...  (default: from the item name)
//   name       display name                     (default: Square item name)
//   cardName   shorter name on the shop card    (default: name)
//   series     section key                      (default: from Square category)
//   blend      the "Blend" line on the product page
//   blurb      one line on the shop card        (default: first sentence of the description)
//   notes      small print on the shop card     (default: the sizes)
//   desc       used ONLY while the Square description is empty or a stub
//   badge      label over the card photo
//   plate      { mark, sub } wording for the card when there is no photo
//   sizeSuffix appended to bare measures: "8 ml" -> "8ml Roller"
//   format     label for a single "Regular" variation
//   sizeOrder  Square variation names, in display order (default: by price)
//   include    list the item even though it is not a regular retail item
//   mergeInto  fold this item's variations into another item as extra sizes
//   hidden     never list this item
export const ITEMS = {
  // Elemental
  VAXIEEKQPJN5TOQ3YZORYM2O: {
    slug: "earth", name: "Earth Blend", cardName: "Earth", blend: "Grounding Blend", sizeSuffix: "Roller",
    blurb: "A grounding fusion of nature’s finest essences.",
    notes: "sandalwood · patchouli · cedarwood · vanilla",
  },
  "3WJCMIAQNKIT7CAZ3XPVTVHZ": {
    slug: "water", name: "Water Blend", cardName: "Water", blend: "Flowing Blend", sizeSuffix: "Roller",
    blurb: "A captivating fusion of soothing scents inspired by the fluidity of the water element.",
    notes: "lotus · violet · sea salt · orange · bergamot · coconut",
  },
  M5BVMBUVPDAWXMNL6DVDIGRI: {
    slug: "fire", name: "Fire Blend", cardName: "Fire", blend: "Igniting Blend", sizeSuffix: "Roller",
    blurb: "A spicy fusion of energizing scents that embody the passionate, joyful spirit of fire.",
    notes: "cinnamon · bergamot · peppermint · allspice · citrus",
  },
  RRRKORO7IFZ4JBAWTWMOEDEM: {
    slug: "air", name: "Air Blend", cardName: "Air", blend: "Liberating Blend", sizeSuffix: "Roller",
    blurb: "A breath of fresh air in every drop.",
    notes: "eucalyptus · lavender · violet · lemon · neroli · spearmint",
  },
  B7ZE45FIGAITMVFCPOEEJ6ZS: {
    slug: "elemental-bundle", name: "Elemental Series Bundle", cardName: "Elemental Bundle",
    blend: "The Complete Set", sizeSuffix: "Set (4)",
    notes: "earth · water · fire · air",
  },

  // Signature
  DLMG4PJGSTU4QMOOXMKJXBAY: {
    slug: "signature", name: "Zella Blend", blend: "The Original Formula", sizeSuffix: "Roller",
    badge: "The Original",
    blurb: "A custom blend developed by and named after our founder herself.",
    notes: "citrus · peppermint · lavender · patchouli · basil",
  },
  IMQGZ6GDEZIYWFBSYGYS3DNP: {
    slug: "signature-bundle", name: "Zella Blend Bundle", cardName: "Signature Bundle",
    blend: "Four Bottles", sizeSuffix: "Set (4)",
    blurb: "Four bottles of the original Zella Blend.",
    notes: "four bottles · one blend",
    desc: "Four bottles of the original Zella Blend — the Signature Series in a set.",
  },

  // Body & Home
  UCCID37IS3BQFKIRUI5EUK2T: {
    slug: "body-oil", name: "Body + Massage Oil", blend: "Nourish the Temple", format: "2oz Bottle",
    blurb: "Nourish, hydrate, and protect your skin barrier.",
    notes: "jojoba · vitamin e · coconut · olive · argan",
  },
  KLIG6IA2SLGQE4AH55ISFQFF: {
    slug: "spray", name: "Zella Spray", series: "body", blend: "Room · Body · Linen", format: "2oz Spray",
    blurb: "Experience a touch of luxury with Zella’s refreshing Spray.",
    notes: "2 oz · your choice of blend",
    plate: { mark: "Spray", sub: "Room · Body · Linen" },
  },
  AK7DRJ5G2JV5GRQUKJA4J3RP: {
    slug: "diffuser", name: "Custom Diffuser Oil", series: "body", blend: "Made to Order",
    notes: "small or large · made to order",
    plate: { mark: "Diffuser", sub: "Custom · Small & Large" },
    desc: "A custom diffuser oil, made to order in two sizes.",
  },

  // Seasonal
  AUBGAB4AQSG4GA6ACGT7PBRZ: {
    slug: "halloween", name: "Halloween Potion", blend: "Enchanted Potion", sizeSuffix: "Roller",
    sizeOrder: ["8 ml", "10 ml", "2 oz spray"],
    blurb: "An enchanted blend of woodsy and spicy oils to get you in the spooky Halloween spirit.",
    notes: "patchouli · vanilla · agarwood · hinoki · clove · cinnamon",
  },
  FC2TRA6QZ6SGO2B34HQUMVUW: {
    slug: "yuletide", name: "Yuletide Spice Spray", blend: "Warm Spice", format: "2oz Spray",
    blurb: "Warm spice for the darkest, brightest weeks of the year.",
    notes: "2 oz spray",
    desc: "Yuletide Spice Spray — a 2 oz room, body, and linen spray for the season.",
  },
  OLFVEMCSCTHWKCRGPX7IIKEM: {
    slug: "spiced-fir", name: "Spiced Fir Spray", series: "seasonal", blend: "Evergreen & Spice", format: "2oz Spray",
    blurb: "Evergreen and spice — the smell of a room made ready.",
    notes: "2 oz spray",
    desc: "Spiced Fir Spray — 2 oz.",
  },
  WCAUIPXZY7ERDZVKS7KTWEDQ: {
    slug: "i-smell-snow", series: "seasonal", blend: "First Snowfall",
    blurb: "A winter roller for the hush just before the first flakes fall.",
    notes: "8 ml or 10 ml roller",
    desc: "I Smell Snow — a winter roller blend for the hush just before the first flakes fall. Small-batch and hand-labeled for the season.",
  },
  DSYBKIIZDW5TAGM5LI267FNU: {
    slug: "i-smell-snow-spray", series: "seasonal", blend: "First Snowfall", format: "2oz Spray",
    blurb: "The same first-snow feeling, for the room, the body, the linens.",
    notes: "2 oz spray",
    desc: "I Smell Snow Spray — a 2 oz room, body, and linen spray for the season.",
  },

  // Create. In Square the Experience is two separate items (a bookable
  // service and its extended version); the shop shows them as one product
  // with two options.
  FG4RG2EGSNJXFTQYEZ6AH2NW: {
    slug: "experience", name: "The Zella Experience", series: "bespoke", include: true,
    blend: "In Person, By Appointment", format: "The Experience",
    blurb: "Reserve your time with Zella herself — a casual conversation, and a custom 10 ml blend.",
    notes: "in person · by appointment",
  },
  HQFXRZLQKH5RMINTJ7VAWADV: { mergeInto: "FG4RG2EGSNJXFTQYEZ6AH2NW", format: "Extended" },

  // In Square since 2025 with no photo or description, and never listed on
  // the site. Delete this line to list it.
  "6FSNVNBRIY6YNYNF5Z54KSZ7": { hidden: true },
};

// Shop cards that are not Square items.
export const EXTRA_CARDS = [
  {
    series: "bespoke", position: "first", href: "create.html",
    plate: { mark: "One of one", sub: "Composed for you" },
    name: "Custom Blend",
    blurb: "Answer a handful of gentle questions and Tab will compose a blend for you alone.",
    notes: "10 ml · no two alike",
    price: "$89", cta: "Begin the asking",
  },
];
