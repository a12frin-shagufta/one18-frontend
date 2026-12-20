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
