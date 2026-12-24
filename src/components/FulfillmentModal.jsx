import React, { useState, useMemo, useEffect } from "react";
import {
  LEAD_DAYS,
  cartHasPausedItem,
  pausedLabel,
  earliestDateForCart,
  earliestLabelForCart,
} from "../utils/delivery";
import { X, Store, Truck, ArrowLeft, CheckCircle, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { useCart } from "../context/CartContext";

/* 826 Tampines Street 81 removed — outlet closed 4 Oct 2026 (client request).
   Kept commented rather than deleted in case it reopens. The branch still
   exists in the database, so past orders keep their branch name. */
const branches = [
  // {
  //   id: "tampines",
  //   _id: "696b2592f5f3ced6b3de4974",
  //   name: "One18 Bakery Tampines",
  //   address: "826 Tampines Street 81, Singapore 520826",
  //   lat: 1.3526,
  //   lng: 103.9448,
  // },
  {
    id: "northbridge",
    _id: "696b25f8f5f3ced6b3de4982",
    name: "One18 Bakery North Bridge",
    address: "North Bridge Road, Singapore",
    lat: 1.2905,
    lng: 103.852,
  },
];

/* With only one open outlet there's nothing to choose, so the branch is
   preselected and delivery skips the "Select Branch" step (client request,
   18 Dec 2026). If a second outlet is added back above, the step returns. */
const ONLY_BRANCH = branches.length === 1 ? branches[0] : null;

// Pickup and delivery had a single shared list. They're separate now because
// delivery no longer offers the 07:30 slot (client request, 19 Sep 2026) while
// pickup still does.
const pickupTimeSlots = [
  "07:30", "08:30", "09:30", "10:30", "11:30", "12:30",
  "13:30", "14:30", "15:30", "16:30", "17:30", "18:30", "19:00",
];

const deliveryTimeSlots = [
  "08:30", "09:30", "10:30", "11:30", "12:30",
  "13:30", "14:30", "15:30", "16:30", "17:30", "18:30", "19:00",
];

// Returns today + LEAD_DAYS as YYYY-MM-DD (local time)
const getMinDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + LEAD_DAYS);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

// Generate next N tile dates starting from minDate
// const getTileDates = (count = 7) => {
//   const dates = [];
//   const base = new Date();
  
//   base.setDate(base.getDate() + 3);
//   for (let i = 0; i < count; i++) {
//     const d = new Date(base);
//     d.setDate(base.getDate() + i);
//     const yyyy = d.getFullYear();
//     const mm = String(d.getMonth() + 1).padStart(2, "0");
//     const dd = String(d.getDate()).padStart(2, "0");
//     dates.push({
//       value: `${yyyy}-${mm}-${dd}`,
//       day: d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
//       date: d.getDate(),
//       month: d.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
//     });
//   }
//   return dates;
// };

// ✅ Blocked dates — customers cannot select these
const BLOCKED_DATES = ["2026-05-27"];

/* How far ahead customers can pre-order.
   ------------------------------------------------------------------
   This used to be a count of days (30), which quietly ran out and had to be
   bumped. It's a date now, so the window is explicit: extend it by changing
   this one line. Format YYYY-MM-DD, inclusive. */
const PREORDER_UNTIL = "2027-01-31";

/* If PREORDER_UNTIL is never extended, a hard cut-off would leave the date
   picker completely empty once that day passes — nobody could order at all.
   So once the window has expired we fall back to a rolling 60 days. Orders
   keep flowing; the only cost is the window quietly being different from
   what was configured. */
const ROLLING_FALLBACK_DAYS = 60;

/* minISO is the earliest selectable day as YYYY-MM-DD. It is normally
   today + LEAD_DAYS, but a cart holding a cake pushes it to
   PAUSED_AVAILABLE_FROM — see earliestDateForCart in utils/delivery.js. */
const getTileDates = (minISO, maxCount = 400) => {
  const dates = [];
  const base = new Date();
  base.setDate(base.getDate() + LEAD_DAYS);

  let end = new Date(`${PREORDER_UNTIL}T23:59:59`);
  if (Number.isNaN(end.getTime()) || end < base) {
    end = new Date(base);
    end.setDate(end.getDate() + ROLLING_FALLBACK_DAYS);
  }

  for (let i = 0; i < maxCount; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);

    // Stop at the configured last pre-order date
    if (d > end) break;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const value = `${yyyy}-${mm}-${dd}`;

    // ✅ Skip blocked dates
    if (BLOCKED_DATES.includes(value)) continue;

    // ✅ Skip anything before this cart's earliest date (cake blackout)
    if (minISO && value < minISO) continue;

    dates.push({
      value,
      day: d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
      date: d.getDate(),
      month: d.toLocaleDateString("en-US", { month: "short" }).toUpperCase(),
    });
  }
  return dates;
};

const FulfillmentModal = ({ open, onClose, redirectToCheckout }) => {
  const { orders } = useCart();
  const navigate = useNavigate();
  const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;

  // ── State ──────────────────────────────────────────────────────────────────
  const [step, setStep] = useState("select");
  const [branch, setBranch] = useState(ONLY_BRANCH);
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [deliveryTime, setDeliveryTime] = useState("");
  const [branchError, setBranchError] = useState("");
  const [pickupDateError, setPickupDateError] = useState("");
  const [pickupTimeError, setPickupTimeError] = useState("");
  const [deliveryDateError, setDeliveryDateError] = useState("");
  const [deliveryTimeError, setDeliveryTimeError] = useState("");
  const [postalStatus, setPostalStatus] = useState("idle");
  const [postalMessage, setPostalMessage] = useState("");
  const [deliveryFee, setDeliveryFee] = useState(null);
  const [deliveryArea, setDeliveryArea] = useState("");
  const [deliveryAccessError, setDeliveryAccessError] = useState(false);

  // ── Cake blackout ──────────────────────────────────────────────────────────
  // Cakes and scones are paused: a cart holding either cannot be fulfilled
  // before PAUSED_AVAILABLE_FROM.
  const hasPaused = useMemo(() => cartHasPausedItem(orders), [orders]);
  const pausedWord = useMemo(() => pausedLabel(orders), [orders]);
  const minISO = useMemo(() => earliestDateForCart(orders), [orders]);
  const minLabel = useMemo(() => earliestLabelForCart(orders), [orders]);

  /* A date picked before a cake went into the cart is now in the past of the
     blackout, and the tile for it is no longer rendered — so it would sit
     selected but invisible, and the order would carry a date the kitchen
     can't meet. Drop it and make the customer choose again. */
  useEffect(() => {
    if (pickupDate && pickupDate < minISO) {
      setPickupDate("");
      setPickupDateError(`${pausedWord} are unavailable until 2 Jan — please pick a new date`);
    }
    if (deliveryDate && deliveryDate < minISO) {
      setDeliveryDate("");
      setDeliveryDateError(`${pausedWord} are unavailable until 2 Jan — please pick a new date`);
    }
  }, [minISO, pausedWord, pickupDate, deliveryDate]);

  // ── Cart subtotal ──────────────────────────────────────────────────────────
  const cartSubtotal = useMemo(
    () => Object.values(orders).reduce((sum, item) => sum + item.price * item.qty, 0),
    [orders],
  );

  // ── Re-validate postal when subtotal changes (e.g. free delivery threshold) ─
  useEffect(() => {
    if (postalCode.length !== 6 || postalStatus === "idle") return;
    const recheck = async () => {
      setPostalStatus("checking");
      try {
        const res = await axios.post(`${BACKEND_URL}/api/delivery/check`, {
          postalCode,
          subtotal: cartSubtotal,
        });
        setPostalStatus("success");
        setDeliveryFee(res.data.deliveryFee);
        setDeliveryArea(res.data.area);
        setPostalMessage(
          res.data.deliveryFee === 0
            ? `Free delivery 🎉`
           : `Fee S$${Number(
                res.data.deliveryFee,
              ).toFixed(2)}`,
        );
      } catch (err) {
        setPostalStatus("error");
        setPostalMessage(err.response?.data?.message || "Delivery not available");
      }
    };
    recheck();
  }, [cartSubtotal]);

  // ── Postal change handler ──────────────────────────────────────────────────
  const handlePostalChange = async (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
    setPostalCode(value);
    setPostalStatus("idle");
    setPostalMessage("");
    setDeliveryFee(null);
    setDeliveryArea("");
    if (value.length !== 6) return;

    setPostalStatus("checking");
    try {
      const res = await axios.post(`${BACKEND_URL}/api/delivery/check`, {
        postalCode: value,
        subtotal: cartSubtotal,
      });
      setPostalStatus("success");
      setDeliveryFee(res.data.deliveryFee);
      setDeliveryArea(res.data.area);
      setPostalMessage(
        res.data.deliveryFee === 0
      ? `Free delivery 🎉`
     : `Fee S$${Number(
              res.data.deliveryFee,
            ).toFixed(2)}`,
      );
    } catch (err) {
      setPostalStatus("error");
      setPostalMessage(err.response?.data?.message || "Delivery not available");
    }
  };

  const saveDelivery = (deliveryBranch) => {
    localStorage.setItem(
      "fulfillmentData",
      JSON.stringify({
        type: "delivery",
        branch: deliveryBranch,
        postalCode,
        area: deliveryArea,
        deliveryDate,
        deliveryTime,
        deliveryFee,
      }),
    );
    onClose();
    if (redirectToCheckout) navigate("/checkout");
  };

  // ── Continue / save handler ────────────────────────────────────────────────
  const saveAndClose = () => {
    // ── Pickup validation ──
    if (step === "pickup") {
      let valid = true;
      if (!branch) { setBranchError("Please choose a branch"); valid = false; }
      if (!pickupDate) { setPickupDateError("Please select a pickup date"); valid = false; }
      if (!pickupTime) { setPickupTimeError("Please select a pickup time"); valid = false; }
      if (!valid) return;

      localStorage.setItem(
        "fulfillmentData",
        JSON.stringify({
          type: "pickup",
          branch,
          pickupDate,
          pickupTime,
        }),
      );
      onClose();
      if (redirectToCheckout) navigate("/checkout");
      return;
    }

    // ── Delivery details → go to branch selection ──
    if (step === "delivery_details") {
      let valid = true;
      // ✅ FIX: this used to fail silently — the Continue button did nothing and
      // no message appeared, so customers had no idea what was wrong.
      if (postalStatus !== "success") {
        setPostalMessage(
          postalCode.length !== 6
            ? "Please enter your 6-digit postal code"
            : postalStatus === "checking"
              ? "Checking your postal code, one moment..."
              : postalMessage || "We can't deliver to this postal code yet",
        );
        setPostalStatus(postalStatus === "checking" ? "checking" : "error");
        valid = false;
      }
      if (!deliveryDate) { setDeliveryDateError("Please select a delivery date"); valid = false; }
      if (!deliveryTime) { setDeliveryTimeError("Please select a delivery time"); valid = false; }
      if (!valid) return;
      if (ONLY_BRANCH) {
        saveDelivery(ONLY_BRANCH);
        return;
      }
      setStep("delivery_branch");
      return;
    }

    // ── Delivery branch validation → save ──
    if (step === "delivery_branch") {
      if (!branch) { setBranchError("Please choose a branch"); return; }
      saveDelivery(branch);
      return;
    }
  };

  if (!open) return null;

  // ── Date tile picker ───────────────────────────────────────────────────────
const TileDatePicker = ({
  label,
  value,
  onChange,
  error,
  disabled = false,
  showAccessError,
  setShowAccessError,
  minISO,
  minLabel,
  hasPaused = false,
  pausedWord = "Cakes",
}) => {
    const tiles = getTileDates(minISO);
    return (
      <div className={`space-y-2 ${
  showAccessError ? "border border-red-400 bg-red-50 p-2 rounded-lg" : ""
}`}>
  {showAccessError && (
  <p className="text-xs text-red-600 mt-1">
    ⚠️ Please enter a valid postal code first
  </p>
)}
        <label className="text-sm font-medium">{label}</label>
        <p className="text-xs text-gray-400">
          📅 Earliest available: <span className="font-medium">{minLabel || getMinDate()}</span>
        </p>
        {hasPaused && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5">
            🎂 {pausedWord} are unavailable until 2 Jan. The earliest date for
            this order is {minLabel}.
          </p>
        )}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {tiles.map((d) => {
            const isSelected = value === d.value;
            return (
              <button
                key={d.value}
                type="button"
                disabled={disabled}
                onClick={() => {
if (disabled) {
  setShowAccessError?.(true); // 👈 SAFE CALL
  return;
}
setShowAccessError?.(false);
  onChange(d.value);
}}
                className={`flex-shrink-0 w-[80px] h-[110px] flex flex-col items-center justify-center rounded-2xl border-2 transition-all active:scale-95
                  ${disabled
                    ? "opacity-40 cursor-not-allowed border-gray-100 bg-gray-50"
                    : isSelected
                      ? "border-black bg-white shadow-md"
                      : "border-gray-200 bg-white hover:border-gray-400 cursor-pointer"
                  }`}
              >
                <div className="w-full flex justify-end pr-2 h-4 mb-1">
                  {isSelected && (
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                      <path d="M2 7l4 4 6-6" stroke="#111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </div>
                <span className={`text-[11px] uppercase tracking-wide mb-1 ${isSelected ? "font-bold text-gray-900" : "text-gray-500"}`}>
                  {d.day}
                </span>
                <span className={`text-3xl leading-none ${isSelected ? "font-bold text-gray-900" : "font-semibold text-gray-800"}`}>
                  {d.date}
                </span>
                <span className={`text-[11px] uppercase tracking-wide mt-1 ${isSelected ? "font-bold text-gray-900" : "text-gray-500"}`}>
                  {d.month}
                </span>
              </button>
            );
          })}
        </div>
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      </div>
    );
  };

  // ── Branch selector (shared) ───────────────────────────────────────────────
  const BranchSelector = () => (
    <div className="space-y-3">
      {branches.map((b) => (
        <button
          key={b.id}
          onClick={() => { setBranch(b); setBranchError(""); }}
          className={`w-full border-2 rounded-xl p-4 text-left transition
            ${branch?.id === b.id
              ? "border-blue-600 bg-blue-50/60"
              : branchError
                ? "border-red-400"
                : "border-gray-200 hover:border-gray-300"
            }`}
        >
          <div className="flex justify-between items-start gap-3">
            <div>
              <p className="font-medium">{b.name}</p>
              <p className="text-sm text-gray-600 mt-0.5">{b.address}</p>
            </div>
            {branch?.id === b.id && <CheckCircle className="text-blue-600 mt-1" size={20} />}
          </div>
        </button>
      ))}
      {branchError && <p className="text-sm text-red-600">{branchError}</p>}
    </div>
  );

  // ── JSX ────────────────────────────────────────────────────────────────────
  return (
    /* Stacking order, highest last:
         ChatWidget      z-[9999]   (floating WhatsApp button)
         CartDrawer      z-[10000]
         this modal      z-[10001]
       The WhatsApp widget used to cover the Delivery button on phones. */
    <div className="fixed inset-0 z-[10001] bg-black/60 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col max-h-[90dvh] sm:max-h-[90vh] overflow-hidden">

        {/* HEADER */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b shrink-0">
          <div className="flex items-center gap-2.5">
            {step !== "select" && (
              <button
                onClick={() =>
                  step === "delivery_branch" ? setStep("delivery_details") : setStep("select")
                }
                className="p-1.5 -ml-1.5"
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <h2 className="font-semibold text-[15px] sm:text-[17px] leading-snug">
              {step === "select" && "How would you like to receive your order?"}
              {step === "pickup" && "Pickup Details"}
              {step === "delivery_details" && "Delivery Details"}
              {step === "delivery_branch" && "Select Branch"}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 -mr-1.5">
            <X size={20} />
          </button>
        </div>

        {/* CONTENT */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-5">

          {/* ── Step: select ── */}
          {step === "select" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5">
              {[
                {
                  id: "pickup",
                  icon: <Store className="text-blue-700 w-[22px] h-[22px] sm:w-10 sm:h-10 sm:mx-auto sm:mb-4" />,
                  title: "Pickup",
                  blurb: "Self-collect from our store",
                  go: () => setStep("pickup"),
                },
                {
                  id: "delivery",
                  icon: <Truck className="text-blue-700 w-[22px] h-[22px] sm:w-10 sm:h-10 sm:mx-auto sm:mb-4" />,
                  title: "Delivery",
                  blurb: "Delivered to your doorstep",
                  go: () => setStep("delivery_details"),
                },
              ].map(({ id, icon, title, blurb, go }) => (
                <button
                  key={id}
                  onClick={go}
                  className="w-full border rounded-xl text-left sm:text-center hover:border-blue-600 hover:shadow-md active:scale-[0.99] transition
                             flex items-center gap-4 p-4
                             sm:flex-col sm:justify-between sm:gap-0 sm:p-8"
                >
                  <span className="shrink-0 w-11 h-11 sm:w-auto sm:h-auto rounded-full bg-blue-50 sm:bg-transparent flex items-center justify-center">
                    {/* Tailwind w-/h- override lucide's size attribute, so the
                        icon stays 40px on desktop as before, 22px on phones */}
                    {icon}
                  </span>

                  <span className="flex-1 min-w-0 sm:flex-none">
                    <span className="block font-semibold text-base sm:text-xl">
                      {title}
                    </span>
                    <span className="block text-[13px] sm:text-sm text-gray-600 sm:mt-2">
                      {blurb}
                    </span>
                  </span>

                  {/* Mobile: a chevron reads as "go". Desktop keeps the button.
                      w-full is explicit because Safari doesn't stretch flex
                      children inside a <button>, which made this a small
                      left-aligned box on iPhone. */}
                  <ChevronRight
                    className="shrink-0 text-gray-400 sm:hidden"
                    size={20}
                  />
                  <span className="hidden sm:block w-full mt-6 bg-blue-800 text-yellow-300 py-3 rounded-lg font-semibold">
                    Select
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* ── Step: pickup ── */}
          {step === "pickup" && (
            <div className="space-y-5">
              <div>
                <p className="font-medium mb-2.5">Select Pickup Store</p>
                <BranchSelector />
              </div>

              <TileDatePicker
                label="Pickup Date"
                value={pickupDate}
                onChange={(v) => { setPickupDate(v); setPickupDateError(""); }}
                error={pickupDateError}
                minISO={minISO}
                minLabel={minLabel}
                hasPaused={hasPaused}
                pausedWord={pausedWord}
              />

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Pickup Time</label>
                <select
                  value={pickupTime}
                  onChange={(e) => { setPickupTime(e.target.value); setPickupTimeError(""); }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-base focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Select time slot</option>
                  {pickupTimeSlots.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                {pickupTimeError && <p className="text-xs text-red-600">{pickupTimeError}</p>}
              </div>
            </div>
          )}

          {/* ── Step: delivery_details ── */}
          {step === "delivery_details" && (
            <div className="space-y-5">
              {/* Postal code */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Postal Code</label>
                <input
                  value={postalCode}
                  onChange={handlePostalChange}
                  maxLength={6}
                  placeholder="Enter 6-digit postal code"
                  className={`w-full border rounded-lg px-3 py-2.5 focus:outline-none transition
                    ${postalStatus === "error"
                      ? "border-red-400 focus:border-red-500"
                      : postalStatus === "success"
                        ? "border-green-400 focus:border-green-500"
                        : "border-gray-300 focus:border-blue-500"
                    }`}
                />
                {postalStatus === "checking" && <p className="text-xs text-gray-500">Checking availability…</p>}
                {postalStatus === "success" && <p className="text-xs text-green-600">✓ {postalMessage}</p>}
                {postalStatus === "error" && <p className="text-xs text-red-600">✕ {postalMessage}</p>}
              </div>

              {/* Delivery fee badge */}
              {postalStatus === "success" && deliveryFee !== null && (
                <div className="bg-gray-50 border border-gray-200 p-3.5 rounded-xl text-sm">
                  Delivery Fee:{" "}
                  <span className="font-semibold">
                    {deliveryFee === 0
                      ? "🎉 Free"
                      : `S$${Number(deliveryFee).toFixed(2)}`}
                  </span>
                </div>
              )}

             {/* 👇 Show message BEFORE date */}
{postalStatus !== "success" && (
  <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-500">
    📍 Enter a valid postal code to select delivery date & time
  </div>
)}

<TileDatePicker
  label="Delivery Date"
  value={deliveryDate}
  onChange={(v) => {
    setDeliveryDate(v);
    setDeliveryDateError("");
    setDeliveryAccessError(false);
  }}
  error={deliveryDateError}
  disabled={postalStatus !== "success"}
  showAccessError={deliveryAccessError}
  setShowAccessError={setDeliveryAccessError}
  minISO={minISO}
  minLabel={minLabel}
  hasPaused={hasPaused}
  pausedWord={pausedWord}
/>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">Delivery Time</label>
                <select
                  value={deliveryTime}
                  disabled={postalStatus !== "success"}
                  onChange={(e) => { setDeliveryTime(e.target.value); setDeliveryTimeError(""); }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-base disabled:bg-gray-100 disabled:cursor-not-allowed focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Select time slot</option>
                  {deliveryTimeSlots.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                {deliveryTimeError && <p className="text-xs text-red-600">{deliveryTimeError}</p>}
              </div>

              {postalStatus !== "success" && (
                <p className="text-xs text-gray-400 text-center">Enter a valid postal code to select date & time</p>
              )}
            </div>
          )}

          {/* ── Step: delivery_branch ── */}
          {step === "delivery_branch" && (
            <div className="space-y-3">
              <p className="text-sm text-gray-500 mb-1">Which branch should handle your delivery?</p>
              <BranchSelector />
            </div>
          )}
        </div>

        {/* FOOTER */}
        {step !== "select" && (
          <div className="border-t px-4 py-4 shrink-0">
            <button
              onClick={saveAndClose}
              className="w-full bg-blue-800 text-yellow-300 py-3.5 rounded-xl font-semibold text-[17px] active:scale-[0.98] transition"
            >
              Continue
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default FulfillmentModal;