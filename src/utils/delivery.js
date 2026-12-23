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

/* ── Cake blackout (client request, 23 Dec 2026) ──────────────────────────────
   The kitchen is not making cakes over the New Year period, so cakes are
   blocked until 2 Jan and the earliest a customer can receive one is 3 Jan
   2027. Everything else — croissants, bundles, gift sets — is unaffected and
   still uses the normal LEAD_DAYS notice, which is why this is a per-item rule
   and not an entry in FulfillmentModal's BLOCKED_DATES (that blocks the date
   for the whole cart).

   Cakes stay visible and orderable the whole time; only the fulfilment date
   moves. That is deliberate: the Rocher cake ad is running, so the product
   pages have to keep taking orders.

   To change the window, edit this one date — it is the FIRST day cakes are
   available. Set it to null to lift the block entirely. Format YYYY-MM-DD. */
export const CAKE_AVAILABLE_FROM = "2027-01-03";

/** YYYY-MM-DD in local time. Not toISOString(), which shifts the day in SG. */
export const toISODate = (d) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

/* Cart lines carry `category` in two shapes: ProductDetail stores the whole
   populated object, MenuCard stores just the name. Handle both, or cakes added
   from the menu grid slip through the block. */
export const isCakeItem = (item) => {
  const name =
    typeof item?.category === "string" ? item.category : item?.category?.name;
  return !!name && name.toLowerCase().includes("cake");
};

export const cartHasCake = (orders = {}) =>
  Object.values(orders ?? {}).some(isCakeItem);

/** Earliest date this cart may be fulfilled, as YYYY-MM-DD. */
export const earliestDateForCart = (orders = {}) => {
  const base = toISODate(earliestOrderDate());
  if (CAKE_AVAILABLE_FROM && cartHasCake(orders)) {
    // Plain string compare is safe for YYYY-MM-DD.
    return base > CAKE_AVAILABLE_FROM ? base : CAKE_AVAILABLE_FROM;
  }
  return base;
};

/** Parse YYYY-MM-DD as a local date. `new Date(iso)` would read it as UTC and
    land on the previous day in Singapore. */
export const fromISODate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** The earliest date this cart can be fulfilled, as "Sun, 3 Jan". */
export const earliestLabelForCart = (orders = {}) =>
  formatShortDate(fromISODate(earliestDateForCart(orders)));
