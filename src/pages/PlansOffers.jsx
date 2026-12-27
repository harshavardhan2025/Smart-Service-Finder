import { useState, useEffect } from "react";

import { useNavigate } from "react-router-dom";

import Navbar from "../components/Navbar";

import { FaLock, FaStar, FaUser, FaCheckCircle, FaCreditCard, FaCalendarAlt, FaFileContract, FaShieldAlt, FaBoxOpen, FaMoneyBillWave, FaTools, FaMapMarkerAlt, FaTimes, FaCopy, FaClock } from "react-icons/fa";

import { deductFromWallet } from "../utils/wallet";



const BASE_URL = "";







function PlansOffers() {

  const navigate = useNavigate();

  const CACHE_VERSION = "v4";

  const [copiedCode, setCopiedCode] = useState(null);
  const [activeFilter, setActiveFilter] = useState("all");

  // 🚀 Initialize from cache for instant display

  const [plans, setPlans] = useState(() => {

    try {

      if (localStorage.getItem("cache_version") !== CACHE_VERSION) return [];

      return JSON.parse(localStorage.getItem("cached_plans") || "[]");

    } catch { return []; }

  });

  const [offers, setOffers] = useState(() => {

    try {

      if (localStorage.getItem("cache_version") !== CACHE_VERSION) return [];

      return JSON.parse(localStorage.getItem("cached_offers") || "[]");

    } catch { return []; }

  });

  const [workers, setWorkers] = useState([]);

  const [userPlans, setUserPlans] = useState(() => {

    try {

      const stored = localStorage.getItem("userSubscriptions");

      if (stored) return JSON.parse(stored);

    } catch {}

    return [];

  });

  const [loading, setLoading] = useState(true);



  // Payment gateway states

  const [payingPlan, setPayingPlan] = useState(null); 

  const [paymentMethod, setPaymentMethod] = useState("UPI");

  const [upiId, setUpiId] = useState("");

  const [cardNumber, setCardNumber] = useState("");

  const [cardExpiry, setCardExpiry] = useState("");

  const [cardCvv, setCardCvv] = useState("");

  const [netBank, setNetBank] = useState("SBI");

  const [appliedCoupon, setAppliedCoupon] = useState("");

  const [couponError, setCouponError] = useState("");

  const [couponSuccess, setCouponSuccess] = useState("");

  const [discountAmount, setDiscountAmount] = useState(0);

  const [paymentProcessing, setPaymentProcessing] = useState(false);

  const [walletBal, setWalletBal] = useState(() => {

    try {

      const stored = localStorage.getItem("userWalletBalance");

      if (stored !== null && !isNaN(parseFloat(stored))) return parseFloat(stored);

    } catch {}

    return 5000;

  });

  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const [selectedTermsItem, setSelectedTermsItem] = useState(null);



  const isLoggedIn = !!sessionStorage.getItem("userId");

  const userCity = localStorage.getItem("userCity") || sessionStorage.getItem("userCity") || "";



  useEffect(() => {

    const loadCloudData = async () => {

      try {

         // Plans, offers & workers are public — no login needed

         const [pResp, oResp, wResp] = await Promise.all([

            fetch(`${BASE_URL}/api/plans`),

            fetch(`${BASE_URL}/api/offers`),

            fetch(`${BASE_URL}/api/workers`),

         ]);



         if (pResp.ok) {

           const plansData = await pResp.json();

           setPlans(plansData);

           localStorage.setItem("cached_plans", JSON.stringify(plansData));

           localStorage.setItem("cache_version", CACHE_VERSION);

         }

         if (oResp.ok) {

           const offersData = await oResp.json();

           setOffers(offersData);

           localStorage.setItem("cached_offers", JSON.stringify(offersData));

           localStorage.setItem("cache_version", CACHE_VERSION);

         }

         if (wResp.ok) setWorkers(await wResp.json());

         

         if (isLoggedIn) {

           try {

             const userResp = await fetch(`${BASE_URL}/api/users/me`, {

               headers: {

                 "Authorization": `Bearer ${sessionStorage.getItem("authToken") || sessionStorage.getItem("token")}`

               }

             });

             

             if (userResp.ok) {

               const userData = await userResp.json();

               if (userData.walletBalance !== undefined) {

                 setWalletBal(userData.walletBalance);

                 localStorage.setItem("userWalletBalance", userData.walletBalance);

               }

               if (userData.subscriptions && Array.isArray(userData.subscriptions)) {

                 const activeSubs = userData.subscriptions

                    .filter(sub => sub.status === "Active" && new Date(sub.expiryDate) > new Date())

                    .map(sub => sub.planTitle);

                 setUserPlans(activeSubs);

                 localStorage.setItem("userSubscriptions", JSON.stringify(activeSubs));

               }

             }

           } catch(err) {

             console.error("Failed to fetch user profile:", err);

           }

         }

      } catch(err) { console.error("Data Load Failure: ", err); }

      finally { setLoading(false); }

    };



    loadCloudData();

    // eslint-disable-next-line react-hooks/exhaustive-deps

  }, [isLoggedIn]);



  const getButtonTheme = (planColor, disabled) => {
    if (disabled) {
      return {
        bg: "var(--border, #94a3b8)",
        color: "var(--text-muted, #64748b)",
        boxShadow: "none"
      };
    }
    if (!planColor) {
      return {
        bg: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
        color: "#ffffff",
        boxShadow: "0 8px 20px -6px rgba(37,99,235,0.4)"
      };
    }
    const c = String(planColor).trim().toLowerCase();
    if (c === "#ffffff" || c === "#fff" || c === "white" || c === "var(--bg-main)" || c === "var(--bg-card-hover)" || c === "transparent" || c === "rgb(255,255,255)") {
      return {
        bg: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
        color: "#ffffff",
        boxShadow: "0 8px 20px -6px rgba(37,99,235,0.4)"
      };
    }
    if (c.includes("eab308") || c.includes("yellow") || c.includes("fef08a") || c.includes("fde047") || c === "#f59e0b") {
      return {
        bg: planColor,
        color: "var(--text-main)",
        boxShadow: "0 8px 20px -6px rgba(234, 179, 8, 0.4)"
      };
    }
    return {
      bg: planColor,
      color: "#ffffff",
      boxShadow: `0 8px 20px -6px ${planColor}40`
    };
  };

  const handleCopy = (code) => {

    navigator.clipboard.writeText(code);

    setCopiedCode(code);

    setTimeout(() => setCopiedCode(null), 2000);

  };



  const applyPromoCode = () => {

    setCouponError("");

    setCouponSuccess("");

    setDiscountAmount(0);



    if (!appliedCoupon) {

      setCouponError("Please enter a coupon code.");

      return;

    }



    const offer = offers.find(o => o.code.toUpperCase() === appliedCoupon.toUpperCase());

    if (!offer) {

      setCouponError("Invalid promo code!");

      return;

    }



    // 1. Target Location Check

    if (offer.city && offer.city.trim() !== "" && offer.city.toLowerCase() !== "all") {

      const validCities = offer.city.toLowerCase().split(",").map(c => c.trim());

      const uCity = userCity ? userCity.toLowerCase().trim() : "";

      const isMatch = validCities.some(c => uCity.includes(c) || c.includes(uCity));

      if (!uCity || !isMatch) {

        setCouponError(`This coupon is only valid for users in: ${offer.city}.`);

        return;

      }

    }



    // Parse base price safely (supports decimals & numeric prices)
    const priceInt = (() => {
      const cleaned = String(payingPlan.price ?? "").replace(/[₹,\s]/g, "");
      const n = Number(cleaned);
      return Number.isFinite(n) && n > 0 ? n : 0;
    })();

    // 2. Minimum Purchase / Plan Price Check
    if (offer.minPrice && priceInt < Number(offer.minPrice)) {
      setCouponError(`This coupon requires a minimum purchase rate of ₹${offer.minPrice}.`);
      return;
    }

    // 3. Service Category Compatibility Check
    if (offer.validServices && String(offer.validServices).trim() !== "") {
      const validServicesList = String(offer.validServices).split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
      if (validServicesList.length > 0 && !validServicesList.includes("all")) {
        const planTitleLower = String(payingPlan.title || "").toLowerCase();
        const planFeaturesArr = Array.isArray(payingPlan.features) ? payingPlan.features : [];
        const planFeaturesLower = planFeaturesArr.map(f => String(f || "").toLowerCase()).join(" ");
        const isMatch = validServicesList.some(service => planTitleLower.includes(service) || planFeaturesLower.includes(service));
        if (!isMatch) {
          setCouponError(`This coupon is only valid for services: ${offer.validServices}.`);
          return;
        }
      }
    }

    // 4. Valid Plan Period Check
    if (offer.validPeriods && String(offer.validPeriods).trim() !== "") {
      const validPeriodsList = String(offer.validPeriods).split(",").map(p => p.trim().toLowerCase()).filter(Boolean);
      if (validPeriodsList.length > 0 && !validPeriodsList.includes("all") && payingPlan.period) {
        if (!validPeriodsList.includes(String(payingPlan.period).toLowerCase())) {
          setCouponError(`This coupon is only valid for ${offer.validPeriods} plans.`);
          return;
        }
      }
    }

    // Parse discount amount accurately (supports decimals, ignores extra text numbers like "(min ₹500)")
    let discount = 0;
    const rawDisc = String(offer.discount ?? "").trim();
    const pctMatch = rawDisc.match(/(\d+(?:\.\d+)?)\s*%/);
    const rsMatch = rawDisc.match(/(?:₹|rs\.?|inr)\s*(\d+(?:,\d{3})*(?:\.\d+)?)/i) || rawDisc.match(/(\d+(?:,\d{3})*(?:\.\d+)?)/);
    if (pctMatch) {
      const percentage = Number(pctMatch[1]) || 0;
      discount = Math.round((priceInt * percentage) / 100);
      if (offer.maxDiscount && Number(offer.maxDiscount) > 0) {
        discount = Math.min(discount, Number(offer.maxDiscount));
      }
    } else if (rsMatch) {
      discount = Math.round(Number(String(rsMatch[1]).replace(/,/g, "")) || 0);
    } else {
      setCouponError("Invalid coupon discount format.");
      return;
    }

    discount = Math.min(discount, priceInt);
    setDiscountAmount(discount);
    setCouponSuccess(`Success! ${offer.discount} applied.`);
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    if (paymentProcessing) return;

    if (payingPlan.terms && !agreedToTerms) {
      alert("Please check the box to agree to the Terms & Conditions before subscribing.");
      return;
    }
    if (paymentMethod !== "Wallet") {
      alert("Direct online UPI/Card payment verification is not enabled yet. Please pay securely using your Workzy Wallet balance.");
      return;
    }

    const token = sessionStorage.getItem("authToken") || sessionStorage.getItem("token");
    if (!sessionStorage.getItem("userId") || !token) {
      alert("Please log in to subscribe to a plan.");
      navigate("/login");
      return;
    }

    setPaymentProcessing(true);
    try {
      const res = await fetch(`${BASE_URL}/api/users/subscribe`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: payingPlan._id || "",
          planTitle: payingPlan.title,
          paymentMethod: "Wallet",
          couponCode: String(appliedCoupon || "").trim().toUpperCase(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        alert(`Subscription Failed: ${data.error || "Unable to complete payment."}`);
        return;
      }

      if (typeof data.walletBalance === "number" && Number.isFinite(data.walletBalance)) {
        setWalletBal(data.walletBalance);
        localStorage.setItem("userWalletBalance", String(data.walletBalance));
        window.dispatchEvent(new CustomEvent("walletUpdated", { detail: { balance: data.walletBalance } }));
      }
      const serverSubs = Array.isArray(data.user?.subscriptions) ? data.user.subscriptions : [];
      localStorage.setItem("userSubscriptions", JSON.stringify(serverSubs));
      const activeTitles = serverSubs
        .filter((s) => s && String(s.status || "").toLowerCase() === "active")
        .map((s) => s.planTitle);
      setUserPlans(Array.from(new Set(activeTitles)));

      const paidAmt = data.subscription?.amount ?? 0;
      alert(`Payment of ₹${paidAmt} Successful!\n\nYou have subscribed to "${payingPlan.title}" successfully. All premium benefits are now active on your account!`);

      setPayingPlan(null);

      // Reset forms

      setUpiId("");

      setCardNumber("");

      setCardExpiry("");

      setCardCvv("");

      setAppliedCoupon("");

      setCouponSuccess("");

      setDiscountAmount(0);

      setAgreedToTerms(false);
    } catch (err) {
      console.error("Subscription error:", err);
      alert("Network error processing subscription. Please try again.");
    } finally {
      setPaymentProcessing(false);
    }
  };







  // Skeleton card for loading state

  const SkeletonPlanCard = () => (

    <div style={{

      backgroundColor: "var(--bg-card)", borderRadius: 16, padding: 32,

      border: "1px solid var(--border-color)", animation: "pulse 1.4s ease-in-out infinite"

    }}>

      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>

      <div style={{ height: 20, width: "60%", backgroundColor: "var(--border-color)", borderRadius: 8, marginBottom: 16 }} />

      <div style={{ height: 40, width: "40%", backgroundColor: "var(--border-color)", borderRadius: 8, marginBottom: 24 }} />

      {[1,2,3,4].map(i => (

        <div key={i} style={{ height: 14, backgroundColor: "var(--border-color)", borderRadius: 6, marginBottom: 10, width: `${70 + i * 5}%` }} />

      ))}

      <div style={{ height: 46, backgroundColor: "var(--border-color)", borderRadius: 10, marginTop: 24 }} />

    </div>

  );



  const SkeletonOfferCard = () => (

    <div style={{

      backgroundColor: "var(--bg-card)", borderRadius: 14, padding: 24,

      border: "1px dashed var(--border-color)", display: "flex", justifyContent: "space-between",

      alignItems: "center", animation: "pulse 1.4s ease-in-out infinite"

    }}>

      <div style={{ flex: 1 }}>

        <div style={{ height: 24, width: "30%", backgroundColor: "var(--border-color)", borderRadius: 8, marginBottom: 12 }} />

        <div style={{ height: 16, width: "70%", backgroundColor: "var(--border-color)", borderRadius: 6, marginBottom: 8 }} />

        <div style={{ height: 12, width: "40%", backgroundColor: "var(--border-color)", borderRadius: 6 }} />

      </div>

      <div style={{ height: 40, width: 90, backgroundColor: "var(--border-color)", borderRadius: 8, marginLeft: 16 }} />
    </div>
  );

  const formatPlanPrice = (raw) => {
    const cleaned = String(raw ?? "").replace(/[^\d.]/g, "");
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num <= 0) return String(raw || "0").replace(/₹/g, "");
    return Number.isInteger(num)
      ? num.toLocaleString("en-IN")
      : num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatShortDate = (raw) => {
    if (!raw) return "";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  };

  const formatDiscountLabel = (raw) => {
    const s = String(raw || "").trim();
    if (!s) return "Special Offer";
    if (/^\d+(\.\d+)?%$/.test(s)) return `${s} OFF`;
    return s;
  };

  const parsePlanFeatures = (raw) => {
    const items = (Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [])
      .flatMap((entry) => String(entry || "").split(/[,•|\n]+/))
      .map((s) => s.trim())
      .filter(Boolean);
    // If the DB stored one long run-on sentence with no delimiters, render it cleanly as description text
    if (items.length === 1 && items[0].length > 48) {
      return { bullets: [], summary: items[0] };
    }
    return { bullets: items, summary: "" };
  };

  const renderPlanCard = (plan, i) => {
    const isPopular = Boolean(plan.popular);
    const { bullets, summary } = parsePlanFeatures(plan.features);
    const assignedWorker = plan.workerId
      ? workers.find(w => String(w._id || w.id) === String(plan.workerId))
      : null;
    const isSubscribed = userPlans.includes(plan.title);

    return (
      <div
        key={plan._id || plan.id || i}
        style={{
          background: "var(--bg-card)",
          borderRadius: "20px",
          padding: "28px",
          border: isPopular ? "1.5px solid var(--accent)" : "1px solid var(--border-color)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "22px",
          boxShadow: "0 4px 24px -8px rgba(15, 23, 42, 0.08)",
          boxSizing: "border-box",
          width: "100%",
        }}
      >
        <div>
          {/* Badge + Title */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "12px" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--primary)", letterSpacing: "0.02em" }}>
              Plan
            </span>
            {isPopular && (
              <span style={{
                background: "var(--accent-soft)",
                color: "var(--accent-text)",
                padding: "3px 10px",
                borderRadius: "999px",
                fontSize: "11px",
                fontWeight: 700,
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}>
                <FaStar size={9} /> Popular
              </span>
            )}
          </div>

          <h3 style={{ margin: "0 0 12px 0", fontSize: "20px", fontWeight: 700, color: "var(--text-main)", letterSpacing: "-0.02em" }}>
            {plan.title}
          </h3>

          {/* Price */}
          <div style={{ display: "flex", alignItems: "baseline", gap: "5px", marginBottom: "18px" }}>
            <span style={{ fontSize: "36px", fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.03em", lineHeight: 1 }}>
              ₹{formatPlanPrice(plan.price)}
            </span>
            <span style={{ fontSize: "14px", color: "var(--text-muted)", fontWeight: 500 }}>
              / {plan.period || "month"}
            </span>
          </div>

          <div style={{ height: "1px", background: "var(--border-color)", marginBottom: "18px" }} />

          {/* Clean Summary or Bullet List */}
          {summary && (
            <div style={{ marginBottom: "16px" }}>
              <div style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "6px" }}>
                Includes
              </div>
              <p style={{ margin: 0, fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                {summary}
              </p>
            </div>
          )}

          {bullets.length > 0 && (
            <ul style={{ listStyle: "none", padding: 0, margin: "0 0 16px 0", display: "flex", flexDirection: "column", gap: "10px" }}>
              {bullets.map((f, idx) => (
                <li key={idx} style={{ display: "flex", alignItems: "flex-start", gap: "9px", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.45 }}>
                  <FaCheckCircle size={13} style={{ color: "var(--success)", flexShrink: 0, marginTop: "3px" }} />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Subtle Metadata */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px", color: "var(--text-muted)" }}>
            {assignedWorker && (
              <div style={{ display: "inline-flex", alignItems: "center", gap: "7px", color: "var(--text-secondary)", fontWeight: 500 }}>
                <FaUser size={11} style={{ color: "var(--primary)", flexShrink: 0 }} />
                <span>{assignedWorker.name}</span>
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
              {plan.startDate && plan.endDate && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12.5px" }}>
                  <FaCalendarAlt size={11} />
                  {formatShortDate(plan.startDate)} – {formatShortDate(plan.endDate)}
                </span>
              )}
              {plan.terms && (
                <button
                  type="button"
                  onClick={() => setSelectedTermsItem({ ...plan, type: "plan" })}
                  style={{
                    background: "none",
                    border: "none",
                    padding: 0,
                    color: "var(--primary)",
                    fontSize: "12.5px",
                    fontWeight: 600,
                    cursor: "pointer",
                    boxShadow: "none",
                  }}
                >
                  View terms
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Action */}
        {isSubscribed ? (
          <div style={{
            width: "100%",
            height: "44px",
            borderRadius: "12px",
            background: "var(--success-light)",
            color: "var(--text-success)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            gap: "6px",
            fontWeight: 700,
            fontSize: "14px",
          }}>
            <FaCheckCircle size={14} /> Subscribed
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (isLoggedIn && sessionStorage.getItem("userRole") === "user") {
                setPayingPlan(plan);
                setAppliedCoupon("");
                setCouponSuccess("");
                setCouponError("");
                setDiscountAmount(0);
                setAgreedToTerms(false);
                return;
              }
              if (isLoggedIn) {
                alert("Customer Account Required!\n\nLogging you out now. Please log in with a customer account to subscribe to premium plans.");
                sessionStorage.clear();
              }
              navigate("/login");
            }}
            style={{
              width: "100%",
              height: "44px",
              borderRadius: "12px",
              border: "none",
              background: isPopular ? "var(--accent)" : "var(--primary)",
              color: isPopular ? "#1c1917" : "#ffffff",
              fontSize: "14px",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "7px",
              boxShadow: "none",
            }}
          >
            {isLoggedIn && sessionStorage.getItem("userRole") === "user"
              ? (plan.btnText || "Subscribe Now")
              : (<><FaLock size={11} /> Sign in to Subscribe</>)}
          </button>
        )}
      </div>
    );
  };

  const renderOfferCard = (offer, i) => {
    const isCopied = copiedCode === offer.code;
    const expiryLabel = offer.endDate || offer.expiry;

    return (
      <div
        key={offer._id || offer.id || i}
        style={{
          background: "var(--bg-card)",
          borderRadius: "20px",
          padding: "28px",
          border: "1px solid var(--border-color)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "22px",
          boxShadow: "0 4px 24px -8px rgba(15, 23, 42, 0.08)",
          boxSizing: "border-box",
          width: "100%",
        }}
      >
        <div>
          {/* Badge */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "12px" }}>
            <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-success)", letterSpacing: "0.02em" }}>
              Promo Offer
            </span>
            <span style={{
              background: "var(--success-light)",
              color: "var(--text-success)",
              padding: "3px 10px",
              borderRadius: "999px",
              fontSize: "11px",
              fontWeight: 700,
            }}>
              Limited Time
            </span>
          </div>

          {/* Discount Value */}
          <div style={{ fontSize: "34px", fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.03em", lineHeight: 1.05, marginBottom: "10px" }}>
            {formatDiscountLabel(offer.discount)}
          </div>

          {offer.desc && (
            <p style={{ margin: "0 0 18px 0", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
              {offer.desc}
            </p>
          )}

          {/* Clean Promo Code Box */}
          {offer.code && (
            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              padding: "12px 14px",
              borderRadius: "12px",
              background: "var(--bg-subtle)",
              border: "1px dashed var(--border-strong)",
              marginBottom: "16px",
            }}>
              <span style={{
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: "15px",
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: "var(--text-main)",
              }}>
                {offer.code}
              </span>
              <span style={{ fontSize: "11.5px", color: "var(--text-muted)", fontWeight: 500 }}>
                Checkout code
              </span>
            </div>
          )}

          {/* Validity & Terms */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px", fontSize: "12.5px", color: "var(--text-muted)" }}>
            {expiryLabel && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <FaCalendarAlt size={11} /> Valid until {formatShortDate(expiryLabel)}
              </span>
            )}
            {offer.terms && (
              <button
                type="button"
                onClick={() => setSelectedTermsItem({ ...offer, type: "offer" })}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  color: "var(--primary)",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: "none",
                }}
              >
                View terms
              </button>
            )}
          </div>
        </div>

        {/* Action */}
        {isLoggedIn ? (
          <button
            type="button"
            onClick={() => handleCopy(offer.code)}
            style={{
              width: "100%",
              height: "44px",
              borderRadius: "12px",
              border: isCopied ? "1px solid var(--success-border)" : "1px solid var(--border-strong)",
              background: isCopied ? "var(--success-light)" : "var(--bg-subtle)",
              color: isCopied ? "var(--text-success)" : "var(--text-main)",
              fontSize: "14px",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "7px",
              boxShadow: "none",
            }}
          >
            {isCopied ? <FaCheckCircle size={13} /> : <FaCopy size={12} />}
            {isCopied ? "Code Copied" : "Copy Promo Code"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate("/login")}
            style={{
              width: "100%",
              height: "44px",
              borderRadius: "12px",
              border: "1px solid var(--border-strong)",
              background: "var(--bg-subtle)",
              color: "var(--text-main)",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "7px",
              boxShadow: "none",
            }}
          >
            <FaLock size={11} /> Sign in to Copy Code
          </button>
        )}
      </div>
    );
  };

  const showPlans = activeFilter === "all" || activeFilter === "plans";
  const showOffers = activeFilter === "all" || activeFilter === "offers";
  const isEmpty = (showPlans ? plans.length : 0) + (showOffers ? offers.length : 0) === 0;

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-main)", fontFamily: "var(--font-sans)" }}>
      <Navbar />

      <div
        className="dashboard-content"
        style={{
          width: "100%",
          maxWidth: "960px",
          margin: "0 auto",
          padding: "44px clamp(16px, 3vw, 28px) 64px",
          boxSizing: "border-box",
        }}
      >
        {/* Minimal Modern Header */}
        <header style={{ textAlign: "center", marginBottom: "32px" }}>
          <h1 style={{ margin: "0 0 8px 0", fontSize: "clamp(26px, 3.2vw, 34px)", fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.03em" }}>
            Plans & Offers
          </h1>
          <p style={{ margin: "0 auto", maxWidth: "460px", fontSize: "15px", color: "var(--text-muted)", lineHeight: 1.5 }}>
            Simple service plans and active promo codes for your bookings.
          </p>

          {/* Clean Segmented Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter plans and offers"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              marginTop: "22px",
              padding: "4px",
              borderRadius: "12px",
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-color)",
            }}
          >
            {[
              { id: "all", label: "All" },
              { id: "plans", label: `Plans (${plans.length})` },
              { id: "offers", label: `Offers (${offers.length})` },
            ].map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveFilter(tab.id)}
                  style={{
                    padding: "8px 18px",
                    borderRadius: "9px",
                    border: "none",
                    background: active ? "var(--bg-card)" : "transparent",
                    color: active ? "var(--text-main)" : "var(--text-muted)",
                    fontSize: "13.5px",
                    fontWeight: active ? 700 : 500,
                    cursor: "pointer",
                    boxShadow: active ? "0 1px 4px rgba(15, 23, 42, 0.08)" : "none",
                    transition: "all 0.15s ease",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Cards Grid */}
        {loading && plans.length === 0 && offers.length === 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px" }}>
            <SkeletonPlanCard />
            <SkeletonPlanCard />
          </div>
        ) : isEmpty ? (
          <div style={{
            textAlign: "center",
            padding: "56px 24px",
            background: "var(--bg-card)",
            border: "1px dashed var(--border-strong)",
            borderRadius: "20px",
            color: "var(--text-muted)",
            fontSize: "14.5px",
          }}>
            No active {activeFilter === "plans" ? "plans" : activeFilter === "offers" ? "offers" : "plans or offers"} available right now.
          </div>
        ) : (
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "20px",
            alignItems: "stretch",
            maxWidth: (showPlans ? plans.length : 0) + (showOffers ? offers.length : 0) === 1 ? "440px" : "100%",
            margin: "0 auto",
          }}>
            {showPlans && plans.map((plan, i) => renderPlanCard(plan, i))}
            {showOffers && offers.map((offer, i) => renderOfferCard(offer, i))}
          </div>
        )}

        {/* Quiet Single-Row Trust Line */}
        <div style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          alignItems: "center",
          gap: "12px 28px",
          marginTop: "40px",
          paddingTop: "24px",
          borderTop: "1px solid var(--border-color)",
          fontSize: "13px",
          color: "var(--text-muted)",
          fontWeight: 500,
        }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <FaStar size={13} style={{ color: "var(--accent)" }} /> 4.9/5 Rating · 10,000+ customers
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <FaShieldAlt size={13} style={{ color: "var(--primary)" }} /> Satisfaction guarantee
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <FaClock size={13} style={{ color: "var(--primary)" }} /> Flexible cancellation
          </span>
        </div>

        {/* 💳 PREMIUM PAYMENT GATEWAY MODAL */}

        {payingPlan && (

          <div 

            style={{

              position: "fixed", top: 0, left: 0, width: "100%", height: "100%", 

              backgroundColor: "rgba(15, 23, 42, 0.8)", backdropFilter: "blur(8px)", 

              zIndex: 1100, display: "flex", justifyContent: "center", alignItems: "center", padding: "20px"

            }}

          >

            <div 

              style={{

                backgroundColor: "var(--bg-card)", border: "1px solid var(--border)", 

                borderRadius: "24px", padding: "32px", width: "100%", maxWidth: "440px", 

                maxHeight: "85vh", overflowY: "auto", boxSizing: "border-box",

                boxShadow: "0 20px 40px -10px rgba(0,0,0,0.15)", color: "var(--text-main)", position: "relative"

              }}

            >

              <button 

                onClick={() => { setPayingPlan(null); setAgreedToTerms(false); }}

                style={{

                  position: "absolute", top: "20px", right: "20px", backgroundColor: "rgba(0,0,0,0.05)", 

                  border: "none", color: "var(--text-muted)", width: "32px", height: "32px", borderRadius: "50%",

                  display: "flex", justifyContent: "center", alignItems: "center", fontSize: "16px", cursor: "pointer", transition: "all 0.2s"

                }}

                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "rgba(0,0,0,0.1)"; e.currentTarget.style.color = "var(--text-main)" }}

                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "rgba(0,0,0,0.05)"; e.currentTarget.style.color = "var(--text-muted)" }}

              >
                <FaTimes size={13} />
              </button>



              <div style={{ textAlign: "center", marginBottom: "28px" }}>

                <div style={{ display: "inline-flex", padding: "14px", backgroundColor: "rgba(37, 99, 235, 0.08)", borderRadius: "50%", marginBottom: "12px", border: "1px solid rgba(37, 99, 235, 0.15)" }}>

                  <FaCreditCard size={28} style={{ color: "var(--primary)" }} />

                </div>

                <h3 style={{ margin: "0 0 6px 0", fontSize: "var(--fs-xl, 24px)", fontWeight: 900, color: "var(--text-main)", letterSpacing: "-0.5px" }}>Secure Checkout</h3>

                <p style={{ margin: 0, fontSize: "16px", color: "var(--primary)", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}>

                  <FaBoxOpen size={16} style={{ color: "var(--primary)" }} /> {payingPlan.title}

                </p>

              </div>



              <form onSubmit={handlePayment} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>

                {/* 1. Promo Code Section */}

                <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "16px", backgroundColor: "var(--bg-main)", borderRadius: "14px", border: "1px solid var(--border)" }}>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>

                    <span style={{ backgroundColor: "var(--primary)", color: "white", borderRadius: "50%", width: "20px", height: "20px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-xs, 12px)", fontWeight: "bold" }}>1</span>

                    <label style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Apply Promo Code</label>

                  </div>

                  <div style={{ display: "flex", gap: "8px" }}>

                    <input 

                      type="text" 

                      placeholder="Enter promo code" 

                      value={appliedCoupon} 

                      onChange={(e) => setAppliedCoupon(e.target.value.toUpperCase())}

                      style={{ flex: 1, padding: "12px 16px", borderRadius: "10px", border: "1.5px solid var(--border)", backgroundColor: "var(--bg-main)", color: "var(--text-main)", fontSize: "14px", fontWeight: 600, transition: "border-color 0.2s", outline: "none" }}

                      onFocus={(e) => e.target.style.borderColor = "var(--primary)"}

                      onBlur={(e) => e.target.style.borderColor = "var(--border)"}

                    />

                    <button 

                      type="button" 

                      onClick={applyPromoCode}

                      style={{ padding: "0 20px", backgroundColor: "var(--primary)", color: "white", border: "none", borderRadius: "10px", fontWeight: "bold", cursor: "pointer", transition: "transform 0.1s, box-shadow 0.2s", boxShadow: "0 4px 10px rgba(37, 99, 235, 0.2)" }}

                      onMouseEnter={(e) => e.currentTarget.style.transform = "translateY(-1px)"}

                      onMouseLeave={(e) => e.currentTarget.style.transform = "translateY(0)"}

                    >

                      Apply

                    </button>

                  </div>

                  {couponError && <span style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--danger)", fontWeight: "600", display: "flex", alignItems: "center", gap: "4px" }}>{couponError}</span>}

                  {couponSuccess && <span style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--success)", fontWeight: "600", display: "flex", alignItems: "center", gap: "4px" }}>{couponSuccess}</span>}

                </div>



                {/* 2. Payment Method Section */}

                <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "16px", backgroundColor: "var(--bg-main)", borderRadius: "14px", border: "1px solid var(--border)" }}>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>

                    <span style={{ backgroundColor: "var(--primary)", color: "white", borderRadius: "50%", width: "20px", height: "20px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-xs, 12px)", fontWeight: "bold" }}>2</span>

                    <label style={{ fontSize: "14px", fontWeight: 800, color: "var(--text-main)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Payment Method</label>

                  </div>

                  <select 

                    value={paymentMethod} 

                    onChange={(e) => setPaymentMethod(e.target.value)}

                    style={{ padding: "12px 16px", borderRadius: "10px", border: "1.5px solid var(--border)", backgroundColor: "var(--bg-main)", color: "var(--text-main)", fontSize: "14px", fontWeight: 600, cursor: "pointer", outline: "none", }}

                    onFocus={(e) => e.target.style.borderColor = "var(--primary)"}

                    onBlur={(e) => e.target.style.borderColor = "var(--border)"}

                  >

                    <option value="UPI">UPI App / ID</option>

                    <option value="Wallet">Wallet (Balance: ₹{walletBal.toLocaleString("en-IN")})</option>

                    <option value="Card">Credit / Debit Card</option>

                    <option value="Net Banking">Net Banking</option>

                  </select>



                {/* Conditional Fields */}

                {paymentMethod === "UPI" && (

                  <input 

                    type="text" 

                    placeholder="Enter UPI ID (e.g. username@okaxis)" 

                    value={upiId} 

                    onChange={(e) => setUpiId(e.target.value)}

                    required

                    style={{ padding: "12px 16px", borderRadius: "10px", border: "1.5px solid var(--border)", backgroundColor: "var(--bg-main)", color: "var(--text-main)", fontSize: "14px", outline: "none" }}

                    onFocus={(e) => e.target.style.borderColor = "var(--primary)"}

                    onBlur={(e) => e.target.style.borderColor = "var(--border)"}

                  />

                )}



                {paymentMethod === "Card" && (

                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "16px", backgroundColor: "var(--bg-main)", borderRadius: "12px", border: "1px solid var(--border)" }}>

                    <input 

                      type="text" 

                      placeholder="Card Number (e.g. 4111 2222 3333 4444)" 

                      value={cardNumber} 

                      onChange={(e) => setCardNumber(e.target.value)}

                      maxLength="19"

                      required

                      style={{ padding: "12px", borderRadius: "8px", border: "1.5px solid var(--border)", backgroundColor: "var(--bg-card)", color: "var(--text-main)", outline: "none" }}

                      onFocus={(e) => e.target.style.borderColor = "var(--primary)"}

                      onBlur={(e) => e.target.style.borderColor = "var(--border)"}

                    />

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>

                      <input 

                        type="text" 

                        placeholder="MM/YY" 

                        value={cardExpiry} 

                        onChange={(e) => setCardExpiry(e.target.value)}

                        maxLength="5"

                        required

                        style={{ padding: "12px", borderRadius: "8px", border: "1.5px solid var(--border)", backgroundColor: "var(--bg-card)", color: "var(--text-main)", outline: "none" }}

                        onFocus={(e) => e.target.style.borderColor = "var(--primary)"}

                        onBlur={(e) => e.target.style.borderColor = "var(--border)"}

                      />

                      <input 

                        type="password" 

                        placeholder="CVV" 

                        value={cardCvv} 

                        onChange={(e) => setCardCvv(e.target.value)}

                        maxLength="3"

                        required

                        style={{ padding: "12px", borderRadius: "8px", border: "1.5px solid var(--border)", backgroundColor: "var(--bg-card)", color: "var(--text-main)", outline: "none" }}

                        onFocus={(e) => e.target.style.borderColor = "var(--primary)"}

                        onBlur={(e) => e.target.style.borderColor = "var(--border)"}

                      />

                    </div>

                  </div>

                )}



                {paymentMethod === "Net Banking" && (

                  <select 

                    value={netBank} 

                    onChange={(e) => setNetBank(e.target.value)}

                    style={{ padding: "12px 16px", borderRadius: "10px", border: "1.5px solid var(--border)", backgroundColor: "var(--bg-main)", color: "var(--text-main)", outline: "none" }}

                    onFocus={(e) => e.target.style.borderColor = "var(--primary)"}

                    onBlur={(e) => e.target.style.borderColor = "var(--border)"}

                  >

                    <option value="SBI">State Bank of India (SBI)</option>

                    <option value="HDFC">HDFC Bank</option>

                    <option value="ICICI">ICICI Bank</option>

                    <option value="AXIS">Axis Bank</option>

                  </select>

                )}



                {paymentMethod === "Wallet" && (

                  <div style={{ padding: "12px 14px", backgroundColor: "rgba(49, 82, 91, 0.08)", borderRadius: "10px", border: "1px solid rgba(49, 82, 91, 0.2)", fontSize: "13px" }}>

                    <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", marginBottom: "4px" }}>

                      <span>Current Wallet Balance</span>

                      <strong style={{ color: "var(--text-main)" }}>₹{walletBal.toLocaleString()}</strong>

                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", marginBottom: "4px" }}>

                      <span>Subscription Deduction</span>

                      <strong style={{ color: "var(--danger)" }}>- ₹{Math.max(0, ((Number(String(payingPlan?.price ?? "").replace(/[^\d.]/g, "")) || 0) || 0) - discountAmount).toLocaleString()}</strong>

                    </div>

                    <div style={{ height: "1px", backgroundColor: "var(--bg-subtle)", margin: "6px 0" }} />

                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>

                      <span>Remaining Wallet Balance</span>

                      <strong style={{ color: walletBal >= Math.max(0, ((Number(String(payingPlan?.price ?? "").replace(/[^\d.]/g, "")) || 0) || 0) - discountAmount) ? "var(--success)" : "var(--danger)" }}>

                        ₹{Math.max(0, walletBal - Math.max(0, ((Number(String(payingPlan?.price ?? "").replace(/[^\d.]/g, "")) || 0) || 0) - discountAmount)).toLocaleString()}

                      </strong>

                    </div>

                    {walletBal < Math.max(0, ((Number(String(payingPlan?.price ?? "").replace(/[^\d.]/g, "")) || 0) || 0) - discountAmount) && (

                      <div style={{ color: "var(--danger)", fontSize: "var(--fs-xs, 12px)", fontWeight: 700, marginTop: "6px" }}>

                        Insufficient Wallet Balance. Please select UPI/Card or add funds.

                      </div>

                    )}

                  </div>

                )}



                </div>



                {/* 3. Pricing Summary & Terms Section */}

                <div style={{ backgroundColor: "rgba(16, 185, 129, 0.05)", borderRadius: "14px", padding: "16px", fontSize: "14px", border: "1.5px solid rgba(16, 185, 129, 0.2)" }}>

                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-muted)", fontWeight: "600" }}>

                    <span>Base Price</span>

                    <span style={{ color: "var(--text-main)" }}>{payingPlan.price}</span>

                  </div>

                  {discountAmount > 0 && (

                    <div style={{ display: "flex", justifyContent: "space-between", color: "var(--success)", marginTop: "8px", fontWeight: "700" }}>

                      <span>Discount Coupon</span>

                      <span>- ₹{discountAmount}</span>

                    </div>

                  )}

                  <div style={{ height: "1px", backgroundColor: "var(--bg-subtle)", margin: "14px 0" }}></div>

                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "18px", fontWeight: "800", color: "var(--text-main)" }}>

                    <span>Total Amount</span>

                    <span>₹{Math.max(0, ((Number(String(payingPlan?.price ?? "").replace(/[^\d.]/g, "")) || 0) || 0) - discountAmount)}</span>

                  </div>



                  <div style={{ height: "1.5px", backgroundColor: "rgba(16, 185, 129, 0.2)", margin: "14px 0" }}></div>

                  

                  <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>

                    {/* Terms and Conditions Acceptance Checkbox */}

                    {payingPlan.terms && (

                  <button 

                    type="button"

                    onClick={() => setSelectedTermsItem(payingPlan)}

                    style={{ 

                      display: "flex", alignItems: "center", justifyContent: "space-between",

                      backgroundColor: "rgba(245, 158, 11, 0.05)", padding: "12px 16px", borderRadius: "10px", 

                      border: "1px dashed rgba(245, 158, 11, 0.4)", cursor: "pointer", width: "100%",

                      transition: "all 0.2s"

                    }}

                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "rgba(245, 158, 11, 0.1)"}

                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "rgba(245, 158, 11, 0.05)"}

                  >

                    <strong style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--warning)", fontSize: "13px" }}>

                      <FaFileContract size={12} style={{ marginRight: 5 }} /> View Terms & Conditions

                    </strong>

                    <span style={{ color: "var(--warning)", fontSize: "var(--fs-xs, 12px)" }}>Click to read ›</span>

                  </button>

                )}

                

                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "4px" }}>

                  <input 

                    type="checkbox" 

                    id="agreeTerms" 

                    checked={agreedToTerms} 

                    onChange={(e) => setAgreedToTerms(e.target.checked)}

                    style={{ width: "18px", height: "18px", cursor: "pointer", flexShrink: 0, margin: 0, accentColor: "var(--primary)" }}

                  />

                  <label htmlFor="agreeTerms" style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-main)", cursor: "pointer", userSelect: "none", lineHeight: "1.2" }}>

                    I have read and agree to the plan terms and conditions.

                  </label>

                </div>



                {(() => {
                  const isPayDisabled = paymentProcessing || (payingPlan.terms && !agreedToTerms);
                  const btnTheme = getButtonTheme(payingPlan.color, isPayDisabled);
                  return (
                    <button 
                      type="submit" 
                      disabled={isPayDisabled}
                      style={{
                        width: "100%", padding: "16px", border: "none", borderRadius: "12px", marginTop: "4px",
                        fontSize: "16px", fontWeight: 800, cursor: isPayDisabled ? "not-allowed" : "pointer",
                        background: btnTheme.bg,
                        backgroundColor: btnTheme.bg,
                        color: btnTheme.color, 
                        transition: "all 0.2s", 
                        boxShadow: btnTheme.boxShadow, 
                        opacity: paymentProcessing ? 0.7 : 1
                      }}
                      onMouseEnter={(e) => { if (!isPayDisabled) e.currentTarget.style.transform = "translateY(-2px)"; }}
                      onMouseLeave={(e) => { if (!isPayDisabled) e.currentTarget.style.transform = "translateY(0)"; }}
                    >
                      {paymentProcessing ? "Verifying Payment Details..." : `Confirm & Pay ₹${Math.max(0, ((Number(String(payingPlan?.price ?? "").replace(/[^\d.]/g, "")) || 0) || 0) - discountAmount)} Now`}
                    </button>
                  );
                })()}

                  </div>

                </div>

              </form>

            </div>

          </div>

        )}



        {/* 📌 TERMS & CONDITIONS DETAILS MODAL */}

        {selectedTermsItem && (

          <div 

            style={{

              position: "fixed", top: 0, left: 0, width: "100%", height: "100%", 

              backgroundColor: "rgba(15, 23, 42, 0.8)", backdropFilter: "blur(8px)", 

              zIndex: 1200, display: "flex", justifyContent: "center", alignItems: "center", padding: "20px"

            }}

          >

            <div 

              className="premium-card"

              style={{

                backgroundColor: "var(--bg-card)", border: "1.5px solid var(--border)", 

                borderRadius: "16px", padding: "30px", width: "100%", maxWidth: "460px", 

                maxHeight: "85vh", overflowY: "auto", boxSizing: "border-box",

                boxShadow: "var(--shadow-3d)", color: "var(--text-main)", position: "relative"

              }}

            >

              <button 

                onClick={() => setSelectedTermsItem(null)}

                style={{

                  position: "absolute", top: "16px", right: "16px", backgroundColor: "transparent", 

                  border: "none", color: "var(--text-muted)", fontSize: "20px", cursor: "pointer", transition: "color 0.2s"

                }}

                onMouseEnter={(e) => e.currentTarget.style.color = "var(--text-main)"}

                onMouseLeave={(e) => e.currentTarget.style.color = "var(--text-muted)"}

              >
                <FaTimes size={13} />
              </button>



              <div style={{ textAlign: "center", marginBottom: "24px" }}>

                <FaFileContract size={30} style={{ color: "var(--primary)", display: "block", margin: "0 auto 10px" }} />

                <h3 style={{ margin: "10px 0 6px 0", fontSize: "20px", fontWeight: 800 }}>

                  {selectedTermsItem.type === 'plan' ? "Plan Details & Terms" : "Offer Details & Terms"}

                </h3>

                <h4 style={{ margin: 0, fontSize: "16px", color: selectedTermsItem.type === 'plan' ? "#2563eb" : "var(--success)", fontWeight: 700 }}>

                  {selectedTermsItem.title || selectedTermsItem.code}

                </h4>

              </div>



              <div style={{ display: "flex", flexDirection: "column", gap: "16px", fontSize: "14px" }}>

                {/* Price / Discount Info */}

                <div style={{ backgroundColor: "var(--bg-subtle)", borderRadius: "8px", padding: "12px", border: "1px solid var(--border)", display: "flex", justifyContent: "space-between" }}>

                  <span style={{ fontWeight: 600 }}>Rate / Benefit:</span>

                  <strong style={{ color: "var(--text-main)" }}>{selectedTermsItem.price || selectedTermsItem.discount}</strong>

                </div>



                {/* Offer Constraints Details */}

                {selectedTermsItem.type === 'offer' && (

                  <>

                    {selectedTermsItem.minPrice > 0 && (

                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>

                        <FaMoneyBillWave size={14} style={{ color: "var(--success)" }} />

                        <div>

                          <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold" }}>MINIMUM PURCHASE REQUIRED</p>

                          <p style={{ margin: 0, color: "var(--text-main)", fontWeight: 500 }}>₹{selectedTermsItem.minPrice}</p>

                        </div>

                      </div>

                    )}

                    {selectedTermsItem.validServices && selectedTermsItem.validServices.trim() !== "" && (

                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>

                        <FaTools size={14} style={{ color: "var(--primary)" }} />

                        <div>

                          <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold" }}>VALID SERVICES</p>

                          <p style={{ margin: 0, color: "var(--text-main)", fontWeight: 500 }}>{selectedTermsItem.validServices}</p>

                        </div>

                      </div>

                    )}

                    {selectedTermsItem.city && selectedTermsItem.city.trim() !== "" && selectedTermsItem.city.toLowerCase() !== "all" && (

                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>

                        <FaMapMarkerAlt size={14} style={{ color: "var(--primary)" }} />

                        <div>

                          <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold" }}>TARGET LOCATION</p>

                          <p style={{ margin: 0, color: "var(--text-main)", fontWeight: 500 }}>{selectedTermsItem.city}</p>

                        </div>

                      </div>

                    )}

                  </>

                )}



                {/* Validity Dates */}

                {selectedTermsItem.startDate && selectedTermsItem.endDate && (

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>

                    <FaCalendarAlt size={14} style={{ color: "var(--primary)" }} />

                    <div>

                      <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold" }}>VALIDITY PERIOD</p>

                      <p style={{ margin: 0, color: "var(--text-main)", fontWeight: 500 }}>{selectedTermsItem.startDate} to {selectedTermsItem.endDate}</p>

                    </div>

                  </div>

                )}



                {/* Detailed Terms */}

                <div style={{ borderTop: "1px dashed var(--border)", paddingTop: "14px", marginTop: "4px" }}>

                  <p style={{ margin: "0 0 6px 0", fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold" }}>DETAILED TERMS & CONDITIONS</p>

                  <div style={{ 

                    maxHeight: "150px", overflowY: "auto", fontSize: "13px", 

                    lineHeight: "1.6", color: "var(--text-main)", fontStyle: "italic", 

                    backgroundColor: "rgba(0,0,0,0.02)", padding: "12px", borderRadius: "8px", 

                    border: "1px solid var(--border)"

                  }}>

                    {selectedTermsItem.terms || "No special terms and conditions apply to this subscription plan or offer code."}

                  </div>

                </div>



                <button 

                  onClick={() => setSelectedTermsItem(null)}

                  style={{

                    width: "100%", padding: "12px", border: "none", borderRadius: "10px", 

                    fontSize: "14px", fontWeight: 700, cursor: "pointer",

                    backgroundColor: selectedTermsItem.type === 'plan' ? "#2563eb" : "var(--success)", color: "white", 

                    transition: "all 0.2s", marginTop: "8px"

                  }}

                >

                  Close Info

                </button>

              </div>

            </div>

          </div>

        )}



      </div>

    </div>

  );

}



export default PlansOffers;


