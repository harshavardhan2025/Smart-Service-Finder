import { useState, useEffect } from "react";
import Navbar from "../components/Navbar";
import { useLocation, Link } from "react-router-dom";
import { getAuthToken, getAuthHeaders } from "../utils/common";
import {
  FaCreditCard,
  FaUserTie,
  FaCalendarAlt,
  FaLock,
  FaLightbulb,
  FaEnvelopeOpenText,
  FaPaperPlane,
  FaCheckCircle,
  FaTicketAlt,
  FaExclamationTriangle,
  FaHistory,
  FaChevronDown
} from "react-icons/fa";

function SupportPage() {
  const location = useLocation();
  const passedBooking = location.state?.bookingId;
  const passedService = location.state?.service;

  const [issue, setIssue] = useState(passedBooking ? `Regarding ${passedService || "booking"} (ID: ${String(passedBooking).slice(-6).toUpperCase()}): ` : "");
  const [category, setCategory] = useState(passedBooking ? "worker" : "billing");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [success, setSuccess] = useState(false);
  const [createdTicketId, setCreatedTicketId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamic FAQ Accordion State
  const [activeFaq, setActiveFaq] = useState(null);

  const [history, setHistory] = useState([]);
  const [formError, setFormError] = useState("");
  const userName = sessionStorage.getItem("userName");
  const isLoggedIn = Boolean(sessionStorage.getItem("userId") && getAuthToken());

  useEffect(() => {
    const savedEmail = sessionStorage.getItem("userEmail");
    if (savedEmail) setEmail(savedEmail);
  }, []);

  const fetchHistory = async () => {
    if (!getAuthToken()) return;
    const userIdentifier = userName || sessionStorage.getItem("userEmail") || "";
    try {
      const resp = await fetch(`/api/complaints?reported_by=${encodeURIComponent(userIdentifier)}`, { headers: getAuthHeaders() });
      if (resp.ok) setHistory(await resp.json());
    } catch (e) { console.error(e); }
  };

  useEffect(() => {
    fetchHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userName]);

  const faqs = [
    {
      icon: FaCreditCard,
      q: "How do I get a refund for a cancelled booking?",
      a: "Refunds are processed automatically back to your original payment method. It usually takes 3-5 business days to reflect in your bank account."
    },
    {
      icon: FaUserTie,
      q: "What happens if a professional doesn't show up?",
      a: "If a professional fails to arrive within 30 minutes of the scheduled time, you can cancel the order free of charge. The provider's rating will be affected and you will receive a 100% refund."
    },
    {
      icon: FaCalendarAlt,
      q: "Can I reschedule my service booking?",
      a: "Yes! You can reschedule any booking up to 2 hours before the scheduled time directly from your 'My Bookings' panel without any penalty."
    },
    {
      icon: FaLock,
      q: "Are my payments secure?",
      a: "Absolutely. All payments are securely processed using industry-standard SSL encryption. We do not store your raw card details on our servers."
    }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!issue.trim() || !email.trim() || !phone.trim()) {
      setFormError("Please fill out all fields (issue, email, and phone) before submitting.");
      return;
    }

    setIsSubmitting(true);

    try {
      const token = sessionStorage.getItem("authToken") || sessionStorage.getItem("token") || localStorage.getItem("authToken");
      const headers = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const payload = {
        issue_type: `SUPPORT TICKET: ${category.toUpperCase()}`,
        description: `Email: ${email.trim()} | Phone: ${phone.trim()} | Message: ${issue.trim()}`
      };

      if (passedBooking && String(passedBooking).trim() && passedBooking !== "NON-BOOKING-INQUIRY") {
        payload.booking_id = String(passedBooking).trim();
      }

      const resp = await fetch("/api/complaints", {
        method: "POST",
        headers,
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || errData.message || "Failed to submit support ticket.");
      }

      const created = await resp.json().catch(() => ({}));
      const realId = created?._id || created?.id || created?.complaint?._id || created?.data?._id || "";
      setCreatedTicketId(realId ? String(realId).slice(-6).toUpperCase() : "");
      setSuccess(true);
      fetchHistory();
      setTimeout(() => {
        setSuccess(false);
        setIssue("");
        setEmail(sessionStorage.getItem("userEmail") || "");
        setPhone("");
      }, 5000);
    } catch (err) {
      setFormError(err.message || "Submission failed. Please try again or contact us directly.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", fontFamily: "'Outfit', sans-serif" }}>
      {/* Dynamic Navbar */}
      <Navbar />

      <div className="dashboard-content" style={{ maxWidth: "1080px", width: "100%", margin: "0 auto", padding: "32px clamp(16px, 2.5vw, 28px) 56px", boxSizing: "border-box" }}>
        {/* Support Header */}
        <div style={{ textAlign: "center", marginBottom: "36px" }}>
          <h1 style={{ fontSize: "clamp(26px, 3vw, 32px)", fontWeight: 800, margin: "0 0 8px 0", color: "var(--text-main)", letterSpacing: "-0.025em" }}>
            How can we help you?
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: "15px", maxWidth: "520px", margin: "0 auto", lineHeight: 1.5 }}>
            Browse quick answers below or send our team a support message.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "40px" }}>

          {/* LEFT COLUMN: FAQ SECTION */}
          <div>
            <h2 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-main)", marginBottom: "24px", display: "flex", alignItems: "center", gap: "10px" }}>
              <FaLightbulb style={{ color: "var(--primary)" }} /> Frequently Asked Questions
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {faqs.map((faq, idx) => {
                const FaqIcon = faq.icon;
                return (
                  <div
                    key={idx}
                    onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                    style={{
                      backgroundColor: "var(--bg-card)",
                      padding: "20px",
                      borderRadius: "12px",
                      cursor: "pointer",
                      transition: "all 0.3s ease",
                      border: activeFaq === idx ? "1.5px solid var(--primary)" : "1px solid var(--border)"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <FaqIcon style={{ color: "var(--primary)", flexShrink: 0, fontSize: "16px" }} />
                        <h3 style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-main)", margin: 0 }}>{faq.q}</h3>
                      </div>
                      <FaChevronDown
                        style={{
                          fontSize: "14px",
                          color: "var(--primary)",
                          transform: activeFaq === idx ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 0.3s",
                          flexShrink: 0
                        }}
                      />
                    </div>
                    {activeFaq === idx && (
                      <p style={{ marginTop: "12px", fontSize: "14px", color: "var(--text-muted)", lineHeight: "1.6", borderTop: "1px solid var(--border)", paddingTop: "12px" }}>
                        {faq.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT COLUMN: SUBMIT TICKET FORM */}
          <div className="premium-card" style={{ padding: "28px", border: "1px solid var(--border-color)", borderRadius: "16px", boxShadow: "var(--shadow-xs)" }}>
            <h2 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-main)", marginBottom: "24px", display: "flex", alignItems: "center", gap: "10px" }}>
              <FaEnvelopeOpenText style={{ color: "var(--primary)" }} /> Send us a Message
            </h2>

            {!isLoggedIn ? (
              <div style={{ textAlign: "center", padding: "32px 16px", background: "var(--bg-subtle)", borderRadius: "12px", border: "1px dashed var(--border-strong)" }}>
                <FaLock style={{ fontSize: "28px", color: "var(--primary)", marginBottom: "12px" }} />
                <h3 style={{ margin: "0 0 6px 0", fontSize: "17px", fontWeight: 700, color: "var(--text-main)" }}>Sign in to submit a ticket</h3>
                <p style={{ margin: "0 0 18px 0", fontSize: "13.5px", color: "var(--text-muted)", lineHeight: 1.5 }}>
                  Please log in so our team can link your request to your account and track replies in your ticket history.
                </p>
                <Link to="/login" style={{ textDecoration: "none" }}>
                  <button type="button" className="btn-primary" style={{ padding: "11px 22px", borderRadius: "10px", fontSize: "13.5px", fontWeight: 700, cursor: "pointer" }}>
                    Sign In to Continue
                  </button>
                </Link>
              </div>
            ) : success ? (
              <div style={{ textAlign: "center", padding: "40px 10px" }}>
                <FaCheckCircle style={{ fontSize: "52px", color: "var(--primary)", marginBottom: "16px" }} />
                <h3 style={{ fontSize: "20px", fontWeight: 800, color: "var(--primary)", marginBottom: "8px" }}>Ticket Submitted!</h3>
                <p style={{ color: "var(--text-muted)", fontSize: "14px", lineHeight: "1.6" }}>
                  Your support request has been logged. We'll contact you at <strong>{email}</strong> within 24 hours.
                </p>
                <div className="inline-alert inline-alert-success" style={{ marginTop: 16, justifyContent: "center", display: "flex", alignItems: "center", gap: "8px" }}>
                  <FaTicketAlt /> {createdTicketId ? `Ticket ID: #${createdTicketId} — Keep this for reference` : "Your ticket has been saved to your history below"}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                {formError && (
                  <div className="inline-alert inline-alert-error" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <FaExclamationTriangle /> {formError}
                  </div>
                )}
                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "8px" }}>What do you need help with?</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "12px",
                      borderRadius: "8px",
                      backgroundColor: "var(--bg-card)",
                      border: "1px solid var(--border)",
                      color: "var(--text-main)",
                      fontSize: "14px",
                      outline: "none"
                    }}
                  >
                    <option value="billing">Billing & Payments Inquiry</option>
                    <option value="worker">Issue with Professional Worker</option>
                    <option value="booking">Booking & Rescheduling</option>
                    <option value="bug">Technical App Bug</option>
                    <option value="other">Other General Inquiry</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "8px" }}>Email Address</label>
                  <input
                    type="email"
                    required
                    placeholder="Enter your email address..."
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "12px",
                      borderRadius: "8px",
                      backgroundColor: "var(--bg-card)",
                      border: "1px solid var(--border)",
                      color: "var(--text-main)",
                      fontSize: "14px",
                      outline: "none",
                      boxSizing: "border-box"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "8px" }}>Phone Number</label>
                  <input
                    type="tel"
                    required
                    placeholder="Enter your mobile number..."
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "12px",
                      borderRadius: "8px",
                      backgroundColor: "var(--bg-card)",
                      border: "1px solid var(--border)",
                      color: "var(--text-main)",
                      fontSize: "14px",
                      outline: "none",
                      boxSizing: "border-box"
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "8px" }}>Tell us more about it</label>
                  <textarea
                    rows="4"
                    required
                    placeholder="Provide details about your query..."
                    value={issue}
                    onChange={(e) => setIssue(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "12px",
                      borderRadius: "8px",
                      backgroundColor: "var(--bg-card)",
                      border: "1px solid var(--border)",
                      color: "var(--text-main)",
                      fontSize: "14px",
                      outline: "none",
                      resize: "vertical",
                      boxSizing: "border-box"
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary"
                  style={{
                    padding: "14px",
                    borderRadius: "8px",
                    fontWeight: 700,
                    fontSize: "14px",
                    cursor: isSubmitting ? "not-allowed" : "pointer",
                    opacity: isSubmitting ? 0.7 : 1,
                    transition: "all 0.2s ease",
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px"
                  }}
                >
                  <FaPaperPlane /> {isSubmitting ? "Sending Message..." : "Send Message"}
                </button>
              </form>
            )}
          </div>

        </div>

        {/* Past Messages (Authenticated Users) */}
        {isLoggedIn && (
          <div className="premium-card" style={{ marginTop: "60px", padding: "35px" }}>
            <h2 style={{ fontSize: "22px", fontWeight: 800, color: "var(--text-main)", marginBottom: "20px", display: "flex", alignItems: "center", gap: "10px" }}>
              <FaHistory style={{ color: "var(--primary)" }} /> Your Past Messages
            </h2>
            {history.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontStyle: "italic" }}>No previously submitted support tickets found under your account name.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--text-muted)", fontSize: "13px", textTransform: "uppercase" }}>
                      <th style={{ padding: "12px 10px" }}>Date</th>
                      <th style={{ padding: "12px 10px" }}>Issue Category</th>
                      <th style={{ padding: "12px 10px" }}>Details</th>
                      <th style={{ padding: "12px 10px" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map(item => {
                      const rawDesc = String(item.description || "");
                      const msgMatch = rawDesc.match(/Message:\s*(.*)$/i);
                      const cleanMsg = msgMatch ? msgMatch[1].trim() : rawDesc;
                      const isResolved = item.status === "Resolved";
                      const isCancelled = item.status === "Cancelled";
                      return (
                        <tr key={item._id} style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-main)", fontSize: "14px" }}>
                          <td style={{ padding: "14px 10px", whiteSpace: "nowrap", color: "var(--text-secondary)" }}>
                            {new Date(item.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                          </td>
                          <td style={{ padding: "14px 10px", fontWeight: 600 }}>
                            {String(item.issue_type || "Support").replace(/^SUPPORT TICKET:\s*/i, "")}
                          </td>
                          <td style={{ padding: "14px 10px", color: "var(--text-secondary)", maxWidth: "420px" }}>
                            {cleanMsg.length > 90 ? `${cleanMsg.slice(0, 88)}…` : cleanMsg}
                          </td>
                          <td style={{ padding: "14px 10px" }}>
                            <span style={{
                              padding: "4px 10px",
                              borderRadius: "999px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: isResolved ? "var(--success-light)" : isCancelled ? "var(--danger-light)" : "var(--warning-light)",
                              color: isResolved ? "var(--text-success)" : isCancelled ? "var(--text-danger)" : "var(--text-warning)",
                              border: `1px solid ${isResolved ? "var(--success-border)" : isCancelled ? "var(--danger-border)" : "var(--warning-border)"}`,
                            }}>
                              {item.status || "Pending"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default SupportPage;

