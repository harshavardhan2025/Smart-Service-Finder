import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { ServiceIcon } from "../components/OfficialIcon";
import {
  FaArrowLeft,
  FaStar,
  FaMapMarkerAlt,
  FaCheckCircle,
  FaBolt,
  FaClock,
  FaLock,
  FaShieldAlt,
  FaTools,
  FaArrowRight,
} from "react-icons/fa";

function WorkerProfile() {
  const navigate = useNavigate();

  const worker = (() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("selected_worker") || "null");
      if (parsed && typeof parsed === "object") return parsed;
    } catch {}
    return {
      name: "Service Professional",
      service: "Home Service",
      rating: 4.5,
      distance: "1.0 km",
      city: "Kakinada",
      price: 350,
    };
  })();

  const isCustomer =
    Boolean(sessionStorage.getItem("userId")) &&
    sessionStorage.getItem("userRole") === "user";

  const calculatedPrice =
    worker.price ||
    (worker.service?.includes("Carpentry")
      ? 399
      : worker.service?.includes("Plumbing")
        ? 299
        : worker.service?.includes("Doctors")
          ? 599
          : 349);

  const formattedPrice = Math.round(
    Number(String(calculatedPrice).replace(/[^\d.]/g, "")) || 350
  ).toLocaleString("en-IN");

  const getResponseTime = (distanceKm) => {
    if (distanceKm === undefined) return "< 15 mins";
    if (distanceKm < 1) return "< 15 mins";
    if (distanceKm < 3) return "< 30 mins";
    if (distanceKm < 8) return "< 45 mins";
    return "< 60 mins";
  };

  const distanceLabel =
    worker.distanceKm !== undefined
      ? worker.distanceKm < 0.5
        ? "< 0.5 km"
        : `${worker.distanceKm} km`
      : worker.distance || "1.0 km";

  const shortCity = String(worker.city || worker.location || "Nearby")
    .split(",")[0]
    .trim();

  const handleInitiateBooking = () => {
    const userId = sessionStorage.getItem("userId");
    const userRole = sessionStorage.getItem("userRole");
    if (!userId || userRole !== "user") {
      if (userId) {
        alert(
          "Customer Account Required!\n\nLogging you out now. Please log in with a customer account to schedule bookings."
        );
        sessionStorage.clear();
        localStorage.removeItem("userLocation");
        localStorage.removeItem("userCity");
        localStorage.removeItem("userCoordsLat");
        localStorage.removeItem("userCoordsLng");
      } else {
        alert(
          "Sign-in Required!\n\nPlease login first to reserve this worker and complete the service schedule."
        );
      }
      navigate("/login");
      return;
    }
    navigate("/booking");
  };

  const getInitials = (name) => {
    if (!name) return "?";
    const cleanParts = String(name)
      .split(" ")
      .filter((p) => p && !/^(dr|mr|ms|mrs)\.?$/i.test(p));
    if (cleanParts.length === 0) return String(name).charAt(0).toUpperCase();
    if (cleanParts.length === 1) return cleanParts[0].charAt(0).toUpperCase();
    return (cleanParts[0].charAt(0) + cleanParts[1].charAt(0)).toUpperCase();
  };

  const cleanName = String(worker.name || "Service Professional").replace(/\.+$/, "");

  const metrics = [
    {
      label: "Service",
      value: worker.service || "Home Service",
      icon: <ServiceIcon name={worker.service} size={13} style={{ color: "var(--primary)" }} />,
    },
    {
      label: "Location",
      value: `${distanceLabel} · ${shortCity}`,
      icon: <FaMapMarkerAlt size={13} style={{ color: "var(--primary)" }} />,
    },
    {
      label: "Rating",
      value: `${worker.rating || "4.5"} / 5.0`,
      icon: <FaStar size={13} style={{ color: "var(--accent)" }} />,
    },
    {
      label: "Arrival",
      value: getResponseTime(worker.distanceKm),
      icon: <FaBolt size={12} style={{ color: "var(--success)" }} />,
    },
  ];

  const guarantees = [
    {
      icon: <FaShieldAlt size={13} style={{ color: "var(--success)" }} />,
      text: "Background-verified & certified professional",
    },
    {
      icon: <FaTools size={12} style={{ color: "var(--primary)" }} />,
      text: "Equipped with modern, sanitized tools",
    },
    {
      icon: <FaClock size={13} style={{ color: "var(--accent-text)" }} />,
      text: "On-time service arrival guarantee",
    },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-main)", fontFamily: "var(--font-sans)" }}>
      <Navbar />

      <div style={{ maxWidth: "560px", width: "100%", margin: "0 auto", padding: "28px 16px 56px", boxSizing: "border-box" }}>
        {/* Back Link */}
        <Link
          to="/"
          style={{
            color: "var(--text-secondary)",
            textDecoration: "none",
            fontSize: "13.5px",
            fontWeight: 600,
            display: "inline-flex",
            alignItems: "center",
            gap: "7px",
            marginBottom: "18px",
          }}
        >
          <FaArrowLeft size={11} /> Back to Services
        </Link>

        {/* Main Card */}
        <div
          style={{
            background: "var(--bg-card)",
            borderRadius: "20px",
            border: "1px solid var(--border-color)",
            boxShadow: "0 8px 32px -12px rgba(15, 23, 42, 0.14)",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              background: "var(--hero-bg)",
              padding: "26px 26px 24px",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "60px",
                height: "60px",
                borderRadius: "16px",
                background: "rgba(255, 255, 255, 0.14)",
                border: "1.5px solid rgba(255, 255, 255, 0.28)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "20px",
                fontWeight: 800,
                color: "#ffffff",
                flexShrink: 0,
                letterSpacing: "0.02em",
              }}
            >
              {getInitials(cleanName)}
            </div>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "4px" }}>
                <h1 style={{ margin: 0, fontSize: "21px", fontWeight: 800, color: "#ffffff", letterSpacing: "-0.02em", lineHeight: 1.2 }}>
                  {cleanName}
                </h1>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                <span style={{ fontSize: "13.5px", color: "var(--hero-subtext)", fontWeight: 500 }}>
                  {worker.service || "Home Service"}
                </span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#d1fae5",
                    background: "rgba(16, 185, 129, 0.2)",
                    border: "1px solid rgba(52, 211, 153, 0.35)",
                    padding: "2px 8px",
                    borderRadius: "999px",
                  }}
                >
                  <FaCheckCircle size={10} /> Verified
                </span>
              </div>
            </div>
          </div>

          {/* Body */}
          <div style={{ padding: "24px 26px 26px" }}>
            {/* 2x2 Metric Tiles */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "20px" }}>
              {metrics.map((m) => (
                <div
                  key={m.label}
                  style={{
                    background: "var(--bg-subtle)",
                    border: "1px solid var(--border-color)",
                    borderRadius: "12px",
                    padding: "12px 14px",
                    minWidth: 0,
                  }}
                >
                  <div style={{ fontSize: "11px", fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "5px" }}>
                    {m.label}
                  </div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {m.icon}
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{m.value}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Clean Rate Row */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "14px 18px",
                borderRadius: "14px",
                background: "var(--primary-light)",
                border: "1px solid var(--border-color)",
                marginBottom: "22px",
                gap: "12px",
              }}
            >
              <div>
                <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)" }}>
                  Standard Visit Rate
                </div>
                <div style={{ fontSize: "11.5px", color: "var(--text-muted)", fontWeight: 500 }}>
                  Transparent upfront pricing
                </div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <span style={{ fontSize: "24px", fontWeight: 800, color: "var(--primary)", letterSpacing: "-0.02em" }}>
                  ₹{formattedPrice}
                </span>
                <span style={{ fontSize: "12.5px", color: "var(--text-muted)", fontWeight: 500, marginLeft: "3px" }}>
                  / visit
                </span>
              </div>
            </div>

            {/* Guarantees */}
            <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "18px", marginBottom: "22px" }}>
              <div style={{ fontSize: "11.5px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "12px" }}>
                Workzy Guarantees
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {guarantees.map((g) => (
                  <div key={g.text} style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "13.5px", color: "var(--text-secondary)", fontWeight: 500 }}>
                    <span style={{ width: "26px", height: "26px", borderRadius: "8px", background: "var(--bg-subtle)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {g.icon}
                    </span>
                    <span>{g.text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Primary CTA */}
            <button
              type="button"
              onClick={handleInitiateBooking}
              style={{
                width: "100%",
                height: "46px",
                borderRadius: "12px",
                border: "none",
                background: "var(--primary)",
                color: "var(--text-inverse)",
                fontSize: "14.5px",
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                boxShadow: "none",
                transition: "filter 0.15s ease",
                fontFamily: "var(--font-sans)",
              }}
            >
              {isCustomer ? (
                <>Proceed to Booking <FaArrowRight size={12} /></>
              ) : (
                <><FaLock size={12} /> Login to Book & Schedule</>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WorkerProfile;
