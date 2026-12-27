import { useState, useEffect, useRef } from "react";

import { Link, useNavigate } from "react-router-dom";

import Navbar from "../components/Navbar";

// Replaced local simulator with direct Backend API calls

import {
  FaWallet,
  FaCalendarCheck,
  FaRegClock,
  FaHeadset,
  FaMapMarkerAlt,
  FaChevronDown,
  FaUserCircle,
  FaTools,
  FaClipboardList,
  FaTag,
  FaCreditCard,
  FaRobot,
  FaLock,
  FaStar,
  FaShieldAlt,
  FaTimesCircle,
  FaExclamationTriangle,
  FaPhoneAlt,
  FaAmbulance,
  FaWrench,
  FaBolt,
  FaSnowflake,
  FaBroom,
  FaPaintRoller,
  FaBox,
  FaUserMd,
  FaPlug,
  FaCogs,
  FaCalendarAlt,
  FaSpa
} from "react-icons/fa";

import { use3dTilt } from "../utils/use3dTilt";

import SecurityLogs from "../components/SecurityLogs";

import SkeletonLoader from "../components/SkeletonLoader";

import MapPicker from "../components/MapPicker";

// ── Photon-powered location card shown inside User Dashboard ────────────────

function UserLocationMap({ isLoggedIn }) {

  const navigate = useNavigate();

  const [location, setLocation] = useState(

    localStorage.getItem("userLocation") || "Kakinada, Andhra Pradesh, India"

  );

  const [open, setOpen] = useState(false);

  const handleToggle = () => {

    if (!isLoggedIn) {

      navigate("/login");

      return;

    }

    setOpen(o => !o);

  };

  return (

    <div className="premium-card" style={{ marginBottom: "40px", overflow: "hidden" }}>

      {/* Location toggle — button for keyboard access (WCAG 2.1.1) */}
      <button
        aria-expanded={open}
        aria-controls="location-map-panel"
        aria-label={open ? "Collapse location picker" : "Expand location picker"}
        style={{
          width: "100%",
          background: "none",
          border: "none",
          padding: "20px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
          textAlign: "left",
        }}
        onClick={handleToggle}
      >

        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>

          <div style={{

            width: "44px", height: "44px", borderRadius: "12px",

            background: "linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)",

            display: "flex", alignItems: "center", justifyContent: "center",

            fontSize: "20px", flexShrink: 0,

          }}>

            <FaMapMarkerAlt aria-hidden="true" style={{ color: "white" }} />

          </div>

          <div>

            <h3 style={{ margin: "0 0 2px", fontSize: "16px", fontWeight: 700, color: "var(--text-main)" }}>

              Your Location

            </h3>

            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-muted)", maxWidth: "480px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              <FaMapMarkerAlt aria-hidden="true" style={{ color: "var(--primary)", flexShrink: 0 }} /> {location} {!isLoggedIn && " (Guest Preview)"}
            </p>

          </div>

        </div>

        <FaChevronDown aria-hidden="true" style={{ fontSize: "14px", color: "var(--text-muted)", transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "none" }} />

      </button>


      <div
        id="location-map-panel"
        role="region"
        aria-label="Location picker map"
        style={{

          borderTop: open ? "1px solid var(--border)" : "none",

          height: open ? "auto" : "0px",

          overflow: "hidden",

          visibility: open ? "visible" : "hidden",

          opacity: open ? 1 : 0,

          transition: "opacity 0.2s ease, visibility 0.2s ease"

        }}

      >


        <MapPicker

          onLocationChange={(lbl) => setLocation(lbl)}

          onCoordsChange={() => {}}

        />

      </div>

    </div>

  );

}

// ─────────────────────────────────────────────────────────────────────────────

function UserDashboard() {

  const navigate = useNavigate();

  const isLoggedIn = !!sessionStorage.getItem("userId") && sessionStorage.getItem("userRole") === "user";

  const [wallet, setWallet] = useState(0);

  const [bookings, setBookings] = useState([]);

  const [transactions, setTransactions] = useState([]);

  const [activePlans, setActivePlans] = useState([]);

  const [recommendations, setRecommendations] = useState([]);

  const [recBasis, setRecBasis] = useState("");

  const [loading, setLoading] = useState(true);

  const walletCardRef = use3dTilt();

  const activeCardRef = use3dTilt();

  const totalCardRef = use3dTilt();

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {

    const handleResize = () => {

      setIsMobile(window.innerWidth <= 768);

    };

    window.addEventListener("resize", handleResize);

    return () => window.removeEventListener("resize", handleResize);

  }, []);

  const [sosActive, setSosActive] = useState(false);

  const [sosCountdown, setSosCountdown] = useState(5);

  const [sosTriggered, setSosTriggered] = useState(false);

  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startSosCountdown = () => {

    if (!isLoggedIn) {

      navigate("/login");

      return;

    }

    setSosActive(true);

    setSosTriggered(false);

    setSosCountdown(5);

    

    if (timerRef.current) clearInterval(timerRef.current);

    

    timerRef.current = setInterval(() => {

      setSosCountdown(prev => {

        if (prev <= 1) {

          clearInterval(timerRef.current);

          triggerSosAlert();

          return 0;

        }

        return prev - 1;

      });

    }, 1000);

  };

  const cancelSos = () => {

    if (timerRef.current) clearInterval(timerRef.current);

    setSosActive(false);

  };

  const triggerSosAlert = async () => {

    let coords = { lat: 16.989062, lng: 82.243878 }; // Fallback Kakinada

    try {

      if (navigator.geolocation) {

        await new Promise((resolve) => {

          navigator.geolocation.getCurrentPosition(

            (position) => {

              coords = { lat: position.coords.latitude, lng: position.coords.longitude };

              resolve();

            },

            () => resolve(),

            { timeout: 3000 }

          );

        });

      }

    } catch(e) { console.error("Geolocation failed"); }

    try {

      const uId = sessionStorage.getItem("userId");

      const name = sessionStorage.getItem("userName") || "Client";

      const uEmail = sessionStorage.getItem("userEmail") || "client@workzy.com";

      

      const _tok = sessionStorage.getItem("authToken") || "";
      const res = await fetch("/api/security/sos", {

        method: "POST",

        headers: {
          "Content-Type": "application/json",
          ...(_tok ? { Authorization: `Bearer ${_tok}` } : {})
        },

        body: JSON.stringify({

          user_id: uId,

          name,

          role: "user",

          lat: coords.lat,

          lng: coords.lng,

          location_name: `Coordinates: ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`

        })

      });

      if (res.ok) {

        setSosTriggered(true);

        // Manual Log Ingestion

        await fetch("/api/security/logs", {

          method: "POST",

          headers: { "Content-Type": "application/json" },

          body: JSON.stringify({

            user_id: uId,

            email: uEmail,

            role: "user",

            action: "SOS_TRIGGERED",

            city: "Kakinada"

          })

        });

      }

    } catch (e) {

      console.error("SOS trigger API fail");

    }

  };

  useEffect(() => {

    // 🔐 SECURITY GATE: Redirect unauthorized sessions

    const userId = sessionStorage.getItem("userId");

    const userRole = sessionStorage.getItem("userRole");

    if (!userId || userRole !== "user") {

      navigate("/login");

      return;

    }

    // 2. Implement True Live Cloud Data Fetch Routine

    const fetchLiveDashboardData = async () => {

      if (!isLoggedIn) {

        // Guest mode: load empty arrays/placeholders and stop loading

        setBookings([]);

        setTransactions([]);

        setActivePlans([]);

        setRecommendations(["Plumbing", "Electrical", "AC Repair"]); // default preview services

        setRecBasis("Standard recommended expert utilities for you");

        setLoading(false);

        return;

      }

      try {

        const currentUserId = sessionStorage.getItem("userId");

        const currentUserName = sessionStorage.getItem("userName") || "Verified User";

        if (!currentUserId) return;

        const token = sessionStorage.getItem("authToken") || "";
        const authHdr = token ? { Authorization: `Bearer ${token}` } : {};

        // A, B & C: Fetch Bookings, Transactions & authoritative User Profile concurrently
        const [bookingResp, txnResp, meResp] = await Promise.all([

          fetch(`/api/bookings?customer_id=${encodeURIComponent(currentUserId)}`, { headers: authHdr }),

          fetch(`/api/transactions?customer=${encodeURIComponent(currentUserName)}`, { headers: authHdr }),

          fetch(`/api/users/me`, { headers: authHdr })

        ]);

        if (bookingResp.ok) {

          const bookingsData = await bookingResp.json();

          if (Array.isArray(bookingsData)) setBookings(bookingsData.slice(0, 5));

        }

        let serverUser = null;
        if (meResp.ok) {
          serverUser = await meResp.json();
          if (serverUser && typeof serverUser.walletBalance === "number" && Number.isFinite(serverUser.walletBalance)) {
            setWallet(serverUser.walletBalance);
            localStorage.setItem("userWalletBalance", String(serverUser.walletBalance));
          }
          if (serverUser && Array.isArray(serverUser.subscriptions)) {
            localStorage.setItem("userSubscriptions", JSON.stringify(serverUser.subscriptions));
            const nowMs = Date.now();
            const liveSubs = serverUser.subscriptions.filter((sub) => {
              if (!sub || String(sub.status || "").toLowerCase() !== "active") return false;
              if (!sub.expiryDate) return true;
              const d = new Date(sub.expiryDate);
              return !Number.isNaN(d.getTime()) && d.getTime() > nowMs;
            }).map((sub) => ({
              _id: sub._id || sub.planTitle,
              service: `Plan Subscription: ${sub.planTitle}`,
              expiryDate: sub.expiryDate,
              status: sub.status,
              createdAt: sub.startDate,
            }));
            setActivePlans(liveSubs);
          }
        }

        if (txnResp.ok) {

          const txnData = await txnResp.json();

          if (Array.isArray(txnData)) {
            const uniqueTxns = [];
            const seenTxns = new Set();

            for (const t of txnData) {
              const dtStr = t.createdAt && !Number.isNaN(new Date(t.createdAt).getTime()) ? new Date(t.createdAt).toDateString() : "";
              const key = `${t.service}-${t.amount}-${t.status}-${dtStr}`;
              if (!seenTxns.has(key)) {
                seenTxns.add(key);
                uniqueTxns.push(t);
              }
            }

            setTransactions(uniqueTxns.slice(0, 5));

            // Fallback active plan display strictly for legacy records when serverUser.subscriptions is empty
            if (!serverUser || !Array.isArray(serverUser.subscriptions) || serverUser.subscriptions.length === 0) {
              const now = new Date();
              const activePlansFiltered = txnData.filter((t) => {
                if (t.isExpired === true || t.status === "Refunded" || t.status === "Failed") return false;
                if (!t.service || !/^plan subscription:/i.test(t.service)) return false;
                if (t.expiresAt) {
                  const exp = new Date(t.expiresAt);
                  return !Number.isNaN(exp.getTime()) && exp.getTime() > now.getTime();
                }
                if (t.createdAt) {
                  const txDate = new Date(t.createdAt);
                  if (Number.isNaN(txDate.getTime())) return false;
                  const planTitle = t.service.replace(/^plan subscription:\s*/i, "").trim().toLowerCase();
                  const daysValid = (planTitle.includes("annual") || planTitle.includes("year")) ? 365 : 30;
                  return txDate.getTime() + daysValid * 86400000 > now.getTime();
                }
                return false;
              });
              const uniquePlans = [];
              const seenPlans = new Set();
              for (const plan of activePlansFiltered) {
                if (!seenPlans.has(plan.service)) {
                  seenPlans.add(plan.service);
                  uniquePlans.push(plan);
                }
              }
              setActivePlans(uniquePlans);
            }
          }
        }

        setLoading(false);

        fetch(`/api/ai/recommendations?user_id=${encodeURIComponent(currentUserId)}`, { headers: authHdr })

          .then(async (recResp) => {

            if (recResp.ok) {

              const recData = await recResp.json();

              setRecommendations(recData.recommendations || []);

              setRecBasis(recData.basis || "");

            }

          })

          .catch(err => console.error("AI Recommendation fetch failed:", err));

        

      } catch (err) {

        console.error("Dashboard Hydration Error:", err);

        setLoading(false);

      }

    };

    fetchLiveDashboardData();

  }, [navigate, isLoggedIn]);

  const userName = sessionStorage.getItem("userName") || "there";

  const displayFirstName = userName.split(" ")[0];

  const activeBookings = bookings.filter(b =>
    ["Pending", "Upcoming", "Accepted", "Confirmed", "On the Way", "On the way", "Started", "Cancellation Pending"].includes(b.status)
  );

  // Map DB status to human-friendly label
  const statusLabel = (status) => {
    const map = {
      "Pending":              { text: "Waiting for worker",         cls: "status-pending" },
      "Upcoming":             { text: "Scheduled",                  cls: "status-pending" },
      "Accepted":             { text: "Confirmed — worker coming",  cls: "status-accepted" },
      "Confirmed":            { text: "Confirmed",                  cls: "status-accepted" },
      "On the Way":           { text: "Worker on the way",          cls: "status-accepted" },
      "On the way":           { text: "Worker on the way",          cls: "status-accepted" },
      "Started":              { text: "In progress",                cls: "status-accepted" },
      "Completed":            { text: "Service done",               cls: "status-completed" },
      "Paid Out":             { text: "Completed & Paid",           cls: "status-completed" },
      "Cancellation Pending": { text: "Cancellation Pending",       cls: "status-pending" },
      "Refund Declined":      { text: "Refund Declined",            cls: "status-cancelled" },
      "Escrow Declined":      { text: "Escrow Declined",            cls: "status-cancelled" },
      "Cancelled":            { text: "Cancelled",                  cls: "status-cancelled" },
      "Rejected":             { text: "Worker declined",            cls: "status-rejected" },
    };
    return map[status] || { text: status, cls: "status-pending" };
  };

  return (

    <div style={{ minHeight: "100vh" }}>

      <Navbar />

      <div className="dashboard-content" style={{ maxWidth: "100%", width: "100%", margin: "0 auto", padding: "28px clamp(16px, 2.5vw, 36px)", boxSizing: "border-box" }}>

        {/* Greeting Banner */}

        <div className="greeting-banner">

          <div>

            <h2>Welcome back, {displayFirstName}</h2>

            <p>Here's your service overview — bookings, wallet & recommendations</p>

          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>

            <span className="greeting-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FaUserCircle /> Customer Account</span>

            <span className="greeting-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FaWallet /> Wallet: ₹{isLoggedIn ? wallet : "0"}</span>

          </div>

        </div>

        {/* Quick Action Tiles */}

        <div className="quick-actions-row">

          <Link to="/" className="quick-action-tile" id="qa-book">

            <span className="tile-icon"><FaTools /></span>

            <span style={{ fontWeight: 700 }}>Book a Service</span>

            <span className="tile-label">Find workers near you</span>

          </Link>

          <Link to="/my-bookings" className="quick-action-tile" id="qa-bookings">

            <span className="tile-icon"><FaClipboardList /></span>

            <span style={{ fontWeight: 700 }}>My Bookings</span>

            <span className="tile-label">View & manage bookings</span>

          </Link>

          <Link to="/plans-offers" className="quick-action-tile" id="qa-plans">

            <span className="tile-icon"><FaTag /></span>

            <span style={{ fontWeight: 700 }}>Plans & Offers</span>

            <span className="tile-label">Save with subscriptions</span>

          </Link>

          <Link to="/payment" className="quick-action-tile" id="qa-wallet">

            <span className="tile-icon"><FaCreditCard /></span>

            <span style={{ fontWeight: 700 }}>Add Money</span>

            <span className="tile-label">Top up your wallet</span>

          </Link>

        </div>

        {/* 🏷️ MOBILE-FIRST QUICK ACCESS FOR PLANS & OFFERS */}

        {isMobile && (

          <div className="premium-card" style={{

            padding: "20px 24px",

            marginBottom: "32px",

            background: "linear-gradient(135deg, rgba(234, 179, 8, 0.08) 0%, rgba(249, 115, 22, 0.08) 100%)",

            border: "1.5px solid rgba(234, 179, 8, 0.25)",

            boxShadow: "0 10px 20px rgba(0,0,0,0.05)",

            borderRadius: "16px",

            display: "flex",

            flexDirection: "column",

            gap: "16px",

            animation: "fadeIn 0.3s ease-out"

          }}>

            <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>

              <div style={{ width: "48px", height: "48px", borderRadius: "12px", background: "linear-gradient(135deg, #eab308 0%, #f97316 100%)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "20px", color: "white", flexShrink: 0, boxShadow: "0 4px 10px rgba(234, 179, 8, 0.25)" }}><FaTag /></div>

              <div style={{ flex: 1 }}>

                <h3 style={{ margin: "0 0 2px 0", fontSize: "16px", fontWeight: 800, color: "var(--text-main)" }}>

                  Plans & Seasonal Offers

                </h3>

                <p style={{ margin: 0, fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 500, lineHeight: "1.4" }}>

                  {isLoggedIn && activePlans.length > 0 

                    ? `Active Plan: ${activePlans[0].service.replace("Plan Subscription: ", "")}`

                    : "Save big on utilities with active promo codes & subscriptions!"

                  }

                </p>

              </div>

            </div>

            <Link to="/plans-offers" style={{ textDecoration: "none" }}>

                <button 

                className="btn-primary" 

                aria-label="View all plans and seasonal offers on the Plans & Offers page"

                style={{

                  width: "100%",

                  padding: "12px",

                  borderRadius: "10px",

                  border: "none",

                  cursor: "pointer",

                  fontWeight: 700,

                  fontSize: "14px",

                  backgroundColor: "var(--accent)", color: "#1c1917",

                  boxShadow: "0 4px 12px rgba(234, 179, 8, 0.2)",

                  display: "flex",

                  justifyContent: "center",

                  alignItems: "center",

                  gap: "6px",

                  transition: "all 0.2s"

                }}

                onMouseEnter={(e) => {

                  e.currentTarget.style.transform = "translateY(-1px)";

                  e.currentTarget.style.filter = "brightness(1.05)";

                }}

                onMouseLeave={(e) => {

                  e.currentTarget.style.transform = "translateY(0)";

                  e.currentTarget.style.filter = "none";

                }}

              >

                  Explore Plans &amp; Offers
                  <span aria-hidden="true"> →</span>

              </button>

            </Link>

          </div>

        )}

 

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "20px", marginBottom: "32px" }}>

          <div className="premium-card metric-card" ref={walletCardRef} style={{ padding: "22px", display: "flex", alignItems: "center", gap: "18px" }}>

            <div style={{ width: "52px", height: "52px", borderRadius: "12px", background: "linear-gradient(135deg, #6366f1, #4f46e5)", display: "flex", justifyContent: "center", alignItems: "center", color: "white", fontSize: "22px", flexShrink: 0 }}>

              <FaWallet />

            </div>

            <div>

              <p style={{ margin: "0 0 2px 0", color: "var(--text-muted)", fontSize: "var(--fs-xs, 12px)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Wallet Balance</p>

              <h2 style={{ margin: "0 0 2px 0", color: "var(--text-main)", fontSize: "var(--fs-xl, 24px)", fontWeight: 800 }}>₹{isLoggedIn ? wallet.toLocaleString() : "0"}</h2>

              <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)" }}>Available for booking payments</p>

            </div>

          </div>

          <div className="premium-card metric-card" ref={activeCardRef} style={{ padding: "22px", display: "flex", alignItems: "center", gap: "18px" }}>

            <div style={{ width: "52px", height: "52px", borderRadius: "12px", background: "linear-gradient(135deg, var(--success), #059669)", display: "flex", justifyContent: "center", alignItems: "center", color: "white", fontSize: "22px", flexShrink: 0 }}>

              <FaCalendarCheck />

            </div>

            <div>

              <p style={{ margin: "0 0 2px 0", color: "var(--text-muted)", fontSize: "var(--fs-xs, 12px)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Active Bookings</p>

              <h2 style={{ margin: "0 0 2px 0", color: "var(--text-main)", fontSize: "var(--fs-xl, 24px)", fontWeight: 800 }}>{isLoggedIn ? activeBookings.length : "0"}</h2>

              <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)" }}>In progress or confirmed</p>

            </div>

          </div>

          <div className="premium-card metric-card" ref={totalCardRef} style={{ padding: "22px", display: "flex", alignItems: "center", gap: "18px" }}>

            <div style={{ width: "52px", height: "52px", borderRadius: "12px", background: "linear-gradient(135deg, #f59e0b, #d97706)", display: "flex", justifyContent: "center", alignItems: "center", color: "white", fontSize: "22px", flexShrink: 0 }}>

              <FaRegClock />

            </div>

            <div>

              <p style={{ margin: "0 0 2px 0", color: "var(--text-muted)", fontSize: "var(--fs-xs, 12px)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Bookings</p>

              <h2 style={{ margin: "0 0 2px 0", color: "var(--text-main)", fontSize: "var(--fs-xl, 24px)", fontWeight: 800 }}>{isLoggedIn ? bookings.length : "0"}</h2>

              <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)" }}>All-time service requests</p>

            </div>

          </div>

        </div>

        {/* 📍 YOUR LOCATION — Photon Map */}

        <UserLocationMap isLoggedIn={isLoggedIn} />

        {/* 🧠 AI-POWERED PERSONALIZED RECOMMENDATIONS */}

        <div className="premium-card" style={{ 

          padding: "24px", 

          marginBottom: "40px", 

          background: "linear-gradient(135deg, rgba(139, 92, 246, 0.04) 0%, rgba(99, 102, 241, 0.04) 100%)", 

          border: "1.5px solid rgba(139, 92, 246, 0.15)" 

        }}>

          <h3 style={{ margin: "0 0 4px 0", fontSize: "18px", color: "var(--text-main)", display: "flex", alignItems: "center", gap: "8px", fontWeight: 800 }}>

            <FaRobot style={{ color: "var(--primary)" }} /> AI-Recommended Services for You

          </h3>

          <p style={{ margin: "0 0 20px 0", fontSize: "13px", color: "var(--text-muted)", fontWeight: 500 }}>

            {recBasis || "Complementary solutions personalized from your activity"}

          </p>

          {loading ? (

            <SkeletonLoader type="card" count={3} />

          ) : recommendations.length > 0 ? (

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>

                            {recommendations.map((serviceName) => {
                const serviceIconMap = {
                  "Carpentry": FaWrench,
                  "Plumbing": FaWrench,
                  "Electrical": FaBolt,
                  "AC Repair": FaSnowflake,
                  "House Cleaning": FaBroom,
                  "Interior Painting": FaPaintRoller,
                  "Packers & Movers": FaBox,
                  "Doctors & Medical": FaUserMd,
                  "Appliance Repair": FaPlug,
                  "Mechanic": FaCogs,
                  "Events": FaCalendarAlt,
                  "Beauty, Salon & Spa": FaSpa
                };
                const ServiceIcon = serviceIconMap[serviceName] || FaTools;
                return (
                  <button
                    key={serviceName}
                    onClick={() => {
                       localStorage.setItem("voice_query", serviceName);
                       navigate("/");
                    }}
                    aria-label={`Book ${serviceName} service — AI match 98%`}
                    style={{
                      backgroundColor: "var(--bg-card)",
                      border: "1px solid var(--border)",
                      borderRadius: "14px",
                      padding: "20px",
                      textAlign: "center",
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                      boxShadow: "var(--shadow-3d)",
                      width: "100%",
                      fontFamily: "inherit",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = "translateY(-4px)";
                      e.currentTarget.style.borderColor = "var(--primary)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "none";
                      e.currentTarget.style.borderColor = "var(--border)";
                    }}
                  >
                    {/* Decorative icon — hidden from AT */}
                    <div aria-hidden="true" style={{ fontSize: "32px", marginBottom: "10px", color: "var(--primary)", display: "flex", justifyContent: "center" }}>
                      <ServiceIcon />
                    </div>
                    <h4 style={{ margin: "0 0 6px 0", fontSize: "15px", color: "var(--text-main)" }}>{serviceName}</h4>

                    {/* Badge: solid bg ensures ≥4.5:1 contrast (WCAG 1.4.3 ✓) */}
                    <span style={{ fontSize: "11px", fontWeight: "bold", color: "var(--primary)", backgroundColor: "var(--primary-light)", padding: "4px 8px", borderRadius: "10px" }}>
                      Match 98%
                    </span>

                  </button>

                );

              })}

            </div>

          ) : (

            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-muted)" }}>Explore services on the home page to populate recommendations.</p>

          )}

        </div>

 

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "30px" }}>

          <div className="premium-card" style={{ padding: "24px" }}>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>

              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 800, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "8px" }}><FaClipboardList style={{ color: "var(--primary)" }} /> Recent Bookings</h3>

              {isLoggedIn && <Link to="/my-bookings" aria-label="View all your bookings" style={{ color: "var(--primary)", fontSize: "13px", fontWeight: 600, textDecoration: "none" }}>View All <span aria-hidden="true">→</span></Link>}

            </div>

            {!isLoggedIn ? (

              <div className="empty-state">

                <span className="empty-state-icon"><FaLock style={{ color: "var(--text-muted)" }} /></span>

                <h3>Login to see your bookings</h3>

                <p>Sign in as a customer to schedule and manage service bookings.</p>

                <button onClick={() => navigate("/login")}>Login Now</button>

              </div>

            ) : loading ? (

              <SkeletonLoader type="list" count={2} />

            ) : bookings.length > 0 ? (

              <div
                className="custom-scrollbar"
                role="region"
                aria-label="Recent bookings list"
                tabIndex={0}
                style={{ display: "flex", flexDirection: "column", gap: "14px", maxHeight: "280px", overflowY: "auto", paddingRight: "6px" }}
              >

                {bookings.map(b => {

                  const sl = statusLabel(b.status);

                  return (

                    <div key={b._id || b.id} className="dashboard-list-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "14px", borderBottom: "1px solid var(--border-color)" }}>

                      <div>

                        <p style={{ margin: "0 0 3px 0", fontWeight: 700, color: "var(--text-main)", fontSize: "14px" }}>{b.service}</p>

                        <p style={{ margin: 0, fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)" }}>{b.date || "Scheduled"} • {b.workerName || "Worker assigned soon"}</p>

                      </div>

                      <span className={`booking-status-pill ${sl.cls}`}>{sl.text}</span>

                    </div>

                  );

                })}

              </div>

            ) : (

              <div className="empty-state">

                <span className="empty-state-icon"><FaClipboardList style={{ color: "var(--text-muted)" }} /></span>

                <h3>No bookings yet</h3>

                <p>Book your first service to see it here.</p>

                <Link to="/">Book a Service →</Link>

              </div>

            )}

          </div>

          <div className="premium-card" style={{ padding: "24px" }}>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>

              <h3 style={{ margin: 0, fontSize: "18px", color: "var(--text-main)" }}>Recent Transactions</h3>

              {isLoggedIn && <Link to="/payment" style={{ color: "var(--primary)", fontSize: "14px", fontWeight: "500", textDecoration: "none" }}>Manage Wallet</Link>}

            </div>

            {!isLoggedIn ? (

              <div style={{ textAlign: "center", padding: "30px 10px", color: "var(--text-muted)" }}>

                <div style={{ fontSize: "28px", color: "var(--text-muted)", display: "flex", justifyContent: "center", marginBottom: "8px" }}><FaWallet /></div>

                <h4 style={{ margin: "12px 0 6px 0", color: "var(--text-main)", fontWeight: 700 }}>Statements Locked</h4>

                <p style={{ fontSize: "var(--fs-xs, 12px)", margin: "0 0 16px 0", lineHeight: "1.4" }}>Sign in with a customer account to top-up wallet balances and view invoice logs.</p>

                <button onClick={() => navigate("/login")} className="btn-secondary" style={{ padding: "8px 16px", fontSize: "var(--fs-xs, 12px)", cursor: "pointer", fontWeight: 700 }}>Login Now</button>

              </div>

            ) : transactions.length > 0 ? (

              <div
                className="custom-scrollbar"
                role="region"
                aria-label="Recent transactions list"
                tabIndex={0}
                style={{ display: "flex", flexDirection: "column", gap: "16px", maxHeight: "300px", overflowY: "auto", paddingRight: "8px" }}
              >

                {transactions.map(t => (

                  <div key={t._id || t.id} className="dashboard-list-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "16px", borderBottom: "1px solid var(--border)" }}>

                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>

                      <div style={{ width: "40px", height: "40px", borderRadius: "50%", backgroundColor: "var(--bg-subtle)", display: "flex", justifyContent: "center", alignItems: "center", fontSize: "18px" }}>

                        <FaWallet style={{ color: "var(--primary)", fontSize: "16px" }} />

                      </div>

                      <div>

                        <p style={{ margin: "0 0 4px 0", fontWeight: "500", color: "var(--text-main)" }}>{t.service}</p>

                        <p style={{ margin: 0, fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)" }}>{t.date || (t.createdAt ? new Date(t.createdAt).toLocaleDateString() : "")} • {t.method}</p>

                      </div>

                    </div>

                    <p style={{ 

                      margin: 0, 

                      fontWeight: "600", 

                      color: (t.status === "Refunded" || t.status === "Added" || t.method === "Cashback" || t.method === "Reward" || t.method === "Wallet Topup") ? "var(--text-success)" : "var(--text-main)" 

                    }}>

                      {(t.status === "Refunded" || t.status === "Added" || t.method === "Cashback" || t.method === "Reward" || t.method === "Wallet Topup") ? "+" : "-"}₹{Number(t.amount || 0).toLocaleString("en-IN")}

                    </p>

                  </div>

                ))}

              </div>

            ) : (

              <p style={{ color: "var(--text-muted)", fontSize: "14px" }}>No recent transactions.</p>

            )}

          </div>

          <div className="premium-card" style={{ padding: "24px" }}>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>

              <h3 style={{ margin: 0, fontSize: "18px", color: "var(--text-main)" }}>Manage Plans</h3>

              <Link to="/plans-offers" aria-label="Explore subscription plans and offers" style={{ color: "var(--primary)", fontSize: "14px", fontWeight: "500", textDecoration: "none" }}>Explore Plans</Link>

            </div>

            {!isLoggedIn ? (

              <div style={{ textAlign: "center", padding: "30px 10px", color: "var(--text-muted)" }}>

                <div style={{ fontSize: "28px", color: "#eab308", display: "flex", justifyContent: "center", marginBottom: "8px" }}><FaStar /></div>

                <h4 style={{ margin: "12px 0 6px 0", color: "var(--text-main)", fontWeight: 700 }}>Subscriptions Locked</h4>

                <p style={{ fontSize: "var(--fs-xs, 12px)", margin: "0 0 16px 0", lineHeight: "1.4" }}>Sign in with a customer account to unlock seasonal coupons and service packages.</p>

                <button onClick={() => navigate("/login")} className="btn-secondary" style={{ padding: "8px 16px", fontSize: "var(--fs-xs, 12px)", cursor: "pointer", fontWeight: 700 }}>Login Now</button>

              </div>

            ) : activePlans.length > 0 ? (

              <div
                className="custom-scrollbar"
                role="region"
                aria-label="Active subscription plans list"
                tabIndex={0}
                style={{ display: "flex", flexDirection: "column", gap: "16px", maxHeight: "300px", overflowY: "auto", paddingRight: "8px" }}
              >

                {activePlans.map(p => (

                  <div key={p._id || p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "16px", borderBottom: "1px solid var(--border)" }}>

                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>

                      <div style={{ width: "40px", height: "40px", borderRadius: "50%", backgroundColor: "var(--bg-subtle)", display: "flex", justifyContent: "center", alignItems: "center", fontSize: "18px" }}>

                        ⭐

                      </div>

                      <div>

                        <p style={{ margin: "0 0 4px 0", fontWeight: "600", color: "var(--text-main)" }}>{p.service.replace("Plan Subscription: ", "")}</p>

                        <p style={{ margin: 0, fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)" }}>Subscribed on {p.date || new Date(p.createdAt).toLocaleDateString()}</p>

                      </div>

                    </div>

                    <span style={{ padding: "6px 12px", borderRadius: "20px", fontSize: "var(--fs-xs, 12px)", fontWeight: "600", backgroundColor: "var(--success-light)", color: "var(--success)" }}>

                      Active

                    </span>

                  </div>

                ))}

              </div>

            ) : (

              <p style={{ color: "var(--text-muted)", fontSize: "14px" }}>You have not subscribed to any plans yet.</p>

            )}

          </div>

        </div>

        {isLoggedIn && (

          <>

            <div style={{ marginTop: "40px" }} />

            <SecurityLogs userId={sessionStorage.getItem("userId")} limit={5} />

          </>

        )}

        <div style={{ marginTop: "40px", display: "flex", justifyContent: "center" }}>

          <Link to="/support">

            <button className="btn-secondary" style={{ display: "flex", alignItems: "center", gap: "8px", padding: "12px 24px" }}>

              <FaHeadset /> Get Support

            </button>

          </Link>

        </div>

      </div>

      {/* 🚨 FLOATING SOS BUTTON — proper <button> for keyboard & screen reader access */}

      <button

        onClick={startSosCountdown}
        aria-label="Trigger SOS emergency alert"
        title="SOS Emergency Alert"

        style={{

          position: "fixed",

          bottom: "20px",

          left: "20px",

          width: "60px",

          height: "60px",

          borderRadius: "50%",

          background: "linear-gradient(135deg, var(--danger) 0%, #b91c1c 100%)",

          boxShadow: "0 8px 24px rgba(239, 68, 68, 0.4)",

          display: "flex",

          justifyContent: "center",

          alignItems: "center",

          cursor: "pointer",

          zIndex: 999,

          color: "white",

          fontSize: "22px",

          fontWeight: "bold",

          border: "2px solid white",

          animation: "pulse-sos-btn 1.5s infinite"

        }}

      >

        <span aria-hidden="true">🆘</span>

      </button>

      {/* 🛑 FULLSCREEN SOS COUNTDOWN & ALERT OVERLAY */}

      {sosActive && (

        <div style={{

          position: "fixed",

          top: 0, left: 0, right: 0, bottom: 0,

          backgroundColor: "rgba(15, 23, 42, 0.95)",

          display: "flex",

          justifyContent: "center",

          alignItems: "center",

          zIndex: 9999,

          fontFamily: "'Outfit', sans-serif",

          animation: "fadeIn 0.2s ease-out forwards"

        }}>

          <div style={{

            maxWidth: "420px",

            width: "90%",

            backgroundColor: "var(--bg-card)",

            borderRadius: "24px",

            padding: "32px",

            textAlign: "center",

            boxShadow: "0 25px 50px -12px rgba(239, 68, 68, 0.25)",

            border: "3px solid var(--danger)",

            animation: "scaleUp 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)"

          }}>

            {!sosTriggered ? (

              <div>

                <div style={{

                  width: "90px",

                  height: "90px",

                  borderRadius: "50%",

                  backgroundColor: "rgba(239, 68, 68, 0.1)",

                  color: "var(--danger)",

                  fontSize: "42px",

                  display: "flex",

                  justifyContent: "center",

                  alignItems: "center",

                  margin: "0 auto 20px",

                  animation: "pulse-sos-shield 1s infinite alternate" }}>
                  <FaShieldAlt />
                </div>

                <h2 style={{ margin: "0 0 10px 0", fontSize: "var(--fs-xl, 24px)", fontWeight: 800, color: "var(--text-main)" }}>

                  Emergency Action Triggered

                </h2>

                <p style={{ margin: "0 0 24px 0", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.5 }}>

                  Sending your emergency SOS signal with live GPS coordinates in:

                </p>

                <div style={{

                  fontSize: "72px",

                  fontWeight: 900,

                  color: "var(--danger)",

                  margin: "20px 0",

                  fontVariantNumeric: "lining-nums"

                }}>

                  {sosCountdown}

                </div>

                <button

                  onClick={cancelSos}

                  style={{

                    backgroundColor: "var(--bg-card-hover)",

                    color: "var(--text-secondary)",

                    border: "1.5px solid #cbd5e1",

                    padding: "14px 28px",

                    borderRadius: "14px",

                    fontWeight: 700,

                    cursor: "pointer",

                    width: "100%",

                    fontSize: "15px",

                    boxShadow: "none",

                    transform: "none"

                  }}

                >

                  Cancel Emergency Alert

                </button>

              </div>

            ) : (

              <div>

                <div style={{

                  width: "90px",

                  height: "90px",

                  borderRadius: "50%",

                  backgroundColor: "var(--danger)",

                  color: "white",

                  fontSize: "42px",

                  display: "flex",

                  justifyContent: "center",

                  alignItems: "center",

                  margin: "0 auto 20px",

                  boxShadow: "0 0 20px rgba(239,68,68,0.4)" }}>
                  <FaExclamationTriangle />
                </div>

                <h2 style={{ margin: "0 0 10px 0", fontSize: "23px", fontWeight: 900, color: "var(--danger)" }}>

                  EMERGENCY SIGNAL ACTIVE

                </h2>

                <p style={{ margin: "0 0 24px 0", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.5, fontWeight: 500 }}>

                  Responders are matching your coordinates. Please remain calm. Local police and ambulance channels are primed.

                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "20px" }}>

                  <a

                    href="tel:112"

                    style={{

                      display: "flex",

                      alignItems: "center",

                      justifyContent: "center",

                      gap: "10px",

                      backgroundColor: "var(--danger)",

                      color: "white",

                      padding: "14px",

                      borderRadius: "12px",

                      textDecoration: "none",

                      fontWeight: 800,

                      boxShadow: "0 4px 12px rgba(239, 68, 68, 0.2)"

                    }}

                  >

                    Call National Police (112)

                  </a>

                  <a

                    href="tel:108"

                    style={{

                      display: "flex",

                      alignItems: "center",

                      justifyContent: "center",

                      gap: "10px",

                      backgroundColor: "var(--primary)", color: "#ffffff",

                      padding: "14px",

                      borderRadius: "12px",

                      textDecoration: "none",

                      fontWeight: 800,

                      boxShadow: "0 4px 12px rgba(74, 95, 193, 0.2)"

                    }}

                  >

                    Call Medical Response (108)

                  </a>

                </div>

                <button

                  onClick={() => setSosActive(false)}

                  style={{

                    backgroundColor: "var(--bg-card-hover)",

                    color: "var(--text-secondary)",

                    border: "none",

                    padding: "12px 20px",

                    borderRadius: "10px",

                    fontWeight: 700,

                    cursor: "pointer",

                    fontSize: "14px",

                    width: "100%",

                    boxShadow: "none",

                    transform: "none"

                  }}

                >

                  Dismiss Panel

                </button>

              </div>

            )}

          </div>

        </div>

      )}

      {/* Styled SOS keyframe definitions */}

      <style>{`

        @keyframes pulse-sos-btn {

          0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }

          70% { box-shadow: 0 0 0 15px rgba(239, 68, 68, 0); }

          100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }

        }

        @keyframes pulse-sos-shield {

          from { transform: scale(1); box-shadow: 0 0 5px rgba(239,68,68,0.2); }

          to { transform: scale(1.1); box-shadow: 0 0 20px rgba(239,68,68,0.5); }

        }

        @keyframes scaleUp {

          from { transform: scale(0.9); opacity: 0; }

          to { transform: scale(1); opacity: 1; }

        }

      `}</style>

    </div>

  );

}

export default UserDashboard;

