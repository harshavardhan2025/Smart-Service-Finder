import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  FaUserCircle,
  FaCheckCircle,
  FaUserEdit,
  FaWallet,
  FaPlus,
  FaCrown,
  FaIdCard,
  FaUser,
  FaMapMarkerAlt,
  FaEnvelope,
  FaPhone,
  FaUserTag,
  FaLock,
  FaSave,
  FaReceipt,
  FaCalendarAlt,
  FaChevronDown,
  FaChevronUp,
  FaLink,
  FaClipboardList,
  FaGift,
  FaHeadset,
  FaCreditCard,
  FaTimes
} from "react-icons/fa";
import { ServiceIcon } from "../components/OfficialIcon";
import { getWalletBalance, addToWallet, syncWalletFromServer, setWalletBalance } from "../utils/wallet";

const STATUS_STYLE = {
  Paid:      { color: "var(--text-success)", bg: "var(--success-light)" },
  Pending:   { color: "var(--text-warning)", bg: "var(--warning-light)" },
  Refunded:  { color: "var(--text-info)", bg: "var(--info-light)" },
  Completed: { color: "var(--text-success)", bg: "var(--success-light)" }
};

const defaultProfile = {
  name: sessionStorage.getItem("userName") || "Verified User",
  email: "user@example.com",
  phone: "Not Provided",
  role: "Customer",
  location: "Available Offline",
  memberSince: "Joined 2026"
};

function Profile() {
  const [profile, setProfile] = useState(defaultProfile);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(defaultProfile);
  const [toast, setToast] = useState("");
  const [expandedTxn, setExpandedTxn] = useState(null);
  const [showAllTxn, setShowAllTxn] = useState(false);

  const [walletBal, setWalletBal] = useState(getWalletBalance());
  const [txnHistory, setTxnHistory] = useState([]);
  const [showAddMoneyModal, setShowAddMoneyModal] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState(500);
  const [topUpProcessing, setTopUpProcessing] = useState(false);

  const currentUsr = sessionStorage.getItem("userName") || "Verified User";

  const fetchUserProfile = async () => {
    try {
      const token = sessionStorage.getItem("authToken");
      if (!token) return;
      const resp = await fetch("/api/users/me", {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (resp.ok) {
        const user = await resp.json();
        const p = {
          name: user.name || sessionStorage.getItem("userName") || "Verified User",
          email: user.email || sessionStorage.getItem("userEmail") || "user@example.com",
          phone: user.phone || "Not Provided",
          role: user.role || "Customer",
          location: user.city || "Kakinada, Andhra Pradesh, India",
          memberSince: "Joined 2026"
        };
        setProfile(p);
        setDraft(p);
        if (user.walletBalance !== undefined && !isNaN(user.walletBalance)) {
          setWalletBalance(user.walletBalance);
          setWalletBal(user.walletBalance);
        }
      }
    } catch (err) {
      console.error("Failed to load user profile", err);
    }
  };

  const fetchUserData = async () => {
    try {
      const currentBal = await syncWalletFromServer();
      setWalletBal(currentBal);

      const token = sessionStorage.getItem("authToken") || "";
      if (!token) return;
      const resp = await fetch(`/api/transactions?user=${encodeURIComponent(currentUsr)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data)) setTxnHistory(data);
      }
    } catch (err) { console.error("Profile ledger load fail"); }
  };

  useEffect(() => {
    fetchUserProfile();
    fetchUserData();
    const handleWalletUpdate = () => {
      setWalletBal(getWalletBalance());
      fetchUserData();
    };
    window.addEventListener("walletUpdated", handleWalletUpdate);
    return () => window.removeEventListener("walletUpdated", handleWalletUpdate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConfirmAddMoney = async () => {
    setShowAddMoneyModal(false);
    showToast("Wallet top-ups require verified payment gateway confirmation or Admin credit.");
  };

  const PREVIEW_COUNT = 2;
  const visibleTxns = showAllTxn ? txnHistory : txnHistory.slice(0, PREVIEW_COUNT);
  const hiddenCount = txnHistory.length - PREVIEW_COUNT;

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const handleSave = async () => {
    if (!draft.name?.trim()) {
      showToast("Full Name cannot be empty!");
      return;
    }
    if (!draft.location?.trim()) {
      showToast("Location cannot be empty!");
      return;
    }
    try {
      const token = sessionStorage.getItem("authToken");
      const userId = sessionStorage.getItem("userId");
      if (token && userId) {
        const resp = await fetch(`/api/users/${userId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          },
          body: JSON.stringify({
            name: draft.name.trim(),
            city: draft.location.trim()
          })
        });
        if (resp.ok) {
          const updated = {
            ...profile,
            name: draft.name.trim(),
            location: draft.location.trim()
          };
          setProfile(updated);
          setDraft(updated);
          setEditing(false);
          showToast("Name and Location updated successfully!");
          
          // Sync sessions
          sessionStorage.setItem("userName", draft.name.trim());
          sessionStorage.setItem("userCity", draft.location.trim());
          localStorage.setItem("userLocation", draft.location.trim());
          localStorage.setItem("userCity", draft.location.trim());
          const authSession = JSON.parse(localStorage.getItem("authSession") || "{}");
          authSession.userName = draft.name.trim();
          authSession.userCity = draft.location.trim();
          localStorage.setItem("authSession", JSON.stringify(authSession));
          
          // Dispatch event to refresh Navbar instantly
          window.dispatchEvent(new Event("storage"));
        } else {
          const errData = await resp.json();
          showToast(`Update failed: ${errData.error || "Please try again."}`);
        }
      } else {
        const updated = { ...profile, name: draft.name.trim(), location: draft.location.trim() };
        setProfile(updated);
        setDraft(updated);
        setEditing(false);
        showToast("Profile updated locally!");
      }
    } catch (err) {
      showToast("Network error updating profile.");
    }
  };

  const handleCancel = () => {
    setDraft(profile);
    setEditing(false);
  };

  const initials = profile.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "var(--bg-card-hover)",
        fontFamily: "'Inter', 'Segoe UI', sans-serif"
      }}
    >
      {/* Toast */}
      {toast && (
        <div
          style={{
            position: "fixed",
            top: "20px",
            right: "20px",
            backgroundColor: "var(--primary)", color: "#ffffff",
            padding: "14px 20px",
            borderRadius: "10px",
            zIndex: 9999,
            fontSize: "14px",
            fontWeight: 600,
            boxShadow: "0 8px 24px rgba(0,0,0,0.2)"
          }}
        >
          {toast}
        </div>
      )}

      {/* Header */}
      <div
        className="dashboard-header-block"
        style={{
          background: "var(--bg-card)",
          borderBottom: "1px solid var(--border-color)",
          color: "var(--text-main)",
          padding: "24px clamp(16px, 2.5vw, 28px)"
        }}
      >
        <div style={{ maxWidth: "760px", margin: "0 auto" }}>
          <Link
            to="/" style={{ color: "var(--text-muted)",
              textDecoration: "none",
              fontSize: "13px",
              fontWeight: 600,
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              marginBottom: "12px"
            }}
          >
            ← Back to Home
          </Link>
          <h1 style={{ margin: "0 0 4px 0", fontSize: "26px", fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.025em" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "9px" }}><FaUserCircle size={22} style={{ color: "var(--primary)" }} /> My Profile</span>
          </h1>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>
            Manage your account details, wallet balance, and payment history
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="profile-content" style={{ maxWidth: "760px", width: "100%", margin: "24px auto 0 auto", padding: "0 clamp(16px, 2.5vw, 24px)", boxSizing: "border-box" }}>
        <div
          className="profile-card premium-card"
          style={{
            backgroundColor: "var(--bg-card)",
            borderRadius: "16px",
            border: "1px solid var(--border-color)",
            padding: "24px",
            boxShadow: "var(--shadow-xs)",
            marginBottom: "20px",
            display: "flex",
            alignItems: "center",
            gap: "20px",
            flexWrap: "wrap"
          }}
        >
          {/* Avatar */}
          <div
            style={{
              width: "80px",
              height: "80px",
              borderRadius: "50%",
              background: "var(--primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "30px",
              fontWeight: 800,
              color: "white",
              flexShrink: 0,
              boxShadow: "none"
            }}
          >
            {initials}
          </div>

          <div style={{ flex: 1 }}>
            <h2 style={{ margin: "0 0 4px 0", fontSize: "22px", fontWeight: 800, color: "var(--text-main)" }}>
              {profile.name}
            </h2>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <span
                style={{
                  backgroundColor: "var(--info-light)",
                  color: "var(--primary)",
                  padding: "3px 10px",
                  borderRadius: "20px",
                  fontSize: "var(--fs-xs, 12px)",
                  fontWeight: 700
                }}
              >
                {profile.role}
              </span>
              <span
                style={{
                  backgroundColor: "var(--success-light)",
                  color: "var(--success)",
                  padding: "3px 10px",
                  borderRadius: "20px",
                  fontSize: "var(--fs-xs, 12px)",
                  fontWeight: 700
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><FaCheckCircle /> Verified</span>
              </span>
            </div>
            <p style={{ margin: "6px 0 0 0", fontSize: "13px", color: "var(--text-secondary)" }}>
              Member since {profile.memberSince}
            </p>
          </div>

          {!editing && (
            <button
              onClick={() => { setDraft(profile); setEditing(true); }}
              style={{
                padding: "10px 20px",
                background: "var(--primary)",
                color: "white",
                border: "none",
                borderRadius: "10px",
                fontWeight: 700,
                fontSize: "13.5px",
                cursor: "pointer",
                whiteSpace: "nowrap"
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FaUserEdit /> Edit Profile</span>
            </button>
          )}
        </div>

        {/* ── INTERACTIVE PREMIUM WALLET & LOYALTY CARD ── */}
        <div
          className="profile-card premium-card"
          style={{
            backgroundColor: "var(--bg-card)",
            borderRadius: "20px",
            padding: "28px",
            boxShadow: "0 8px 32px rgba(0,0,0,0.05)",
            marginBottom: "20px"
          }}
        >
          <h3 style={{ margin: "0 0 14px 0", fontSize: "16px", fontWeight: 700, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "8px" }}>
            <FaWallet style={{ color: "var(--primary)" }} /> Wallet & Rewards Dashboard
          </h3>
          <div className="wallet-cards-row" style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
            {/* Wallet Balance Card */}
            <div className="wallet-loyalty-card" style={{ flex: 1, minWidth: "200px", padding: "20px", borderRadius: "14px", background: "var(--bg-subtle)", border: "1px solid var(--border-color)", color: "var(--text-main)" }}>
              <div style={{ fontSize: "11.5px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>Available Wallet Balance</div>
              <div style={{ fontSize: "30px", fontWeight: 800, margin: "8px 0 12px", color: "var(--text-main)", letterSpacing: "-0.02em" }}>₹{walletBal.toLocaleString("en-IN")}</div>
              <button 
                onClick={() => setShowAddMoneyModal(true)}
                style={{ padding: "8px 14px", backgroundColor: "var(--primary)", color: "#ffffff", border: "none", borderRadius: "8px", fontWeight: 700, fontSize: "12.5px", cursor: "pointer", boxShadow: "none" }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}><FaPlus size={10} /> Add Money</span>
              </button>
            </div>

            {/* Loyalty Tier Progress Card */}
            <div className="wallet-loyalty-card" style={{ flex: 1, minWidth: "200px", padding: "20px", borderRadius: "14px", background: "var(--accent-soft)", border: "1px solid var(--border-color)", color: "var(--text-main)" }}>
              <div style={{ fontSize: "11.5px", color: "var(--accent-text)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>Rewards Status</div>
              <div style={{ fontSize: "20px", fontWeight: 800, margin: "8px 0 6px", display: "flex", alignItems: "center", gap: "7px", color: "var(--text-main)" }}>
                <FaCrown style={{ color: "var(--accent-text)" }} /> Rewards Member
              </div>
              <div style={{ fontSize: "12.5px", color: "var(--text-secondary)", lineHeight: 1.45 }}>Earn points automatically with every completed booking.</div>
            </div>
          </div>
        </div>

        {/* Details Card */}
        <div
          className="profile-card premium-card"
          style={{
            backgroundColor: "var(--bg-card)",
            borderRadius: "20px",
            padding: "28px",
            boxShadow: "0 4px 16px rgba(0,0,0,0.07)",
            marginBottom: "20px"
          }}
        >
          <h3 style={{ margin: "0 0 14px 0", fontSize: "16px", fontWeight: 700, color: "var(--text-main)" }}>
            <FaIdCard style={{ color: "var(--primary)" }} /> Personal Information
          </h3>

          {editing ? (
            /* Edit Form (Only Name & Location are editable) */
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Full Name (Editable) */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "var(--fs-xs, 12px)",
                    fontWeight: 700,
                    color: "var(--text-secondary)",
                    marginBottom: "6px",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em"
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FaUser /> Full Name</span> <span style={{ color: "var(--primary)", fontSize: "11px" }}>(Editable)</span>
                </label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Enter your full name"
                  style={{
                    width: "100%",
                    padding: "12px 14px",
                    borderRadius: "10px",
                    border: "1.5px solid var(--primary)",
                    fontSize: "15px",
                    boxSizing: "border-box",
                    fontFamily: "inherit",
                    outline: "none",
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-main)",
                    fontWeight: 600,
                    transition: "border 0.2s"
                  }}
                />
              </div>

              {/* Location (Editable) */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "var(--fs-xs, 12px)",
                    fontWeight: 700,
                    color: "var(--text-secondary)",
                    marginBottom: "6px",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em"
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FaMapMarkerAlt /> Location / City</span> <span style={{ color: "var(--primary)", fontSize: "11px" }}>(Editable)</span>
                </label>
                <input
                  type="text"
                  value={draft.location}
                  onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
                  placeholder="Enter your city or area"
                  style={{
                    width: "100%",
                    padding: "12px 14px",
                    borderRadius: "10px",
                    border: "1.5px solid var(--primary)",
                    fontSize: "15px",
                    boxSizing: "border-box",
                    fontFamily: "inherit",
                    outline: "none",
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-main)",
                    fontWeight: 600,
                    transition: "border 0.2s"
                  }}
                />
              </div>

              {/* Email Address (Read-only) */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "var(--fs-xs, 12px)",
                    fontWeight: 600,
                    color: "var(--text-muted, #94a3b8)",
                    marginBottom: "6px",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em"
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FaEnvelope /> Email Address <FaLock style={{ fontSize: "11px" }} /></span> <span style={{ fontSize: "11px", fontWeight: 500 }}>(Fixed)</span>
                </label>
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    backgroundColor: "var(--bg-card-hover)",
                    border: "1.5px solid var(--border-color)",
                    fontSize: "15px",
                    color: "var(--text-secondary)"
                  }}
                >
                  {profile.email}
                </div>
              </div>

              {/* Phone Number (Read-only) */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "var(--fs-xs, 12px)",
                    fontWeight: 600,
                    color: "var(--text-muted, #94a3b8)",
                    marginBottom: "6px",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em"
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FaPhone /> Phone Number <FaLock style={{ fontSize: "11px" }} /></span> <span style={{ fontSize: "11px", fontWeight: 500 }}>(Fixed)</span>
                </label>
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    backgroundColor: "var(--bg-card-hover)",
                    border: "1.5px solid var(--border-color)",
                    fontSize: "15px",
                    color: "var(--text-secondary)"
                  }}
                >
                  {profile.phone}
                </div>
              </div>

              {/* Role (Read-only) */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "var(--fs-xs, 12px)",
                    fontWeight: 600,
                    color: "var(--text-muted, #94a3b8)",
                    marginBottom: "6px",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em"
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><FaUserTag /> Account Role <FaLock style={{ fontSize: "11px" }} /></span> <span style={{ fontSize: "11px", fontWeight: 500 }}>(Fixed)</span>
                </label>
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    backgroundColor: "var(--bg-card-hover)",
                    border: "1.5px solid var(--border-color)",
                    fontSize: "15px",
                    color: "var(--text-secondary)"
                  }}
                >
                  {profile.role}
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: "flex", gap: "12px", marginTop: "4px" }}>
                <button
                  onClick={handleSave}
                  style={{
                    flex: 1,
                    padding: "12px",
                    background: "var(--primary)",
                    color: "white",
                    border: "none",
                    borderRadius: "10px",
                    fontWeight: 700,
                    fontSize: "15px",
                    cursor: "pointer"
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px" }}><FaSave /> Save Changes</span>
                </button>
                <button
                  onClick={handleCancel}
                  style={{
                    flex: 1,
                    padding: "12px",
                    backgroundColor: "var(--bg-card)",
                    color: "var(--text-secondary)",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: "10px",
                    fontWeight: 700,
                    fontSize: "15px",
                    cursor: "pointer"
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            /* View Mode */
            <div style={{ display: "flex", flexDirection: "column", gap: "0" }}>
              {[
                { label: "Full Name", value: profile.name, icon: FaUser },
                { label: "Email Address", value: profile.email, icon: FaEnvelope },
                { label: "Phone Number", value: profile.phone, icon: FaPhone },
                { label: "Location", value: profile.location, icon: FaMapMarkerAlt },
                { label: "Role", value: profile.role, icon: FaUserTag }
              ].map(({ label, value, icon: RowIcon }, i, arr) => (
                <div
                  key={label}
                  className="profile-info-row"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "14px 0",
                    borderBottom: i < arr.length - 1 ? "1px solid var(--border-color)" : "none"
                  }}
                >
                  <span style={{ fontSize: "13px", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "8px" }}>
                    <RowIcon style={{ color: "var(--primary)" }} /> {label}
                  </span>
                  <span style={{ fontSize: "15px", fontWeight: 600, color: "var(--text-main)" }}>
                    {value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Payment History */}
        <div
          className="profile-card premium-card"
          style={{
            backgroundColor: "var(--bg-card)",
            borderRadius: "20px",
            padding: "28px",
            boxShadow: "var(--shadow-3d)",
            marginBottom: "20px"
          }}
        >
          {/* Section Header */}
          <div className="payment-history-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "var(--text-main)" }}>
              <FaReceipt style={{ color: "var(--primary)" }} /> Payment History
            </h3>
            {/* Total Spent */}
            <div style={{ backgroundColor: "var(--success-light)", borderRadius: "10px", padding: "6px 14px", fontSize: "13px", color: "var(--success)", fontWeight: 700 }}>
              Total Spent: ₹{Number(txnHistory.filter(t => t.status === "Paid" && t.method !== "Cashback").reduce((s, t) => s + t.amount, 0) || 0).toLocaleString("en-IN")}
            </div>
          </div>

          {/* Summary Pills */}
          <div className="txn-status-pills" style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "12px" }}>
            {Object.entries(STATUS_STYLE).map(([status, style]) => (
              <span
                key={status}
                style={{
                  backgroundColor: style.bg,
                  color: style.color,
                  padding: "4px 12px",
                  borderRadius: "20px",
                  fontSize: "var(--fs-xs, 12px)",
                  fontWeight: 700
                }}
              >
                {status}: {txnHistory.filter(t => t.status === status).length}
              </span>
            ))}
          </div>

          {/* Transaction Rows */}
          {visibleTxns.length === 0 ? (
            <div style={{ padding: "28px 16px", textAlign: "center", background: "var(--bg-subtle)", borderRadius: "12px", border: "1px dashed var(--border-strong)", color: "var(--text-muted)", fontSize: "13.5px" }}>
              No payment transactions yet. Completed bookings and wallet top-ups will appear here.
            </div>
          ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {visibleTxns.map((txn) => {
              const s = STATUS_STYLE[txn.status] || { color: "var(--text-secondary)", bg: "var(--bg-subtle)" };
              const txnIdentifier = txn._id || txn.id;
              const isOpen = expandedTxn === txnIdentifier;
              const formattedAmt = Number(txn.amount || 0).toLocaleString("en-IN");
              return (
                <div
                  key={txnIdentifier}
                  style={{
                    border: `1px solid ${isOpen ? "var(--primary)" : "var(--border-color)"}`,
                    borderRadius: "12px",
                    overflow: "hidden",
                    transition: "border-color 0.16s ease"
                  }}
                >
                  {/* Row */}
                  <div
                    onClick={() => setExpandedTxn(isOpen ? null : txnIdentifier)}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "14px 16px",
                      cursor: "pointer",
                      backgroundColor: isOpen ? "var(--primary-light)" : "var(--bg-subtle)",
                      transition: "background 0.16s ease"
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <span style={{ width: "36px", height: "36px", borderRadius: "10px", background: "var(--bg-card)", border: "1px solid var(--border-color)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--primary)", flexShrink: 0 }}>
                        <ServiceIcon name={txn.service} size={15} />
                      </span>
                      <div>
                        <p style={{ margin: 0, fontWeight: 700, fontSize: "14px", color: "var(--text-main)" }}>{txn.service}</p>
                        <p style={{ margin: 0, fontSize: "12px", color: "var(--text-muted)" }}><FaCalendarAlt size={10} style={{ verticalAlign: "-1px", marginRight: 4 }} />{txn.date} &nbsp;·&nbsp; {String(txnIdentifier).slice(-8).toUpperCase()}</p>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <span style={{ fontWeight: 800, fontSize: "15px", color: "var(--text-main)" }}>₹{formattedAmt}</span>
                      <span style={{ backgroundColor: s.bg, color: s.color, padding: "3px 10px", borderRadius: "999px", fontSize: "11px", fontWeight: 700 }}>
                        {txn.status}
                      </span>
                      <span style={{ color: "var(--text-muted)", fontSize: "11px" }}>{isOpen ? <FaChevronUp /> : <FaChevronDown />}</span>
                    </div>
                  </div>

                  {/* Expanded Receipt */}
                  {isOpen && (
                    <div
                      className="txn-expanded-receipt"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderTop: "1px solid var(--border-color)",
                        padding: "14px 16px",
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "10px",
                        fontSize: "13px"
                      }}
                    >
                      {[
                        { label: "Transaction ID", value: txnIdentifier },
                        { label: "Worker", value: txn.worker },
                        { label: "Payment Method", value: txn.method },
                        { label: "Amount", value: `₹${formattedAmt}` },
                        { label: "Date", value: txn.date },
                        { label: "Status", value: txn.status }
                      ].map(({ label, value }) => (
                        <div key={label}>
                          <p style={{ margin: "0 0 2px 0", color: "var(--text-muted)", fontSize: "11px", textTransform: "uppercase", fontWeight: 600, letterSpacing: "0.05em" }}>{label}</p>
                          <p style={{ margin: 0, color: "var(--text-main)", fontWeight: 600 }}>{value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          )}

          {/* Show More / Collapse Toggle */}
          {hiddenCount > 0 && (
            <button
              onClick={() => {
                setShowAllTxn(!showAllTxn);
                if (showAllTxn) setExpandedTxn(null); // collapse any open receipt when hiding
              }}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                width: "100%",
                marginTop: "12px",
                padding: "11px",
                backgroundColor: showAllTxn ? "var(--primary-light)" : "rgba(198, 173, 143, 0.15)",
                color: showAllTxn ? "var(--text-secondary)" : "var(--primary)",
                border: `1.5px dashed ${showAllTxn ? "var(--border-color)" : "var(--accent)"}`,
                borderRadius: "10px",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
                transition: "all 0.2s"
              }}
            >
              {showAllTxn
                ? `▲ Show less`
                : `▼ Show ${hiddenCount} more transaction${hiddenCount > 1 ? "s" : ""}`}
            </button>
          )}
        </div>

        {/* Quick Links */}
        <div
          className="profile-card premium-card quick-links-card"
        >
          <h3 style={{ margin: "0 0 14px 0", fontSize: "16px", fontWeight: 700, color: "var(--text-main)" }}>
            <FaLink style={{ color: "var(--primary)" }} /> Quick Links
          </h3>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            {[
              { to: "/my-bookings", label: "My Bookings", icon: FaClipboardList },
              { to: "/reviews", label: "Rewards", icon: FaGift },
              { to: "/support", label: "Support", icon: FaHeadset }
            ].map(({ to, label, icon: LinkIcon }) => (
              <Link
                key={to}
                to={to}
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  border: "1px solid var(--border-color)",
                  color: "var(--text-main)",
                  padding: "10px 16px",
                  borderRadius: "10px",
                  fontSize: "13px",
                  fontWeight: 600,
                  textDecoration: "none",
                  transition: "border-color 0.16s ease"
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}><LinkIcon style={{ color: "var(--primary)" }} /> {label}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* 💳 ADD MONEY TO WALLET MODAL */}
      {showAddMoneyModal && (
        <div style={{
          position: "fixed",
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: "rgba(15, 23, 42, 0.75)",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 9999,
          fontFamily: "'Inter', sans-serif",
          backdropFilter: "blur(8px)"
        }}>
          <div
            style={{
              maxWidth: "420px",
              width: "90%",
              maxHeight: "85vh",
              overflowY: "auto",
              backgroundColor: "var(--bg-card)",
              borderRadius: "20px",
              padding: "26px",
              boxSizing: "border-box",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "8px" }}>
                <FaCreditCard style={{ color: "var(--primary)" }} /> Add Money to Wallet
              </h3>
              <button
                onClick={() => setShowAddMoneyModal(false)}
                style={{ background: "none", border: "none", fontSize: "18px", color: "var(--text-secondary)", cursor: "pointer" }}
              ><FaTimes /></button>
            </div>

            <p style={{ fontSize: "13px", color: "var(--text-secondary)", margin: "0 0 16px 0" }}>
              Current Balance: <strong style={{ color: "var(--text-main)" }}>₹{walletBal.toLocaleString()}</strong>
            </p>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "8px" }}>
                SELECT QUICK AMOUNT
              </label>
              <div style={{ display: "flex", gap: "8px" }}>
                {[500, 1000, 2000, 5000].map(amt => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTopUpAmount(amt)}
                    style={{
                      flex: 1,
                      padding: "8px 4px",
                      borderRadius: "8px",
                      border: topUpAmount === amt ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                      backgroundColor: topUpAmount === amt ? "var(--primary-light)" : "var(--bg-card-hover)",
                      color: topUpAmount === amt ? "var(--primary)" : "var(--text-secondary)",
                      fontWeight: 800,
                      fontSize: "var(--fs-xs, 12px)",
                      cursor: "pointer"
                    }}
                  >
                    +₹{amt}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: "20px" }}>
              <label style={{ fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--text-secondary)", display: "block", marginBottom: "6px" }}>
                ENTER AMOUNT (₹)
              </label>
              <input
                type="number"
                min="100"
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(parseFloat(e.target.value) || 0)}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "10px",
                  border: "1px solid var(--border-strong)",
                  backgroundColor: "var(--bg-input)",
                  fontSize: "16px",
                  fontWeight: 800,
                  color: "var(--text-main)",
                  boxSizing: "border-box",
                  outline: "none"
                }}
              />
            </div>

            <div style={{ display: "flex", gap: "10px" }}>
              <button
                disabled={topUpProcessing}
                onClick={handleConfirmAddMoney}
                style={{
                  flex: 1.5,
                  backgroundColor: "var(--primary)",
                  color: "white",
                  border: "none",
                  padding: "12px",
                  borderRadius: "10px",
                  fontWeight: 800,
                  fontSize: "14px",
                  cursor: topUpProcessing ? "not-allowed" : "pointer"
                }}
              >
                {topUpProcessing ? "Adding Funds..." : "Confirm & Top Up"}
              </button>
              <button
                disabled={topUpProcessing}
                onClick={() => setShowAddMoneyModal(false)}
                style={{
                  flex: 1,
                  backgroundColor: "var(--bg-card-hover)",
                  color: "var(--text-secondary)",
                  border: "1px solid #cbd5e1",
                  padding: "12px",
                  borderRadius: "10px",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Profile;

