import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { FaMobileAlt, FaCreditCard, FaUniversity, FaMoneyBillWave, FaCheckCircle } from "react-icons/fa";

function PaymentPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  
  const [amount, setAmount] = useState(queryParams.get("amount") || "500");
  const [method, setMethod] = useState("UPI");
  const [processing, setProcessing] = useState(false);
  const [paySuccess, setPaySuccess] = useState(false);
  const [payError, setPayError] = useState("");

  const currentUsr = sessionStorage.getItem("userName") || "Verified Client";

  const PAYMENT_OPTIONS = [
    { id: "UPI", label: "Google Pay / PhonePe", icon: <FaMobileAlt size={18} style={{ color: "var(--primary)" }} />, desc: "Pay directly via UPI ID" },
    { id: "Card", label: "Credit / Debit Card", icon: <FaCreditCard size={18} style={{ color: "var(--primary)" }} />, desc: "Visa, Mastercard, RuPay" },
    { id: "NetBanking", label: "Net Banking", icon: <FaUniversity size={18} style={{ color: "var(--primary)" }} />, desc: "Log into secure bank portals" },
    { id: "Cash", label: "Cash Pay-in", icon: <FaMoneyBillWave size={18} style={{ color: "var(--primary)" }} />, desc: "Offline collection points" }
  ];

  const handleConfirmTopup = async () => {
    const numericAmt = parseInt(amount, 10);
    setPayError("");
    if (isNaN(numericAmt) || numericAmt <= 0) {
      setPayError("Please enter a valid amount greater than ₹0.");
      return;
    }
    setPayError("Online payment gateway verification is not enabled yet. Please contact Admin Support to credit your wallet balance securely.");
  };

  return (
    <div style={{ 
      minHeight: "100vh", 
      background: "var(--bg-main)", 
      display: "flex", 
      justifyContent: "center", 
      alignItems: "center",
      padding: "20px",
      fontFamily: "'Inter', system-ui, sans-serif"
    }}>
      <div style={{
         backgroundColor: "var(--bg-card)",
         width: "100%",
         maxWidth: "480px",
         borderRadius: "24px",
         boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.15)",
         overflow: "hidden"
      }}>
         {/* Heading Ribbon */}
         <div style={{ background: "linear-gradient(135deg, #1e293b, var(--text-main))", color: "white", padding: "30px 24px", textAlign: "center" }}>
            <h2 style={{ margin: "0 0 4px 0", fontSize: "22px", fontWeight: 800, display: "inline-flex", alignItems: "center", gap: "8px" }}><FaCreditCard size={18} /> Add Money to Wallet</h2>
            <p style={{ margin: 0, fontSize: "14px", opacity: 0.8 }}>Secure SSL encrypted payment</p>
         </div>

         {paySuccess && (
           <div className="inline-alert inline-alert-success" style={{ margin: "20px 24px 0", justifyContent: "center", fontWeight: 700 }}>
             <FaCheckCircle size={15} style={{ marginRight: "6px" }} /> ₹{amount} added successfully! Redirecting to dashboard...
           </div>
         )}
         {payError && (
           <div className="inline-alert inline-alert-error" style={{ margin: "20px 24px 0" }}>
             {payError}
           </div>
         )}

         <div style={{ padding: "30px 24px" }}>
            {/* Amount Field */}
            <label style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase", marginBottom: "8px", display: "block" }}>
               Load Amount
            </label>
            <div style={{ position: "relative", marginBottom: "24px" }}>
               <span style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", fontSize: "20px", fontWeight: 800, color: "var(--text-main)" }}>₹</span>
               <input 
                 type="number"
                 value={amount}
                 onChange={(e) => setAmount(e.target.value)}
                 disabled={processing}
                 style={{
                    width: "100%", padding: "16px 16px 16px 40px", borderRadius: "14px", border: "2.5px solid #e2e8f0",
                    fontSize: "22px", fontWeight: 800, boxSizing: "border-box", outline: "none", color: "var(--text-main)"
                 }}
               />
            </div>

            {/* Selector Grid */}
            <label style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-secondary)", textTransform: "uppercase", marginBottom: "12px", display: "block" }}>
               Choose Payment Method
            </label>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "28px" }}>
               {PAYMENT_OPTIONS.map(opt => {
                  const isSelected = method === opt.id;
                  return (
                     <div 
                       key={opt.id}
                       onClick={() => !processing && setMethod(opt.id)}
                       style={{
                          padding: "16px",
                          borderRadius: "16px",
                          border: `2px solid ${isSelected ? "var(--primary)" : "#e2e8f0"}`,
                          backgroundColor: isSelected ? "var(--primary-light)" : "white",
                          display: "flex",
                          alignItems: "center",
                          gap: "14px",
                          cursor: processing ? "default" : "pointer",
                          transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                          transform: isSelected ? "scale(1.02)" : "scale(1)",
                       }}
                     >
                        <div style={{ fontSize: "26px" }}>{opt.icon}</div>
                        <div style={{ flex: 1 }}>
                           <div style={{ fontWeight: 700, fontSize: "15px", color: "var(--text-main)" }}>{opt.label}</div>
                           <div style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-secondary)" }}>{opt.desc}</div>
                        </div>
                        <div style={{
                           width: "20px", height: "20px", borderRadius: "50%", border: "2px solid " + (isSelected ? "var(--primary)" : "#cbd5e1"),
                           display: "flex", justifyContent: "center", alignItems: "center"
                        }}>
                           {isSelected && <div style={{ width: "10px", height: "10px", borderRadius: "50%", backgroundColor: "var(--primary)" }} />}
                        </div>
                     </div>
                  );
               })}
            </div>

            <button 
               onClick={handleConfirmTopup}
               disabled={processing}
               style={{
                  width: "100%",
                  padding: "18px",
                  borderRadius: "14px",
                  border: "none",
                  background: processing ? "#94a3b8" : "linear-gradient(135deg, var(--success), #059669)",
                  color: "white",
                  fontSize: "17px",
                  fontWeight: 800,
                  cursor: processing ? "not-allowed" : "pointer",
                  boxShadow: "0 10px 20px rgba(16, 185, 129, 0.25)",
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: "10px"
               }}
            >
               {processing ? (
                   <>Processing...</>
               ) : (
                   <>Add ₹{amount || 0} to Wallet</>
               )}
            </button>

            <button 
               onClick={() => navigate(-1)}
               disabled={processing}
               style={{
                  width: "100%", marginTop: "14px", background: "none", border: "none",
                  color: "var(--text-secondary)", fontSize: "13px", fontWeight: 600, cursor: "pointer", textDecoration: "underline"
               }}
            >
               Cancel
            </button>
         </div>
      </div>
    </div>
  );
}

export default PaymentPage;
