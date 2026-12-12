// Delivery rules, mirrored from DELIVERY_RULES in the backend's
// routes/deliveryRoutes.js. Keep these in step: the server re-checks the fee
// when the order is created, so a mismatch means the site promises one number
// and charges another.
export const FREE_DELIVERY_FROM = 90;
export const STANDARD_DELIVERY_FEE = 8.99;