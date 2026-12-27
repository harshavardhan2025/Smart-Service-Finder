import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { FaMapMarkerAlt, FaStar, FaRoute, FaSearch } from "react-icons/fa";
import { filterWorkersClientSide } from "../utils/workerService";
import { parsePrice } from "../utils/common";
import SkeletonLoader from "./SkeletonLoader";

function getShortLocation(fullAddress) {
  const storedCity = localStorage.getItem("userCity");
  if (storedCity) return storedCity.toLowerCase().trim();
  if (!fullAddress) return "";
  return fullAddress.split(",")[0].trim().toLowerCase();
}

const formatLocationLabel = (loc) => {
  if (!loc) return "Nearby";
  const parts = String(loc).split(",").map((p) => p.trim()).filter(Boolean);
  return parts.length > 2 ? parts.slice(0, 2).join(", ") : parts.join(", ");
};

const formatINR = (val, fallback = 350) => {
  const num = parsePrice(val, fallback);
  return `₹${Math.round(num).toLocaleString("en-IN")}`;
};

function WorkerCarousel({
  searchedLocation,
  userCoords,
  flat = false,
  excludeEmail = "",
  sortBy = "rating",
  title = "",
  subtitle = "",
  accentColor = "rgba(30, 77, 87, 0.04)",
  accentBorder = "var(--border-color)",
}) {
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(!!(searchedLocation || userCoords));

  useEffect(() => {
    if (!searchedLocation && !userCoords) {
      setWorkers([]);
      setLoading(false);
      return;
    }
    setWorkers([]);
    setLoading(true);

    const load = async () => {
      try {
        const locationKey = getShortLocation(searchedLocation);
        const results = await filterWorkersClientSide(userCoords, locationKey);
        if (Array.isArray(results)) setWorkers(results);
      } catch (e) {
        console.error("WorkerCarousel fetch failed", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [searchedLocation, userCoords]);

  const sorted = [...workers]
    .filter((w) => !excludeEmail || (w.email || "").toLowerCase() !== excludeEmail.toLowerCase())
    .sort((a, b) => {
      const pA = parsePrice(a.price, 999999);
      const pB = parsePrice(b.price, 999999);
      const rA = Number(a.rating) || 0;
      const rB = Number(b.rating) || 0;
      if (sortBy === "price") {
        // Put well-rated affordable picks first; push low-rated (<3★) behind comparable picks
        if (rA >= 3 && rB < 3) return -1;
        if (rB >= 3 && rA < 3) return 1;
        return pA - pB || rB - rA;
      }
      return rB - rA || pA - pB;
    })
    .slice(0, 16);

  const containerStyle = flat
    ? { padding: 0 }
    : {
        padding: "20px 24px",
        margin: "14px 0",
        background: `linear-gradient(135deg, ${accentColor} 0%, transparent 100%)`,
        borderTop: `1px solid ${accentBorder}`,
        borderBottom: `1px solid ${accentBorder}`,
      };

  return (
    <div className="fade-in" style={containerStyle}>
      {!flat && title && (
        <>
          <h2 style={{ margin: "0 0 4px 0", color: "var(--text-main)", fontWeight: 800, fontSize: "19px" }}>{title}</h2>
          {subtitle && <p style={{ color: "var(--text-muted)", marginBottom: "12px", fontSize: "13.5px" }}>{subtitle}</p>}
        </>
      )}

      <div className="scroll-rail-fade">
        <div
          className="horizontal-scroll-container custom-scrollbar"
          style={{
            display: "flex",
            overflowX: "auto",
            gap: "16px",
            padding: "4px 2px 12px 2px",
            scrollSnapType: "x proximity",
          }}
        >
          {loading ? (
            <SkeletonLoader type="card" count={4} />
          ) : sorted.length === 0 ? (
            <div
              className="premium-card"
              style={{
                minWidth: "240px",
                padding: "28px 20px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                color: "var(--text-muted)",
              }}
            >
              <FaSearch size={22} style={{ marginBottom: "10px", opacity: 0.6 }} />
              <p style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "var(--text-main)" }}>No professionals found</p>
              <p style={{ margin: "4px 0 0 0", fontSize: "12.5px" }}>Try expanding or switching your city.</p>
            </div>
          ) : (
            sorted.map((worker) => {
              const ratingVal = Number(worker.rating);
              const ratingDisplay = Number.isFinite(ratingVal) ? ratingVal.toFixed(1) : "New";
              const cleanName = String(worker.name || "Service Expert").replace(/\.+$/, "");
              const distVal = typeof worker.distanceKm === "number" && Number.isFinite(worker.distanceKm)
                ? (worker.distanceKm < 0.5 ? "< 0.5 km" : `${worker.distanceKm} km`)
                : null;

              return (
                <div
                  key={worker._id || worker.id || cleanName}
                  className="premium-card worker-card"
                  style={{
                    flex: "0 0 248px",
                    minWidth: "248px",
                    padding: "18px",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: "12px",
                    scrollSnapAlign: "start",
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                      <h3
                        className="line-clamp-1"
                        title={cleanName}
                        style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--text-main)", flex: 1 }}
                      >
                        {cleanName}
                      </h3>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "3px",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          fontSize: "12px",
                          fontWeight: 700,
                          backgroundColor: ratingVal >= 4 ? "var(--accent-soft)" : "var(--bg-subtle)",
                          color: ratingVal >= 4 ? "var(--accent-text)" : "var(--text-secondary)",
                          flexShrink: 0,
                        }}
                      >
                        <FaStar size={10} style={{ color: "var(--accent)" }} />
                        {ratingDisplay}
                      </span>
                    </div>

                    <p className="line-clamp-1" style={{ margin: 0, fontSize: "13px", fontWeight: 500, color: "var(--text-muted)" }}>
                      {worker.service || "Home Service"}
                    </p>

                    <div
                      className="line-clamp-1"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "5px",
                        fontSize: "12.5px",
                        color: "var(--text-secondary)",
                        marginTop: "2px",
                      }}
                    >
                      <FaMapMarkerAlt size={11} style={{ color: "var(--primary)", flexShrink: 0 }} />
                      <span className="line-clamp-1">{formatLocationLabel(worker.city || worker.location)}</span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginTop: "6px", flexWrap: "wrap" }}>
                      {distVal ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            backgroundColor: "var(--info-light)",
                            color: "var(--text-info)",
                            border: "1px solid var(--info-border)",
                            borderRadius: "999px",
                            padding: "3px 9px",
                            fontSize: "11.5px",
                            fontWeight: 700,
                          }}
                        >
                          <FaRoute size={10} /> {distVal}
                        </span>
                      ) : <span />}
                      <span className="price-badge">{formatINR(worker.price, 350)}</span>
                    </div>
                  </div>

                  <Link
                    to="/worker"
                    onClick={() => localStorage.setItem("selected_worker", JSON.stringify(worker))}
                    style={{ textDecoration: "none", display: "block" }}
                  >
                    <button
                      type="button"
                      className="btn-primary"
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        fontSize: "13.5px",
                        borderRadius: "10px",
                        background: "var(--primary)",
                        color: "#ffffff",
                      }}
                    >
                      Book Now
                    </button>
                  </Link>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default WorkerCarousel;
