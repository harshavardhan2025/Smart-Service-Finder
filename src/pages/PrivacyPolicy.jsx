import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import {
  FaArrowLeft,
  FaShieldAlt,
  FaDatabase,
  FaUserCheck,
  FaLock,
  FaShareAlt,
  FaBalanceScale,
  FaExclamationTriangle,
  FaHeadset,
  FaCheckCircle,
} from "react-icons/fa";

const LAST_UPDATED = "December 27, 2026";

const pStyle = {
  margin: "0 0 12px 0",
  fontSize: "14px",
  color: "var(--text-secondary)",
  lineHeight: 1.65,
};

const SECTIONS = [
  {
    id: "overview",
    icon: FaShieldAlt,
    title: "1. Overview & Scope",
    content: (
      <>
        <p style={pStyle}>
          This Privacy Notice &amp; Disclaimer explains how <strong>Workzy</strong> collects, stores,
          uses, and protects information for both <strong>Customers (Users)</strong> and{" "}
          <strong>Service Providers (Workers)</strong> using our marketplace platform, including our
          website, booking workflows, messaging, calling, and AI search features.
        </p>
        <p style={{ ...pStyle, marginBottom: 0 }}>
          By creating an account or using Workzy services, you acknowledge the data practices and
          marketplace disclaimers described on this page.
        </p>
      </>
    ),
  },
  {
    id: "data-collected",
    icon: FaDatabase,
    title: "2. Information We Collect",
    content: (
      <>
        <p style={pStyle}>
          We collect only the information required to match customers with nearby professionals,
          manage bookings, and keep accounts secure:
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
          {[
            {
              heading: "Customers (Users)",
              items: [
                "Name, email address, phone number, and city",
                "Service address & optional GPS coordinates for nearby matching",
                "Bookings, schedules, wallet balance, subscriptions, and payment transaction records",
                "Reviews, support tickets, complaints, and SOS emergency reports",
              ],
            },
            {
              heading: "Service Providers (Workers)",
              items: [
                "Name, email, phone number, city, and service category",
                "Pricing, availability status, ratings, and completed job history",
                "Payout, escrow status, and booking dispatch records",
                "Location/route metadata shared for active job fulfillment and safety",
              ],
            },
          ].map((group) => (
            <div
              key={group.heading}
              style={{
                background: "var(--bg-subtle)",
                border: "1px solid var(--border-color)",
                borderRadius: "12px",
                padding: "16px",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)", marginBottom: "10px" }}>
                {group.heading}
              </div>
              <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "6px", fontSize: "13.5px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p style={{ ...pStyle, marginTop: "14px", marginBottom: 0 }}>
          We also store in-app <strong>chat messages</strong>, <strong>call session metadata</strong>{" "}
          (participants, duration, status — not audio recordings), and basic{" "}
          <strong>security/activity logs</strong> (login events, device user-agent, IP address, and
          audit timestamps).
        </p>
      </>
    ),
  },
  {
    id: "how-used",
    icon: FaUserCheck,
    title: "3. How We Use Your Data",
    content: (
      <ul style={{ margin: 0, paddingLeft: "0", listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" }}>
        {[
          "Connect customers with available, relevant service providers based on city or location.",
          "Process bookings, rescheduling, cancellations, wallet balances, promo codes, and refunds.",
          "Enable in-app communication between matched customers and workers during active orders.",
          "Power the Zy AI search assistant to suggest relevant categories, workers, and offers.",
          "Monitor suspicious activity, enforce role-based access, prevent double bookings, and handle SOS emergency alerts.",
          "Resolve complaints, disputes, and customer support tickets fairly.",
        ].map((item) => (
          <li key={item} style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.55 }}>
            <FaCheckCircle size={13} style={{ color: "var(--success)", flexShrink: 0, marginTop: "4px" }} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    id: "security",
    icon: FaLock,
    title: "4. Storage & Security Measures",
    content: (
      <>
        <p style={pStyle}>
          Account and marketplace records are stored in a cloud-hosted MongoDB database protected by
          application-level security controls:
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", marginBottom: "14px" }}>
          {[
            { label: "Password Hashing", desc: "Passwords are hashed with bcrypt (salted) and never stored or returned in plain text." },
            { label: "Token Auth & Revocation", desc: "Sessions use signed HS256 JWT tokens with token versioning to invalidate revoked sessions." },
            { label: "Access Control", desc: "Role-based checks separate customer, worker, and admin endpoints and protect private records." },
            { label: "Transport & Headers", desc: "API enforces CORS controls, rate limiting, and nosniff/frame-deny/referrer security headers." },
          ].map((card) => (
            <div
              key={card.label}
              style={{
                background: "var(--bg-subtle)",
                border: "1px solid var(--border-color)",
                borderRadius: "10px",
                padding: "14px",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)", marginBottom: "4px" }}>
                {card.label}
              </div>
              <div style={{ fontSize: "12.5px", color: "var(--text-muted)", lineHeight: 1.5 }}>
                {card.desc}
              </div>
            </div>
          ))}
        </div>
        <p style={{ ...pStyle, marginBottom: 0 }}>
          In your browser, <code>sessionStorage</code> and <code>localStorage</code> keep only
          session tokens, theme preference, selected location, and temporary cached listings for
          faster loading. Raw card numbers and CVV codes are not intended to be stored on Workzy
          servers.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    icon: FaShareAlt,
    title: "5. Data Sharing & Third Parties",
    content: (
      <>
        <p style={pStyle}>
          <strong>We do not sell your personal information</strong> to advertisers or data brokers.
          Data is shared only when strictly necessary to deliver the service:
        </p>
        <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "8px", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.55 }}>
          <li>
            <strong>Matched Counterparties:</strong> When a booking is placed, the customer and
            assigned worker see only the details needed to complete the visit (such as name,
            service, schedule, and dispatch address/location).
          </li>
          <li>
            <strong>Infrastructure &amp; Service Providers:</strong> Cloud database (MongoDB),
            caching (Redis, when enabled), hosting, map/geocoding services (e.g., OpenStreetMap /
            Photon / Nominatim), Google OAuth (if you choose Google Sign-In), and the configured AI
            search endpoint.
          </li>
          <li>
            <strong>Legal &amp; Safety Obligations:</strong> Information may be disclosed if
            required by applicable law or to respond to a valid emergency / safety request.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "rights",
    icon: FaUserCheck,
    title: "6. Your Rights & Controls",
    content: (
      <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "8px", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.55 }}>
        <li>
          <strong>Access &amp; Update:</strong> Review and update editable account fields (name and
          location) anytime from <Link to="/profile" style={{ color: "var(--primary)", fontWeight: 600 }}>My Profile</Link>.
        </li>
        <li>
          <strong>Location Control:</strong> You may deny or revoke browser GPS permissions at any
          time and enter your city manually instead.
        </li>
        <li>
          <strong>Session Control:</strong> Logging out clears local browser session data and
          preferences.
        </li>
        <li>
          <strong>Correction or Deletion Requests:</strong> To request account removal, data
          correction, or a copy of your records, submit a ticket through{" "}
          <Link to="/support" style={{ color: "var(--primary)", fontWeight: 600 }}>Support</Link>.
        </li>
      </ul>
    ),
  },
  {
    id: "disclaimer",
    icon: FaBalanceScale,
    title: "7. Marketplace Disclaimer & Liability",
    content: (
      <>
        <div
          style={{
            background: "var(--warning-light)",
            border: "1px solid var(--warning-border)",
            borderRadius: "12px",
            padding: "14px 16px",
            marginBottom: "14px",
            display: "flex",
            alignItems: "flex-start",
            gap: "10px",
          }}
        >
          <FaExclamationTriangle size={15} style={{ color: "var(--text-warning)", flexShrink: 0, marginTop: "3px" }} />
          <p style={{ margin: 0, fontSize: "13.5px", color: "var(--text-main)", lineHeight: 1.55 }}>
            <strong>Emergency Notice:</strong> Workzy&rsquo;s in-app SOS alert notifies platform
            administrators only and is not a substitute for official emergency services. In any
            life-threatening emergency, immediately call <strong>112</strong>, <strong>100</strong>{" "}
            (Police), or <strong>108</strong> (Medical).
          </p>
        </div>
        <ul style={{ margin: 0, paddingLeft: "18px", display: "flex", flexDirection: "column", gap: "8px", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.55 }}>
          <li>
            <strong>Independent Providers:</strong> Service professionals listed on Workzy operate
            independently. While Workzy provides ratings, dispute workflows, and moderation tools,
            actual on-site service quality and timeliness are carried out by the respective
            provider.
          </li>
          <li>
            <strong>Pricing, Availability &amp; AI Suggestions:</strong> Estimates, arrival times,
            and recommendations generated by Zy AI are informational and subject to real-time
            availability and confirmation at booking checkout.
          </li>
          <li>
            <strong>No Absolute Security Guarantee:</strong> While we apply industry-standard
            technical safeguards, no internet-connected system can guarantee 100% immunity from
            unauthorized access or outages.
          </li>
          <li>
            <strong>Notice Updates &amp; Legal Review:</strong> This notice reflects the technical
            behavior of the current Workzy application and may be updated as features evolve. For
            formal commercial deployment under applicable privacy laws (such as India&rsquo;s DPDP
            Act, 2023), have this policy reviewed by qualified legal counsel.
          </li>
        </ul>
      </>
    ),
  },
];

function PrivacyPolicy() {
  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-main)", fontFamily: "var(--font-sans)" }}>
      <Navbar />

      {/* Quiet Official Header */}
      <div style={{ background: "var(--bg-card)", borderBottom: "1px solid var(--border-color)" }}>
        <div style={{ maxWidth: "1080px", margin: "0 auto", padding: "28px clamp(16px, 2.5vw, 28px)" }}>
          <Link
            to="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "13px",
              fontWeight: 600,
              color: "var(--text-muted)",
              textDecoration: "none",
              marginBottom: "14px",
            }}
          >
            <FaArrowLeft size={11} /> Back to Home
          </Link>

          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: "16px" }}>
            <div>
              <h1 style={{ margin: "0 0 6px 0", fontSize: "clamp(24px, 3vw, 30px)", fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.025em", display: "flex", alignItems: "center", gap: "10px" }}>
                <FaShieldAlt size={22} style={{ color: "var(--primary)" }} />
                Privacy Policy &amp; Disclaimer
              </h1>
              <p style={{ margin: 0, fontSize: "14.5px", color: "var(--text-muted)", lineHeight: 1.5, maxWidth: "620px" }}>
                How Workzy collects, stores, uses, and protects data for both customers and service providers.
              </p>
            </div>
            <span style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--text-muted)",
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-color)",
              padding: "6px 12px",
              borderRadius: "999px",
              whiteSpace: "nowrap",
            }}>
              Last updated: {LAST_UPDATED}
            </span>
          </div>
        </div>
      </div>

      {/* Content Layout: Sticky TOC + Document Cards */}
      <div
        className="privacy-layout"
        style={{
          maxWidth: "1080px",
          margin: "0 auto",
          padding: "28px clamp(16px, 2.5vw, 28px) 60px",
          boxSizing: "border-box",
        }}
      >
        {/* Table of Contents */}
        <aside
          className="privacy-toc"
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "14px",
            padding: "16px",
            boxSizing: "border-box",
          }}
        >
          <div style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-muted)", padding: "0 8px 8px" }}>
            On this page
          </div>
          <nav style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "var(--text-secondary)",
                  textDecoration: "none",
                  padding: "7px 8px",
                  borderRadius: "8px",
                  lineHeight: 1.35,
                }}
              >
                {s.title}
              </a>
            ))}
          </nav>
        </aside>

        {/* Main Policy Body */}
        <main style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: "16px" }}>
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            return (
              <section
                key={section.id}
                id={section.id}
                style={{
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-color)",
                  borderRadius: "14px",
                  padding: "24px",
                  scrollMarginTop: "88px",
                }}
              >
                <h2 style={{ margin: "0 0 14px 0", fontSize: "17px", fontWeight: 700, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "9px", letterSpacing: "-0.01em" }}>
                  <span style={{ width: "28px", height: "28px", borderRadius: "8px", background: "var(--primary-light)", color: "var(--primary)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <Icon size={13} />
                  </span>
                  {section.title}
                </h2>
                {section.content}
              </section>
            );
          })}

          {/* Contact / Help Footer Card */}
          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "14px",
              padding: "20px 24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "14px",
            }}
          >
            <div>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-main)", marginBottom: "2px" }}>
                Questions about your data or privacy?
              </div>
              <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>
                Reach out to our team to request corrections, data details, or account removal.
              </div>
            </div>
            <Link to="/support" style={{ textDecoration: "none" }}>
              <button
                type="button"
                style={{
                  height: "40px",
                  padding: "0 18px",
                  borderRadius: "10px",
                  border: "none",
                  background: "var(--primary)",
                  color: "#ffffff",
                  fontSize: "13.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "7px",
                  boxShadow: "none",
                }}
              >
                <FaHeadset size={13} /> Contact Support
              </button>
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}

export default PrivacyPolicy;
