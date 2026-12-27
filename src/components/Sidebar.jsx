import { useEffect, useState } from "react";
import {
  FaBars,
  FaHome,
  FaBook,
  FaGift,
  FaUser,
  FaTimes,
  FaPercent,
  FaTools,
  FaHeadset,
  FaMoon,
  FaSun,
  FaSignOutAlt,
  FaThLarge,
  FaShieldAlt,
} from "react-icons/fa";
import { NavLink, Link } from "react-router-dom";

function Sidebar({ open: controlledOpen, onClose: controlledOnClose }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const [theme, setTheme] = useState(
    () => localStorage.getItem("theme") || "light"
  );

  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth <= 768
  );

  const [authVersion, setAuthVersion] = useState(0);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") || "light";
    setTheme(savedTheme);
    document.documentElement.setAttribute("data-theme", savedTheme);
  }, []);

  useEffect(() => {
    const handleThemeChange = () => {
      const savedTheme = localStorage.getItem("theme") || "light";
      setTheme(savedTheme);
      document.documentElement.setAttribute("data-theme", savedTheme);
    };
    window.addEventListener("workzy-theme-change", handleThemeChange);
    window.addEventListener("storage", handleThemeChange);
    return () => {
      window.removeEventListener("workzy-theme-change", handleThemeChange);
      window.removeEventListener("storage", handleThemeChange);
    };
  }, []);

  const closeSidebar = () => {
    if (typeof controlledOnClose === "function") {
      controlledOnClose();
    }
    setInternalOpen(false);
  };

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") closeSidebar();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controlledOnClose]);

  const toggleSidebar = () => {
    if (open) closeSidebar();
    else setInternalOpen(true);
  };

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    localStorage.setItem("theme", nextTheme);
    document.documentElement.setAttribute("data-theme", nextTheme);
    window.dispatchEvent(new Event("workzy-theme-change"));
  };

  const isLoggedIn = !!sessionStorage.getItem("userId");
  const userRole = sessionStorage.getItem("userRole") || "";
  const userName = sessionStorage.getItem("userName") || "";

  let sidebarSubtitle = "Local Services Marketplace";
  let sectionTitle = "Explore";
  const links = [];

  if (isLoggedIn) {
    if (userRole === "user") {
      sidebarSubtitle = userName ? `Signed in as ${userName.split(" ")[0]}` : "Customer Account";
      sectionTitle = "Account";
      links.push(
        { to: "/", icon: <FaHome size={15} />, label: "Home" },
        { to: "/user-dashboard", icon: <FaThLarge size={14} />, label: "Dashboard" },
        { to: "/my-bookings", icon: <FaBook size={14} />, label: "My Bookings" },
        { to: "/plans-offers", icon: <FaPercent size={13} />, label: "Plans & Offers" },
        { to: "/reviews", icon: <FaGift size={14} />, label: "Reviews & Rewards" },
        { to: "/support", icon: <FaHeadset size={14} />, label: "Support" },
        { to: "/profile", icon: <FaUser size={14} />, label: "My Profile" },
        { to: "/privacy", icon: <FaShieldAlt size={14} />, label: "Privacy" }
      );
    } else if (userRole === "worker") {
      sidebarSubtitle = userName ? `${userName.split(" ")[0]} · Provider` : "Service Provider";
      sectionTitle = "Workspace";
      links.push(
        { to: "/worker-dashboard", icon: <FaTools size={14} />, label: "Provider Dashboard" },
        {
          to: "/worker-dashboard",
          state: { resetTab: "profile" },
          icon: <FaUser size={14} />,
          label: "My Profile",
        },
        { to: "/privacy", icon: <FaShieldAlt size={14} />, label: "Privacy" }
      );
    } else if (userRole === "admin") {
      sidebarSubtitle = "Administrator";
      sectionTitle = "Administration";
      links.push(
        { to: "/admin-dashboard", icon: <FaThLarge size={14} />, label: "Admin Dashboard" },
        { to: "/privacy", icon: <FaShieldAlt size={14} />, label: "Privacy" }
      );
    }
  } else {
    links.push(
      { to: "/", icon: <FaHome size={15} />, label: "Home" },
      { to: "/plans-offers", icon: <FaPercent size={13} />, label: "Plans & Offers" },
      { to: "/support", icon: <FaHeadset size={14} />, label: "Help & Support" },
      { to: "/privacy", icon: <FaShieldAlt size={14} />, label: "Privacy" }
    );
  }

  const handleLogout = () => {
    sessionStorage.removeItem("userRole");
    sessionStorage.removeItem("userId");
    sessionStorage.removeItem("userName");
    sessionStorage.removeItem("userEmail");
    sessionStorage.removeItem("authToken");
    localStorage.removeItem("manualLocationSet");
    localStorage.removeItem("authSession");
    closeSidebar();
    setAuthVersion((prev) => prev + 1);
    setTimeout(() => {
      window.location.href = "/";
    }, 50);
  };

  const getLinkStyle = ({ isActive }) => ({
    color: isActive ? "var(--primary)" : "var(--text-secondary)",
    textDecoration: "none",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "10px 12px",
    borderRadius: "10px",
    fontSize: "14px",
    fontWeight: isActive ? 700 : 500,
    lineHeight: 1.3,
    background: isActive ? "var(--primary-light)" : "transparent",
    border: "none",
    boxShadow: "none",
    position: "relative",
    transition: "background 0.16s ease, color 0.16s ease",
    width: "100%",
    boxSizing: "border-box",
    fontFamily: "var(--font-sans)",
  });

  const isDark = theme === "dark";

  return (
    <>
      <style>{`
        .workzy-sidebar-link:hover {
          background: var(--bg-subtle) !important;
          color: var(--text-main) !important;
        }
        .workzy-sidebar-link:focus-visible {
          outline: 2px solid var(--primary);
          outline-offset: 2px;
        }
        .workzy-sidebar-link[aria-current="page"]::before {
          content: "";
          position: absolute;
          left: 0;
          top: 8px;
          bottom: 8px;
          width: 3px;
          border-radius: 0 3px 3px 0;
          background: var(--primary);
        }
        .workzy-sidebar-close:hover {
          background: var(--border) !important;
          color: var(--text-main) !important;
        }
        .workzy-sidebar-theme-btn:hover {
          background: var(--bg-card-hover) !important;
        }
        .workzy-sidebar-auth-secondary:hover {
          background: var(--bg-subtle) !important;
          border-color: var(--border-strong) !important;
        }
        .workzy-sidebar-auth-primary:hover {
          filter: brightness(1.06);
        }
        .workzy-sidebar-scroll {
          scrollbar-width: none;
        }
        .workzy-sidebar-scroll.is-scrolling {
          scrollbar-width: thin;
          scrollbar-color: rgba(100, 116, 139, 0.45) transparent;
        }
        .workzy-sidebar-scroll::-webkit-scrollbar {
          width: 4px;
        }
        .workzy-sidebar-scroll::-webkit-scrollbar-button {
          display: none;
          width: 0;
          height: 0;
        }
        .workzy-sidebar-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .workzy-sidebar-scroll::-webkit-scrollbar-thumb {
          background: transparent;
          border-radius: 10px;
        }
        .workzy-sidebar-scroll.is-scrolling::-webkit-scrollbar-thumb {
          background: rgba(100, 116, 139, 0.45);
        }
        @media (max-width: 768px) {
          .workzy-sidebar-panel {
            width: min(296px, 86vw) !important;
          }
        }
      `}</style>

      {/* Standalone Fallback Hamburger */}
      {!isControlled && (
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          style={{
            position: "fixed",
            top: isMobile ? "10px" : "12px",
            left: open ? "calc(min(288px, 86vw) - 48px)" : isMobile ? "10px" : "18px",
            zIndex: 1102,
            width: "36px",
            height: "36px",
            padding: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "var(--bg-card)",
            color: "var(--text-main)",
            border: "1px solid var(--border-color)",
            borderRadius: "10px",
            cursor: "pointer",
            boxShadow: "var(--shadow-sm)",
            transition: "all 0.2s ease",
          }}
        >
          {open ? <FaTimes size={15} /> : <FaBars size={15} />}
        </button>
      )}

      {/* Backdrop */}
      {open && (
        <div
          onClick={closeSidebar}
          aria-hidden="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            backdropFilter: "blur(3px)",
            WebkitBackdropFilter: "blur(3px)",
            zIndex: 1098,
          }}
        />
      )}

      {/* Sidebar Drawer */}
      <aside
        className="workzy-sidebar-panel"
        aria-label="Main navigation"
        style={{
          width: "288px",
          height: "100dvh",
          background: "var(--bg-card)",
          color: "var(--text-main)",
          borderRight: "1px solid var(--border-color)",
          position: "fixed",
          top: 0,
          left: open ? 0 : "-312px",
          padding: 0,
          boxSizing: "border-box",
          zIndex: 1100,
          boxShadow: open ? "12px 0 36px -12px rgba(15, 23, 42, 0.28)" : "none",
          transition: "left 0.26s cubic-bezier(0.22, 1, 0.36, 1)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          fontFamily: "var(--font-sans)",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            padding: "18px 20px",
            borderBottom: "1px solid var(--border-color)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "11px", minWidth: 0 }}>
            <div
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "10px",
                background: "var(--primary-light)",
                color: "var(--primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <FaTools size={15} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: "19px",
                  fontWeight: 800,
                  letterSpacing: "-0.025em",
                  lineHeight: 1.1,
                  whiteSpace: "nowrap",
                }}
              >
                <span style={{ color: "var(--text-main)" }}>Work</span>
                {/* Matches Navbar brand colour for contrast across themes */}
                <span style={{ color: "var(--brand-accent, #92400e)" }}>zy</span>
              </div>
              <div
                style={{
                  fontSize: "11.5px",
                  color: "var(--text-muted)",
                  fontWeight: 500,
                  marginTop: "2px",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {sidebarSubtitle}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="workzy-sidebar-close"
            onClick={closeSidebar}
            aria-label="Close navigation menu"
            style={{
              width: "32px",
              height: "32px",
              padding: 0,
              borderRadius: "8px",
              border: "none",
              background: "var(--bg-subtle)",
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              flexShrink: 0,
              boxShadow: "none",
              transition: "background 0.15s ease, color 0.15s ease",
            }}
          >
            <FaTimes size={13} />
          </button>
        </div>

        {/* Navigation Links */}
        <nav
          key={authVersion}
          className="workzy-sidebar-scroll"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            flex: 1,
            overflowY: "auto",
            padding: "16px 14px",
          }}
        >
          <div
            style={{
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--text-muted)",
              padding: "0 12px 6px",
            }}
          >
            {sectionTitle}
          </div>

          {links.map(({ to, state, icon, label }) => (
            <NavLink
              key={`${label}-${to}`}
              to={to}
              state={state}
              end={to === "/"}
              onClick={closeSidebar}
              className="workzy-sidebar-link"
              style={getLinkStyle}
            >
              <span
                aria-hidden="true"
                style={{
                  width: "20px",
                  height: "20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  opacity: 0.9,
                }}
              >
                {icon}
              </span>
              <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {label}
              </span>
            </NavLink>
          ))}
        </nav>

        {/* Bottom Docked Controls (Appearance + Auth + Footer) */}
        <div
          style={{
            padding: "14px 16px 16px",
            borderTop: "1px solid var(--border-color)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            background: "var(--bg-card)",
          }}
        >
          {/* Clean Theme Toggle Switch Row */}
          <button
            type="button"
            className="workzy-sidebar-theme-btn"
            onClick={toggleTheme}
            role="switch"
            aria-checked={isDark}
            aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
            style={{
              width: "100%",
              padding: "10px 12px",
              background: "var(--bg-subtle)",
              color: "var(--text-main)",
              border: "1px solid var(--border-color)",
              borderRadius: "10px",
              fontWeight: 600,
              fontSize: "13px",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              boxShadow: "none",
              transform: "none",
              transition: "background 0.15s ease",
              fontFamily: "var(--font-sans)",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "9px" }}>
              <span style={{ color: isDark ? "var(--accent)" : "var(--primary)", display: "flex" }}>
                {isDark ? <FaSun size={14} /> : <FaMoon size={13} />}
              </span>
              <span>{isDark ? "Dark Mode" : "Light Mode"}</span>
            </span>

            {/* Visual Switch Pill */}
            <span
              aria-hidden="true"
              style={{
                width: "36px",
                height: "20px",
                borderRadius: "999px",
                background: isDark ? "var(--primary)" : "var(--border-strong)",
                padding: "2px",
                boxSizing: "border-box",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: isDark ? "flex-end" : "flex-start",
                transition: "background 0.2s ease",
              }}
            >
              <span
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  background: "#ffffff",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
                }}
              />
            </span>
          </button>

          {/* Auth Actions */}
          {isLoggedIn ? (
            <button
              type="button"
              onClick={handleLogout}
              style={{
                width: "100%",
                height: "40px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                background: "var(--danger-light)",
                color: "var(--text-danger)",
                border: "1px solid var(--danger-border)",
                borderRadius: "10px",
                fontSize: "13.5px",
                fontWeight: 700,
                cursor: "pointer",
                boxShadow: "none",
                transform: "none",
                fontFamily: "var(--font-sans)",
              }}
            >
              <FaSignOutAlt size={13} />
              Sign Out
            </button>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <Link to="/login" onClick={closeSidebar} style={{ textDecoration: "none" }}>
                <button
                  type="button"
                  className="workzy-sidebar-auth-secondary"
                  style={{
                    width: "100%",
                    height: "40px",
                    background: "var(--bg-card)",
                    color: "var(--text-main)",
                    border: "1px solid var(--border-strong)",
                    borderRadius: "10px",
                    fontSize: "13.5px",
                    fontWeight: 600,
                    cursor: "pointer",
                    boxShadow: "none",
                    transform: "none",
                    transition: "background 0.15s ease, border-color 0.15s ease",
                    fontFamily: "var(--font-sans)",
                  }}
                >
                  Login
                </button>
              </Link>

              <Link to="/signup" onClick={closeSidebar} style={{ textDecoration: "none" }}>
                <button
                  type="button"
                  className="workzy-sidebar-auth-primary"
                  style={{
                    width: "100%",
                    height: "40px",
                    background: "var(--primary)",
                    color: "var(--text-inverse)",
                    border: "none",
                    borderRadius: "10px",
                    fontSize: "13.5px",
                    fontWeight: 700,
                    cursor: "pointer",
                    boxShadow: "none",
                    transform: "none",
                    transition: "filter 0.15s ease",
                    fontFamily: "var(--font-sans)",
                  }}
                >
                  Sign Up
                </button>
              </Link>
            </div>
          )}

          {/* Footer */}
          <p
            style={{
              fontSize: "11.5px",
              color: "var(--text-muted)",
              margin: "2px 0 0 0",
              textAlign: "center",
              fontWeight: 500,
            }}
          >
            © 2026 Workzy Inc.
          </p>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
