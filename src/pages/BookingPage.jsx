import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import api from "../utils/apiClient";
import BookingFeedback from "../components/BookingFeedback";
import { FaRocket, FaCalendarAlt, FaClock, FaMapMarkerAlt, FaTag, FaReceipt, FaStar, FaMoneyBillWave } from "react-icons/fa";
import { ServiceIcon } from "../components/OfficialIcon";
import { getWalletBalance, setWalletBalance, syncWalletFromServer } from "../utils/wallet";
import {
  getLocalYMD,
  parsePrice,
  safeJsonParse,
  isOfferOrPlanActiveLocal,
  ACTIVE_BOOKING_STATUSES,
  getAuthHeaders,
} from "../utils/common";

function BookingPage() {
  const todayStr = () => getLocalYMD();
  const [date, setDate] = useState(todayStr());
  const [selectedSlot, setSelectedSlot] = useState("");
  const [isEmergency, setIsEmergency] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [paymentMethod, setPaymentMethod] = useState("Wallet");
  const [walletBal, setWalletBal] = useState(getWalletBalance());
  const [dispatchAddress, setDispatchAddress] = useState("");
  const customPrice = null;
  const navigate = useNavigate();

  // 🏷️ Dynamic Promo & Offer Code State
  const [availableOffers, setAvailableOffers] = useState([]);
  const [couponInput, setCouponInput] = useState("");
  const [appliedOffer, setAppliedOffer] = useState(null);
  const [couponStatus, setCouponStatus] = useState(null);

  const [showSuccessOverlay, setShowSuccessOverlay] = useState(false);
  const [showFailureOverlay, setShowFailureOverlay] = useState(false);
  const [failureMessage, setFailureMessage] = useState("");
  const [bookingDetails, setBookingDetails] = useState(null);

  const [userPlans] = useState(() => {
    try {
      const stored = localStorage.getItem("userSubscriptions");
      if (stored) return JSON.parse(stored);
    } catch {}
    return [];
  });

  const [busyBookings, setBusyBookings] = useState([]);

  useEffect(() => {
    // 🔐 SECURITY GATE: Redirect unauthorized sessions
    const userId = sessionStorage.getItem("userId");
    const userRole = sessionStorage.getItem("userRole");
    const currentUsr = sessionStorage.getItem("userName") || "Verified Client";

    if (!userId || userRole !== "user") {
       if (userRole === "admin") {
         navigate("/admin-dashboard");
       } else if (userRole === "worker") {
         navigate("/worker-dashboard");
       } else {
         navigate("/login");
       }
       return;
    }

    // 🏦 Dynamic Baseline Initialization: authoritative server wallet balance
    const initWallet = async () => {
      try {
        const bal = await syncWalletFromServer();
        if (typeof bal === "number" && Number.isFinite(bal)) {
          setWalletBal(bal);
        }
      } catch {
        setWalletBal(getWalletBalance());
      }
    };
    initWallet();

    // 🗺️ Address Hydration: Prioritize precise GPS/ReverseGeocoded location!
    const storedLoc = localStorage.getItem("userLocation");
    const storedCity = localStorage.getItem("userCity");
    if (storedLoc) {
       setDispatchAddress(storedLoc);
    } else if (storedCity) {
       setDispatchAddress(`Downtown Area, ${storedCity}`);
    } else {
       setDispatchAddress("Standard Client Address, Kakinada");
    }
  }, [navigate]);

  const selectedWorker = safeJsonParse(localStorage.getItem("selected_worker"), null) || {
    name: "Service Professional",
    service: "General Service",
    rating: 4.5,
    distance: "0 KM",
    city: "Kakinada",
    price: 350
  };

  // 🛡️ Authoritative Live Collision Check: sanitized availability endpoint (refreshes when date changes)
  const workerScheduleId = selectedWorker._id || selectedWorker.mongoId || "";
  useEffect(() => {
    if (!workerScheduleId) return;
    let cancelled = false;
    const loadSchedule = async () => {
      try {
        const r = await fetch(`/api/bookings/availability?worker_id=${encodeURIComponent(workerScheduleId)}&date=${encodeURIComponent(date)}`);
        if (!r.ok) return;
        const data = await r.json();
        if (!cancelled && Array.isArray(data)) setBusyBookings(data);
      } catch (e) {
        console.error("Collision engine load fail.");
      }
    };
    loadSchedule();
    return () => { cancelled = true; };
  }, [workerScheduleId, date]);

  // Parse distance safely (avoids NaN KM on legacy null/string distances)
  let distanceVal = 0;
  if (selectedWorker.distanceKm !== undefined && selectedWorker.distanceKm !== null) {
    const parsedD = Number.parseFloat(selectedWorker.distanceKm);
    if (Number.isFinite(parsedD) && parsedD >= 0) distanceVal = parsedD;
  } else if (selectedWorker.distance) {
    const parsedD = Number.parseFloat(selectedWorker.distance);
    if (Number.isFinite(parsedD) && parsedD >= 0) distanceVal = parsedD;
  }

  let distanceFee = 0;
  let distanceTier = "Standard (<= 5 KM)";
  
  if (distanceVal > 33) {
    distanceFee = 350;
    distanceTier = "Extended Outstation (> 33 KM)";
  } else if (distanceVal > 25) {
    distanceFee = 220;
    distanceTier = "Long Distance (25 - 33 KM)";
  } else if (distanceVal > 13) {
    distanceFee = 120;
    distanceTier = "Mid-Range (13 - 25 KM)";
  } else if (distanceVal > 5) {
    distanceFee = 50;
    distanceTier = "Standard Travel (5 - 13 KM)";
  }

  // 🏷️ Fetch available promotional offers from cloud API
  useEffect(() => {
    const fetchOffers = async () => {
      try {
        const res = await fetch("/api/offers");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) setAvailableOffers(data);
        }
      } catch (e) { console.error("Offers fetch error", e); }
    };
    fetchOffers();
  }, []);

  const workerServiceStr = String(selectedWorker.service || "");
  const fallbackBase = workerServiceStr.includes("Carpentry") ? 399 : workerServiceStr.includes("Plumbing") ? 299 : workerServiceStr.includes("Doctors") ? 599 : 349;
  const basePrice = parsePrice(selectedWorker.price, fallbackBase) || fallbackBase;
  const rawSubTotal = customPrice !== null ? customPrice : (basePrice + distanceFee + (isEmergency ? 150 : 0));

  // Mirror server logic: only count genuinely Active, non-expired subscriptions
  const hasActiveSub = Array.isArray(userPlans) && userPlans.some((sub) => {
    if (!sub || typeof sub !== "object") return false;
    if (String(sub.status || "").toLowerCase() !== "active") return false;
    if (!sub.expiryDate) return true;
    const exp = new Date(sub.expiryDate);
    return !Number.isNaN(exp.getTime()) && exp.getTime() > Date.now();
  });
  const planDiscount = hasActiveSub ? basePrice : 0;
  const payableAfterPlan = Math.max(0, rawSubTotal - planDiscount);

  let discountVal = 0;
  if (appliedOffer) {
    const rawDisc = String(appliedOffer.discount || "");
    const pctMatch = rawDisc.match(/(\d+(?:\.\d+)?)\s*%/);
    if (pctMatch) {
      const pct = Number(pctMatch[1]) || 0;
      discountVal = Math.round((payableAfterPlan * pct) / 100);
      if (appliedOffer.maxDiscount && Number(appliedOffer.maxDiscount) > 0) {
        discountVal = Math.min(discountVal, Number(appliedOffer.maxDiscount));
      }
    } else {
      const rsMatch = rawDisc.match(/(?:₹|rs\.?|inr)\s*(\d+(?:,\d{3})*(?:\.\d+)?)/i) || rawDisc.match(/(\d+(?:,\d{3})*(?:\.\d+)?)/);
      discountVal = Math.round(parsePrice(rsMatch ? rsMatch[1] : 0, 0));
    }
    discountVal = Math.min(discountVal, payableAfterPlan);
  }

  const calculatedPrice = Math.max(0, payableAfterPlan - discountVal);

  const handleApplyCoupon = async (codeToApply) => {
    const code = (codeToApply || couponInput).trim().toUpperCase();
    if (!code) {
      setCouponStatus({ type: "error", message: "Please enter or select a promo code!" });
      return;
    }

    setCouponStatus(null);

    // Authoritative server-side coupon validation (checks IST start/end/expiry, minPrice, city, service, limitPerUser)
    try {
      const res = await fetch("/api/offers/validate", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          code,
          subtotal: payableAfterPlan,
          service: selectedWorker.service || "",
          city: localStorage.getItem("userCity") || selectedWorker.city || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.valid) {
        setAppliedOffer(null);
        setCouponStatus({ type: "error", message: data.error || `Promo code "${code}" is invalid or expired.` });
        return;
      }
      setAppliedOffer(data.offer || { code: data.code, discount: data.discount });
      setCouponInput(data.code || code);
      setCouponStatus({
        type: "success",
        message: `Offer "${data.code}" applied! You save ₹${data.discountAmount}.`,
      });
    } catch {
      // Fallback preview check strictly against live active DB offers (never obsolete hardcoded codes!)
      const offerObj = availableOffers.find(
        (o) => o && o.code && o.code.toUpperCase().trim() === code && isOfferOrPlanActiveLocal(o)
      );
      if (!offerObj) {
        setCouponStatus({ type: "error", message: `Promo code "${code}" is invalid or expired.` });
        return;
      }
      const minP = parsePrice(offerObj.minPrice, 0);
      if (minP > 0 && payableAfterPlan < minP) {
        setCouponStatus({ type: "error", message: `Minimum order value of ₹${minP} required.` });
        return;
      }
      setAppliedOffer(offerObj);
      setCouponInput(offerObj.code);
      setCouponStatus({ type: "success", message: `Offer "${offerObj.code}" applied (${offerObj.discount}).` });
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedOffer(null);
    setCouponInput("");
    setCouponStatus(null);
  };



  const timeSlots = [
    { label: "9 AM", hour: 9 },
    { label: "11 AM", hour: 11 },
    { label: "1 PM", hour: 13 },
    { label: "3 PM", hour: 15 },
    { label: "5 PM", hour: 17 }
  ];

  const isToday = (d) => d === todayStr();
  const isSlotPast = (h) => date < todayStr() || (isToday(date) && h <= new Date().getHours());
  const isSlotAlreadyBooked = (hLabel) =>
    busyBookings.some((b) => b.date === date && b.time === hLabel && ACTIVE_BOOKING_STATUSES.includes(b.status));

  const isBusyForInstant = () => {
    const today = todayStr();
    const currentHour = new Date().getHours();
    const activeToday = busyBookings.filter((b) => b.date === today && ACTIVE_BOOKING_STATUSES.includes(b.status));
    if (activeToday.some((b) => b.time && /instant|emergency/i.test(b.time))) return true;
    return activeToday.some((b) => {
      const sMatch = timeSlots.find((ts) => ts.label === b.time);
      if (!sMatch) return false;
      return sMatch.hour >= currentHour && sMatch.hour <= currentHour + 2;
    });
  };

  const handleQuickWalletTopup = () => {
    alert("Direct wallet top-ups require verified payment gateway confirmation. Please contact Admin Support to add wallet balance securely.");
  };

  const handlePayNow = async () => {
    if (submitLockRef.current || isSubmitting) return;
    if (!selectedSlot) {
      setFailureMessage("Please select a time slot before booking.");
      setShowFailureOverlay(true);
      return;
    }

    const isInstantChoice = /instant|emergency/i.test(selectedSlot);
    if (isInstantChoice) {
      if (isBusyForInstant()) {
        setFailureMessage("This professional is currently busy for Instant dispatch. Please select a later scheduled slot.");
        setShowFailureOverlay(true);
        return;
      }
    } else {
      if (date < todayStr()) {
        setFailureMessage("Cannot book a date in the past. Please choose today or an upcoming date.");
        setShowFailureOverlay(true);
        return;
      }
      const chosenSlotObj = timeSlots.find((ts) => ts.label === selectedSlot);
      if (chosenSlotObj && isSlotPast(chosenSlotObj.hour)) {
        setFailureMessage("This time slot has already passed. Please select an upcoming time slot.");
        setShowFailureOverlay(true);
        return;
      }
      if (isSlotAlreadyBooked(selectedSlot)) {
        setFailureMessage("This slot is already booked. Please choose another time slot.");
        setShowFailureOverlay(true);
        return;
      }
    }

    const customerId = sessionStorage.getItem("userId");
    if (!customerId) {
      setFailureMessage("Authentication session has expired. Please login again.");
      setShowFailureOverlay(true);
      return;
    }

    const workerDbId = selectedWorker._id || selectedWorker.mongoId;
    if (!workerDbId) {
      setFailureMessage("Worker identity data missing. Please go back and re-select your service expert.");
      setShowFailureOverlay(true);
      return;
    }

    if (paymentMethod !== "Wallet") {
      setFailureMessage("Direct online UPI/Card verification is not enabled yet. Please pay securely with your Workzy Wallet balance.");
      setShowFailureOverlay(true);
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    const idempotencyKey = `bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    try {
      // Server computes authoritative price, applies active DB subscription & coupon, checks slot, and debits wallet atomically!
      const { data: resp, error: bookErr } = await api.post(
        "/bookings",
        {
          worker_id: workerDbId,
          date,
          time: selectedSlot,
          isEmergency: isEmergency || isInstantChoice,
          address: dispatchAddress || "Standard Client Address, Kakinada",
          couponCode: appliedOffer ? appliedOffer.code : "",
          paymentMethod: "Wallet",
          userLat: Number.isFinite(Number(selectedWorker.userLat)) ? Number(selectedWorker.userLat) : undefined,
          userLng: Number.isFinite(Number(selectedWorker.userLng)) ? Number(selectedWorker.userLng) : undefined,
        },
        { headers: { "Idempotency-Key": idempotencyKey } }
      );

      if (bookErr) throw new Error(bookErr);

      if (typeof resp?.walletBalance === "number" && Number.isFinite(resp.walletBalance)) {
        setWalletBalance(resp.walletBalance);
        setWalletBal(resp.walletBalance);
      } else {
        const fresh = await syncWalletFromServer();
        setWalletBal(fresh);
      }

      setBookingDetails({
        service: resp?.booking?.service || selectedWorker.service,
        date: resp?.booking?.date || date,
        time: resp?.booking?.time || selectedSlot,
        price: resp?.booking?.price ?? calculatedPrice,
      });
      setShowSuccessOverlay(true);
    } catch (err) {
      setFailureMessage(err.message || "Booking failed. Please try again.");
      setShowFailureOverlay(true);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };



  return (
    <div className="booking-page-container" style={{ 
      minHeight: "100vh", 
      background: "var(--bg-main)", 
      padding: "28px clamp(16px, 2.5vw, 36px) 60px clamp(16px, 2.5vw, 36px)", 
      fontFamily: "'Inter', sans-serif" 
    }}>
      <div style={{ width: "100%", maxWidth: "740px", margin: "0 auto" }}>

        {/* Step Progress Bar */}
        <div className="step-bar" style={{ marginBottom: 28 }}>
          <div className="step-item">
            <div className="step-circle done">✓</div>
            <span className="step-label done">Worker Selected</span>
          </div>
          <div className="step-connector done" />
          <div className="step-item">
            <div className="step-circle active">2</div>
            <span className="step-label active">Confirm Details</span>
          </div>
          <div className="step-connector" />
          <div className="step-item">
            <div className="step-circle">3</div>
            <span className="step-label">Pay & Book</span>
          </div>
        </div>

        {/* Booking Confirmation Banner */}
        <div className="booking-confirm-banner">
          <div className="worker-avatar">
            <ServiceIcon name={selectedWorker.service} size={26} />
          </div>
          <div style={{ flex: 1 }}>
            <h3>Booking {selectedWorker.service} with {selectedWorker.name}</h3>
            <p style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}><span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><FaMapMarkerAlt size={11} /> {selectedWorker.city}</span> • <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><FaStar size={11} style={{ color: "var(--accent)" }} /> {selectedWorker.rating} rated</span> • <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><FaMoneyBillWave size={11} /> Base: ₹{Number(selectedWorker.price || basePrice || 0).toLocaleString("en-IN")}</span></p>
          </div>
          <button onClick={() => navigate(-1)} style={{ padding: "8px 16px", borderRadius: 10, backgroundColor: "var(--bg-card-hover)", border: "1.5px solid var(--border-color)", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
            ← Change
          </button>
        </div>

        {/* SINGLE STRAIGHT VERTICAL FLOW */}
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>

          {/* SECTION 1: 🚀 RUSH & EMERGENCY ARRIVAL CARD */}
          <div 
            onClick={() => {
              if (isBusyForInstant() && !isEmergency) {
                 alert(`Worker Busy Now!\n\n${selectedWorker.name} is currently handling a priority task or scheduled booking. Instant arrival is blocked until they clear their backlog!`);
                 return;
              }
              const nextEmergencyState = !isEmergency;
              setIsEmergency(nextEmergencyState);
              if (nextEmergencyState) {
                setDate(todayStr());
                setSelectedSlot("Instant (10-20 mins)");
              } else {
                setSelectedSlot(null);
              }
            }}
            style={{
              background: isEmergency ? "linear-gradient(135deg, var(--danger) 0%, #991b1b 100%)" : (isBusyForInstant() ? "var(--primary-light)" : "var(--bg-card)"),
              border: isEmergency ? "none" : "1.5px solid var(--border-color)",
              borderRadius: 20,
              padding: "20px 24px",
              boxShadow: isEmergency ? "0 12px 24px rgba(239, 68, 68, 0.3)" : "var(--card-shadow)",
              cursor: isBusyForInstant() && !isEmergency ? "not-allowed" : "pointer",
              transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
              transform: isEmergency ? "scale(1.01)" : "scale(1)",
              opacity: isBusyForInstant() && !isEmergency ? 0.7 : 1
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ flex: 1, paddingRight: "15px" }}>
                <h3 style={{ 
                  margin: 0, 
                  color: isEmergency ? "white" : "#dc2626", 
                  fontSize: "17px", 
                  fontWeight: 800, 
                  display: "flex", 
                  alignItems: "center", 
                  gap: "8px" 
                }}>
                  <FaRocket size={15} style={{ color: "var(--danger)" }} /> Rush & Emergency Arrival
                </h3>
                <p style={{ 
                  margin: "4px 0 0 0", 
                  fontSize: "13.5px", 
                  color: isEmergency ? "rgba(255,255,255,0.9)" : "var(--text-secondary)", 
                  lineHeight: "1.5" 
                }}>
                  {isBusyForInstant() && !isEmergency 
                     ? <strong style={{ color: "var(--danger)" }}>Worker is Currently Busy / In Another Job</strong>
                     : <span>Bypass standard queues! Get arrival within <strong>10-20 Minutes</strong> (+₹150)</span>
                  }
                </p>
              </div>
              <div style={{
                width: 24, height: 24, borderRadius: "50%", 
                border: "2px solid " + (isEmergency ? "white" : "var(--border-color)"),
                display: "flex", justifyContent: "center", alignItems: "center",
                background: isEmergency ? "white" : "transparent"
              }}>
                {isEmergency && <div style={{ width: 12, height: 12, borderRadius: "50%", backgroundColor: "var(--danger)" }} />}
              </div>
            </div>
          </div>

          {/* SECTION 2: 🗓️ DATE & TIME SELECTION */}
          <div style={{ 
            backgroundColor: "var(--bg-card)", 
            borderRadius: 20, 
            padding: 26, 
            boxShadow: "var(--card-shadow)", 
            opacity: isEmergency ? 0.4 : 1, 
            pointerEvents: isEmergency ? "none" : "auto", 
            transition: "all 0.3s ease",
            border: "1.5px solid var(--border-color)"
          }}>
            <h3 style={{ margin: "0 0 18px", color: "var(--text-main)", fontSize: 17, fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
              <FaCalendarAlt size={14} style={{ color: "var(--primary)", marginRight: 6, verticalAlign: "-2px" }} /> 1. Choose Service Date & Time Window
            </h3>

            {/* ponytail: browser has one — replaced react-calendar with native input */}
            <input
              type="date"
              value={date}
              min={todayStr()}
              max={(() => { const d = new Date(); d.setDate(d.getDate() + 9); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })()}
              onChange={(e) => { setDate(e.target.value); setSelectedSlot(null); setIsEmergency(false); }}
              style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1.5px solid var(--border-color)", backgroundColor: "var(--bg-card-hover)", color: "var(--text-main)", fontSize: 15, fontWeight: 600, cursor: "pointer", outline: "none", boxSizing: "border-box" }}
            />

            <div style={{ marginTop: 22 }}>
              <label style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: 12 }}>
                <FaClock size={13} style={{ color: "var(--primary)", marginRight: 6, verticalAlign: "-2px" }} /> Select Available Window for {date}:
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 12 }}>
                {timeSlots.map(slot => {
                  const isBusy = isSlotAlreadyBooked(slot.label);
                  const disabled = isSlotPast(slot.hour) || isBusy;
                  const selected = selectedSlot === slot.label;
                  return (
                    <button 
                      key={slot.label} 
                      disabled={disabled} 
                      onClick={() => { setSelectedSlot(slot.label); setIsEmergency(false); }}
                      style={{ 
                        padding: "14px 0", 
                        textAlign: "center",
                        borderRadius: 12, 
                        border: selected ? "2px solid #0284c7" : "1px solid var(--border-color)",
                        backgroundColor: isBusy ? "var(--danger-light)" : (disabled ? "var(--primary-light)" : (selected ? "rgba(2, 132, 199, 0.12)" : "var(--bg-card-hover)")),
                        color: isBusy ? "var(--danger)" : (disabled ? "var(--text-muted)" : (selected ? "#0284c7" : "var(--text-main)")),
                        cursor: disabled ? "not-allowed" : "pointer", 
                        fontWeight: 800,
                        fontSize: 14.5,
                        transition: "all 0.2s ease",
                        transform: selected ? "translateY(-2px)" : "none",
                        boxShadow: selected ? "0 4px 12px rgba(2, 132, 199, 0.25)" : "none"
                      }}>
                      {isBusy ? "Occupied" : slot.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* SECTION 3: 📍 DISPATCH ADDRESS & PAYMENT GATEWAY */}
          <div style={{ 
            background: "var(--bg-card)", 
            borderRadius: 20, 
            padding: 26, 
            boxShadow: "var(--card-shadow)",
            border: "1.5px solid var(--border-color)"
          }}>
            <h3 style={{ margin: "0 0 18px", color: "var(--text-main)", fontSize: 17, fontWeight: 800, borderBottom: "1.5px solid var(--border-color)", paddingBottom: 12 }}>
              <FaMapMarkerAlt size={14} style={{ color: "var(--primary)", marginRight: 6, verticalAlign: "-2px" }} /> 2. Dispatch Address & Payment Gateway
            </h3>
            
            {/* 📍 DYNAMIC ADDRESS SELECTOR FOR PRECISE ARRIVAL */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-main)", display: "block", marginBottom: 8 }}>📍 Service Dispatch Address</label>
              <textarea 
                value={dispatchAddress} 
                onChange={e => setDispatchAddress(e.target.value)}
                placeholder="Enter detailed house number, street, and landmarks..."
                rows={3}
                style={{ 
                  width: "100%", 
                  padding: "12px 14px", 
                  borderRadius: 12, 
                  border: "1.5px solid var(--border-color)", 
                  backgroundColor: "var(--bg-card-hover)",
                  fontSize: 13.5,
                  fontWeight: 500,
                  color: "var(--text-main)",
                  fontFamily: "inherit",
                  resize: "vertical",
                  boxSizing: "border-box"
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-main)", display: "block", marginBottom: 8 }}>Select Payment Gateway</label>
              <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}
                style={{ 
                  width: "100%", 
                  padding: "12px 14px", 
                  borderRadius: 12, 
                  border: "1.5px solid var(--border-color)", 
                  backgroundColor: "var(--bg-card-hover)",
                  fontSize: 14.5,
                  fontWeight: 600,
                  color: "var(--text-main)",
                  cursor: "pointer"
                }}>
                <option value="Card">Credit / Debit Card</option>
                <option value="Wallet">Secure Wallet</option>
                <option value="UPI">Google Pay / UPI</option>
                <option value="Net Banking">Net Banking</option>
              </select>
              {paymentMethod === "Wallet" && (
                <div style={{ marginTop: 8, fontSize: 13.5, fontWeight: 600, color: walletBal >= calculatedPrice ? "#22c55e" : "#f87171" }}>
                  Wallet Balance: ₹{walletBal}
                </div>
              )}
            </div>

            {paymentMethod === "Wallet" && walletBal < calculatedPrice && (
              <div style={{
                backgroundColor: "var(--danger-light)",
                border: "1.5px dashed #f87171",
                borderRadius: 14,
                padding: "16px",
                marginTop: 16,
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                alignItems: "center",
                textAlign: "center"
              }}>
                <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-danger)" }}>
                  Insufficient Wallet Balance! (Shortage: ₹{calculatedPrice - walletBal})
                </span>
                <button
                  onClick={handleQuickWalletTopup}
                  style={{
                    backgroundColor: "var(--success)",
                    color: "white",
                    border: "none",
                    borderRadius: "10px",
                    padding: "8px 16px",
                    fontWeight: 800,
                    fontSize: "13px",
                    cursor: "pointer",
                    boxShadow: "0 4px 10px rgba(16, 185, 129, 0.2)",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  Add Money / Top Up Wallet
                </button>
              </div>
            )}
          </div>

          {/* SECTION 4: 🏷️ PROMO / OFFER CODE CARD */}
          <div style={{ 
            background: "var(--bg-card)", 
            borderRadius: 20, 
            padding: 26, 
            boxShadow: "var(--card-shadow)",
            border: "1.5px solid var(--border-color)"
          }}>
            <h3 style={{ margin: "0 0 16px", color: "var(--text-main)", fontSize: 17, fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
              <FaTag size={14} style={{ color: "var(--primary)", marginRight: 6, verticalAlign: "-2px" }} /> 3. Apply Promo / Offer Code
            </h3>

            {appliedOffer ? (
              <div style={{
                backgroundColor: "rgba(16, 185, 129, 0.1)",
                border: "1.5px solid var(--success)",
                borderRadius: 12,
                padding: "14px 18px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}>
                <div>
                  <span style={{ fontSize: 14.5, fontWeight: 800, color: "var(--text-success)", display: "block" }}>
                    Code "{appliedOffer.code}" Active ({appliedOffer.discount})
                  </span>
                  <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                    {appliedOffer.desc || "Discount applied to subtotal"}
                  </span>
                </div>
                <button
                  onClick={handleRemoveCoupon}
                  style={{
                    backgroundColor: "transparent",
                    color: "var(--danger)",
                    border: "1px solid var(--danger)",
                    borderRadius: 8,
                    padding: "4px 12px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer"
                  }}
                >
                  Remove
                </button>
              </div>
            ) : (
              <div>
                <div style={{ display: "flex", gap: 10 }}>
                  <input
                    type="text"
                    value={couponInput}
                    onChange={e => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="ENTER OFFER CODE (e.g. WORKZY20)..."
                    style={{
                      flex: 1,
                      padding: "12px 14px",
                      borderRadius: 12,
                      border: "1.5px solid var(--border-color)",
                      backgroundColor: "var(--bg-card-hover)",
                      fontSize: 14,
                      fontWeight: 700,
                      letterSpacing: "0.5px",
                      color: "var(--text-main)",
                      textTransform: "uppercase"
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyCoupon(couponInput)}
                    style={{
                      background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                      color: "white",
                      border: "none",
                      borderRadius: 12,
                      padding: "0 24px",
                      fontSize: 14,
                      fontWeight: 800,
                      cursor: "pointer",
                      boxShadow: "0 4px 10px rgba(2, 132, 199, 0.25)"
                    }}
                  >
                    Apply
                  </button>
                </div>

                {/* Available Quick Coupon Badges / Chips */}
                {availableOffers.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 700, width: "100%", marginBottom: 2 }}>
                      Available Offers for you:
                    </span>
                    {availableOffers.map((off, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCouponInput(off.code);
                          handleApplyCoupon(off.code);
                        }}
                        style={{
                          backgroundColor: "rgba(2, 132, 199, 0.1)",
                          color: "var(--text-info)",
                          border: "1px dashed rgba(2, 132, 199, 0.4)",
                          borderRadius: 20,
                          padding: "5px 12px",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                          transition: "all 0.2s"
                        }}
                        title={off.desc}
                      >
                        {off.code} ({off.discount})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {couponStatus && (
              <div style={{
                marginTop: 10,
                fontSize: 13,
                fontWeight: 700,
                color: couponStatus.type === "success" ? "#16a34a" : "#dc2626"
              }}>
                {couponStatus.message}
              </div>
            )}
          </div>

          {/* 👑 PREMIUM UPSELL BANNER */}
          {userPlans.length === 0 && (
            <div 
              style={{
                background: "linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(16, 185, 129, 0.03) 100%)",
                border: "1.5px solid rgba(16, 185, 129, 0.4)",
                borderRadius: 20,
                padding: "20px 26px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "20px",
                flexWrap: "wrap",
                boxShadow: "0 4px 14px rgba(16, 185, 129, 0.1)"
              }}
            >
              <div>
                <h3 style={{ margin: "0 0 6px 0", color: "var(--text-success)", fontSize: 17, fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
                  Want this worker's visit for FREE?
                </h3>
                <p style={{ margin: 0, fontSize: "14px", color: "var(--text-secondary)", fontWeight: 500, lineHeight: 1.4 }}>
                  Subscribe to a premium service plan today and unlock free service visits with 0% platform fees!
                </p>
              </div>
              <button 
                onClick={() => navigate("/plans-offers")}
                style={{
                  background: "var(--success)",
                  color: "white",
                  border: "none",
                  borderRadius: 12,
                  padding: "10px 18px",
                  fontSize: 14,
                  fontWeight: 800,
                  cursor: "pointer",
                  boxShadow: "0 4px 10px rgba(16, 185, 129, 0.2)",
                  whiteSpace: "nowrap"
                }}
              >
                View Plans →
              </button>
            </div>
          )}

          {/* SECTION 5: 📊 FINAL ORDER SUMMARY & BOOK BUTTON */}
          <div style={{ 
            background: "var(--bg-card)", 
            borderRadius: 20, 
            padding: 28, 
            boxShadow: "var(--card-shadow)",
            border: "1.5px solid var(--border-color)"
          }}>
            <h3 style={{ margin: "0 0 18px", color: "var(--text-main)", fontSize: 18, fontWeight: 800, borderBottom: "1.5px solid var(--border-color)", paddingBottom: 12 }}>
              <FaReceipt size={14} style={{ color: "var(--primary)", marginRight: 6, verticalAlign: "-2px" }} /> Order Summary & Final Payment
            </h3>

            <div style={{ 
              background: "var(--bg-card-hover)", 
              borderRadius: 14, 
              padding: 20, 
              marginBottom: 24, 
              border: "1.5px solid var(--border-color)"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "var(--text-secondary)", fontSize: 14 }}>
                <span>Base Service Rate</span>
                <span style={{ fontWeight: 700, color: "var(--text-main)" }}>₹{basePrice}</span>
              </div>
              
              {distanceFee > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "var(--text-secondary)", fontSize: 14 }}>
                  <span>Distance Travel Fee ({distanceVal} KM)</span>
                  <span style={{ fontWeight: 700, color: "#ea580c" }}>+ ₹{distanceFee} ({distanceTier})</span>
                </div>
              )}

              {isEmergency && (
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "var(--text-secondary)", fontSize: 14 }}>
                  <span>Emergency Priority Rush Fee</span>
                  <span style={{ fontWeight: 700, color: "var(--danger)" }}>+ ₹150</span>
                </div>
              )}

              {appliedOffer && discountVal > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "var(--text-success)", fontSize: 14, fontWeight: 700 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><FaTag size={11} /> Coupon Discount ({appliedOffer.code})</span>
                  <span>- ₹{discountVal}</span>
                </div>
              )}

              {userPlans.length > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, color: "var(--text-info)", fontSize: 14, fontWeight: 700 }}>
                  <span>👑 Premium Plan Benefit (Free Base Visit)</span>
                  <span>- ₹{planDiscount}</span>
                </div>
              )}

              <div style={{ height: "1px", backgroundColor: "var(--border-color)", margin: "14px 0" }}></div>

              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, color: "var(--text-main)", fontSize: 16, fontWeight: 800 }}>
                <span>Total Payable Amount</span>
                <div>
                  {appliedOffer && discountVal > 0 && (
                    <span style={{ textDecoration: "line-through", color: "var(--text-secondary)", fontSize: 14, marginRight: 8 }}>
                      ₹{Math.round(Number(rawSubTotal) || 0).toLocaleString("en-IN")}
                    </span>
                  )}
                  <strong style={{ color: "var(--text-success)", fontSize: 24 }}>₹{Math.round(Number(calculatedPrice) || 0).toLocaleString("en-IN")}</strong>
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-secondary)", fontSize: 13.5 }}>
                <span>Scheduled Delivery Window</span>
                <span style={{ fontWeight: 700, color: "var(--text-main)" }}>{date && !Number.isNaN(new Date(`${date}T00:00:00`).getTime()) ? new Date(`${date}T00:00:00`).toDateString() : "—"} — {selectedSlot || "Select slot"}</span>
              </div>
            </div>
            
            <button 
              onClick={handlePayNow}
              disabled={!selectedSlot || isSubmitting}
              style={{ 
                width: "100%",
                padding: "18px",
                background: (!selectedSlot || isSubmitting) ? "#94a3b8" : "linear-gradient(135deg, var(--success) 0%, #059669 100%)",
                color: "white",
                border: "none",
                borderRadius: 16,
                fontSize: 18,
                fontWeight: 900,
                cursor: (!selectedSlot || isSubmitting) ? "not-allowed" : "pointer",
                boxShadow: (!selectedSlot || isSubmitting) ? "none" : "0 8px 20px rgba(16, 185, 129, 0.35)",
                transition: "all 0.2s ease",
                opacity: (!selectedSlot || isSubmitting) ? 0.7 : 1
              }}
              onMouseEnter={(e) => { if (selectedSlot && !isSubmitting) e.currentTarget.style.transform = "translateY(-1px)"; }}
              onMouseLeave={(e) => e.currentTarget.style.transform = "none"}
            >
              {isSubmitting ? "Processing Booking..." : !selectedSlot ? "⏰ Select a Time Slot First" : "Complete Payment & Book ✅"}
            </button>
          </div>

        </div>

      </div>

      {showSuccessOverlay && (
        <BookingFeedback
          type="success"
          bookingDetails={bookingDetails}
          onClose={() => navigate("/user-dashboard")}
        />
      )}

      {showFailureOverlay && (
        <BookingFeedback
          type="failure"
          errorMessage={failureMessage}
          onRetry={() => { setShowFailureOverlay(false); handlePayNow(); }}
          onBack={() => setShowFailureOverlay(false)}
        />
      )}
    </div>
  );
}

export default BookingPage;

