// Delivery rules, mirrored from DELIVERY_RULES in the backend's
// routes/deliveryRoutes.js. Keep these in step: the server re-checks the fee
// when the order is created, so a mismatch means the site promises one number
// and charges another.
export const FREE_DELIVERY_FROM = 90;
export const STANDARD_DELIVERY_FEE = 8.99;
// Orders need this many days' notice: the earliest date the delivery/pickup
// step offers is today + LEAD_DAYS (FulfillmentModal uses this too).
export const LEAD_DAYS = 3;

/** Earliest date a customer can choose for delivery or pickup. */
export const earliestOrderDate = (from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + LEAD_DAYS);
  return d;
};

/** "Wed, 23 Dec" */
export const formatShortDate = (d) =>
  d.toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });

/* ── Paused items (client request, 23–24 Dec 2026) ───────────────────────────
   The kitchen is not making these over the New Year period, so the earliest a
   customer can receive one is 3 Jan 2027. Everything else — croissants,
   bundles, gift sets — is unaffected and keeps the normal LEAD_DAYS notice.
   That is why this is a per-item rule and not an entry in FulfillmentModal's
   BLOCKED_DATES, which blocks a date for the whole cart.

   Paused items stay visible and orderable throughout; only the fulfilment date
   moves. That is deliberate — the Rocher cake ad is running, so the product
   pages have to keep taking orders.

   To change the window, edit this one date: it is the FIRST day they are
   available again. Set it to null to lift the pause. Format YYYY-MM-DD. */
export const PAUSED_AVAILABLE_FROM = "2027-01-03";

/** YYYY-MM-DD in local time. Not toISOString(), which shifts the day in SG. */
export const toISODate = (d) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

/** Parse YYYY-MM-DD as a local date. `new Date(iso)` reads it as UTC and lands
    on the previous day in Singapore. */
export const fromISODate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/* Which pause an item falls under, or null.

   Cakes are two whole categories ("slice cakes", "whole cakes"), so they match
   on category. Scones are a single product sitting in "bundles", so they have
   to match on the product name — a category test would miss them entirely.

   Cart lines carry `category` two ways: ProductDetail stores the populated
   object, MenuCard stores just the name. Handle both, or items added from the
   menu grid slip through. */
export const pausedKind = (item) => {
  const cat =
    typeof item?.category === "string" ? item.category : item?.category?.name;
  const c = (cat ?? "").toLowerCase();
  const n = (item?.name ?? "").toLowerCase();
  if (c.includes("cake") || n.includes("cake")) return "cakes";
  if (n.includes("scone")) return "scones";
  return null;
};

export const isPausedItem = (item) => pausedKind(item) !== null;

export const cartHasPausedItem = (orders = {}) =>
  Object.values(orders ?? {}).some(isPausedItem);

/** "Cakes", "Scones", or "Cakes and scones" — whichever this cart holds. */
export const pausedLabel = (orders = {}) => {
  const kinds = new Set();
  for (const item of Object.values(orders ?? {})) {
    const k = pausedKind(item);
    if (k) kinds.add(k);
  }
  if (kinds.has("cakes") && kinds.has("scones")) return "Cakes and scones";
  if (kinds.has("scones")) return "Scones";
  return "Cakes";
};

/** Earliest date this cart may be fulfilled, as YYYY-MM-DD. */
export const earliestDateForCart = (orders = {}) => {
  const base = toISODate(earliestOrderDate());
  if (PAUSED_AVAILABLE_FROM && cartHasPausedItem(orders)) {
    // Plain string compare is safe for YYYY-MM-DD.
    return base > PAUSED_AVAILABLE_FROM ? base : PAUSED_AVAILABLE_FROM;
  }
  return base;
};

/** The earliest date this cart can be fulfilled, as "Sun, 3 Jan". */
export const earliestLabelForCart = (orders = {}) =>
  formatShortDate(fromISODate(earliestDateForCart(orders)));
