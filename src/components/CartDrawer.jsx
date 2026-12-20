import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Plus,
  Minus,
  Trash2,
  MapPin,
  Calendar,
  Clock,
  Gift,
} from "lucide-react";
import { useCart } from "../context/CartContext";
import { formatPrice } from "../utils/currency";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import FulfillmentModal from "./FulfillmentModal";
import { useBundleCheck } from "../utils/useBundleCheck";
import { FREE_DELIVERY_FROM, STANDARD_DELIVERY_FEE, earliestOrderDate, formatShortDate } from "../utils/delivery";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;


// ─── inline FreeItemPicker ───────────────────────────────────────────────────
const FreeItemPicker = ({ promoItems, selectedFreeItem, onSelect }) => (
  <div className="bg-gradient-to-br from-green-50 to-emerald-50 border border-green-200 rounded-2xl p-4 mt-2">
    <div className="flex items-center gap-2 mb-3">
      <div className="w-9 h-9 bg-green-100 rounded-xl flex items-center justify-center">
        <Gift size={18} className="text-green-600" />
      </div>
      <div>
        <p className="font-bold text-green-800 text-sm">Buy 4 Get 1 Free!</p>
        <p className="text-xs text-green-600">Pick your free item below</p>
      </div>
    </div>

    <div className="grid grid-cols-3 gap-2">
      {promoItems.map((item) => {
        const isSelected = selectedFreeItem?._id === item._id;
        return (
          <button
            key={item._id}
            onClick={() => onSelect(isSelected ? null : item)}
            className={`rounded-xl border-2 p-1.5 text-left transition-all ${
              isSelected
                ? "border-green-500 bg-green-100 shadow-md scale-[1.03]"
                : "border-gray-200 bg-white hover:border-green-300"
            }`}
          >
            <img
              src={item.images?.[0]}
              alt={item.name}
              className="w-full aspect-square object-cover rounded-lg mb-1"
            />
            <p className="text-[11px] font-medium text-gray-800 truncate leading-tight">
              {item.name}
            </p>
            <p className="text-[11px] text-green-600 font-bold">FREE</p>
          </button>
        );
      })}
    </div>

    {selectedFreeItem && (
      <div className="mt-3 flex items-center gap-2 bg-green-100 rounded-xl px-3 py-2">
        <span className="text-green-600 text-sm">✅</span>
        <p className="text-sm text-green-700 font-medium">
          {selectedFreeItem.name} added free!
        </p>
        <button
          onClick={() => onSelect(null)}
          className="ml-auto text-green-500 hover:text-green-700"
        >
          <X size={14} />
        </button>
      </div>
    )}
  </div>
);
// ────────────────────────────────────────────────────────────────────────────

// Sum of an item's add-on cost for ONE unit of the item.
// Quantity-mode add-ons: price is per-unit, so multiply by addon.quantity.
// Regular (checkbox/radio) add-ons: no quantity field, treat as qty 1.
const getAddOnUnitTotal = (item) =>
  (item.addOns || []).reduce((sum, addon) => {
    const qty = addon.quantity ?? 1;
    return sum + (Number(addon.price) || 0) * qty;
  }, 0);

const CartDrawer = ({ isOpen, onClose }) => {
  const { orders, setOrders } = useCart();
  const navigate = useNavigate();
  // ✅ FIX: carry the real cart key with each line. The drawer used to rebuild
  // the key from scratch, but the add paths stored a DIFFERENT format, so
  // delete/qty were mutating a key that didn't exist — silently doing nothing.
  // Using the stored key also repairs carts saved before this fix.
  const items = Object.entries(orders).map(([_key, value]) => ({
    ...value,
    _key,
  }));

  // ── promo state ────────────────────────────────────────────────────────────
  const [promoItems, setPromoItems] = useState([]);
  const [freeItem, setFreeItem] = useState(null);

  // fetch promo-eligible items once
  useEffect(() => {
    axios
      .get(`${BACKEND_URL}/api/promo/items`)
      .then((res) => setPromoItems(res.data || []))
      .catch(console.error);
  }, []);

  // ids for quick lookup
  const promoItemIds = useMemo(
    () => new Set(promoItems.map((p) => p._id)),
    [promoItems],
  );

  // count eligible items in cart (sum of qty)
  const promoQty = useMemo(
    () =>
      items.reduce(
        (sum, i) => (promoItemIds.has(i.itemId) ? sum + i.qty : sum),
        0,
      ),
    [items, promoItemIds],
  );

  const promoUnlocked = promoQty >= 4;

  // clear free item if promo no longer qualifies
  useEffect(() => {
    if (!promoUnlocked) setFreeItem(null);
  }, [promoUnlocked]);

  // persist free item to localStorage so checkout can read it
  useEffect(() => {
    if (freeItem) {
      localStorage.setItem("promoFreeItem", JSON.stringify(freeItem));
    } else {
      localStorage.removeItem("promoFreeItem");
    }
  }, [freeItem]);
  // ──────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => (document.body.style.overflow = "");
  }, [isOpen]);

  useEffect(() => {
    if (items.length === 0) {
      localStorage.removeItem("fulfillmentData");
    }
  }, [items.length]);

  const [showFulfillment, setShowFulfillment] = useState(false);

  // ✅ Flag bundles whose flavours don't add up to the box size
  const { getIssues, hasIssues } = useBundleCheck();

  const fulfillment = useMemo(() => {
    const data = localStorage.getItem("fulfillmentData");
    return data ? JSON.parse(data) : null;
  }, [isOpen, items.length, showFulfillment]);

const wordingFee = useMemo(
  () =>
    items.reduce((sum, item) => {
      const hasMessage =
        item.cakeMessage &&
        item.cakeMessage.trim() !== "";

      return hasMessage ? sum + (5 * item.qty) : sum;
    }, 0),
  [items],
);

const subtotal = useMemo(
  () =>
    items.reduce((sum, i) => {
      const wordingExtra =
        i.cakeMessage &&
        i.cakeMessage.trim() !== ""
          ? 5 * i.qty
          : 0;

      return sum + (i.price * i.qty) + wordingExtra;
    }, 0),
  [items],
);
  /* The fee in fulfillmentData was quoted when the customer entered their
     postcode. If the cart changed since, that figure is stale — a $45 cart
     quoted $8.99 kept paying $8.99 even after growing past the $90 free
     threshold. Recompute from the CURRENT subtotal so the cart shows what the
     server will actually charge. Keep these numbers in step with
     DELIVERY_RULES in the backend's routes/deliveryRoutes.js. */
  const deliveryFee = useMemo(() => {
    if (fulfillment?.type !== "delivery") return 0;
       return subtotal >= FREE_DELIVERY_FROM ? 0 : STANDARD_DELIVERY_FEE;
  }, [fulfillment?.type, subtotal]);

  const total = subtotal + deliveryFee;

  // Delivery has a $30 minimum; pickup has none.
  const belowDeliveryMinimum =
    fulfillment?.type === "delivery" && subtotal < 30;

const updateQty = (item, type) => {
  const key = item._key;
  setOrders((prev) => {
    const qty = type === "inc" ? item.qty + 1 : item.qty - 1;
    if (qty <= 0) {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    }
    return { ...prev, [key]: { ...prev[key], qty } };
  });
};

const removeItem = (item) => {
  const key = item._key;
  setOrders((prev) => {
    const copy = { ...prev };
    delete copy[key];
    return copy;
  });
};

  return (
    <>
      {/* OVERLAY */}
      <div
        className={`fixed inset-0 z-[9999] transition-all duration-300 ${
          isOpen
            ? "bg-black/50 backdrop-blur-sm"
            : "bg-transparent pointer-events-none"
        }`}
        onClick={onClose}
      />

          {/* DRAWER — wrapped in a viewport-sized clipper. The drawer parks
          off-screen with translate-x-full when closed, and with nothing
          clipping it the document becomes ~90px wider than a phone screen.
          That pushed the product page's flavour picker off the right edge,
          so the "+" buttons were unreachable and nobody could add to cart. */}
      <div className="fixed inset-0 z-[10000] overflow-hidden pointer-events-none">
        <div
          className={`absolute top-0 right-0 h-full w-full sm:max-w-md bg-white shadow-2xl transition-transform duration-300 ease-out pointer-events-auto ${
            isOpen ? "translate-x-0" : "translate-x-full"
          }`}
               >
       
        {/* HEADER */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-100 bg-gradient-to-r from-blue-50 to-white sticky top-0 z-10">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                <span className="text-blue-600 font-semibold">
                  {items.length}
                </span>
              </div>
              <h2 className="text-xl font-bold text-gray-900">Your Cart</h2>
            </div>
            <p className="text-sm text-gray-500">
              {items.length === 0
                ? "Your cart is empty"
                : `${items.length} item${items.length > 1 ? "s" : ""} added`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X size={24} className="text-gray-600" />
          </button>
        </div>

        {/* CONTENT */}
        <div className="flex flex-col h-[calc(100%-140px)] sm:h-[calc(100%-160px)] overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
            {/* EMPTY STATE */}
            {items.length === 0 && (
              <div className="flex flex-col items-center justify-center text-center px-4 py-16 sm:py-24">
                <div className="w-24 h-24 sm:w-32 sm:h-32 bg-blue-50 rounded-full flex items-center justify-center mb-6">
                  <span className="text-4xl sm:text-5xl">🛒</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">
                  Your cart is empty
                </h3>
                <p className="text-gray-500 mb-8 max-w-sm">
                  Looks like you haven't added any delicious items yet
                </p>
                <button
                  onClick={() => {
                    onClose();
                    navigate("/menu");
                  }}
                  className="w-full max-w-xs bg-[#1E3A8A] text-white py-4 px-6 rounded-xl font-semibold shadow-lg"
                >
                  Go to Menu
                </button>
              </div>
            )}

            {/* 🎀 🎀 🎀 🎀 FULFILLMENT SUMMARY 🎀  🎀 🎀 🎀 🎀 */}
            {items.length > 0 && fulfillment && (
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-2xl p-4 mb-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <MapPin
                        size={20}
                        className={
                          fulfillment.type === "pickup"
                            ? "text-blue-600"
                            : "text-green-600"
                        }
                      />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-700 capitalize">
                        {fulfillment.type}
                      </p>
                      <p className="text-xs text-gray-500">
                        {fulfillment.type === "pickup"
                          ? "Store pickup"
                          : "Home delivery"}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <MapPin
                      size={16}
                      className="text-gray-400 mt-0.5 flex-shrink-0"
                    />
                    <div className="flex-1">
                      <p className="text-sm text-gray-500">
                        {fulfillment.type === "pickup"
                          ? "Pickup from"
                          : "Delivering to"}
                      </p>
                      <p className="font-semibold text-gray-900 text-sm">
                        {fulfillment.type === "pickup"
                          ? fulfillment.branch?.name
                          : fulfillment.postalCode}
                      </p>
                      {fulfillment.type === "pickup" && (
                        <p className="text-xs text-gray-500 mt-1">
                          {fulfillment.branch?.address}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Calendar
                      size={16}
                      className="text-gray-400 mt-0.5 flex-shrink-0"
                    />
                    <div className="flex-1">
                      <p className="text-sm text-gray-500">
                        {fulfillment.type === "pickup"
                          ? "Pickup date"
                          : "Delivery date"}
                      </p>
                      <p className="font-semibold text-gray-900 text-sm">
                        {fulfillment.type === "pickup"
                          ? fulfillment.pickupDate
                          : fulfillment.deliveryDate}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock
                      size={16}
                      className="text-gray-400 mt-0.5 flex-shrink-0"
                    />
                    <div className="flex-1">
                      <p className="text-sm text-gray-500">
                        {fulfillment.type === "pickup"
                          ? "Pickup time"
                          : "Delivery time"}
                      </p>
                      <p className="font-semibold text-gray-900 text-sm">
                        {fulfillment.type === "pickup"
                          ? fulfillment.pickupTime
                          : fulfillment.deliveryTime}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* CART ITEMS */}
            {items.length > 0 && (
              <div className="space-y-4">
                <h3 className="font-bold text-gray-900 text-lg">Order Items</h3>

                {/* ✅ PROMO PROGRESS BAR (shows when < 4 eligible items) */}
                {promoItems.length > 0 && !promoUnlocked && promoQty > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-sm font-medium text-amber-800">
                        🎁 Add {4 - promoQty} more promo item
                        {4 - promoQty > 1 ? "s" : ""} for a FREE one!
                      </p>
                      <span className="text-xs font-bold text-amber-700">
                        {promoQty}/4
                      </span>
                    </div>
                    <div className="w-full bg-amber-200 rounded-full h-2">
                      <div
                        className="bg-amber-500 h-2 rounded-full transition-all duration-500"
                        style={{ width: `${(promoQty / 4) * 100}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  {items.map((item) => (
                    <div
                      key={item._key}
                      className="flex gap-4 p-4 bg-white border border-gray-100 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200"
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover flex-shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="font-semibold text-gray-900 truncate">
                                {item.name}
                              </h4>
                              {/* ✅ badge if promo-eligible */}
                              {promoItemIds.has(item.itemId) && (
                                <span className="text-[10px] bg-purple-100 text-purple-600 px-1.5 py-0.5 rounded-full font-medium">
                                  🎁 Promo
                                </span>
                              )}
                            </div>

                            {item.variant && (
                              <p className="text-xs text-gray-500 mt-0.5">
                                {item.variant}
                              </p>
                            )}

                            {/* ✅ Add-ons (with quantities when present) */}
                            {item.addOns?.length > 0 && (
                              <div className="mt-1.5 space-y-0.5">
                                {item.addOns.map((addon, i) => (
                                  <p
                                    key={i}
                                    className="text-xs text-gray-500 flex justify-between gap-2"
                                  >
                                    <span>
                                      + {addon.label}
                                      {addon.quantity ? ` × ${addon.quantity}` : ""}
                                    </span>
                                    {addon.price > 0 && (
                                      <span className="text-gray-400 flex-shrink-0">
                                        +
                                        {formatPrice(
                                          addon.price * (addon.quantity || 1),
                                        )}
                                      </span>
                                    )}
                                  </p>
                                ))}
                              </div>
                            )}

                            {/* ⚠️ Bundle doesn't add up */}
                            {getIssues(item).map((issue, ii) => (
                              <p
                                key={ii}
                                className="mt-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1"
                              >
                                ⚠ {issue.actual} of {issue.expected} pieces —
                                remove and add again to pick flavours
                              </p>
                            ))}

                           {item.cakeMessage && item.cakeMessage.trim() !== "" && (
  <div className="mt-2 space-y-1">
    <p className="text-xs text-pink-600 italic">
      🎂 "{item.cakeMessage}"
    </p>

    <p className="text-xs text-orange-600 font-medium">
      Custom wording +{formatPrice(5)}
    </p>
  </div>
)}
                            <p className="font-bold text-gray-900 text-lg mt-2">
                              {formatPrice(item.price * item.qty)}
                            </p>
                          </div>
                          <button
                            onClick={() => removeItem(item)}
                            className="p-2 hover:bg-red-50 rounded-lg transition-colors flex-shrink-0"
                          >
                            <Trash2
                              size={18}
                              className="text-gray-400 hover:text-red-500"
                            />
                          </button>
                        </div>
                        <div className="flex items-center justify-between mt-4">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => updateQty(item, "dec")}
                              className="w-8 h-8 sm:w-10 sm:h-10 border border-gray-200 rounded-full flex items-center justify-center hover:bg-gray-50 transition-colors"
                            >
                              <Minus size={16} className="text-gray-600" />
                            </button>
                            <span className="w-8 text-center font-semibold text-gray-900">
                              {item.qty}
                            </span>
                            <button
                              onClick={() => updateQty(item, "inc")}
                              className="w-8 h-8 sm:w-10 sm:h-10 border border-gray-200 rounded-full flex items-center justify-center hover:bg-gray-50 transition-colors"
                            >
                              <Plus size={16} className="text-gray-600" />
                            </button>
                          </div>
                          <p className="text-sm text-gray-500">
                            {formatPrice(item.price)} each
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* ✅ FREE ITEM PICKER — only when promo unlocked */}
                {promoUnlocked && (
                  <FreeItemPicker
                    promoItems={promoItems}
                    selectedFreeItem={freeItem}
                    onSelect={setFreeItem}
                  />
                )}
              </div>
            )}
          </div>

          {/* FOOTER */}
          {items.length > 0 && (
            <div className="border-t border-gray-100 bg-white p-4 sm:p-6 space-y-4">
              <div className="space-y-2">
               <div className="flex justify-between">
  <span className="text-gray-600">Items subtotal</span>
  <span>
    {formatPrice(subtotal - wordingFee)}
  </span>
</div>

{wordingFee > 0 && (
  <div className="flex justify-between">
    <span className="text-orange-600">
      Cake wording
    </span>

    <span className="font-medium text-orange-600">
      +{formatPrice(wordingFee)}
    </span>
  </div>
)}
                {/* ✅ show free item saving */}
                {freeItem && (
                  <div className="flex justify-between text-green-600">
                    <span className="flex items-center gap-1">
                      <Gift size={14} /> Free item ({freeItem.name})
                    </span>
                    <span className="font-medium">- FREE</span>
                  </div>
                )}
                {/* Only show a delivery line once delivery is actually chosen.
                    It used to render "Free" for every cart — including before
                    a fulfillment method was picked, and for pickup orders —
                    which promised free delivery on a $49 cart that would in
                    fact be charged $8.99. */}
                {fulfillment?.type === "delivery" && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Delivery</span>
                    <span
                      className={`font-medium ${
                        deliveryFee === 0 ? "text-green-600" : ""
                      }`}
                    >
                      {deliveryFee === 0 ? "Free" : formatPrice(deliveryFee)}
                    </span>
                  </div>
                )}

                {/* Free-delivery nudge: shown to everyone who isn't picking up,
                    before they reach the delivery step, plus the earliest date
                    so the 3-day notice isn't a surprise later. */}
                {fulfillment?.type !== "pickup" && (
                  subtotal < FREE_DELIVERY_FROM ? (
                    <div className="text-xs text-green-800 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
                      <p className="uppercase font-medium tracking-wide">
                        🚚 You're <span className="font-bold">{formatPrice(FREE_DELIVERY_FROM - subtotal)}</span> away from <span className="font-bold">free delivery</span>
                      </p>
                      <div className="mt-1.5 h-1.5 rounded-full bg-green-100 overflow-hidden">
                        <div
                          className="h-full bg-green-600 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(4, (subtotal / FREE_DELIVERY_FROM) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-green-800 bg-green-50 border border-green-100 rounded-lg px-3 py-2 uppercase font-medium tracking-wide">
                      🎉 Your order gets <span className="font-bold">free delivery</span>
                    </p>
                  )
                )}
                {!fulfillment && (
                  <p className="text-xs text-gray-500">
                    📅 Earliest delivery or pickup: {formatShortDate(earliestOrderDate())}
                  </p>
                )}
                <div className="border-t pt-2">
                  <div className="flex justify-between font-bold">
                    <span>Total</span>
                    <span>{formatPrice(total)}</span>
                  </div>
                </div>
              </div>

              <button
  onClick={() => {
    // ✅ FIX: the fulfillment modal used to be opened with a global event that
    // ONLY pages/Menu.jsx listened for. From any other page (product page,
    // home, best sellers, category) this button silently did nothing — the
    // drawer just closed. The modal is now rendered by the drawer itself, so
    // checkout works from everywhere.
    // ✅ don't let a broken bundle reach checkout
    if (hasIssues(items)) return;

    // ✅ delivery has a $30 minimum
    if (belowDeliveryMinimum) return;

    if (!fulfillment) {
      setShowFulfillment(true);
      return;
    }
    // InitiateCheckout is sent by the checkout page itself, so customers who
    // reach it through the delivery/pickup step are counted too.
    onClose();
    navigate("/checkout");
  }}
  disabled={hasIssues(items) || belowDeliveryMinimum}
  className="w-full bg-[#1E3A8A] text-white py-4 px-6 rounded-xl font-bold disabled:bg-gray-300 disabled:cursor-not-allowed"
>
  {hasIssues(items)
    ? "Fix the highlighted item to continue"
    : belowDeliveryMinimum
      ? `Add ${formatPrice(30 - subtotal)} more for delivery`
      : fulfillment
        ? `Proceed to Checkout · ${formatPrice(total)}`
        : "Proceed to Checkout"}
</button>
            </div>
          )}
             </div>
      </div>
      </div>



      {/* ✅ Fulfillment modal now lives with the drawer, so "Proceed to
          Checkout" works on every page. On save it navigates to /checkout. */}
      <FulfillmentModal
        open={showFulfillment}
        onClose={() => {
          setShowFulfillment(false);
          onClose(); // close the drawer too, so it isn't left over the checkout page
        }}
        redirectToCheckout
      />
    </>
  );
};

export default CartDrawer;