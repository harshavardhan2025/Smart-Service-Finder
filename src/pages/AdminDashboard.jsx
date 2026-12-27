import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar";
import { use3dTilt } from "../utils/use3dTilt";
import { getAuthHeaders, getLocalYMD, parsePrice, toStringArray, isOfferOrPlanActiveLocal } from "../utils/common";
import { FaChartBar, FaCalendarAlt, FaTools, FaHardHat, FaUser, FaExclamationTriangle, FaTag, FaMoneyBillWave, FaBalanceScale, FaClock, FaBell, FaShieldAlt, FaUserShield, FaCircle } from "react-icons/fa";
import SecurityLogs from "../components/SecurityLogs";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";


function AdminDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");
  const revenueCardRef = use3dTilt();
  const averageCardRef = use3dTilt();
  const workersCardRef = use3dTilt();
  const customersCardRef = use3dTilt();

  // Live state pulled dynamically from sharedStore
  const [workers, setWorkers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [liveRealTimeBookings, setLiveRealTimeBookings] = useState([]);
  const [adminNotifications, setAdminNotifications] = useState([]);
  const [overdueBookings, setOverdueBookings] = useState([]);
  const [expandedMaps, setExpandedMaps] = useState({});

  // Initial Services Mock State (Category management with Sub-categories matching NearbyWorkers.jsx)
  const [services, setServices] = useState([
    { id: "carpentry", name: "Carpentry", icon: "🪚" },
    { id: "plumbing", name: "Plumbing", icon: "🔧" },
    { id: "electrical", name: "Electrical", icon: "⚡" },
    { 
      id: "cleaning", 
      name: "Cleaning", 
      icon: "🧹", 
      subServices: [
        { id: "floor_cleaning", name: "Floor cleaning", icon: "🧹" }, 
        { id: "utensils_cleaning", name: "Utensils Cleaning", icon: "🍽️" },
        { id: "house_cleaning", name: "House Cleaning", icon: "🏠" }
      ] 
    },
    { 
      id: "painting", 
      name: "Painting", 
      icon: "🎨", 
      subServices: [
        { id: "putty_coating", name: "Wall Putty Coating", icon: "🧱" },
        { id: "interior_painting", name: "Interior Painting", icon: "🏠" }, 
        { id: "exterior_painting", name: "Exterior Painting", icon: "🏢" },
        { id: "texture_finishers", name: "Texture & Designer Finishers", icon: "✨" },
        { id: "wallpaper_install", name: "Wallpaper Installation", icon: "🖼️" },
        { id: "wood_polishing", name: "Wood Polishing", icon: "🪵" }
      ] 
    },
    { 
      id: "mechanical", 
      name: "Mechanical", 
      icon: "⚙️", 
      subServices: [
        { id: "two_wheeler", name: "Two-Wheeler (Bikes)", icon: "🏍️" }, 
        { id: "four_wheeler", name: "Four-Wheeler (Cars)", icon: "🚗" },
        { id: "heavy_others", name: "Others (Heavy)", icon: "🚜" }
      ] 
    },
    { 
      id: "auto_cleaning", 
      name: "Automobile Cleaning", 
      icon: "🚗", 
      subServices: [
        { id: "bike_wash", name: "Bike Wash", icon: "🏍️" }, 
        { id: "car_wash", name: "Car Wash", icon: "🧼" },
        { id: "auto_cleaning_others", name: "Others", icon: "🚚" }
      ] 
    },
    { 
      id: "appliance_repair", 
      name: "Electrical Appliances Repair", 
      icon: "🔌", 
      subServices: [
        { id: "ac_repair", name: "AC Repair", icon: "❄️" }, 
        { id: "washing_machine", name: "Washing Machine", icon: "🧺" },
        { id: "geyser", name: "Geyser", icon: "🔥" },
        { id: "grinder", name: "Grinder", icon: "🌀" },
        { id: "mixer", name: "Mixer", icon: "🌪️" },
        { id: "refrigerator", name: "Refrigerator", icon: "🧊" },
        { id: "water_purifier", name: "Water Purifier", icon: "💧" }
      ] 
    },
    { 
      id: "events", 
      name: "Events", 
      icon: "🎉", 
      subServices: [
        { id: "photography", name: "Photography", icon: "📸" }, 
        { id: "purohit", name: "Purohit", icon: "🪔" },
        { id: "decor", name: "Decor", icon: "🎈" },
        { id: "mehandi", name: "Mehandi", icon: "🌿" },
        { id: "makeup", name: "Makeup", icon: "💄" }
      ] 
    },
    { id: "beauty", name: "Beauty, Salon & Spa", icon: "💅" },
    { id: "doctors", name: "Doctors", icon: "🩺" }
  ]);

  const [newServiceName, setNewServiceName] = useState("");
  const [newServiceIcon, setNewServiceIcon] = useState("");

  // Sub-categories Management States
  const [selectedMainSvc, setSelectedMainSvc] = useState("carpentry");
  const [newSubName, setNewSubName] = useState("");
  const [newSubIcon, setNewSubIcon] = useState("");
  const [editingSub, setEditingSub] = useState(null); // { svcId, subId, name, icon } if editing

  // Initial Customers State initialized as blank to await live cloud population
  const [customers, setCustomers] = useState([]);

  const [workerSearch, setWorkerSearch] = useState("");
  const [workerFilterStatus, setWorkerFilterStatus] = useState("All");
  const [workerPage, setWorkerPage] = useState(1);
  const workersPerPage = 30;

  useEffect(() => {
    setWorkerPage(1);
  }, [workerSearch, workerFilterStatus]);

  const [customerSearch, setCustomerSearch] = useState("");
  const [escrowSearch, setEscrowSearch] = useState("");
  const [complaintSearch, setComplaintSearch] = useState("");
  const [refundModal, setRefundModal] = useState(null);
  const [refundAmount, setRefundAmount] = useState("");

  const [bookingAdminSearch, setBookingAdminSearch] = useState("");
  const [bookingAdminFilter, setBookingAdminFilter] = useState("All");
  const [bookingAdminPage, setBookingAdminPage] = useState(1);
  const bookingsAdminPerPage = 15;

  const [adminPlans, setAdminPlans] = useState([]);
  const [adminOffers, setAdminOffers] = useState([]);
  // Form states for creating/editing a Plan
  const [editingPlan, setEditingPlan] = useState(null);
  const [planForm, setPlanForm] = useState({ title: "", price: "", period: "year", features: "", color: "#4f46e5", btnText: "Subscribe Now", workerId: "", terms: "", startDate: "", endDate: "", cancellationPolicy: "", city: "", limitPerUser: "" });
  const [expandedWorkerRow, setExpandedWorkerRow] = useState(null);

  // Form states for creating/editing an Offer
  const [editingOffer, setEditingOffer] = useState(null);
  const [offerForm, setOfferForm] = useState({ code: "", discount: "", desc: "", expiry: "", terms: "", startDate: "", endDate: "", city: "", validServices: "", minPrice: "", limitPerUser: "" });
  // Send money form states
  const [sendMoneyWorkerId, setSendMoneyWorkerId] = useState("");
  const [sendMoneyWorkerAmount, setSendMoneyWorkerAmount] = useState("");
  const [sendMoneyWorkerReason, setSendMoneyWorkerReason] = useState("");

  const [sendMoneyCustomerId, setSendMoneyCustomerId] = useState("");
  const [sendMoneyCustomerAmount, setSendMoneyCustomerAmount] = useState("");
  const [sendMoneyCustomerReason, setSendMoneyCustomerReason] = useState("");

  const [adminMessage, setAdminMessage] = useState(null);
  const showAdminMessage = (msg, type = "success") => {
    setAdminMessage({ msg, type });
    setTimeout(() => setAdminMessage(null), 5000);
  };

  const filteredWorkers = workers.filter((w) => {
    const matchesSearch = (w.name || "").toLowerCase().includes(workerSearch.toLowerCase()) ||
                          (w.service || "").toLowerCase().includes(workerSearch.toLowerCase()) ||
                          (w.city || "").toLowerCase().includes(workerSearch.toLowerCase());
    const matchesStatus = workerFilterStatus === "All" || w.status === workerFilterStatus;
    return matchesSearch && matchesStatus;
  });

  const totalWorkerPages = Math.ceil(filteredWorkers.length / workersPerPage);
  const paginatedWorkers = filteredWorkers.slice((workerPage - 1) * workersPerPage, workerPage * workersPerPage);

  const filteredCustomers = customers.filter((c) => {
    return (c.name || "").toLowerCase().includes(customerSearch.toLowerCase()) ||
           (c.email || "").toLowerCase().includes(customerSearch.toLowerCase()) ||
           (c.phone || "").toLowerCase().includes(customerSearch.toLowerCase());
  });

  const filteredAdminBookings = liveRealTimeBookings.filter((b) => {
    const s = bookingAdminSearch.toLowerCase();
    const matchesSearch = !bookingAdminSearch ||
      (b.service || "").toLowerCase().includes(s) ||
      (b.customer_name || b.customerName || b.name || "").toLowerCase().includes(s) ||
      (b.worker_name || b.workerName || "").toLowerCase().includes(s) ||
      (b.city || b.address || "").toLowerCase().includes(s) ||
      (String(b._id || b.id || "")).toLowerCase().includes(s);
    const matchesStatus = bookingAdminFilter === "All" || b.status === bookingAdminFilter;
    return matchesSearch && matchesStatus;
  });
  const totalAdminBookingPages = Math.ceil(filteredAdminBookings.length / bookingsAdminPerPage) || 1;
  const paginatedAdminBookings = filteredAdminBookings.slice((bookingAdminPage - 1) * bookingsAdminPerPage, bookingAdminPage * bookingsAdminPerPage);

  const syncAdminStore = async () => {
    const headers = getAuthHeaders();
    try {
      const [wResp, bResp, cResp, pResp, oResp, tResp, uResp, nResp, odResp] = await Promise.all([
        fetch("/api/workers?adminView=true", { headers }),
        fetch("/api/bookings", { headers }),
        fetch("/api/complaints", { headers }),
        fetch("/api/plans?adminView=true", { headers }),
        fetch("/api/offers?adminView=true", { headers }),
        fetch("/api/transactions", { headers }),
        fetch("/api/users?role=user", { headers }),
        fetch("/api/notifications?role=admin", { headers }),
        fetch("/api/bookings/overdue", { headers }),
      ]);

      if (wResp.ok) {
        const wData = await wResp.json();
        if (Array.isArray(wData)) setWorkers(wData);
      }

      let bData = [];
      if (bResp.ok) {
        const parsedB = await bResp.json();
        if (Array.isArray(parsedB)) {
          bData = parsedB;
          setLiveRealTimeBookings(bData);
          setBookings(bData);
        }
      }
      if (cResp.ok) {
        const cData = await cResp.json();
        if (Array.isArray(cData)) setComplaints(cData);
      }
      if (pResp.ok) {
        const pData = await pResp.json();
        if (Array.isArray(pData)) setAdminPlans(pData);
      }
      if (oResp.ok) {
        const oData = await oResp.json();
        if (Array.isArray(oData)) setAdminOffers(oData);
      }
      if (tResp.ok) {
        const tData = await tResp.json();
        if (Array.isArray(tData)) setTransactions(tData);
      }
      if (uResp.ok) {
        const usersData = await uResp.json();
        if (Array.isArray(usersData)) {
          setCustomers(usersData.map(u => {
            const customerBookings = bData.filter(b => String(b.customer_id) === String(u._id));
            return {
              id: u._id,
              name: u.name,
              email: u.email,
              phone: u.phone || "N/A",
              status: u.status || "Active",
              walletBalance: typeof u.walletBalance === "number" ? u.walletBalance : parsePrice(u.walletBalance, 0),
              bookings: customerBookings.length,
              subscriptions: Array.isArray(u.subscriptions) ? u.subscriptions : []
            };
          }));
        }
      }

      if (nResp.ok) {
        const nData = await nResp.json();
        if (Array.isArray(nData)) {
          setAdminNotifications(nData.filter(n => n && (n.type === "emergency" || String(n.title || "").includes("SOS"))));
        }
      }

      if (odResp.ok) {
        const odData = await odResp.json();
        if (Array.isArray(odData)) setOverdueBookings(odData);
      } else {
        const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
        const fallbackOverdue = bData.filter(b => {
          if (b.status !== "Started") return false;
          const ref = new Date(b.startedAt || b.updatedAt || b.createdAt);
          return !Number.isNaN(ref.getTime()) && ref.getTime() < oneDayAgo;
        });
        setOverdueBookings(fallbackOverdue);
      }
    } catch (err) { console.error("Background sync fail", err); }
  };

  useEffect(() => {
    // Rigid Firewall Check: Enforce Admin Identity Exclusivity instantly
    const role = sessionStorage.getItem("userRole");
    if (role !== "admin") {
       navigate("/login");
       return;
    }

    const fetchCloudBookings = async () => {
       try {
          const resp = await fetch("/api/bookings", { headers: getAuthHeaders() });
          if (resp.ok) {
             const data = await resp.json();
             setLiveRealTimeBookings(data);
          }
       } catch(err) { console.error("Cloud fetch failed."); }
    };
    const fetchCloudWorkers = async () => {
       try {
          const resp = await fetch("/api/workers?adminView=true", { headers: getAuthHeaders() });
          if (resp.ok) {
             const data = await resp.json();
             setWorkers(data);
          }
       } catch(err) { console.error("Workers cloud fetch failed."); }
    };

    fetchCloudBookings();
    fetchCloudWorkers();
    syncAdminStore();
    // Accelerated state tracking to 5 seconds to ensure rapid life-safety responsiveness
    const interval = setInterval(syncAdminStore, 5000); 
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  const location = useLocation();

  useEffect(() => {
    if (location.state && location.state.resetTab) {
      setActiveTab(location.state.resetTab);
      // Strip state from current history entry so it does not trigger again unexpectedly
      window.history.replaceState({}, document.title);
    }
  }, [location]);

  const hasActiveSos = adminNotifications.some(n => !n.is_read);

  useEffect(() => {
    if (!hasActiveSos) return;
    
    // Play Web Audio siren sound (reuse single AudioContext to prevent handle leaks!)
    let audioCtx = null;
    let alarmInterval = null;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return;
    }

    const playSiren = () => {
      try {
        if (!audioCtx || audioCtx.state === "closed") return;
        if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});

        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(440, audioCtx.currentTime);
        osc.frequency.linearRampToValueAtTime(880, audioCtx.currentTime + 0.5);

        gainNode.gain.setValueAtTime(0.08, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.8);

        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.8);
      } catch (e) { console.error("Web Audio alert blocked by browser autoplay", e); }
    };

    playSiren();
    alarmInterval = setInterval(playSiren, 2500);

    return () => {
      if (alarmInterval) clearInterval(alarmInterval);
      if (audioCtx && audioCtx.state !== "closed") audioCtx.close().catch(() => {});
    };
  }, [hasActiveSos]);

  const getCustomerSpent = (customerName) => {
    const target = String(customerName || "").toLowerCase();
    const customerTransactions = transactions.filter(t => t.customer && String(t.customer).toLowerCase() === target);
    const liveSum = customerTransactions.reduce((sum, t) => sum + parsePrice(t.amount, 0), 0);
    return `₹${Math.round(liveSum * 100) / 100}`;
  };

  const handleDeleteCustomer = async (id, name) => {
    if (window.confirm(`Are you sure you want to permanently delete customer account "${name}"? This is destructive and irreversible.`)) {
      try {
         const resp = await fetch(`/api/users/${id}`, { method: "DELETE", headers: getAuthHeaders() });
         if (!resp.ok) throw new Error("Server rejected request");
         
         setCustomers(customers.filter(c => c.id !== id));
         alert(`Customer account "${name}" permanently deleted from the ledger.`);
      } catch(err) { alert("Failed to purge customer account from cloud database."); }
    }
  };

  const handleSendMoneyToWorker = async (e) => {
    e.preventDefault();
    if (!sendMoneyWorkerId) {
      alert("Please select a worker first.");
      return;
    }
    if (!sendMoneyWorkerAmount || isNaN(sendMoneyWorkerAmount) || Number(sendMoneyWorkerAmount) <= 0) {
      alert("Please enter a valid amount greater than 0.");
      return;
    }

    try {
      const res = await fetch(`/api/workers/${sendMoneyWorkerId}/send-money`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          amount: Number(sendMoneyWorkerAmount),
          reason: sendMoneyWorkerReason
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send money to worker.");
      }

      alert(`Successfully sent ₹${sendMoneyWorkerAmount} to worker!`);
      setSendMoneyWorkerId("");
      setSendMoneyWorkerAmount("");
      setSendMoneyWorkerReason("");
      syncAdminStore();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleSendMoneyToCustomer = async (e) => {
    e.preventDefault();
    if (!sendMoneyCustomerId) {
      alert("Please select a customer first.");
      return;
    }
    if (!sendMoneyCustomerAmount || isNaN(sendMoneyCustomerAmount) || Number(sendMoneyCustomerAmount) <= 0) {
      alert("Please enter a valid amount greater than 0.");
      return;
    }

    try {
      const res = await fetch(`/api/users/${sendMoneyCustomerId}/send-money`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          amount: Number(sendMoneyCustomerAmount),
          reason: sendMoneyCustomerReason
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send money to customer.");
      }

      alert(`Successfully sent ₹${sendMoneyCustomerAmount} to customer!`);
      setSendMoneyCustomerId("");
      setSendMoneyCustomerAmount("");
      setSendMoneyCustomerReason("");
      syncAdminStore();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  // Calculate true database stats dynamically from loaded transactions and bookings
  const totalRevenue = transactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  const averageBookingValue = liveRealTimeBookings.length > 0
    ? Math.round(liveRealTimeBookings.reduce((sum, b) => sum + (Number(b.price) || 0), 0) / liveRealTimeBookings.length)
    : 0;

  const completedBookingsCount = liveRealTimeBookings.filter(b => b.status === "Completed" || b.status === "Paid Out").length;
  const pendingBookingsCount = liveRealTimeBookings.filter(b => b.status === "Pending").length;
  const cancelledBookingsCount = liveRealTimeBookings.filter(b => b.status === "Cancelled").length;

  // Add Service Handler
  const handleAddService = (e) => {
    e.preventDefault();
    if (!newServiceName.trim() || !newServiceIcon.trim()) return;

    const newSvc = {
      id: newServiceName.trim().toLowerCase().replace(/\s+/g, "-"),
      name: newServiceName.trim(),
      icon: newServiceIcon.trim()
    };

    setServices([...services, newSvc]);
    setNewServiceName("");
    setNewServiceIcon("");
    alert("New service successfully added!");
  };

  // Remove Service Handler
  const handleRemoveService = (id) => {
    if (window.confirm("Are you sure you want to remove this service?")) {
      setServices(services.filter((s) => s.id !== id));
    }
  };

  // Add Sub-Service Handler
  const handleAddSubService = (e) => {
    e.preventDefault();
    if (!newSubName.trim() || !newSubIcon.trim()) return;

    const newSub = {
      id: newSubName.trim().toLowerCase().replace(/\s+/g, "_"),
      name: newSubName.trim(),
      icon: newSubIcon.trim()
    };

    const updated = services.map(s => {
      if (s.id === selectedMainSvc) {
        return {
          ...s,
          subServices: [...(s.subServices || []), newSub]
        };
      }
      return s;
    });

    setServices(updated);
    setNewSubName("");
    setNewSubIcon("");
    alert("New sub-service category successfully added!");
  };

  // Remove Sub-Service Handler
  const handleRemoveSubService = (svcId, subId) => {
    if (window.confirm("Are you sure you want to remove this sub-service category?")) {
      const updated = services.map(s => {
        if (s.id === svcId) {
          return {
            ...s,
            subServices: (s.subServices || []).filter(sub => sub.id !== subId)
          };
        }
        return s;
      });
      setServices(updated);
      alert("Sub-service category removed successfully! 🗑️");
    }
  };

  // Edit Sub-Service Handler
  const handleSaveEditSub = (e) => {
    e.preventDefault();
    if (!editingSub || !editingSub.name.trim() || !editingSub.icon.trim()) return;

    const updated = services.map(s => {
      if (s.id === editingSub.svcId) {
        return {
          ...s,
          subServices: (s.subServices || []).map(sub => {
            if (sub.id === editingSub.subId) {
              return { ...sub, name: editingSub.name.trim(), icon: editingSub.icon.trim() };
            }
            return sub;
          })
        };
      }
      return s;
    });

    setServices(updated);
    setEditingSub(null);
    alert("Sub-service category updated successfully! ✏️");
  };

  // Toggle Worker Status (Block / Active)
  // Toggle Worker Status physically in Database
  const toggleWorkerStatus = async (id) => {
    const worker = workers.find(w => w._id === id);
    if (!worker) return;
    
    const newStatus = worker.status === "Active" ? "Blocked" : "Active";
    try {
       const resp = await fetch(`/api/workers/${id}`, {
         method: "PATCH",
         headers: getAuthHeaders(),
         body: JSON.stringify({ status: newStatus })
       });
       if (!resp.ok) throw new Error("Status update rejected");
       setWorkers(workers.map(w => w._id === id ? { ...w, status: newStatus } : w));
       alert(`Worker "${worker.name}" has been ${newStatus} globally!`);
    } catch(err) { alert("Cloud update failed"); }
  };

  // Dynamically Adjust Worker Price based on Performance
  const updateWorkerPrice = async (id, currentPrice) => {
    const worker = workers.find(w => w._id === id);
    if (!worker) return;
    
    const newPrice = window.prompt(`Enter new base rate for "${worker.name}" (Current: ₹${currentPrice || 0}):`, currentPrice);
    if (!newPrice || isNaN(newPrice) || Number(newPrice) <= 0) return;
    
    try {
       const resp = await fetch(`/api/workers/${id}`, {
         method: "PATCH",
         headers: getAuthHeaders(),
         body: JSON.stringify({ price: Number(newPrice) })
       });
       if (!resp.ok) throw new Error("Price patch failed");
       
       setWorkers(workers.map(w => w._id === id ? { ...w, price: Number(newPrice) } : w));
       alert(`Successfully updated performance price for ${worker.name} to ₹${newPrice}!`);
    } catch(err) { alert("Failed to update cloud price profile."); }
  };

  // Permanently Delete Worker physically in Database
  const handleRemoveWorker = async (id, name) => {
    if (window.confirm(`Are you sure you want to permanently delete worker "${name}"? This cannot be undone.`)) {
       try {
          const resp = await fetch(`/api/workers/${id}`, {
            method: "DELETE",
            headers: getAuthHeaders()
          });
          if (!resp.ok) throw new Error("Delete rejected");
          setWorkers(workers.filter(w => w._id !== id));
          alert(`Worker "${name}" has been completely removed from the system.`);
       } catch(err) { alert("Cloud delete failed."); }
    }
  };

  // Toggle Customer Status


  const openRefundModal = (complaint, verdict) => {
    const linkedBooking = liveRealTimeBookings.find(b => String(b._id) === String(complaint.booking_id));
    const assignedWorker = linkedBooking ? workers.find(w => String(w._id) === String(linkedBooking.worker_id)) : null;
    setRefundModal({
      complaintId: complaint._id,
      verdict,
      complaint,
      booking: linkedBooking || null,
      worker: assignedWorker || null
    });
    setRefundAmount(linkedBooking ? String(linkedBooking.price) : "0");
  };

  const handleComplaintVerdict = async () => {
    if (!refundModal) return;
    try {
       const amount = Number(refundAmount) || 0;
       const resp = await fetch(`/api/complaints/${refundModal.complaintId}/resolve`, {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify({ verdict: refundModal.verdict, refundAmount: amount })
       });
       const data = await resp.json().catch(() => ({}));
       if (!resp.ok) throw new Error(data.error || "Server rejected patch.");
       
       alert(`⚖️ DECISION RECORDED!\nComplaint resolved as ${refundModal.verdict}. ${amount > 0 ? `₹${amount} refund issued to customer.` : 'No refund issued.'}`);
       setRefundModal(null);
       setRefundAmount("");
       syncAdminStore();
    } catch(err) { alert(`🛑 Failed to resolve decision: ${err.message}`); }
  };

  // Dynamic monthly chart points based on real payment volumes
  const getChartData = () => {
    const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const currentDate = new Date();
    const months = [];
    for (let i = 4; i >= 0; i--) {
      const d = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
      months.push({
        year: d.getFullYear(),
        month: d.getMonth(),
        label: monthNames[d.getMonth()],
        total: 0
      });
    }

    transactions.forEach(t => {
      if (!t.createdAt) return;
      const tDate = new Date(t.createdAt);
      const tYear = tDate.getFullYear();
      const tMonth = tDate.getMonth();
      
      const mMatch = months.find(m => m.year === tYear && m.month === tMonth);
      if (mMatch) {
        mMatch.total += (t.amount || 0);
      }
    });

    const currentMonthTotal = months[4].total;
    const finalRevenue = months.map((m, idx) => {
      if (m.total > 0) return m.total;
      const baseRef = currentMonthTotal > 0 ? currentMonthTotal : 15802;
      const multipliers = [0.15, 0.35, 0.55, 0.80, 1.0];
      return Math.round(baseRef * multipliers[idx]);
    });

    const maxVal = Math.max(...finalRevenue) * 1.15;

    return finalRevenue.map((val, idx) => {
      const x = idx * 100;
      const y = 135 - (val / maxVal) * 110;
      return { x, y, value: val, label: months[idx].label };
    });
  };

  const chartPts = getChartData();
  const linePath = `M ${chartPts[0].x} ${chartPts[0].y} L ${chartPts[1].x} ${chartPts[1].y} L ${chartPts[2].x} ${chartPts[2].y} L ${chartPts[3].x} ${chartPts[3].y} L ${chartPts[4].x} ${chartPts[4].y}`;
  const areaPath = `M ${chartPts[0].x} 140 L ${chartPts[0].x} ${chartPts[0].y} L ${chartPts[1].x} ${chartPts[1].y} L ${chartPts[2].x} ${chartPts[2].y} L ${chartPts[3].x} ${chartPts[3].y} L ${chartPts[4].x} ${chartPts[4].y} L ${chartPts[4].x} 140 Z`;

  // Dynamic booking time peak slot calculations
  const getPeakStats = () => {
    let morningCount = 0;
    let afternoonCount = 0;
    let eveningCount = 0;

    liveRealTimeBookings.forEach(b => {
      if (!b.time) return;
      const match = String(b.time).match(/(\d+)(?::(\d+))?\s*(AM|PM)/i);
      if (!match) return;

      let hours = parseInt(match[1], 10);
      const modifier = match[3].toUpperCase();

      if (modifier === "PM" && hours < 12) hours += 12;
      if (modifier === "AM" && hours === 12) hours = 0;

      if (hours >= 9 && hours < 12) {
        morningCount++;
      } else if (hours >= 12 && hours < 16) {
        afternoonCount++;
      } else if (hours >= 16 && hours <= 21) {
        eveningCount++;
      } else {
        morningCount++;
      }
    });

    const total = (morningCount + afternoonCount + eveningCount) || 1;
    
    return [
      { label: "🌅 Morning Rush (9 AM - 12 PM)", pct: Math.round((morningCount / total) * 100), color: "#c6ad8f", count: `${morningCount} Jobs` },
      { label: "☀️ Afternoon Slots (12 PM - 4 PM)", pct: Math.round((afternoonCount / total) * 100), color: "#425664", count: `${afternoonCount} Jobs` },
      { label: "🌇 Evening Demands (4 PM - 9 PM)", pct: Math.round((eveningCount / total) * 100), color: "#4d724d", count: `${eveningCount} Jobs` }
    ];
  };

  const peakStats = getPeakStats();



  const adminName = sessionStorage.getItem("userName") || "Admin";

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "var(--bg-main)", color: "var(--text-main)" }}>
      <Navbar />

      {adminMessage && (
        <div style={{
          backgroundColor: adminMessage.type === "error" ? "var(--danger)" : "var(--success)",
          color: "white", padding: "12px 20px", textAlign: "center", fontWeight: 700, fontSize: "14px",
          position: "sticky", top: 0, zIndex: 9999, animation: "fadeInDown 0.3s"
        }}>
          {adminMessage.msg}
        </div>
      )}

      <div style={{ display: "flex", flex: 1 }}>
        {/* Left Sidebar */}
        <div
          style={{
            width: "280px",
            backgroundColor: "var(--bg-card)",
            color: "var(--text-main)",
            borderRight: "1.5px solid var(--border-color)",
            padding: "30px 20px",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            boxShadow: "4px 0 10px rgba(0,0,0,0.03)"
          }}
        >

          {[
            { id: "overview", name: "Overview & Revenue", icon: <FaChartBar size={14} /> },
            { id: "bookings", name: `All Bookings (${liveRealTimeBookings.length})`, icon: <FaCalendarAlt size={14} /> },
            { id: "services", name: "Manage Services", icon: <FaTools size={14} /> },
            { id: "workers", name: "Manage Workers", icon: <FaHardHat size={14} /> },
            { id: "customers", name: "Manage Customers", icon: <FaUser size={14} /> },
            { id: "complaints", name: `Complaints (${complaints.filter(c => c.status === "Under Review" || c.admin_verdict === "Pending").length})`, icon: <FaExclamationTriangle size={14} /> },
            { id: "plans-offers", name: "Manage Plans & Offers", icon: <FaTag size={14} /> },
            { id: "escrow-payouts", name: "Escrow Payouts", icon: <FaMoneyBillWave size={14} /> },
            { id: "cancellation-refunds", name: `Cancellation Refunds (${liveRealTimeBookings.filter(b => b.status === "Cancellation Pending").length})`, icon: <FaBalanceScale size={14} /> },
            { id: "overdue-jobs", name: `Overdue Jobs (${overdueBookings.length})`, icon: <FaClock size={14} /> },
            { id: "sos-alerts", name: `SOS Alerts (${adminNotifications.filter(n => !n.is_read).length})`, icon: <FaBell size={14} /> },
            { id: "security-audit", name: "Security Audit Logs", icon: <FaShieldAlt size={14} /> }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "12px 16px",
                width: "100%",
                borderRadius: "10px",
                border: "none",
                backgroundColor: activeTab === tab.id ? "var(--primary)" : "transparent",
                color: activeTab === tab.id ? "#ffffff" : "var(--text-main)",
                boxShadow: activeTab === tab.id ? "0 4px 12px rgba(49, 82, 91, 0.25)" : "none",
                cursor: "pointer",
                textAlign: "left",
                fontSize: "14px",
                fontWeight: activeTab === tab.id ? 700 : 600,
                transition: "all 0.2s ease"
              }}
              onMouseEnter={(e) => {
                if (activeTab !== tab.id) {
                  e.currentTarget.style.backgroundColor = "var(--primary-light)";
                  e.currentTarget.style.color = "var(--text-main)";
                }
              }}
              onMouseLeave={(e) => {
                if (activeTab !== tab.id) {
                  e.currentTarget.style.backgroundColor = "transparent";
                  e.currentTarget.style.color = "var(--text-main)";
                }
              }}
            >
              <span style={{ fontSize: "18px" }}>{tab.icon}</span>
              <span style={{ color: "inherit", fontWeight: "inherit" }}>{tab.name}</span>
            </button>
          ))}
        </div>

        {/* Right Main Dashboard Area */}
        <div style={{ flex: 1, padding: "32px 40px", backgroundColor: "var(--bg-main)", color: "var(--text-main)" }}>

          {/* Admin Control Panel Banner */}
          <div className="greeting-banner" style={{ marginBottom: "24px" }}>
            <div>
              <h2><FaUserShield size={20} style={{ marginRight: 8, verticalAlign: "-3px" }} />Admin Control Panel</h2>
              <p>Monitor and manage all platform operations across users, workers, and finances</p>
            </div>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              <span className="greeting-badge" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><FaUser size={11} /> {adminName}</span>
              <span className="greeting-badge" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><FaCircle size={8} style={{ color: "var(--success)" }} /> System Active</span>
            </div>
          </div>
          
          {hasActiveSos && (
            <div style={{
              backgroundColor: "var(--danger)",
              color: "white",
              padding: "16px 24px",
              borderRadius: "12px",
              marginBottom: "30px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              animation: "siren-flash-admin 1s infinite alternate",
              boxShadow: "0 10px 20px rgba(239, 68, 68, 0.3)",
              fontFamily: "'Outfit', sans-serif"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span style={{ fontSize: "28px", animation: "pulse 0.5s infinite" }}>🚨</span>
                <div>
                  <strong style={{ fontSize: "16px", textTransform: "uppercase" }}>CRITICAL WORKER SOS EMERGENCY SIGNAL DETECTED!</strong>
                  <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "rgba(255, 255, 255, 0.95)", fontWeight: 500 }}>
                    An active emergency signal is broadcasting from the field. Dispatch services are monitoring location coordinates.
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setActiveTab("sos-alerts")}
                style={{
                  backgroundColor: "var(--bg-card)",
                  color: "var(--danger)",
                  border: "none",
                  padding: "10px 20px",
                  borderRadius: "8px",
                  fontWeight: "bold",
                  cursor: "pointer",
                  boxShadow: "none",
                  transform: "none",
                  borderBottom: "none"
                }}
              >
                Open Emergency Monitor
              </button>
            </div>
          )}

          <style>{`
            @keyframes siren-flash-admin {
              0% { background-color: var(--danger); box-shadow: 0 10px 20px rgba(239, 68, 68, 0.3); }
              100% { background-color: #dc2626; box-shadow: 0 10px 30px rgba(220, 38, 38, 0.6); }
            }
          `}</style>
          
          {/* TAB 1: OVERVIEW & REVENUE */}
          {activeTab === "overview" && (
            <div>
              <div className="section-header">
                <h2><FaChartBar size={18} style={{ color: "var(--primary)", marginRight: 8, verticalAlign: "-2px" }} />System Overview & Revenue</h2>
                <p>Live metrics across all bookings, workers, customers and payments</p>
              </div>

              {/* Stats Card Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "20px", marginBottom: "36px" }}>
                <div ref={revenueCardRef} style={{ backgroundColor: "var(--bg-card)", padding: "24px", borderRadius: "14px", border: "1.5px solid var(--border-color)", borderLeft: "4px solid #6366f1", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em" }}>Total Revenue</span>
                  <h2 style={{ margin: "8px 0 2px 0", fontSize: "30px", fontWeight: 800, color: "var(--primary)" }}>₹{Math.round(Number(totalRevenue) || 0).toLocaleString("en-IN")}</h2>
                  <p style={{ margin: 0, fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 500 }}>All payment transactions processed</p>
                </div>
                <div ref={averageCardRef} style={{ backgroundColor: "var(--bg-card)", padding: "24px", borderRadius: "14px", border: "1.5px solid var(--border-color)", borderLeft: "4px solid var(--success)", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em" }}>Avg Booking Value</span>
                  <h2 style={{ margin: "8px 0 2px 0", fontSize: "30px", fontWeight: 800, color: "var(--success)" }}>₹{averageBookingValue.toFixed(0)}</h2>
                  <p style={{ margin: 0, fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 500 }}>Average revenue per service booking</p>
                </div>
                <div ref={workersCardRef} style={{ backgroundColor: "var(--bg-card)", padding: "24px", borderRadius: "14px", border: "1.5px solid var(--border-color)", borderLeft: "4px solid #f59e0b", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em" }}>Registered Workers</span>
                  <h2 style={{ margin: "8px 0 2px 0", fontSize: "30px", fontWeight: 800, color: "var(--text-main)" }}>{workers.length}</h2>
                  <p style={{ margin: 0, fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 500 }}>{workers.filter(w => w.status === "Active").length} currently active / online</p>
                </div>
                <div ref={customersCardRef} style={{ backgroundColor: "var(--bg-card)", padding: "24px", borderRadius: "14px", border: "1.5px solid var(--border-color)", borderLeft: "4px solid var(--danger)", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                  <span style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em" }}>Registered Customers</span>
                  <h2 style={{ margin: "8px 0 2px 0", fontSize: "30px", fontWeight: 800, color: "var(--text-main)" }}>{customers.length}</h2>
                  <p style={{ margin: 0, fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 500 }}>Total user accounts on platform</p>
                </div>
              </div>

              {/* Booking Status Consolidated Analytics Card */}
              <div 
                style={{ 
                  backgroundColor: "var(--bg-card)", 
                  padding: "28px", 
                  borderRadius: "16px", 
                  boxShadow: "0 10px 25px rgba(0,0,0,0.05)", 
                  marginBottom: "40px",
                  border: "1.5px solid var(--border-color)",
                  fontFamily: "'Outfit', sans-serif"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--text-main)" }}>
                    📦 Consolidated Bookings & Orders Analytics
                  </h3>
                  <span style={{ fontSize: "13px", color: "var(--text-muted)", fontWeight: 700 }}>
                    Total Orders: {liveRealTimeBookings.length}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: "13px", color: "var(--text-muted)" }}>
                  Real-time status metrics distribution across the platform booking ledger
                </p>

                {/* Segmented Progress Bar */}
                {(() => {
                  const total = liveRealTimeBookings.length || 1;
                  const compPct = Math.round((completedBookingsCount / total) * 100);
                  const pendPct = Math.round((pendingBookingsCount / total) * 100);
                  const cancPct = Math.round((cancelledBookingsCount / total) * 100);
                  
                  return (
                    <div>
                      <div style={{ display: "flex", height: "14px", borderRadius: "7px", overflow: "hidden", backgroundColor: "var(--border-color)", margin: "24px 0" }}>
                        {completedBookingsCount > 0 && <div style={{ width: `${compPct}%`, backgroundColor: "var(--success)", transition: "width 0.4s ease" }} title={`Completed: ${compPct}%`} />}
                        {pendingBookingsCount > 0 && <div style={{ width: `${pendPct}%`, backgroundColor: "var(--warning)", transition: "width 0.4s ease" }} title={`Pending: ${pendPct}%`} />}
                        {cancelledBookingsCount > 0 && <div style={{ width: `${cancPct}%`, backgroundColor: "var(--danger)", transition: "width 0.4s ease" }} title={`Cancelled: ${cancPct}%`} />}
                      </div>

                      {/* Legend / Metrics Grid */}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", backgroundColor: "rgba(16, 185, 129, 0.05)", borderRadius: "10px", borderLeft: "4px solid var(--success)" }}>
                          <span style={{ fontSize: "20px" }}>🟢</span>
                          <div>
                            <div style={{ fontSize: "11px", color: "var(--success)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Completed</div>
                            <div style={{ fontSize: "18px", fontWeight: 800, color: "var(--text-main)", marginTop: "2px" }}>
                              {completedBookingsCount} <span style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 600 }}>({compPct}%)</span>
                            </div>
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", backgroundColor: "rgba(245, 158, 11, 0.05)", borderRadius: "10px", borderLeft: "4px solid #f59e0b" }}>
                          <span style={{ fontSize: "20px" }}>🟡</span>
                          <div>
                            <div style={{ fontSize: "11px", color: "var(--warning)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Pending</div>
                            <div style={{ fontSize: "18px", fontWeight: 800, color: "var(--text-main)", marginTop: "2px" }}>
                              {pendingBookingsCount} <span style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 600 }}>({pendPct}%)</span>
                            </div>
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 16px", backgroundColor: "rgba(239, 68, 68, 0.05)", borderRadius: "10px", borderLeft: "4px solid var(--danger)" }}>
                          <span style={{ fontSize: "20px" }}>🔴</span>
                          <div>
                            <div style={{ fontSize: "11px", color: "var(--danger)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Cancelled</div>
                            <div style={{ fontSize: "18px", fontWeight: 800, color: "var(--text-main)", marginTop: "2px" }}>
                              {cancelledBookingsCount} <span style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 600 }}>({cancPct}%)</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Graphical Statistics Section */}
              {(() => {
                const categoryStats = (() => {
                  const counts = {};
                  bookings.forEach(b => {
                    const cat = b.service || "Other";
                    counts[cat] = (counts[cat] || 0) + 1;
                  });
                  const total = bookings.length || 1;
                  const sorted = Object.entries(counts).sort((a,b) => b[1] - a[1]);
                  return sorted.slice(0, 3).map(([name, count]) => ({
                    name,
                    pct: Math.round((count / total) * 100),
                    count
                  }));
                })();
                
                const finalStats = categoryStats.length > 0 ? categoryStats : [
                  { name: "Electrical", pct: 40, count: 8 },
                  { name: "Plumbing", pct: 35, count: 7 },
                  { name: "Cleaning", pct: 25, count: 5 }
                ];
                const categoryColors = ["var(--secondary)", "var(--primary)", "var(--success)"];

                return (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "25px", marginBottom: "40px" }}>
                    
                    {/* Glowing Multi-Colored SVG Line Graph */}
                    <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                      <h3 style={{ margin: "0 0 8px 0", fontSize: "18px", fontWeight: 800, color: "var(--text-main)" }}>📈 Revenue Growth Trend</h3>
                      <p style={{ margin: "0 0 24px 0", fontSize: "13px", color: "var(--text-muted)" }}>Cumulative system transaction volume over time</p>
                      
                      <div style={{ position: "relative", width: "100%", height: "160px" }}>
                        <svg viewBox="0 0 400 150" style={{ width: "100%", height: "100%", overflow: "visible" }}>
                          <defs>
                            <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
                              <stop offset="0%" stopColor="var(--primary)" />
                              <stop offset="50%" stopColor="var(--secondary)" />
                              <stop offset="100%" stopColor="var(--success)" />
                            </linearGradient>
                            <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.25" />
                              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.0" />
                            </linearGradient>
                            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                              <feGaussianBlur stdDeviation="4" result="blur" />
                              <feComposite in="SourceGraphic" in2="blur" operator="over" />
                            </filter>
                          </defs>
                          
                          {/* Grid Lines */}
                          <line x1="0" y1="30" x2="400" y2="30" stroke="var(--border-color)" strokeWidth="1.5" strokeDasharray="4 4" />
                          <line x1="0" y1="75" x2="400" y2="75" stroke="var(--border-color)" strokeWidth="1.5" strokeDasharray="4 4" />
                          <line x1="0" y1="120" x2="400" y2="120" stroke="var(--border-color)" strokeWidth="1.5" strokeDasharray="4 4" />
                          
                          {/* Dynamic Area Fill */}
                          <path d={areaPath} fill="url(#chartGradient)" />
                          
                          {/* Glowing Multi-colored Line */}
                          <path d={linePath} fill="none" stroke="url(#lineGrad)" strokeWidth="4" strokeLinecap="round" filter="url(#glow)" />
                          
                          {/* Interactive Points */}
                          {chartPts.map((pt, idx) => (
                            <g key={idx}>
                              <circle 
                                cx={pt.x} 
                                cy={pt.y} 
                                r="6" 
                                fill="white" 
                                stroke="var(--primary)" 
                                strokeWidth="3" 
                              />
                              <circle cx={pt.x} cy={pt.y} r="3" fill="var(--primary)" />
                              <title>{`₹${Math.round(pt.value).toLocaleString()}`}</title>
                            </g>
                          ))}
                        </svg>
                      </div>
                      
                      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "12px", fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>
                        {chartPts.map((pt, idx) => (
                          <span key={idx}>{pt.label}{idx === 4 ? " (LIVE)" : ""}</span>
                        ))}
                      </div>
                    </div>

                    {/* SVG Segmented Donut Chart */}
                    <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 12px rgba(0,0,0,0.04)", display: "flex", flexDirection: "column" }}>
                      <h3 style={{ margin: "0 0 8px 0", fontSize: "18px", fontWeight: 800, color: "var(--text-main)" }}>🍩 Booking Category Split</h3>
                      <p style={{ margin: "0 0 24px 0", fontSize: "13px", color: "var(--text-muted)" }}>Order volume distribution by top categories</p>
                      
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-around", flex: 1, gap: 16 }}>
                        <div style={{ position: "relative", width: "130px", height: "130px", display: "flex", justifyContent: "center", alignItems: "center" }}>
                          <svg width="130" height="130" viewBox="0 0 42 42" style={{ transform: "rotate(-90deg)", overflow: "visible" }}>
                            <circle cx="21" cy="21" r="15.91549430918954" fill="transparent" stroke="var(--border-color)" strokeWidth="3" />
                            {(() => {
                              let currentOffset = 0;
                              return finalStats.map((stat, idx) => {
                                const strokeDasharray = `${stat.pct} ${100 - stat.pct}`;
                                const strokeDashoffset = 100 - currentOffset + 25;
                                currentOffset += stat.pct;
                                return (
                                  <circle
                                    key={idx}
                                    cx="21"
                                    cy="21"
                                    r="15.91549430918954"
                                    fill="transparent"
                                    stroke={categoryColors[idx % categoryColors.length]}
                                    strokeWidth="4.5"
                                    strokeDasharray={strokeDasharray}
                                    strokeDashoffset={strokeDashoffset}
                                    style={{ transition: "stroke-dashoffset 0.5s ease" }}
                                  />
                                );
                              });
                            })()}
                          </svg>
                          <div style={{ position: "absolute", textAlign: "center" }}>
                            <h4 style={{ margin: 0, fontSize: "20px", fontWeight: 900, color: "var(--text-main)" }}>{bookings.length}</h4>
                            <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase" }}>Total Jobs</p>
                          </div>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          {finalStats.map((stat, idx) => (
                            <div key={idx} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "13px" }}>
                              <span style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: categoryColors[idx % categoryColors.length] }} />
                              <strong style={{ color: "var(--text-main)" }}>{stat.pct}%</strong>
                              <span style={{ color: "var(--text-muted)" }}>{stat.name}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Peak Bookings CSS Progress Bars */}
                    <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                      <h3 style={{ margin: "0 0 8px 0", fontSize: "18px", fontWeight: 800, color: "var(--text-main)" }}>⏱️ Peak Booking Hours</h3>
                      <p style={{ margin: "0 0 24px 0", fontSize: "13px", color: "var(--text-muted)" }}>Hourly request analysis and resource loads</p>
                      
                      <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginTop: 10 }}>
                        {peakStats.map((stat, idx) => (
                          <div key={idx}>
                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", fontSize: "13px", fontWeight: 700 }}>
                              <span style={{ color: "var(--text-main)" }}>{stat.label}</span>
                              <span style={{ color: stat.color }}>{stat.pct}% ({stat.count})</span>
                            </div>
                            <div style={{ width: "100%", height: "8px", backgroundColor: "var(--bg-card-hover)", borderRadius: "4px", overflow: "hidden" }}>
                              <div style={{
                                width: `${stat.pct}%`,
                                height: "100%",
                                backgroundColor: stat.color,
                                borderRadius: "4px",
                                transition: "width 0.5s ease"
                              }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>
                );
              })()}

              {/* Transactions Table */}
              <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                <h3 style={{ margin: "0 0 20px 0", fontSize: "18px", fontWeight: 800, color: "var(--text-main)" }}>Recent Payment Transactions</h3>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-main)" }}>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Transaction ID</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Customer</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Professional</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Service</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Date</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Amount</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((t) => (
                      <tr key={t._id || t.id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                        <td style={{ padding: "12px", fontWeight: "bold" }}>
                          {t._id ? `#${t._id.substring(t._id.length - 8).toUpperCase()}` : t.id || "N/A"}
                        </td>
                        <td style={{ padding: "12px" }}>{t.customer}</td>
                        <td style={{ padding: "12px" }}>{t.worker}</td>
                        <td style={{ padding: "12px" }}>{t.service}</td>
                        <td style={{ padding: "12px" }}>
                          {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : t.date || "N/A"}
                        </td>
                        <td style={{ padding: "12px", fontWeight: 800, color: "var(--primary)" }}>₹{t.amount}</td>
                        <td style={{ padding: "12px" }}>
                          <span
                            style={{
                              padding: "4px 8px",
                              borderRadius: "20px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: t.status === "Paid" ? "var(--primary-light)" : "#ffebee",
                              color: t.status === "Paid" ? "var(--primary-dark)" : "#c62828"
                            }}
                          >
                            {t.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: ALL BOOKINGS MONITOR & MANAGEMENT */}
          {activeTab === "bookings" && (
            <div className="fade-in">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px", flexWrap: "wrap", gap: "16px" }}>
                <div>
                  <h2 style={{ margin: "0 0 6px", fontSize: "28px", fontWeight: 800, color: "var(--text-main)" }}>
                    📅 All Service Bookings Management
                  </h2>
                  <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>
                    Monitor, inspect, and track all live orders, assignments, progress, and payment statuses.
                  </p>
                </div>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                  <div style={{ backgroundColor: "var(--bg-card)", border: "1.5px solid var(--border-color)", padding: "8px 16px", borderRadius: "10px", fontWeight: 700, fontSize: "13px", color: "var(--text-main)" }}>
                    Total: {liveRealTimeBookings.length}
                  </div>
                  <div style={{ backgroundColor: "rgba(16, 185, 129, 0.1)", border: "1.5px solid rgba(16, 185, 129, 0.3)", padding: "8px 16px", borderRadius: "10px", fontWeight: 700, fontSize: "13px", color: "var(--success)" }}>
                    Done: {completedBookingsCount}
                  </div>
                  <div style={{ backgroundColor: "rgba(245, 158, 11, 0.1)", border: "1.5px solid rgba(245, 158, 11, 0.3)", padding: "8px 16px", borderRadius: "10px", fontWeight: 700, fontSize: "13px", color: "var(--warning)" }}>
                    Pending: {pendingBookingsCount}
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1.5px solid var(--border-color)",
                  borderRadius: "14px",
                  padding: "20px 24px",
                  marginBottom: "24px",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.03)",
                  display: "flex",
                  gap: "16px",
                  flexWrap: "wrap",
                  alignItems: "center"
                }}
              >
                <div style={{ flex: 1, minWidth: "260px" }}>
                  <input
                    type="text"
                    placeholder="🔍 Search bookings by ID, service, customer, worker, city..."
                    value={bookingAdminSearch}
                    onChange={(e) => setBookingAdminSearch(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "11px 16px",
                      borderRadius: "10px",
                      border: "1.5px solid var(--border-color)",
                      backgroundColor: "var(--bg-card)",
                      color: "var(--text-main)",
                      fontSize: "14px",
                      outline: "none",
                      boxSizing: "border-box"
                    }}
                  />
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  {["All", "Pending", "Confirmed", "Started", "Completed", "Cancellation Pending", "Cancelled"].map((status) => {
                    const isSelected = bookingAdminFilter === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setBookingAdminFilter(status);
                          setBookingAdminPage(1);
                        }}
                        style={{
                          padding: "7px 14px",
                          borderRadius: "20px",
                          border: isSelected ? "1.5px solid var(--primary)" : "1.5px solid var(--border-color)",
                          backgroundColor: isSelected ? "var(--primary)" : "var(--bg-card)",
                          color: isSelected ? "#ffffff" : "var(--text-main)",
                          fontWeight: 700,
                          fontSize: "var(--fs-xs, 12px)",
                          cursor: "pointer",
                          transition: "all 0.15s ease"
                        }}
                      >
                        {status}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bookings Ledger Table */}
              <div style={{ backgroundColor: "var(--bg-card)", borderRadius: "14px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 16px rgba(0,0,0,0.04)", padding: "24px", overflowX: "auto" }}>
                {filteredAdminBookings.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "48px 20px", color: "var(--text-muted)" }}>
                    <div style={{ fontSize: "42px", marginBottom: "12px" }}>📋</div>
                    <h3 style={{ margin: "0 0 6px", color: "var(--text-main)", fontWeight: 700 }}>No bookings found</h3>
                    <p style={{ margin: 0, fontSize: "14px" }}>Try adjusting your search query or status filter.</p>
                  </div>
                ) : (
                  <>
                    <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13.5px" }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-main)" }}>
                          <th style={{ padding: "12px 10px", fontWeight: 800 }}>ID</th>
                          <th style={{ padding: "12px 10px", fontWeight: 800 }}>Service</th>
                          <th style={{ padding: "12px 10px", fontWeight: 800 }}>Customer</th>
                          <th style={{ padding: "12px 10px", fontWeight: 800 }}>Assigned Worker</th>
                          <th style={{ padding: "12px 10px", fontWeight: 800 }}>Date & Time</th>
                          <th style={{ padding: "12px 10px", fontWeight: 800 }}>Price</th>
                          <th style={{ padding: "12px 10px", fontWeight: 800 }}>Status</th>
                          <th style={{ padding: "12px 10px", textAlign: "right", fontWeight: 800 }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedAdminBookings.map((b) => {
                          const bid = b._id || b.id || "";
                          const shortId = bid.length > 8 ? `#${bid.slice(-6).toUpperCase()}` : bid;
                          return (
                            <tr key={bid} style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-main)" }}>
                              <td style={{ padding: "14px 10px", fontFamily: "monospace", fontWeight: 700, color: "var(--text-main)" }}>
                                {shortId}
                              </td>
                              <td style={{ padding: "14px 10px", fontWeight: 700, color: "var(--text-main)" }}>
                                {b.service}
                              </td>
                              <td style={{ padding: "14px 10px" }}>
                                <div style={{ fontWeight: 700, color: "var(--text-main)" }}>
                                  {b.customer_name || b.customerName || b.name || "Client"}
                                </div>
                                <div style={{ fontSize: "var(--fs-sm, 14px)", color: "var(--text-muted)", marginTop: "2px" }}>
                                  📍 {b.city || b.address || "Local Area"}
                                </div>
                              </td>
                              <td style={{ padding: "14px 10px" }}>
                                <div style={{ fontWeight: 600, color: "var(--text-main)" }}>
                                  {b.worker_name || b.workerName || "Auto-Dispatch / Pending"}
                                </div>
                              </td>
                              <td style={{ padding: "14px 10px" }}>
                                <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{b.date || "Scheduled"}</div>
                                <div style={{ fontSize: "var(--fs-sm, 14px)", color: "var(--text-muted)", marginTop: "2px" }}>{b.time || "Regular Slot"}</div>
                              </td>
                              <td style={{ padding: "14px 10px", fontWeight: 800, color: "var(--success)" }}>
                                ₹{b.price || b.amount || 0}
                              </td>
                              <td style={{ padding: "14px 10px" }}>
                                <span
                                  style={{
                                    padding: "5px 10px",
                                    borderRadius: "16px",
                                    fontSize: "var(--fs-sm, 14px)",
                                    fontWeight: 700,
                                    backgroundColor:
                                      b.status === "Completed" || b.status === "Paid Out"
                                        ? "rgba(16, 185, 129, 0.12)"
                                        : b.status === "Pending"
                                        ? "rgba(245, 158, 11, 0.12)"
                                        : b.status === "Confirmed" || b.status === "Started"
                                        ? "rgba(59, 130, 246, 0.12)"
                                        : "rgba(239, 68, 68, 0.12)",
                                    color:
                                      b.status === "Completed" || b.status === "Paid Out"
                                        ? "var(--success)"
                                        : b.status === "Pending"
                                        ? "var(--warning)"
                                        : b.status === "Confirmed" || b.status === "Started"
                                        ? "#3b82f6"
                                        : "var(--danger)",
                                    border: `1px solid ${
                                      b.status === "Completed" || b.status === "Paid Out"
                                        ? "rgba(16, 185, 129, 0.3)"
                                        : b.status === "Pending"
                                        ? "rgba(245, 158, 11, 0.3)"
                                        : b.status === "Confirmed" || b.status === "Started"
                                        ? "rgba(59, 130, 246, 0.3)"
                                        : "rgba(239, 68, 68, 0.3)"
                                    }`
                                  }}
                                >
                                  {b.status}
                                </span>
                              </td>
                              <td style={{ padding: "14px 10px", textAlign: "right" }}>
                                {b.status === "Cancellation Pending" ? (
                                  <button
                                    onClick={() => setActiveTab("cancellation-refunds")}
                                    style={{
                                      backgroundColor: "var(--warning-light)",
                                      color: "#b45309",
                                      border: "1px solid #fcd34d",
                                      padding: "6px 12px",
                                      borderRadius: "6px",
                                      fontWeight: 700,
                                      fontSize: "var(--fs-xs, 12px)",
                                      cursor: "pointer"
                                    }}
                                  >
                                    Review Refund ⚖️
                                  </button>
                                ) : (
                                  <span style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)", fontWeight: 600 }}>Active in Ledger</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {totalAdminBookingPages > 1 && (
                      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "14px", marginTop: "24px" }}>
                        <button
                          onClick={() => setBookingAdminPage(p => Math.max(1, p - 1))}
                          disabled={bookingAdminPage === 1}
                          className="btn-secondary"
                          style={{ padding: "8px 16px", cursor: bookingAdminPage === 1 ? "not-allowed" : "pointer" }}
                        >
                          Prev
                        </button>
                        <span style={{ color: "var(--text-main)", fontWeight: 700, fontSize: "14px" }}>
                          Page {bookingAdminPage} of {totalAdminBookingPages}
                        </span>
                        <button
                          onClick={() => setBookingAdminPage(p => Math.min(totalAdminBookingPages, p + 1))}
                          disabled={bookingAdminPage === totalAdminBookingPages}
                          className="btn-secondary"
                          style={{ padding: "8px 16px", cursor: bookingAdminPage === totalAdminBookingPages ? "not-allowed" : "pointer" }}
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: MANAGE SERVICES */}
          {activeTab === "services" && (
            <div>
              <h2 style={{ margin: "0 0 24px 0", fontSize: "28px", fontWeight: 800, color: "var(--text-main)" }}>
                Manage Service Categories
              </h2>

              <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: "30px", alignItems: "start" }}>
                {/* Form to add service */}
                <div style={{ backgroundColor: "var(--bg-card)", padding: "24px", borderRadius: "12px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                  <h3 style={{ margin: "0 0 16px 0", fontSize: "16px", fontWeight: 700, color: "var(--text-main)" }}>Add New Service</h3>
                  <form onSubmit={handleAddService} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-secondary)" }}>Service Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Gardening"
                        value={newServiceName}
                        onChange={(e) => setNewServiceName(e.target.value)}
                        style={{ width: "100%", boxSizing: "border-box", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-strong)" }}
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-secondary)" }}>Service Emoji Icon</label>
                      <input
                        type="text"
                        placeholder="e.g. 🏡"
                        value={newServiceIcon}
                        onChange={(e) => setNewServiceIcon(e.target.value)}
                        style={{ width: "100%", boxSizing: "border-box", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-strong)" }}
                      />
                    </div>
                    <button
                      type="submit"
                      style={{
                        backgroundColor: "var(--primary)",
                        color: "white",
                        border: "none",
                        padding: "12px",
                        borderRadius: "6px",
                        fontWeight: "bold",
                        cursor: "pointer",
                        marginTop: "10px"
                      }}
                    >
                      Create Service Category
                    </button>
                  </form>
                </div>

                {/* Active Services Grid */}
                <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                  <h3 style={{ margin: "0 0 20px 0", fontSize: "18px", fontWeight: 800, color: "var(--text-main)" }}>Active Service Offerings</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "16px" }}>
                    {services.map((svc) => (
                      <div
                        key={svc.id}
                        style={{
                          border: "1px solid var(--border-color)",
                          borderRadius: "10px",
                          padding: "16px",
                          textAlign: "center",
                          position: "relative",
                          backgroundColor: "var(--bg-card-hover)"
                        }}
                      >
                        <div style={{ fontSize: "36px", marginBottom: "8px" }}>{svc.icon}</div>
                        <div style={{ fontWeight: 700, color: "var(--text-main)", fontSize: "14px", marginBottom: "12px" }}>{svc.name}</div>
                        <button
                          onClick={() => handleRemoveService(svc.id)}
                          style={{
                            backgroundColor: "var(--danger-light)",
                            color: "var(--danger)",
                            border: "none",
                            padding: "6px 12px",
                            borderRadius: "6px",
                            fontSize: "var(--fs-xs, 12px)",
                            fontWeight: "bold",
                            cursor: "pointer"
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* 🌟 HIERARCHICAL ALL SUB-CATEGORIES LISTING SECTION */}
                  <div style={{ marginTop: "40px", borderTop: "2px dashed #e2e8f0", paddingTop: "30px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "var(--text-main)" }}>Manage All Sub-Categories</h3>
                        <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "var(--text-muted)" }}>Add, edit and remove sub-services across all main service categories at once</p>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-secondary)" }}>Add To Category:</span>
                        <select 
                          value={selectedMainSvc} 
                          onChange={(e) => setSelectedMainSvc(e.target.value)}
                          style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid var(--border-strong)", backgroundColor: "var(--bg-card)", fontWeight: "bold" }}
                        >
                          {services.map(s => <option key={s.id} value={s.id}>{s.icon} {s.name}</option>)}
                        </select>
                      </div>
                    </div>

                    {/* Add Sub-service form */}
                    <form onSubmit={handleAddSubService} style={{ display: "flex", gap: "12px", backgroundColor: "var(--bg-card-hover)", padding: "16px", borderRadius: "8px", marginBottom: "20px" }}>
                      <input 
                        type="text" 
                        placeholder={`New sub-category under ${services.find(s => s.id === selectedMainSvc)?.name || "selected category"}`} 
                        value={newSubName} 
                        onChange={(e) => setNewSubName(e.target.value)}
                        required
                        style={{ flex: 1, padding: "10px", borderRadius: "6px", border: "1px solid var(--border-strong)" }}
                      />
                      <input 
                        type="text" 
                        placeholder="Emoji Icon (e.g. 🛋️)" 
                        value={newSubIcon} 
                        onChange={(e) => setNewSubIcon(e.target.value)}
                        required
                        style={{ width: "160px", padding: "10px", borderRadius: "6px", border: "1px solid var(--border-strong)" }}
                      />
                      <button 
                        type="submit" 
                        style={{ padding: "10px 20px", backgroundColor: "var(--primary)", color: "white", border: "none", borderRadius: "6px", fontWeight: "bold", cursor: "pointer" }}
                      >
                        Add Sub-Category
                      </button>
                    </form>

                    {/* Edit Sub-service inline form */}
                    {editingSub && (
                      <form onSubmit={handleSaveEditSub} style={{ display: "flex", gap: "12px", backgroundColor: "var(--warning-light)", padding: "16px", borderRadius: "8px", marginBottom: "20px", border: "1px solid #fef3c7" }}>
                        <span style={{ alignSelf: "center", fontWeight: "bold", fontSize: "14px", color: "#b45309" }}>Editing Sub-Category:</span>
                        <input 
                          type="text" 
                          value={editingSub.name} 
                          onChange={(e) => setEditingSub({ ...editingSub, name: e.target.value })}
                          required
                          style={{ flex: 1, padding: "10px", borderRadius: "6px", border: "1px solid #fcd34d" }}
                        />
                        <input 
                          type="text" 
                          value={editingSub.icon} 
                          onChange={(e) => setEditingSub({ ...editingSub, icon: e.target.value })}
                          required
                          style={{ width: "120px", padding: "10px", borderRadius: "6px", border: "1px solid #fcd34d" }}
                        />
                        <button 
                          type="submit" 
                          style={{ padding: "10px 20px", backgroundColor: "var(--accent)", color: "#1c1917", border: "none", borderRadius: "6px", fontWeight: "bold", cursor: "pointer" }}
                        >
                          Save Changes
                        </button>
                        <button 
                          type="button" 
                          onClick={() => setEditingSub(null)}
                          style={{ padding: "10px 16px", backgroundColor: "#e2e8f0", color: "var(--text-secondary)", border: "none", borderRadius: "6px", fontWeight: "bold", cursor: "pointer" }}
                        >
                          Cancel
                        </button>
                      </form>
                    )}

                    {/* All Categories & Sub-services Hierarchy List */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                      {services.map((svc) => (
                        <div 
                          key={svc.id} 
                          style={{ 
                            padding: "20px", border: "1px solid var(--border-color)", borderRadius: "10px", 
                            backgroundColor: "var(--bg-card)", boxShadow: "0 2px 4px rgba(0,0,0,0.02)" 
                          }}
                        >
                          <h4 style={{ margin: "0 0 16px 0", fontSize: "15px", fontWeight: 800, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ fontSize: "20px" }}>{svc.icon}</span>
                            <span>{svc.name} Sub-Categories</span>
                            <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 600, backgroundColor: "var(--bg-card-hover)", padding: "2px 8px", borderRadius: "20px" }}>
                              {((svc.subServices) || []).length} active
                            </span>
                          </h4>

                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: "12px" }}>
                            {(!svc.subServices || svc.subServices.length === 0) ? (
                              <p style={{ gridColumn: "1/-1", color: "var(--text-secondary)", fontSize: "13px", margin: 0, fontStyle: "italic" }}>
                                No sub-categories defined yet. Choose this category in the selector above to add one!
                              </p>
                            ) : (
                              svc.subServices.map((sub) => (
                                <div 
                                  key={sub.id} 
                                  style={{ 
                                    display: "flex", alignItems: "center", justifyContent: "space-between", 
                                    border: "1px solid var(--border-color)", padding: "10px 14px", borderRadius: "8px", backgroundColor: "var(--bg-card-hover)" 
                                  }}
                                >
                                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                    <span style={{ fontSize: "20px" }}>{sub.icon}</span>
                                    <span style={{ fontSize: "13px", fontWeight: "bold", color: "var(--text-main)" }}>{sub.name}</span>
                                  </div>
                                  <div style={{ display: "flex", gap: "4px" }}>
                                    <button 
                                      onClick={() => setEditingSub({ svcId: svc.id, subId: sub.id, name: sub.name, icon: sub.icon })}
                                      style={{ backgroundColor: "var(--warning-light)", color: "var(--warning)", border: "none", padding: "3px 6px", borderRadius: "4px", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}
                                    >
                                      Edit
                                    </button>
                                    <button 
                                      onClick={() => handleRemoveSubService(svc.id, sub.id)}
                                      style={{ backgroundColor: "var(--danger-light)", color: "var(--danger)", border: "none", padding: "3px 6px", borderRadius: "4px", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MANAGE WORKERS */}
          {activeTab === "workers" && (
            <div>
              <h2 style={{ margin: "0 0 24px 0", fontSize: "28px", fontWeight: 800, color: "var(--text-main)" }}>
                Manage Service Professionals
              </h2>

              {/* Send Money Card */}
              <div 
                id="worker-send-money-card"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1.5px solid #cbd5e1",
                  borderRadius: "12px",
                  padding: "24px",
                  marginBottom: "24px",
                  boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)",
                  animation: "fadeIn 0.3s ease"
                }}
              >
                <h3 style={{ margin: "0 0 16px 0", fontSize: "18px", fontWeight: 800, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "8px" }}>
                  💸 Direct Wallet Top-Up / Send Money
                </h3>
                <form onSubmit={handleSendMoneyToWorker} style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div style={{ flex: 1, minWidth: "200px" }}>
                    <label style={{ display: "block", fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--text-muted)", marginBottom: "6px" }}>Select Worker</label>
                    <select
                      value={sendMoneyWorkerId}
                      onChange={(e) => setSendMoneyWorkerId(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1.5px solid #e2e8f0",
                        fontSize: "14px",
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-main)",
                        outline: "none"
                      }}
                    >
                      <option value="">-- Choose a Worker --</option>
                      {workers.map(w => (
                        <option key={w._id} value={w._id}>{w.name} ({w.service} - Bal: ₹{w.walletBalance || 0})</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ width: "150px" }}>
                    <label style={{ display: "block", fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--text-muted)", marginBottom: "6px" }}>Amount (₹)</label>
                    <input
                      type="number"
                      placeholder="Amount"
                      value={sendMoneyWorkerAmount}
                      onChange={(e) => setSendMoneyWorkerAmount(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1.5px solid #e2e8f0",
                        fontSize: "14px",
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                    />
                  </div>
                  <div style={{ flex: 1.5, minWidth: "200px" }}>
                    <label style={{ display: "block", fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--text-muted)", marginBottom: "6px" }}>Reason / Note</label>
                    <input
                      type="text"
                      placeholder="e.g. Compensation, loyalty reward"
                      value={sendMoneyWorkerReason}
                      onChange={(e) => setSendMoneyWorkerReason(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1.5px solid #e2e8f0",
                        fontSize: "14px",
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                    />
                  </div>
                  <button
                    type="submit"
                    style={{
                      backgroundColor: "var(--primary)",
                      color: "white",
                      border: "none",
                      padding: "11px 24px",
                      borderRadius: "8px",
                      fontSize: "14px",
                      fontWeight: "bold",
                      cursor: "pointer",
                      transition: "all 0.2s"
                    }}
                  >
                    Send Funds
                  </button>
                </form>
              </div>

              <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 12px rgba(0,0,0,0.04)" }}>
                {/* Workers Filter Bar */}
                <div style={{ display: "flex", gap: "16px", marginBottom: "24px", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ flex: 1, minWidth: "240px" }}>
                    <input
                      type="text"
                      placeholder="🔍 Search workers by name, city, specialty..."
                      value={workerSearch}
                      onChange={(e) => setWorkerSearch(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "11px 16px",
                        borderRadius: "10px",
                        border: "1.5px solid var(--border-color)",
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-main)",
                        fontSize: "14px",
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                    />
                  </div>
                  <div>
                    <select
                      value={workerFilterStatus}
                      onChange={(e) => setWorkerFilterStatus(e.target.value)}
                      style={{
                        padding: "11px 16px",
                        borderRadius: "10px",
                        border: "1.5px solid var(--border-color)",
                        fontSize: "14px",
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-main)",
                        cursor: "pointer",
                        outline: "none"
                      }}
                    >
                      <option value="All">All Statuses</option>
                      <option value="Active">🟢 Active</option>
                      <option value="Blocked">🔴 Blocked</option>
                    </select>
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-muted)", fontWeight: 700 }}>
                    Found: {filteredWorkers.length} workers
                  </div>
                </div>

                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-main)" }}>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Name</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Specialty</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Location</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Base Rate (₹)</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Wallet Balance (₹)</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Rating</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Status</th>
                      <th style={{ padding: "12px", textAlign: "right", fontWeight: 800 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedWorkers.map((w) => (
                      <tr key={w._id} style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-main)" }}>
                        <td style={{ padding: "12px", fontWeight: 700, color: "var(--text-main)" }}>{w.name}</td>
                        <td style={{ padding: "12px", fontWeight: 600, color: "var(--text-main)" }}>{w.service}</td>
                        <td style={{ padding: "12px", color: "var(--text-secondary)" }}>📍 {w.city}</td>
                        <td style={{ padding: "12px", fontWeight: "800", color: "var(--success)" }}>₹{w.price || 0}</td>
                        <td style={{ padding: "12px", fontWeight: "800", color: "var(--success)" }}>₹{w.walletBalance || 0}</td>
                        <td style={{ padding: "12px" }}>
                          <span style={{ color: "var(--warning)", marginRight: "4px" }}>⭐</span>
                          <strong>{w.rating}</strong> ({w.reviews} reviews)
                        </td>
                        <td style={{ padding: "12px" }}>
                          <span
                            style={{
                              padding: "4px 8px",
                              borderRadius: "20px",
                              fontSize: "11px",
                              fontWeight: 700,
                              backgroundColor: w.status === "Active" ? "var(--primary-light)" : "#ffebee",
                              color: w.status === "Active" ? "var(--primary-dark)" : "#c62828"
                            }}
                          >
                            {w.status}
                          </span>
                        </td>
                        <td style={{ padding: "12px", textAlign: "right" }}>
                          {/* 💸 SEND MONEY ACTION */}
                          <button
                            onClick={() => {
                              setSendMoneyWorkerId(w._id);
                              document.getElementById("worker-send-money-card")?.scrollIntoView({ behavior: "smooth" });
                            }}
                            style={{
                              backgroundColor: "var(--primary-light)",
                              color: "#4338ca",
                              border: "none",
                              padding: "6px 12px",
                              borderRadius: "6px",
                              fontWeight: "bold",
                              fontSize: "var(--fs-xs, 12px)",
                              cursor: "pointer",
                              marginRight: "8px"
                            }}
                          >
                            Send Money
                          </button>
                          
                          {/* 📈 EDIT RATE ACTION */}
                          <button
                            onClick={() => updateWorkerPrice(w._id, w.price)}
                            style={{
                              backgroundColor: "#e8f5e9",
                              color: "#2e7d32",
                              border: "none",
                              padding: "6px 12px",
                              borderRadius: "6px",
                              fontWeight: "bold",
                              fontSize: "var(--fs-xs, 12px)",
                              cursor: "pointer",
                              marginRight: "8px"
                            }}
                          >
                            Edit Rate
                          </button>
                          
                          <button
                            onClick={() => toggleWorkerStatus(w._id)}
                            style={{
                              backgroundColor: w.status === "Active" ? "#fff3e0" : "var(--primary-light)",
                              color: w.status === "Active" ? "#e65100" : "var(--primary-dark)",
                              border: "none",
                              padding: "6px 12px",
                              borderRadius: "6px",
                              fontWeight: "bold",
                              fontSize: "var(--fs-xs, 12px)",
                              cursor: "pointer",
                              marginRight: "8px"
                            }}
                          >
                            {w.status === "Active" ? "Block" : "Unblock"}
                          </button>
                          <button
                            onClick={() => handleRemoveWorker(w._id, w.name)}
                            style={{
                              backgroundColor: "var(--danger-light)",
                              color: "var(--danger)",
                              border: "none",
                              padding: "6px 12px",
                              borderRadius: "6px",
                              fontWeight: "bold",
                              fontSize: "var(--fs-xs, 12px)",
                              cursor: "pointer"
                            }}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {totalWorkerPages > 1 && (
                  <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "15px", marginTop: "24px" }}>
                    <button 
                      onClick={() => setWorkerPage(p => Math.max(1, p - 1))} 
                      disabled={workerPage === 1} 
                      className="btn-secondary" 
                      style={{ padding: "8px 16px", cursor: workerPage === 1 ? "not-allowed" : "pointer" }}
                    >
                      Prev
                    </button>
                    <span style={{ color: "var(--text-main)", fontWeight: "700", fontSize: "14px" }}>
                      Page {workerPage} of {totalWorkerPages}
                    </span>
                    <button 
                      onClick={() => setWorkerPage(p => Math.min(totalWorkerPages, p + 1))} 
                      disabled={workerPage === totalWorkerPages} 
                      className="btn-secondary" 
                      style={{ padding: "8px 16px", cursor: workerPage === totalWorkerPages ? "not-allowed" : "pointer" }}
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: MANAGE CUSTOMERS */}
          {activeTab === "customers" && (
            <div>
              <h2 style={{ margin: "0 0 24px 0", fontSize: "28px", fontWeight: 800, color: "var(--text-main)" }}>
                Manage Registered Customers
              </h2>

              {/* Send Money Card */}
              <div 
                id="customer-send-money-card"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1.5px solid var(--border-color)",
                  borderRadius: "12px",
                  padding: "24px",
                  marginBottom: "24px",
                  boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)",
                  animation: "fadeIn 0.3s ease"
                }}
              >
                <h3 style={{ margin: "0 0 16px 0", fontSize: "18px", fontWeight: 800, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "8px" }}>
                  💸 Direct Wallet Top-Up / Send Money
                </h3>
                <form onSubmit={handleSendMoneyToCustomer} style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div style={{ flex: 1, minWidth: "200px" }}>
                    <label style={{ display: "block", fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--text-main)", marginBottom: "6px" }}>Select Customer</label>
                    <select
                      value={sendMoneyCustomerId}
                      onChange={(e) => setSendMoneyCustomerId(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1.5px solid var(--border-color)",
                        fontSize: "14px",
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-main)",
                        outline: "none"
                      }}
                    >
                      <option value="">-- Choose a Customer --</option>
                      {customers.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.email} - Bal: ₹{c.walletBalance || 0})</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ width: "150px" }}>
                    <label style={{ display: "block", fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--text-main)", marginBottom: "6px" }}>Amount (₹)</label>
                    <input
                      type="number"
                      placeholder="Amount"
                      value={sendMoneyCustomerAmount}
                      onChange={(e) => setSendMoneyCustomerAmount(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1.5px solid var(--border-color)",
                        fontSize: "14px",
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-main)",
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                    />
                  </div>
                  <div style={{ flex: 1.5, minWidth: "200px" }}>
                    <label style={{ display: "block", fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--text-main)", marginBottom: "6px" }}>Reason / Note</label>
                    <input
                      type="text"
                      placeholder="e.g. Refund, loyalty reward"
                      value={sendMoneyCustomerReason}
                      onChange={(e) => setSendMoneyCustomerReason(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1.5px solid var(--border-color)",
                        fontSize: "14px",
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-main)",
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                    />
                  </div>
                  <button
                    type="submit"
                    style={{
                      backgroundColor: "var(--primary)",
                      color: "white",
                      border: "none",
                      padding: "11px 24px",
                      borderRadius: "8px",
                      fontSize: "14px",
                      fontWeight: "bold",
                      cursor: "pointer",
                      transition: "all 0.2s"
                    }}
                  >
                    Send Funds
                  </button>
                </form>
              </div>

              <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                {/* Customers Filter Bar */}
                <div style={{ display: "flex", gap: "16px", marginBottom: "24px", flexWrap: "wrap", alignItems: "center" }}>
                  <div style={{ flex: 1, minWidth: "240px" }}>
                    <input
                      type="text"
                      placeholder="🔍 Search customers by name, email, phone..."
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "11px 16px",
                        borderRadius: "10px",
                        border: "1.5px solid var(--border-color)",
                        backgroundColor: "var(--bg-card)",
                        color: "var(--text-main)",
                        fontSize: "14px",
                        outline: "none",
                        boxSizing: "border-box"
                      }}
                    />
                  </div>
                  <div style={{ fontSize: "13px", color: "var(--text-main)", fontWeight: 700 }}>
                    Found: {filteredCustomers.length} customers
                  </div>
                </div>

                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-main)" }}>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Name</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Contact Info</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Subscription</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Activity</th>
                      <th style={{ padding: "12px", fontWeight: 800 }}>Wallet Balance (₹)</th>
                      <th style={{ padding: "12px", textAlign: "right", fontWeight: 800 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCustomers.map((c) => (
                      <tr key={c.id} style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-main)" }}>
                        <td style={{ padding: "12px", fontWeight: 700, color: "var(--text-main)", verticalAlign: "top" }}>{c.name}</td>
                        <td style={{ padding: "12px", verticalAlign: "top" }}>
                          <div style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-main)" }}>✉️ {c.email}</div>
                          <div style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-secondary)", marginTop: "4px" }}>📞 {c.phone}</div>
                        </td>
                        <td style={{ padding: "12px", verticalAlign: "top" }}>
                          {c.subscriptions && c.subscriptions.length > 0 ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                              {c.subscriptions.map((sub, index) => (
                                <div key={index} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                  <span style={{ 
                                    backgroundColor: sub.status === "Active" ? "rgba(22, 163, 74, 0.15)" : "rgba(220, 38, 38, 0.15)", 
                                    color: sub.status === "Active" ? "#16a34a" : "#dc2626", 
                                    padding: "4px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: "bold", 
                                    border: sub.status === "Active" ? "1px solid rgba(22, 163, 74, 0.3)" : "1px solid rgba(220, 38, 38, 0.3)", 
                                    width: "fit-content" 
                                  }}>
                                    {sub.planTitle} ({sub.status})
                                  </span>
                                  <span style={{ fontSize: "10px", color: "var(--text-secondary)" }}>
                                    Valid till: {new Date(sub.expiryDate).toLocaleDateString()}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span style={{ backgroundColor: "var(--bg-card-hover)", color: "var(--text-secondary)", padding: "4px 8px", borderRadius: "6px", fontSize: "11px", border: "1px solid var(--border-color)" }}>No Active Plan</span>
                          )}
                        </td>
                        <td style={{ padding: "12px", verticalAlign: "top" }}>
                          <div style={{ fontSize: "var(--fs-xs, 12px)", fontWeight: "bold", color: "var(--text-main)" }}>{c.bookings} bookings</div>
                          <div style={{ fontSize: "11px", color: "var(--primary-dark)", marginTop: "4px", fontWeight: 800 }}>Spent: {getCustomerSpent(c.name)}</div>
                        </td>
                        <td style={{ padding: "12px", fontWeight: "800", color: "var(--success)", verticalAlign: "top" }}>₹{c.walletBalance || 0}</td>
                        <td style={{ padding: "12px", textAlign: "right", verticalAlign: "top" }}>
                          {/* 💸 SEND MONEY ACTION */}
                          <button
                            onClick={() => {
                              setSendMoneyCustomerId(c.id);
                              document.getElementById("customer-send-money-card")?.scrollIntoView({ behavior: "smooth" });
                            }}
                            style={{
                              backgroundColor: "var(--primary-light)",
                              color: "var(--primary-dark)",
                              border: "1px solid var(--primary)",
                              padding: "6px 12px",
                              borderRadius: "6px",
                              fontWeight: "bold",
                              fontSize: "var(--fs-xs, 12px)",
                              cursor: "pointer",
                              marginRight: "8px"
                            }}
                          >
                            Send Money
                          </button>
                          
                          <button
                            onClick={() => handleDeleteCustomer(c.id, c.name)}
                            style={{
                              backgroundColor: "var(--danger-light)",
                              color: "var(--danger)",
                              border: "none",
                              padding: "6px 12px",
                              borderRadius: "6px",
                              fontWeight: "bold",
                              fontSize: "var(--fs-xs, 12px)",
                              cursor: "pointer"
                            }}
                          >
                            Delete Account 🗑️
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: MANAGE COMPLAINTS */}
          {activeTab === "complaints" && (
            <div>
              <h2 style={{ margin: "0 0 24px 0", fontSize: "28px", fontWeight: 800, color: "var(--text-main)" }}>
                Manage Customer Complaints & Moderation
              </h2>

              <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                {complaintSearch && (
                  <div style={{ marginBottom: "16px", backgroundColor: "var(--warning-light)", padding: "12px 16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "14px", color: "#b45309", fontWeight: 600 }}>
                      🔍 Filtering complaints by Booking/ID: <strong>{complaintSearch}</strong>
                    </span>
                    <button 
                      onClick={() => setComplaintSearch("")}
                      style={{ padding: "6px 12px", backgroundColor: "var(--accent)", color: "#1c1917", border: "none", borderRadius: "6px", fontSize: "var(--fs-xs, 12px)", fontWeight: "bold", cursor: "pointer" }}
                    >
                      Clear Filter
                    </button>
                  </div>
                )}
                {(() => {
                  const filteredComplaints = complaints.filter(c => {
                    if (!complaintSearch) return true;
                    return (c.booking_id && String(c.booking_id).toLowerCase().includes(complaintSearch.toLowerCase())) ||
                           (c._id && String(c._id).toLowerCase().includes(complaintSearch.toLowerCase()));
                  });

                  if (filteredComplaints.length === 0) {
                    return (
                      <p style={{ textAlign: "center", color: "var(--text-muted)", padding: "20px" }}>No matching complaints found! ✅</p>
                    );
                  }

                  return (
                    <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-main)" }}>
                          <th style={{ padding: "12px", fontWeight: 800 }}>ID</th>
                          <th style={{ padding: "12px", fontWeight: 800 }}>Customer</th>
                          <th style={{ padding: "12px", fontWeight: 800 }}>Worker & Order</th>
                          <th style={{ padding: "12px", fontWeight: 800 }}>Complaint Detail</th>
                          <th style={{ padding: "12px", fontWeight: 800 }}>Date</th>
                          <th style={{ padding: "12px", fontWeight: 800 }}>Verdict Status</th>
                          <th style={{ padding: "12px", textAlign: "right", fontWeight: 800 }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredComplaints.map((c) => {
                          const linkedBooking = liveRealTimeBookings.find(b => String(b._id) === String(c.booking_id));
                          const isEscrowHeld = linkedBooking && linkedBooking.status === "Completed";
                          const isEscrowReleased = linkedBooking && linkedBooking.status === "Paid Out";
                          const complaintWorker = linkedBooking ? workers.find(w => String(w._id) === String(linkedBooking.worker_id)) : null;

                          return (
                            <tr key={c._id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                              <td style={{ padding: "12px", fontWeight: "bold", fontSize: 11 }}>{c._id?.substr(-6).toUpperCase()}</td>
                              <td style={{ padding: "12px" }}>
                                 <div style={{ fontWeight: 700 }}>{c.reported_by || "User"}</div>
                                 {linkedBooking && (
                                   <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                                     Address: {linkedBooking.address || "N/A"}
                                   </div>
                                 )}
                               </td>
                              <td style={{ padding: "12px" }}>
                                {/* Worker Info */}
                                {complaintWorker ? (
                                  <div style={{ marginBottom: "4px" }}>
                                    <span style={{ fontWeight: 700, color: "var(--text-main)" }}>👷 {complaintWorker.name}</span>
                                    <div style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{complaintWorker.speciality || complaintWorker.specialty || "Worker"} • {complaintWorker.city || ""}</div>
                                  </div>
                                ) : (
                                  <div style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-secondary)", marginBottom: "4px" }}>Worker info N/A</div>
                                )}
                                {/* Order Price */}
                                {linkedBooking && (
                                  <div style={{ marginBottom: "4px" }}>
                                    <span style={{ fontSize: "var(--fs-xs, 12px)", backgroundColor: "var(--info-light)", color: "#1d4ed8", padding: "2px 8px", borderRadius: "4px", fontWeight: 700, display: "inline-block" }}>
                                      💰 Order: ₹{linkedBooking.price} • {linkedBooking.service}
                                    </span>
                                  </div>
                                )}
                                {/* Issue Type */}
                                <div style={{ fontWeight: "bold", color: "var(--danger)", fontSize: "var(--fs-xs, 12px)" }}>⚠️ {c.issue_type}</div>
                                <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 700, marginTop: "2px", backgroundColor: "var(--bg-card-hover)", padding: "2px 6px", borderRadius: "4px", display: "inline-block" }}>
                                  Booking: {c.booking_id?.substr(-6) || "N/A"}
                                </div>
                                {isEscrowHeld && (
                                  <div style={{ marginTop: "4px" }}>
                                    <span style={{ fontSize: "11px", backgroundColor: "var(--warning-light)", color: "var(--warning)", padding: "2px 6px", borderRadius: "4px", fontWeight: 700, display: "inline-block" }}>
                                      🔒 Escrow Held: ₹{linkedBooking.price}
                                    </span>
                                  </div>
                                )}
                                {isEscrowReleased && (
                                  <div style={{ marginTop: "4px" }}>
                                    <span style={{ fontSize: "11px", backgroundColor: "var(--success-light)", color: "var(--success)", padding: "2px 6px", borderRadius: "4px", fontWeight: 700, display: "inline-block" }}>
                                      ✅ Escrow Released: ₹{linkedBooking.price}
                                    </span>
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: "12px", color: "var(--text-secondary)", fontSize: 13, fontStyle: "italic" }}>"{c.description}"</td>
                              <td style={{ padding: "12px", fontSize: 12 }}>{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "Recent"}</td>
                              <td style={{ padding: "12px" }}>
                                <span
                                  style={{
                                    padding: "4px 8px",
                                    borderRadius: "20px",
                                    fontSize: "11px",
                                    fontWeight: 700,
                                    backgroundColor: c.admin_verdict === "Valid" ? "#ffebee" : c.admin_verdict === "Pending" ? "#fff3e0" : "#f0fdf4",
                                    color: c.admin_verdict === "Valid" ? "#c62828" : c.admin_verdict === "Pending" ? "#e65100" : "#16a34a"
                                  }}
                                >
                                  {c.admin_verdict || "Under Review"}
                                </span>
                              </td>
                              <td style={{ padding: "12px", textAlign: "right" }}>
                                <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end", flexWrap: "wrap", alignItems: "center" }}>
                                  {isEscrowHeld && (
                                    <button
                                      onClick={() => {
                                        setEscrowSearch(linkedBooking._id);
                                        setActiveTab("escrow-payouts");
                                      }}
                                      style={{
                                        backgroundColor: "var(--primary-light)",
                                        color: "#4338ca",
                                        border: "none",
                                        padding: "6px 10px",
                                        borderRadius: "4px",
                                        fontSize: "11px",
                                        fontWeight: "bold",
                                        cursor: "pointer"
                                      }}
                                    >
                                      💸 Go to Escrow
                                    </button>
                                  )}
                                  {c.admin_verdict === "Pending" || !c.admin_verdict ? (
                                    <>
                                      <button
                                        onClick={() => openRefundModal(c, "Valid")}
                                        style={{ backgroundColor: "var(--danger)", color: "white", border: "none", padding: "6px 10px", borderRadius: "4px", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}
                                      >
                                        Valid (Deduct ⭐)
                                      </button>
                                      <button
                                        onClick={() => openRefundModal(c, "Dismissed")}
                                        style={{ backgroundColor: "#e2e8f0", color: "var(--text-secondary)", border: "none", padding: "6px 10px", borderRadius: "4px", fontSize: "11px", fontWeight: "bold", cursor: "pointer" }}
                                      >
                                        Dismiss
                                      </button>
                                    </>
                                  ) : (
                                    <span style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--success)", fontWeight: "bold" }}>✅ DECIDED</span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB 6: MANAGE PLANS & OFFERS */}
          {activeTab === "plans-offers" && (
            <div>
              <h2 style={{ margin: "0 0 24px 0", fontSize: "28px", fontWeight: 800, color: "var(--text-main)" }}>
                Manage Custom Service Plans & Seasonal Offers
              </h2>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "30px", marginBottom: "40px" }}>
                {/* 1. PLANS MANAGEMENT */}
                <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                  <h3 style={{ margin: "0 0 20px 0", fontSize: "20px", fontWeight: 700, color: "var(--text-main)" }}>
                    {editingPlan ? "✏️ Edit Service Plan" : "➕ Create New Service Plan"}
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
                    <input 
                      type="text" 
                      placeholder="Plan Title (e.g. 🩺 Doctors Annual Family Plan)" 
                      value={planForm.title} 
                      onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                    />
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <div style={{ display: "flex", alignItems: "center", border: "1px solid var(--border-strong)", borderRadius: "8px", overflow: "hidden", background: "#fff" }}>
                        <span style={{ padding: "10px 14px", backgroundColor: "var(--bg-card-hover)", color: "var(--text-secondary)", fontWeight: "bold", borderRight: "1px solid var(--border-strong)" }}>₹</span>
                        <input 
                          type="text" 
                          placeholder="Price (e.g. 2999)" 
                          value={planForm.price} 
                          onChange={(e) => setPlanForm({ ...planForm, price: e.target.value.replace(/[^0-9]/g, '') })}
                          style={{ padding: "10px 14px", border: "none", outline: "none", flex: 1, width: "100%" }}
                        />
                      </div>
                      <select 
                        value={planForm.period || "year"} 
                        onChange={(e) => setPlanForm({ ...planForm, period: e.target.value })}
                        style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                      >
                        <option value="year">per year</option>
                        <option value="month">per month</option>
                        <option value="quarter">per quarter</option>
                      </select>
                    </div>
                    <textarea 
                      placeholder="Features (comma-separated list, e.g. Unlimited consultations, 24/7 dedicated medical helpdesk)" 
                      value={planForm.features} 
                      onChange={(e) => setPlanForm({ ...planForm, features: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)", minHeight: "80px", fontFamily: "inherit" }}
                    />
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "8px", marginTop: "2px" }}>
                      <label style={{ fontSize: "11px", fontWeight: "700", color: "var(--text-muted)", textTransform: "uppercase" }}>Quick Select Features / Services (Click to add/remove):</label>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", maxHeight: "120px", overflowY: "auto", padding: "10px", border: "1px solid var(--border-strong)", borderRadius: "8px", backgroundColor: "var(--bg-card-hover)" }}>
                        {services.reduce((acc, s) => { acc.push(s.name); if (s.subServices) { s.subServices.forEach(sub => acc.push(sub.name)); } return acc; }, []).map((serviceName) => {
                          const currentList = (typeof planForm.features === "string" ? planForm.features : "").split(",").map(s => s.trim()).filter(Boolean);
                          const isSelected = currentList.includes(serviceName);
                          return (
                            <button
                              key={serviceName} type="button"
                              onClick={() => {
                                let newList;
                                if (isSelected) newList = currentList.filter(s => s !== serviceName);
                                else newList = [...currentList, serviceName];
                                setPlanForm({ ...planForm, features: newList.join(", ") });
                              }}
                              style={{ padding: "4px 10px", borderRadius: "12px", border: `1px solid ${isSelected ? "var(--primary)" : "var(--border-color)"}`, backgroundColor: isSelected ? "var(--primary-glow)" : "var(--bg-card)", color: isSelected ? "var(--primary-hover)" : "var(--text-secondary)", fontSize: "11px", fontWeight: "600", cursor: "pointer", transition: "all 0.2s" }}
                            >
                              {serviceName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <input 
                        type="text" 
                        placeholder="Theme Color (e.g. #0284c7)" 
                        value={planForm.color} 
                        onChange={(e) => setPlanForm({ ...planForm, color: e.target.value })}
                        style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                      />
                      <input 
                        type="text" 
                        placeholder="Button Text (e.g. Subscribe Now)" 
                        value={planForm.btnText} 
                        onChange={(e) => setPlanForm({ ...planForm, btnText: e.target.value })}
                        style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                      />
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <label style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold", marginBottom: "2px" }}>Active Start Date</label>
                        <input 
                          type="date" 
                          min={getLocalYMD()}
                          value={planForm.startDate || ""} 
                          onChange={(e) => setPlanForm({ ...planForm, startDate: e.target.value })}
                          style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                        />
                      </div>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <label style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold", marginBottom: "2px" }}>Active End Date</label>
                        <input 
                          type="date" 
                          min={planForm.startDate || getLocalYMD()}
                          value={planForm.endDate || ""} 
                          onChange={(e) => setPlanForm({ ...planForm, endDate: e.target.value })}
                          style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                        />
                      </div>
                    </div>

                    <textarea 
                      placeholder="Terms & Conditions (e.g. Only valid for standard service requests)" 
                      value={planForm.terms || ""} 
                      onChange={(e) => setPlanForm({ ...planForm, terms: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)", minHeight: "60px", fontFamily: "inherit" }}
                    />
                    <input 
                      type="text" 
                      placeholder="Target City / Location (e.g. Rajahmundry, Kakinada, or leave blank for All)" 
                      value={planForm.city || ""} 
                      onChange={(e) => setPlanForm({ ...planForm, city: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                    />
                    <input 
                      type="number" 
                      placeholder="Limit Per User (e.g. 1)" 
                      value={planForm.limitPerUser || ""} 
                      onChange={(e) => setPlanForm({ ...planForm, limitPerUser: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                    />

                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <select
                        value=""
                        onChange={(e) => {
                          const selectedId = e.target.value;
                          if (!selectedId) return;
                          const currentIds = (planForm.workerId || "").split(",").map(id => id.trim()).filter(Boolean);
                          if (!currentIds.includes(selectedId)) {
                            setPlanForm({ ...planForm, workerId: [...currentIds, selectedId].join(",") });
                          }
                        }}
                        style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)", backgroundColor: "var(--bg-card)" }}
                      >
                        <option value="">Add Worker to Plan (Optional)</option>
                        {workers.filter(w => {
                          let valid = true;
                          if (planForm.city && planForm.city.trim() !== "" && planForm.city.toLowerCase() !== "all") {
                            const validCities = planForm.city.toLowerCase().split(",").map(c => c.trim());
                            const wCity = (w.city || "").toLowerCase();
                            const wLoc = (w.location || "").toLowerCase();
                            if (!validCities.some(c => wCity.includes(c) || wLoc.includes(c))) valid = false;
                          }
                          const allServicesLower = services.reduce((acc, s) => { acc.push(s.name.toLowerCase()); if(s.subServices) s.subServices.forEach(sub => acc.push(sub.name.toLowerCase())); return acc; }, []);
                          const featuresStr = (typeof planForm.features === "string" ? planForm.features : "").toLowerCase();
                          const mentionedServices = allServicesLower.filter(s => featuresStr.includes(s));
                          if (mentionedServices.length > 0) {
                            const wServ = (w.service || "").toLowerCase();
                            if (!mentionedServices.some(s => s === wServ || wServ.includes(s))) valid = false;
                          }
                          return valid;
                        }).map(w => (
                          <option key={w._id} value={w._id}>
                            {w.name} | 📍 {w.location || w.city || "N/A"} | ⭐ {w.rating?.toFixed(1) || "N/A"} | {w.service}
                          </option>
                        ))}
                      </select>
                      
                      {planForm.workerId && planForm.workerId.trim() !== "" && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "2px" }}>
                          {planForm.workerId.split(",").map(id => id.trim()).filter(Boolean).map(id => {
                            const worker = workers.find(w => String(w._id || w.id) === id);
                            return (
                              <div key={id} style={{ display: "flex", alignItems: "center", backgroundColor: "var(--success-light)", color: "var(--success)", padding: "6px 12px", borderRadius: "12px", fontSize: "11px", fontWeight: "600", border: "1px solid #bbf7d0", gap: "10px", boxShadow: "0 1px 2px rgba(0,0,0,0.05)" }}>
                                <div style={{ display: "flex", flexDirection: "column" }}>
                                  <span style={{ fontSize: "var(--fs-xs, 12px)", fontWeight: "bold" }}>{worker ? worker.name : `ID: ${id.substr(-6).toUpperCase()}`}</span>
                                  {worker && <span style={{ color: "var(--success)", fontSize: "10px", marginTop: "2px", fontWeight: "normal" }}>📍 {worker.location || worker.city || "N/A"} | ⭐ {worker.rating?.toFixed(1) || "N/A"}</span>}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const currentIds = planForm.workerId.split(",").map(i => i.trim()).filter(Boolean);
                                    const newIds = currentIds.filter(i => i !== id);
                                    setPlanForm({ ...planForm, workerId: newIds.join(",") });
                                  }}
                                  style={{ background: "rgba(22, 101, 52, 0.1)", border: "none", color: "var(--success)", cursor: "pointer", fontSize: "14px", fontWeight: "bold", padding: 0, width: "24px", height: "24px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", transition: "background-color 0.2s" }}
                                  onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "rgba(22, 101, 52, 0.2)"}
                                  onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "rgba(22, 101, 52, 0.1)"}
                                >
                                  ×
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: "10px" }}>
                      <button 
                        onClick={async () => {
                          if (!planForm.title || !planForm.price) { alert("Please fill in Title and Price!"); return; }
                          const featuresArray = typeof planForm.features === "string" ? planForm.features.split(",").map(f => f.trim()).filter(Boolean) : planForm.features;
                          const payload = { ...planForm, features: featuresArray };

                          try {
                             if (editingPlan) {
                                const pid = editingPlan._id || editingPlan.id;
                                 await fetch(`/api/plans/${pid}`, {
                                    method: "PATCH",
                                    headers: { 
                                      "Content-Type": "application/json",
                                      "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`
                                    },
                                    body: JSON.stringify(payload)
                                 });
                                 setEditingPlan(null);
                             } else {
                                await fetch("/api/plans", {
                                   method: "POST",
                                   headers: { 
                                     "Content-Type": "application/json",
                                     "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`
                                   },
                                   body: JSON.stringify(payload)
                                });
                             }
                             setPlanForm({ title: "", price: "", period: "year", features: "", color: "#4f46e5", btnText: "Subscribe Now", workerId: "", terms: "", startDate: "", endDate: "", cancellationPolicy: "", city: "", limitPerUser: "" });
                             syncAdminStore();
                          } catch(err) { alert("🛑 Database Sync Error: Failed to modify Plan ledger."); }
                        }}
                        style={{ backgroundColor: "var(--primary)", color: "white", border: "none", padding: "12px 20px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", flex: 1 }}
                      >
                        {editingPlan ? "Update Plan" : "Create Plan"}
                      </button>
                      {editingPlan && (
                        <button 
                          onClick={() => {
                            setEditingPlan(null);
                            setPlanForm({ title: "", price: "", period: "year", features: "", color: "#4f46e5", btnText: "Subscribe Now", workerId: "", terms: "", startDate: "", endDate: "", cancellationPolicy: "", city: "", limitPerUser: "" });
                          }}
                          style={{ backgroundColor: "#e2e8f0", color: "var(--text-secondary)", border: "none", padding: "12px 20px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer" }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-muted)", textAlign: "left" }}>
                        <th style={{ padding: "8px" }}>Title</th>
                        <th style={{ padding: "8px" }}>Price</th>
                        <th style={{ padding: "8px" }}>Assigned Worker</th>
                        <th style={{ padding: "8px", textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminPlans.map(p => {
                        const isPlanActive = isOfferOrPlanActiveLocal(p, getLocalYMD());
                        const workerIdsArr = toStringArray(p.workerId);
                        const safeRating = (val) => {
                          const n = Number(val);
                          return Number.isFinite(n) ? n.toFixed(1) : "N/A";
                        };
                        return (
                        <tr key={p._id || p.id} style={{ borderBottom: "1px solid var(--border-color)", opacity: isPlanActive ? 1 : 0.65 }}>
                          <td style={{ padding: "8px", fontWeight: "bold" }}>
                            {p.title}{" "}
                            {!isPlanActive && <span style={{ fontSize: "10px", background: "#fee2e2", color: "#991b1b", padding: "2px 6px", borderRadius: "4px" }}>Expired/Inactive</span>}
                          </td>
                          <td style={{ padding: "8px" }}>₹{String(p.price ?? "").replace(/₹/g, "")}/{p.period || "year"}</td>
                          <td style={{ padding: "8px", fontWeight: "600", color: "var(--text-secondary)", verticalAlign: "top" }}>
                            {workerIdsArr.length > 0 ? (
                              <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: "flex-start" }}>
                                <button 
                                  onClick={() => setExpandedWorkerRow(expandedWorkerRow === (p._id || p.id) ? null : (p._id || p.id))}
                                  style={{ color: "var(--success)", backgroundColor: "var(--success-light)", padding: "6px 10px", borderRadius: "8px", fontSize: "11px", border: "1px solid #bbf7d0", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px", fontWeight: "bold" }}
                                >
                                  ✅ Yes ({workerIdsArr.length} Workers) {expandedWorkerRow === (p._id || p.id) ? "▲" : "▼"}
                                </button>
                                {expandedWorkerRow === (p._id || p.id) && (
                                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" }}>
                                    {workerIdsArr.map(id => {
                                      const w = workers.find(worker => String(worker._id || worker.id) === id);
                                      if (!w) return <span key={id} style={{ fontSize: "11px", backgroundColor: "var(--bg-card-hover)", padding: "4px 8px", borderRadius: "6px", color: "var(--text-secondary)" }}>Unknown: {id.slice(-4)}</span>;
                                      return (
                                        <div key={id} style={{ display: "flex", flexDirection: "column", backgroundColor: "var(--success-light)", border: "1px solid #bbf7d0", padding: "4px 8px", borderRadius: "8px", fontSize: "11px", minWidth: "100px", boxShadow: "0 1px 2px rgba(0,0,0,0.05)" }}>
                                          <span style={{ color: "var(--success)", fontWeight: "bold" }}>{w.name}</span>
                                          <span style={{ color: "var(--success)", fontSize: "10px", marginTop: "2px" }}>📍 {w.location || w.city || "N/A"} | ⭐ {safeRating(w.rating)}</span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: "var(--text-secondary)", backgroundColor: "var(--bg-card-hover)", padding: "6px 10px", borderRadius: "8px", fontSize: "11px", border: "1px solid var(--border-color)", display: "inline-block" }}>
                                ❌ No
                              </span>
                            )}
                          </td>
                          <td style={{ padding: "8px", textAlign: "right" }}>
                            <button 
                              onClick={() => {
                                setEditingPlan(p);
                                setPlanForm({ 
                                  title: p.title, 
                                  price: String(p.price ?? ""), 
                                  period: p.period || "year",
                                  features: toStringArray(p.features).join(", "), 
                                  color: p.color || "#4f46e5", 
                                  btnText: p.btnText || "Subscribe Now", 
                                  workerId: workerIdsArr.join(", "),
                                  terms: p.terms || "",
                                  startDate: p.startDate || "",
                                  endDate: p.endDate || "",
                                  cancellationPolicy: p.cancellationPolicy || "",
                                  city: p.city || "",
                                  limitPerUser: p.limitPerUser || ""
                                });
                              }}
                              style={{ backgroundColor: "var(--primary)", color: "white", border: "none", padding: "4px 8px", borderRadius: "4px", fontSize: "11px", marginRight: "6px", cursor: "pointer" }}
                            >
                              Edit
                            </button>
                            <button 
                              onClick={async () => {
                                if (window.confirm("Permanently delete this plan?")) {
                                  try {
                                     const pid = p._id || p.id;
                                     const resp = await fetch(`/api/plans/${pid}`, { method: "DELETE", headers: getAuthHeaders() });
                                     if (!resp.ok) throw new Error("Delete failed");
                                     syncAdminStore();
                                  } catch(e) { alert("Deletion failed."); }
                                }
                              }}
                              style={{ backgroundColor: "var(--danger)", color: "white", border: "none", padding: "4px 8px", borderRadius: "4px", fontSize: "11px", cursor: "pointer" }}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* 2. OFFERS MANAGEMENT */}
                <div style={{ backgroundColor: "var(--bg-card)", padding: "30px", borderRadius: "12px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                  <h3 style={{ margin: "0 0 20px 0", fontSize: "20px", fontWeight: 700, color: "var(--text-main)" }}>
                    {editingOffer ? "✏️ Edit Active Coupon" : "➕ Create New Active Coupon"}
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
                    <input 
                      type="text" 
                      placeholder="Coupon Code (e.g. DOCFREE)" 
                      value={offerForm.code} 
                      onChange={(e) => setOfferForm({ ...offerForm, code: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                    />
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <input 
                        type="text" 
                        placeholder="Discount Tag (e.g. Flat ₹150 Off)" 
                        value={offerForm.discount} 
                        onChange={(e) => setOfferForm({ ...offerForm, discount: e.target.value })}
                        style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                      />
                      <input 
                        type="text" 
                        placeholder="Expiry (e.g. Ends May 31)" 
                        value={offerForm.expiry} 
                        onChange={(e) => setOfferForm({ ...offerForm, expiry: e.target.value })}
                        style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                      />
                    </div>
                    <input 
                      type="text" 
                      placeholder="Offer Description (e.g. Valid on all Doctor consult bookings.)" 
                      value={offerForm.desc} 
                      onChange={(e) => setOfferForm({ ...offerForm, desc: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                    />
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <label style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold", marginBottom: "2px" }}>Active Start Date</label>
                        <input 
                          type="date" 
                          min={getLocalYMD()}
                          value={offerForm.startDate || ""} 
                          onChange={(e) => setOfferForm({ ...offerForm, startDate: e.target.value })}
                          style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                        />
                      </div>
                      <div style={{ display: "flex", flexDirection: "column" }}>
                        <label style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: "bold", marginBottom: "2px" }}>Active End Date</label>
                        <input 
                          type="date" 
                          min={offerForm.startDate || getLocalYMD()}
                          value={offerForm.endDate || ""} 
                          onChange={(e) => setOfferForm({ ...offerForm, endDate: e.target.value })}
                          style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                        />
                      </div>
                    </div>

                    <textarea 
                      placeholder="Terms & Conditions (e.g. Valid once per user account)" 
                      value={offerForm.terms || ""} 
                      onChange={(e) => setOfferForm({ ...offerForm, terms: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)", minHeight: "60px", fontFamily: "inherit" }}
                    />
                    <input 
                      type="text" 
                      placeholder="Target City / Location (e.g. Rajahmundry, Kakinada, or leave blank for All)" 
                      value={offerForm.city || ""} 
                      onChange={(e) => setOfferForm({ ...offerForm, city: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                    />
                    <input 
                      type="number" 
                      placeholder="Usage Limit Per User (e.g. 1)" 
                      value={offerForm.limitPerUser || ""} 
                      onChange={(e) => setOfferForm({ ...offerForm, limitPerUser: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                    />

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <input 
                        type="text" 
                        placeholder="Valid Services (comma-separated, e.g. AC Repair, Plumbing, or blank for All)" 
                        value={offerForm.validServices || ""} 
                        onChange={(e) => setOfferForm({ ...offerForm, validServices: e.target.value })}
                        style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                      />
                      <input 
                        type="number" 
                        placeholder="Min Purchase / Booking Price (e.g. 500, or blank/0)" 
                        value={offerForm.minPrice || ""} 
                        onChange={(e) => setOfferForm({ ...offerForm, minPrice: e.target.value })}
                        style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)" }}
                      />
                    </div>
                    <input 
                      type="text" 
                      placeholder="Valid Plan Periods (comma-separated, e.g. year, month, quarter, half-year or blank for all)" 
                      value={offerForm.validPeriods || ""} 
                      onChange={(e) => setOfferForm({ ...offerForm, validPeriods: e.target.value })}
                      style={{ padding: "10px 14px", borderRadius: "8px", border: "1px solid var(--border-strong)", marginTop: "10px" }}
                    />
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px", marginTop: "2px" }}>
                      <label style={{ fontSize: "11px", fontWeight: "700", color: "var(--text-muted)", textTransform: "uppercase" }}>Quick Select Periods:</label>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {["year", "quarter", "month", "half-year"].map((pName) => {
                          const currentList = (offerForm.validPeriods || "").split(",").map(s => s.trim()).filter(Boolean);
                          const isSelected = currentList.includes(pName);
                          return (
                            <button
                              key={pName} type="button"
                              onClick={() => {
                                let newList;
                                if (isSelected) newList = currentList.filter(s => s !== pName);
                                else newList = [...currentList, pName];
                                setOfferForm({ ...offerForm, validPeriods: newList.join(", ") });
                              }}
                              style={{ padding: "4px 10px", borderRadius: "12px", border: `1px solid ${isSelected ? "var(--primary)" : "var(--border-color)"}`, backgroundColor: isSelected ? "var(--primary-glow)" : "var(--bg-card)", color: isSelected ? "var(--primary-hover)" : "var(--text-secondary)", fontSize: "11px", fontWeight: "600", cursor: "pointer", transition: "all 0.2s" }}
                            >
                              {pName}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <label style={{ fontSize: "11px", fontWeight: "700", color: "var(--text-muted)", textTransform: "uppercase" }}>Quick Select Services (Click to add/remove):</label>
                      <div style={{ 
                        display: "flex", 
                        flexWrap: "wrap", 
                        gap: "6px", 
                        maxHeight: "120px", 
                        overflowY: "auto", 
                        padding: "10px", 
                        border: "1px solid var(--border-strong)", 
                        borderRadius: "8px", 
                        backgroundColor: "var(--bg-card-hover)" 
                      }}>
                        {services.reduce((acc, s) => {
                          acc.push(s.name);
                          if (s.subServices) {
                            s.subServices.forEach(sub => acc.push(sub.name));
                          }
                          return acc;
                        }, []).map((serviceName) => {
                          const currentList = (offerForm.validServices || "")
                            .split(",")
                            .map(x => x.trim().toLowerCase())
                            .filter(Boolean);
                          const isSelected = currentList.includes(serviceName.toLowerCase());

                          const handleToggleService = () => {
                            let newList;
                            if (isSelected) {
                              newList = currentList.filter(x => x !== serviceName.toLowerCase());
                            } else {
                              newList = [...currentList, serviceName.toLowerCase()];
                            }
                            
                            const allAvailableNames = services.reduce((acc, s) => {
                              acc.push(s.name);
                              if (s.subServices) {
                                s.subServices.forEach(sub => acc.push(sub.name));
                              }
                              return acc;
                            }, []);

                            const formattedList = allAvailableNames.filter(name => newList.includes(name.toLowerCase()));
                            setOfferForm({ ...offerForm, validServices: formattedList.join(", ") });
                          };

                          return (
                            <button
                              key={serviceName}
                              type="button"
                              onClick={handleToggleService}
                              style={{
                                padding: "4px 8px",
                                borderRadius: "16px",
                                fontSize: "11px",
                                fontWeight: "600",
                                cursor: "pointer",
                                border: isSelected ? "1px solid var(--success)" : "1px solid var(--border-strong)",
                                backgroundColor: isSelected ? "var(--success-light)" : "var(--bg-card)",
                                color: isSelected ? "var(--success)" : "#475569",
                                transition: "all 0.15s"
                              }}
                            >
                              {serviceName} {isSelected ? "✓" : "+"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "10px" }}>
                      <button 
                        onClick={async () => {
                          if (!offerForm.code || !offerForm.discount) { alert("Please fill in Coupon Code and Discount!"); return; }
                          
                          try {
                             if (editingOffer) {
                                const oid = editingOffer._id || editingOffer.id;
                                await fetch(`/api/offers/${oid}`, {
                                   method: "PATCH",
                                   headers: { 
                                     "Content-Type": "application/json",
                                     "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`
                                   },
                                   body: JSON.stringify(offerForm)
                                });
                                setEditingOffer(null);
                             } else {
                                await fetch("/api/offers", {
                                   method: "POST",
                                   headers: { 
                                     "Content-Type": "application/json",
                                     "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`
                                   },
                                   body: JSON.stringify(offerForm)
                                });
                             }
                             setOfferForm({ code: "", discount: "", desc: "", expiry: "", terms: "", startDate: "", endDate: "", city: "", validServices: "", minPrice: "", limitPerUser: "" });
                             syncAdminStore();
                          } catch(e) { alert("🛑 Database Offer Sync Error."); }
                        }}
                        style={{ backgroundColor: "var(--primary)", color: "white", border: "none", padding: "12px 20px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer", flex: 1 }}
                      >
                        {editingOffer ? "Update Coupon" : "Create Coupon"}
                      </button>
                      {editingOffer && (
                        <button 
                          onClick={() => {
                            setEditingOffer(null);
                            setOfferForm({ code: "", discount: "", desc: "", expiry: "", terms: "", startDate: "", endDate: "", city: "", validServices: "", minPrice: "", limitPerUser: "" });
                          }}
                          style={{ backgroundColor: "#e2e8f0", color: "var(--text-secondary)", border: "none", padding: "12px 20px", borderRadius: "8px", fontWeight: "bold", cursor: "pointer" }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-muted)", textAlign: "left" }}>
                        <th style={{ padding: "8px" }}>Code</th>
                        <th style={{ padding: "8px" }}>Discount</th>
                        <th style={{ padding: "8px", textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminOffers.map(o => {
                        const isOfferActive = isOfferOrPlanActiveLocal(o, getLocalYMD());
                        return (
                        <tr key={o._id || o.id} style={{ borderBottom: "1px solid var(--border-color)", opacity: isOfferActive ? 1 : 0.65 }}>
                          <td style={{ padding: "8px", fontWeight: "bold" }}>
                            {o.code}{" "}
                            {!isOfferActive && <span style={{ fontSize: "10px", background: "#fee2e2", color: "#991b1b", padding: "2px 6px", borderRadius: "4px" }}>Expired/Inactive</span>}
                          </td>
                          <td style={{ padding: "8px" }}>{o.discount}</td>
                          <td style={{ padding: "8px", textAlign: "right" }}>
                            <button 
                              onClick={() => {
                                setEditingOffer(o);
                                setOfferForm({ 
                                  code: o.code, 
                                  discount: o.discount, 
                                  desc: o.desc, 
                                  expiry: o.expiry,
                                  terms: o.terms || "",
                                  startDate: o.startDate || "",
                                  endDate: o.endDate || "",
                                  city: o.city || "",
                                  validServices: o.validServices || "",
                                  minPrice: o.minPrice || "",
                                  validPeriods: o.validPeriods || "",
                                  limitPerUser: o.limitPerUser ?? ""
                                });
                              }}
                              style={{ backgroundColor: "var(--primary)", color: "white", border: "none", padding: "4px 8px", borderRadius: "4px", fontSize: "11px", marginRight: "6px", cursor: "pointer" }}
                            >
                              Edit
                            </button>
                            <button 
                              onClick={async () => {
                                if (window.confirm("Permanently delete this coupon?")) {
                                  try {
                                     const oid = o._id || o.id;
                                     const resp = await fetch(`/api/offers/${oid}`, { method: "DELETE", headers: getAuthHeaders() });
                                     if (!resp.ok) throw new Error("Delete failed");
                                     syncAdminStore();
                                  } catch(e) { alert("Failed to delete offer."); }
                                }
                              }}
                              style={{ backgroundColor: "var(--danger)", color: "white", border: "none", padding: "4px 8px", borderRadius: "4px", fontSize: "11px", cursor: "pointer" }}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "escrow-payouts" && (
            <div className="fade-in" style={{ animation: "fadeIn 0.3s ease" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
                <div>
                  <h2 style={{ margin: "0 0 6px", fontWeight: 800, color: "var(--text-main)" }}>Admin Escrow Approvals</h2>
                  <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>Approve & Release locked payments to workers after successful job completion.</p>
                </div>
                <div style={{ backgroundColor: "var(--primary-light)", padding: "10px 20px", borderRadius: "8px", color: "#4338ca", fontWeight: 700 }}>
                  🔐 System Hold: ₹{liveRealTimeBookings.filter(b => b.status === "Completed").reduce((a, b) => a + b.price, 0)}
                </div>
              </div>

              <div style={{ backgroundColor: "var(--bg-card)", borderRadius: "12px", border: "1.5px solid var(--border-color)", boxShadow: "0 4px 20px rgba(0,0,0,0.05)", padding: "24px" }}>
                {escrowSearch && (
                  <div style={{ marginBottom: "16px", backgroundColor: "var(--primary-light)", padding: "12px 16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "14px", color: "#4338ca", fontWeight: 600 }}>
                      🔍 Filtering escrows by Booking ID: <strong>{escrowSearch}</strong>
                    </span>
                    <button 
                      onClick={() => setEscrowSearch("")}
                      style={{ padding: "6px 12px", backgroundColor: "#4338ca", color: "white", border: "none", borderRadius: "6px", fontSize: "var(--fs-xs, 12px)", fontWeight: "bold", cursor: "pointer" }}
                    >
                      Clear Filter
                    </button>
                  </div>
                )}
                {(() => {
                  const escrowBookings = liveRealTimeBookings
                    .filter(b => ["Completed", "Paid Out"].includes(b.status))
                    .filter(b => {
                      if (!escrowSearch) return true;
                      return String(b._id).toLowerCase().includes(escrowSearch.toLowerCase()) ||
                             (b.service && b.service.toLowerCase().includes(escrowSearch.toLowerCase()));
                    });

                  if (escrowBookings.length === 0) {
                    return (
                      <div style={{ textAlign: "center", color: "var(--text-secondary)", padding: "48px 0" }}>
                        <div style={{ fontSize: "48px", marginBottom: "12px" }}>⚖️</div>
                        <h3>No matching escrows found.</h3>
                        <p>Awaiting completion signals or try clearing the search filter.</p>
                      </div>
                    );
                  }

                  return (
                    <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-main)", fontSize: "13px" }}>
                          <th style={{ padding: "12px 8px", fontWeight: 800 }}>Booking ID</th>
                          <th style={{ padding: "12px 8px", fontWeight: 800 }}>Customer Details</th>
                          <th style={{ padding: "12px 8px", fontWeight: 800 }}>Service</th>
                          <th style={{ padding: "12px 8px", fontWeight: 800 }}>Locked Amt</th>
                          <th style={{ padding: "12px 8px", fontWeight: 800 }}>Current Status</th>
                          <th style={{ padding: "12px 8px", textAlign: "right", fontWeight: 800 }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {escrowBookings.map(b => {
                          const linkedComplaint = complaints.find(c => String(c.booking_id) === String(b._id));
                          return (
                            <tr key={b._id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                              <td style={{ padding: "14px 8px", fontFamily: "monospace", fontSize: "var(--fs-xs, 12px)" }}>
                                #{b._id.substr(-6).toUpperCase()}
                                {linkedComplaint && (
                                  <div style={{ marginTop: "4px" }}>
                                    <span style={{ fontSize: "10px", backgroundColor: "var(--danger-light)", color: "var(--danger)", padding: "2px 6px", borderRadius: "4px", fontWeight: 700, display: "inline-block" }}>
                                      ⚠️ Active Complaint
                                    </span>
                                    <button 
                                      onClick={() => {
                                        setComplaintSearch(b._id);
                                        setActiveTab("complaints");
                                      }}
                                      style={{
                                        marginLeft: "6px",
                                        backgroundColor: "var(--danger-light)",
                                        color: "var(--danger)",
                                        border: "none",
                                        padding: "2px 6px",
                                        borderRadius: "4px",
                                        fontSize: "11px",
                                        fontWeight: "bold",
                                        cursor: "pointer"
                                      }}
                                    >
                                      View
                                    </button>
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: "14px 8px" }}>
                                <div style={{ fontWeight: 700, color: "var(--text-main)" }}>{b.customer_name}</div>
                                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                                  Email: {b.customerEmail || "N/A"}<br />
                                  Phone: {b.customerPhone || "N/A"}<br />
                                  City: {b.customerCity || "N/A"}<br />
                                  Address: {b.address || "N/A"}
                                </div>
                              </td>
                              <td style={{ padding: "14px 8px", fontWeight: 600, color: "var(--text-main)" }}>{b.service}</td>
                              <td style={{ padding: "14px 8px", fontWeight: 700, color: "var(--success)" }}>₹{b.price}</td>
                              <td style={{ padding: "14px 8px" }}>
                                <span style={{ padding: "4px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: 700, backgroundColor: b.status === "Paid Out" ? "#dcfce7" : "#fff3e0", color: b.status === "Paid Out" ? "#16a34a" : "#e65100" }}>
                                  {b.status === "Paid Out" ? "✓ SENT TO WORKER" : "🔒 HELD BY ADMIN"}
                                </span>
                              </td>
                              <td style={{ padding: "14px 8px", textAlign: "right" }}>
                                {b.status !== "Paid Out" && b.status !== "Escrow Declined" ? (
                                  <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                                    <button 
                                      onClick={async () => {
                                        if(window.confirm(`Verify completion and release ₹${b.price} directly to the Worker account now?`)) {
                                           try {
                                             const respAction = await fetch(`/api/bookings/${b._id}/release`, {
                                               method: "POST",
                                               headers: {
                                                 "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`,
                                                 "Content-Type": "application/json"
                                               }
                                             });
                                             if (!respAction.ok) {
                                                const errorData = await respAction.json();
                                                throw new Error(errorData.error || "Server Rejected Release");
                                             }
                                             showAdminMessage(`💸 Funds released successfully! ₹${b.price} deposited into the Worker wallet.`);
                                             
                                             // Force IMMEDIATE Local Visual Update Flawlessly
                                             setLiveRealTimeBookings(prev => prev.map(item => item._id === b._id ? { ...item, status: "Paid Out" } : item));
                                             
                                             // Verify with central registry refresh
                                             const resp = await fetch("/api/bookings", { headers: getAuthHeaders() });
                                             if (resp.ok) setLiveRealTimeBookings(await resp.json());
                                           } catch(err) { showAdminMessage(`🛑 Release Failed: ${err.message}`, "error"); }
                                        }
                                      }}
                                      style={{ backgroundColor: "#4338ca", color: "white", border: "none", padding: "8px 14px", borderRadius: "6px", fontWeight: 700, fontSize: "var(--fs-xs, 12px)", cursor: "pointer", flex: 1 }}
                                    >
                                      💸 Release Money
                                    </button>
                                    <button 
                                      onClick={async () => {
                                        if(window.confirm(`Decline Escrow? This will cancel the worker's payout and fully refund ₹${b.price} to the customer's wallet. Proceed?`)) {
                                           try {
                                             const respAction = await fetch(`/api/bookings/${b._id}/decline-escrow`, {
                                               method: "POST",
                                               headers: {
                                                 "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`,
                                                 "Content-Type": "application/json"
                                               }
                                             });
                                             if (!respAction.ok) {
                                                const errorData = await respAction.json();
                                                throw new Error(errorData.error || "Server Rejected Escrow Decline");
                                             }
                                             showAdminMessage(`🛑 ESCROW DECLINED! ₹${b.price} has been fully refunded to the Customer's wallet.`);
                                             
                                             setLiveRealTimeBookings(prev => prev.map(item => item._id === b._id ? { ...item, status: "Escrow Declined" } : item));
                                             
                                             const resp = await fetch("/api/bookings", { headers: getAuthHeaders() });
                                             if (resp.ok) setLiveRealTimeBookings(await resp.json());
                                           } catch(err) { showAdminMessage(`🛑 Decline Failed: ${err.message}`, "error"); }
                                        }
                                      }}
                                      style={{ backgroundColor: "var(--danger)", color: "white", border: "none", padding: "8px 14px", borderRadius: "6px", fontWeight: 700, fontSize: "var(--fs-xs, 12px)", cursor: "pointer", flex: 1 }}
                                    >
                                      ❌ Decline & Refund
                                    </button>
                                  </div>
                                ) : (
                                  <span style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-secondary)", fontStyle: "italic" }}>Completed Successfully</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>
          )}

          {activeTab === "cancellation-refunds" && (
            <div className="fade-in" style={{ animation: "fadeIn 0.3s ease" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
                <div>
                  <h2 style={{ margin: "0 0 6px", fontWeight: 800, color: "var(--text-main)" }}>⚖️ Cancellation Refund Approvals</h2>
                  <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>Review, Approve, or Decline customer-requested booking cancellations and refunds.</p>
                </div>
                <div style={{ backgroundColor: "var(--warning-light)", padding: "10px 20px", borderRadius: "8px", color: "var(--warning)", fontWeight: 700 }}>
                  ⚖️ Pending Review: {liveRealTimeBookings.filter(b => b.status === "Cancellation Pending").length} Requests
                </div>
              </div>

              <div style={{ backgroundColor: "var(--bg-card)", borderRadius: "12px", boxShadow: "0 4px 20px rgba(0,0,0,0.05)", padding: "24px" }}>
                {liveRealTimeBookings.filter(b => b.status === "Cancellation Pending").length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--text-secondary)", padding: "48px 0" }}>
                    <div style={{ fontSize: "48px", marginBottom: "12px" }}>⚖️</div>
                    <h3>No pending cancellation refunds.</h3>
                    <p>All client cancellation requests have been processed successfully.</p>
                  </div>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-muted)", fontSize: "13px" }}>
                        <th style={{ padding: "12px 8px" }}>Booking ID</th>
                        <th style={{ padding: "12px 8px" }}>Customer</th>
                        <th style={{ padding: "12px 8px" }}>Service</th>
                        <th style={{ padding: "12px 8px" }}>Price</th>
                        <th style={{ padding: "12px 8px" }}>Cancellation Reason</th>
                        <th style={{ padding: "12px 8px", textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {liveRealTimeBookings.filter(b => b.status === "Cancellation Pending").map(b => (
                        <tr key={b._id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                          <td style={{ padding: "14px 8px", fontFamily: "monospace", fontSize: "var(--fs-xs, 12px)" }}>#{b._id.substr(-6).toUpperCase()}</td>
                           <td style={{ padding: "14px 8px" }}>
                             <div style={{ fontWeight: 700, color: "var(--text-main)" }}>{b.customer_name}</div>
                             <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>Address: {b.address || "N/A"}</div>
                           </td>
                          <td style={{ padding: "14px 8px", fontWeight: 600, color: "var(--text-secondary)" }}>{b.service}</td>
                          <td style={{ padding: "14px 8px", fontWeight: 800, color: "#059669" }}>₹{b.price}</td>
                          <td style={{ padding: "14px 8px", fontStyle: "italic", fontSize: "13px", color: "var(--text-secondary)" }}>{b.cancelReason || "Client Request"}</td>
                          <td style={{ padding: "14px 8px", textAlign: "right" }}>
                            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                              <button 
                                onClick={async () => {
                                  if(window.confirm(`APPROVE cancellation refund? This will officially CANCEL this booking and credit ₹${b.price} back to the customer's wallet. Proceed?`)) {
                                     try {
                                       const respAction = await fetch(`/api/bookings/${b._id}/approve-refund`, {
                                         method: "POST",
                                         headers: {
                                           "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`,
                                           "Content-Type": "application/json"
                                         }
                                       });
                                       if (!respAction.ok) {
                                          const errorData = await respAction.json();
                                          throw new Error(errorData.error || "Server Rejected Approval");
                                       }
                                       showAdminMessage(`🟢 REFUND APPROVED! ₹${b.price} has been successfully credited back to ${b.customer_name}'s secure wallet.`);
                                       
                                       setLiveRealTimeBookings(prev => prev.map(item => item._id === b._id ? { ...item, status: "Cancelled" } : item));
                                       
                                       const resp = await fetch("/api/bookings", { headers: getAuthHeaders() });
                                       if (resp.ok) setLiveRealTimeBookings(await resp.json());
                                     } catch(err) { showAdminMessage(`🛑 Approval Failed: ${err.message}`, "error"); }
                                  }
                                }}
                                style={{ backgroundColor: "var(--success)", color: "white", border: "none", padding: "8px 14px", borderRadius: "6px", fontWeight: 700, fontSize: "var(--fs-xs, 12px)", cursor: "pointer" }}
                              >
                                🟢 Approve
                              </button>
                              <button 
                                onClick={async () => {
                                  if(window.confirm(`DECLINE cancellation refund? This will deny the refund and mark this booking as 'Refund Declined'. Proceed?`)) {
                                     try {
                                       const respAction = await fetch(`/api/bookings/${b._id}/decline-refund`, {
                                         method: "POST",
                                         headers: {
                                           "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`,
                                           "Content-Type": "application/json"
                                         }
                                       });
                                       if (!respAction.ok) {
                                          const errorData = await respAction.json();
                                          throw new Error(errorData.error || "Server Rejected Decline");
                                       }
                                       showAdminMessage(`🔴 REFUND DECLINED! Refund request has been officially declined.`);
                                       
                                       setLiveRealTimeBookings(prev => prev.map(item => item._id === b._id ? { ...item, status: "Refund Declined" } : item));
                                       
                                       const resp = await fetch("/api/bookings", { headers: getAuthHeaders() });
                                       if (resp.ok) setLiveRealTimeBookings(await resp.json());
                                     } catch(err) { showAdminMessage(`🛑 Decline Failed: ${err.message}`, "error"); }
                                  }
                                }}
                                style={{ backgroundColor: "var(--danger)", color: "white", border: "none", padding: "8px 14px", borderRadius: "6px", fontWeight: 700, fontSize: "var(--fs-xs, 12px)", cursor: "pointer" }}
                              >
                                🔴 Decline
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === "sos-alerts" && (
            <div className="fade-in">
              <h2 style={{ margin: "0 0 24px 0", fontSize: "28px", fontWeight: 800, color: "var(--danger)", display: "flex", alignItems: "center", gap: 12 }}>
                🆘 Worker SOS Emergency Monitor
              </h2>
              
              <div style={{ backgroundColor: "var(--bg-card)", padding: "36px", borderRadius: "16px", boxShadow: "0 10px 25px rgba(0,0,0,0.05)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, borderBottom: "2px solid var(--border-color)", paddingBottom: 16 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>Distress Broadcast Stream</h3>
                    <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>Live incoming telemetry feeds from endangered service providers</p>
                  </div>
                  <button 
                    onClick={async () => {
                      if(window.confirm("Mark all system emergency notifications read? This will archive existing feeds.")) {
                         try {
                           const token = sessionStorage.getItem("authToken");
                           await fetch("/api/notifications/mark-read", {
                             method: "PATCH",
                             headers: { 
                               "Content-Type": "application/json",
                               ...(token ? { "Authorization": `Bearer ${token}` } : {})
                             },
                             body: JSON.stringify({ role: "admin" })
                           });
                           syncAdminStore();
                         } catch(e){}
                      }
                    }}
                    style={{ backgroundColor: "var(--bg-card-hover)", border: "1px solid var(--border-color)", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontSize: 12, fontWeight: 700, color: "var(--text-secondary)" }}
                  >
                    Archive & Clear Stream
                  </button>
                </div>

                {adminNotifications.filter(n => !n.is_read).length === 0 ? (
                  <div style={{ textAlign: "center", padding: "80px 0", color: "var(--text-muted)" }}>
                    <div style={{ fontSize: "72px", marginBottom: "20px" }}>🛡️</div>
                    <h3 style={{ fontSize: 20, fontWeight: 800, color: "var(--text-main)", margin: "0 0 8px" }}>Security Status: Nominal</h3>
                    <p style={{ margin: 0, fontSize: 14 }}>No active worker emergency distress telemetry feeds currently detected.</p>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
                    {adminNotifications.filter(n => !n.is_read).map((alertItem) => (
                      <div 
                        key={alertItem._id} 
                        style={{ 
                          border: alertItem.is_read ? "1px solid var(--border-color)" : "3px solid var(--danger)", 
                          borderRadius: "16px", 
                          padding: "28px", 
                          backgroundColor: alertItem.is_read ? "#fafafa" : "#fff5f5",
                          boxShadow: alertItem.is_read ? "none" : "0 8px 20px rgba(239, 68, 68, 0.15)",
                          position: "relative",
                          transition: "all 0.3s"
                        }}
                      >
                        {!alertItem.is_read && (
                          <span style={{ position: "absolute", top: "16px", right: "16px", backgroundColor: "var(--danger)", color: "white", padding: "6px 14px", borderRadius: "20px", fontSize: "var(--fs-xs, 12px)", fontWeight: 800, textTransform: "uppercase", boxShadow: "0 4px 10px rgba(239,68,68,0.3)" }}>
                            🔴 Live Emergency
                          </span>
                        )}
                        <div style={{ display: "flex", gap: "24px", alignItems: "flex-start" }}>
                          <div style={{ fontSize: "48px" }}>🚨</div>
                          <div style={{ flex: 1 }}>
                            <h4 style={{ margin: "0 0 12px", fontSize: "20px", fontWeight: 800, color: "var(--danger)" }}>{alertItem.title}</h4>
                            
                            {(() => {
                              const parseSosMessage = (msgText) => {
                                if (!msgText) return null;
                                const lines = msgText.split("\n");
                                const getValue = (key) => {
                                  const line = lines.find(l => l.trim().startsWith(key));
                                  if (line) {
                                    return line.substring(line.indexOf(key) + key.length).trim();
                                  }
                                  return null;
                                };

                                const distressInitiator = getValue("Distress Initiator:");
                                const realTimeLocation = getValue("Real-time Location:") || getValue("Real-time Location: ");
                                const bookingAddress = getValue("Booking Address:") || getValue("Booking Address: ");
                                const assignedWorker = getValue("Assigned Worker:") || getValue("Assigned Worker: ");
                                const workerContact = getValue("Worker Contact:") || getValue("Worker Contact: ");
                                const customer = getValue("Customer:") || getValue("Customer: ");
                                const customerContact = getValue("Customer Contact:") || getValue("Customer Contact: ");
                                const linkedBooking = getValue("Linked Booking:") || getValue("Linked Booking: ");
                                const reportedAt = getValue("Reported At:") || getValue("Reported At: ");

                                if (!distressInitiator) {
                                  // Fallback checks for legacy worker format or custom alerts
                                  const nameMatch = msgText.match(/Worker Name:\s*(.*)/i);
                                  const profMatch = msgText.match(/Profession:\s*(.*)/i);
                                  const phoneMatch = msgText.match(/Phone:\s*(.*)/i);
                                  const emailMatch = msgText.match(/Email:\s*(.*)/i);
                                  const locMatch = msgText.match(/Real-time Location:\s*(.*)/i);
                                  
                                  if (nameMatch) {
                                    return {
                                      distressInitiator: `${nameMatch[1].trim()} (WORKER)`,
                                      realTimeLocation: locMatch ? locMatch[1].trim() : "N/A",
                                      bookingAddress: "N/A",
                                      assignedWorker: `${nameMatch[1].trim()} (${profMatch ? profMatch[1].trim() : "N/A"})`,
                                      workerContact: `Phone: ${phoneMatch ? phoneMatch[1].trim() : "N/A"} | Email: ${emailMatch ? emailMatch[1].trim() : "N/A"}`,
                                      customer: "N/A",
                                      customerContact: "N/A",
                                      linkedBooking: "N/A",
                                      reportedAt: new Date().toLocaleString()
                                    };
                                  }
                                  return null;
                                }

                                return {
                                  distressInitiator,
                                  realTimeLocation,
                                  bookingAddress,
                                  assignedWorker,
                                  workerContact,
                                  customer,
                                  customerContact,
                                  linkedBooking,
                                  reportedAt
                                };
                              };

                              const parsed = parseSosMessage(alertItem.message);

                              if (parsed) {
                                return (
                                  <div style={{
                                    display: "grid",
                                    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                                    gap: "16px",
                                    marginBottom: "20px",
                                    fontFamily: "'Outfit', 'Inter', sans-serif"
                                  }}>
                                    {/* Initiator Card */}
                                    <div style={{ backgroundColor: "var(--bg-card)", padding: "16px", borderRadius: "12px", border: "1.5px solid #fca5a5", boxShadow: "0 2px 4px rgba(239,68,68,0.05)" }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                                        <span style={{ fontSize: "20px" }}>👤</span>
                                        <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--danger)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Distress Initiator</span>
                                      </div>
                                      <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text-main)" }}>{parsed.distressInitiator}</div>
                                      <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "6px" }}>Time: {parsed.reportedAt}</div>
                                    </div>

                                    {/* Location/Address Card */}
                                    <div style={{ backgroundColor: "var(--bg-card)", padding: "16px", borderRadius: "12px", border: "1.5px solid #fca5a5", boxShadow: "0 2px 4px rgba(239,68,68,0.05)" }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                                        <span style={{ fontSize: "20px" }}>📍</span>
                                        <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--danger)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Incident Location / Address</span>
                                      </div>
                                      <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)" }}>
                                        Address: <strong style={{ color: "var(--danger)" }}>{parsed.bookingAddress}</strong>
                                      </div>
                                      <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "6px" }}>GPS Coordinates: {parsed.realTimeLocation}</div>
                                    </div>

                                    {/* Worker Card */}
                                    <div style={{ backgroundColor: "var(--bg-card)", padding: "16px", borderRadius: "12px", border: "1px solid var(--border-color)" }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                                        <span style={{ fontSize: "20px" }}>👷</span>
                                        <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Assigned Professional</span>
                                      </div>
                                      <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-main)" }}>{parsed.assignedWorker}</div>
                                      <div style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-secondary)", marginTop: "6px", wordBreak: "break-word" }}>{parsed.workerContact}</div>
                                    </div>

                                    {/* Customer Card */}
                                    <div style={{ backgroundColor: "var(--bg-card)", padding: "16px", borderRadius: "12px", border: "1px solid var(--border-color)" }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                                        <span style={{ fontSize: "20px" }}>🧑</span>
                                        <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Customer Details</span>
                                      </div>
                                      <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-main)" }}>{parsed.customer}</div>
                                      <div style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-secondary)", marginTop: "6px", wordBreak: "break-word" }}>{parsed.customerContact}</div>
                                    </div>

                                    {/* Linked Booking Card */}
                                    <div style={{ backgroundColor: "var(--bg-card)", padding: "16px", borderRadius: "12px", border: "1px solid var(--border-color)" }}>
                                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                                        <span style={{ fontSize: "20px" }}>📅</span>
                                        <span style={{ fontSize: "11px", fontWeight: 800, color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.5px" }}>Linked Booking</span>
                                      </div>
                                      <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)" }}>{parsed.linkedBooking}</div>
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div style={{ margin: "0 0 20px", color: "var(--text-main)", whiteSpace: "pre-wrap", fontSize: "14px", fontWeight: 600, fontFamily: "'JetBrains Mono', Courier, monospace", backgroundColor: "var(--bg-card)", padding: "20px", borderRadius: "12px", border: "1.5px solid #e2e8f0", lineHeight: 1.6 }}>
                                  {alertItem.message}
                                </div>
                              );
                            })()}

                            {(() => {
                              // Custom DivIcon for the pulsating SOS marker
                              const sosMarkerIcon = new L.DivIcon({
                                html: `<div style="font-size: 32px; filter: drop-shadow(0px 4px 8px rgba(239,68,68,0.55)); animation: pulse-sos-shield 1s infinite alternate;">🚨</div>`,
                                className: "custom-sos-pin",
                                iconSize: [36, 36],
                                iconAnchor: [18, 32]
                              });

                              // Try to find lat & lng coordinates
                              let coords = null;
                              if (alertItem.lat && alertItem.lng) {
                                coords = { lat: alertItem.lat, lng: alertItem.lng };
                              } else {
                                const latLngRegex = /Latitude:\s*([\d.-]+),\s*Longitude:\s*([\d.-]+)/i;
                                const match1 = alertItem.message.match(latLngRegex);
                                if (match1) {
                                  coords = { lat: parseFloat(match1[1]), lng: parseFloat(match1[2]) };
                                } else {
                                  const coordsRegex = /Coordinates:\s*([\d.-]+),\s*([\d.-]+)/i;
                                  const match2 = alertItem.message.match(coordsRegex);
                                  if (match2) {
                                    coords = { lat: parseFloat(match2[1]), lng: parseFloat(match2[2]) };
                                  }
                                }
                              }

                              if (!coords || isNaN(coords.lat) || isNaN(coords.lng)) return null;

                              const isMapVisible = expandedMaps[alertItem._id] !== false; // Visible by default

                              return (
                                <div style={{ marginBottom: "20px" }}>
                                  <button
                                    onClick={() => setExpandedMaps(prev => ({ ...prev, [alertItem._id]: !isMapVisible }))}
                                    style={{
                                      backgroundColor: isMapVisible ? "var(--bg-card-hover)" : "#fee2e2",
                                      color: isMapVisible ? "#475569" : "#dc2626",
                                      border: "1.5px solid " + (isMapVisible ? "#cbd5e1" : "#fca5a5"),
                                      padding: "8px 16px",
                                      borderRadius: "8px",
                                      fontWeight: 700,
                                      fontSize: "var(--fs-xs, 12px)",
                                      cursor: "pointer",
                                      marginBottom: "12px",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "8px",
                                      transition: "all 0.2s"
                                    }}
                                  >
                                    {isMapVisible ? "🗺️ Hide Map" : "🗺️ Show Map"}
                                  </button>

                                  {isMapVisible && (
                                    <div style={{ borderRadius: "12px", overflow: "hidden", border: "2px solid var(--danger)", boxShadow: "0 4px 12px rgba(239, 68, 68, 0.12)" }}>
                                      <div style={{ height: "200px", width: "100%" }}>
                                        {(() => {
                                          const SOSMapResize = () => {
                                            const map = useMap();
                                            useEffect(() => {
                                              if (map) {
                                                setTimeout(() => {
                                                  map.invalidateSize();
                                                }, 100);
                                              }
                                            }, [map]);
                                            return null;
                                          };

                                          return (
                                            <MapContainer
                                              center={[coords.lat, coords.lng]}
                                              zoom={14}
                                              style={{ height: "100%", width: "100%" }}
                                              scrollWheelZoom={false}
                                            >
                                              <SOSMapResize />
                                              <TileLayer
                                                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                                                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                              />
                                              <Marker position={[coords.lat, coords.lng]} icon={sosMarkerIcon}>
                                                <Popup>
                                                  <strong>🚨 SOS Incident</strong><br />
                                                  Lat: {coords.lat.toFixed(5)}, Lng: {coords.lng.toFixed(5)}
                                                </Popup>
                                              </Marker>
                                            </MapContainer>
                                          );
                                        })()}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <div style={{ fontSize: "13px", color: "var(--text-muted)", fontWeight: 600 }}>
                                Broadcast Captured: <strong style={{ color: "var(--text-main)" }}>{new Date(alertItem.createdAt).toLocaleString()}</strong>
                              </div>
                              {!alertItem.is_read && (
                                <button 
                                  onClick={async () => {
                                    if(window.confirm("Log this emergency event as verified, investigated, and fully resolved?")) {
                                       try {
                                         const token = sessionStorage.getItem("authToken");
                                         await fetch(`/api/notifications/${alertItem._id}`, {
                                           method: "PATCH",
                                           headers: { 
                                             "Content-Type": "application/json",
                                             ...(token ? { "Authorization": `Bearer ${token}` } : {})
                                           },
                                           body: JSON.stringify({ is_read: true })
                                         });
                                         setAdminNotifications(prev => prev.map(n => n._id === alertItem._id ? { ...n, is_read: true } : n));
                                         showAdminMessage("Incident marked as resolved in Cloud Registry.");
                                       } catch(e) { showAdminMessage("Failed to update database status.", "error"); }
                                    }
                                  }}
                                  style={{ backgroundColor: "var(--primary)", color: "#ffffff", border: "none", padding: "12px 24px", borderRadius: "10px", fontWeight: 800, fontSize: 13, cursor: "pointer", boxShadow: "0 4px 12px rgba(49,82,91,0.3)" }}
                                >
                                  Mark Investigated & Resolve ✅
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: OVERDUE JOBS MONITOR */}
          {activeTab === "overdue-jobs" && (
            <div className="fade-in" style={{ animation: "fadeIn 0.3s ease" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
                <div>
                  <h2 style={{ margin: "0 0 6px", fontWeight: 800, color: "var(--text-main)" }}>⏰ Overdue Jobs Monitor</h2>
                  <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "14px" }}>Bookings where work has started but not completed within 24 hours. Admin can force-cancel and refund the customer.</p>
                </div>
                <div style={{ backgroundColor: overdueBookings.length > 0 ? "#fef2f2" : "#f0fdf4", padding: "10px 20px", borderRadius: "8px", color: overdueBookings.length > 0 ? "#dc2626" : "#16a34a", fontWeight: 700, fontSize: "13px" }}>
                  {overdueBookings.length > 0 ? `⚠️ ${overdueBookings.length} Overdue Job${overdueBookings.length > 1 ? "s" : ""}` : "✅ No Overdue Jobs"}
                </div>
              </div>

              {/* Overdue Stats Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "16px", marginBottom: "24px" }}>
                <div style={{ backgroundColor: "var(--bg-card)", padding: "20px", borderRadius: "12px", borderLeft: "4px solid #f59e0b", boxShadow: "0 2px 8px rgba(0,0,0,0.04)" }}>
                  <div style={{ fontSize: "11px", color: "var(--warning)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Currently Started</div>
                  <div style={{ fontSize: "28px", fontWeight: 800, color: "var(--text-main)", marginTop: "4px" }}>{liveRealTimeBookings.filter(b => b.status === "Started").length}</div>
                </div>
                <div style={{ backgroundColor: "var(--bg-card)", padding: "20px", borderRadius: "12px", borderLeft: "4px solid var(--danger)", boxShadow: "0 2px 8px rgba(0,0,0,0.04)" }}>
                  <div style={{ fontSize: "11px", color: "var(--danger)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Overdue (&gt;24h)</div>
                  <div style={{ fontSize: "28px", fontWeight: 800, color: "var(--danger)", marginTop: "4px" }}>{overdueBookings.length}</div>
                </div>
                <div style={{ backgroundColor: "var(--bg-card)", padding: "20px", borderRadius: "12px", borderLeft: "4px solid var(--secondary)", boxShadow: "0 2px 8px rgba(0,0,0,0.04)" }}>
                  <div style={{ fontSize: "11px", color: "var(--secondary)", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.5px" }}>Locked Revenue at Risk</div>
                  <div style={{ fontSize: "28px", fontWeight: 800, color: "var(--text-main)", marginTop: "4px" }}>₹{overdueBookings.reduce((sum, b) => sum + (b.price || 0), 0)}</div>
                </div>
              </div>

              <div style={{ backgroundColor: "var(--bg-card)", borderRadius: "12px", boxShadow: "0 4px 20px rgba(0,0,0,0.05)", padding: "24px" }}>
                {overdueBookings.length === 0 ? (
                  <div style={{ textAlign: "center", color: "var(--text-secondary)", padding: "60px 0" }}>
                    <div style={{ fontSize: "56px", marginBottom: "16px" }}>✅</div>
                    <h3 style={{ fontSize: "20px", fontWeight: 800, color: "var(--text-main)", margin: "0 0 8px" }}>All Clear — No Overdue Jobs</h3>
                    <p style={{ margin: 0, fontSize: "14px" }}>All started bookings have been completed on time. No worker intervention required.</p>
                  </div>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid var(--border-color)", color: "var(--text-muted)", fontSize: "13px" }}>
                        <th style={{ padding: "12px 8px" }}>Booking ID</th>
                        <th style={{ padding: "12px 8px" }}>Customer</th>
                        <th style={{ padding: "12px 8px" }}>Service</th>
                        <th style={{ padding: "12px 8px" }}>Amount</th>
                        <th style={{ padding: "12px 8px" }}>Started At</th>
                        <th style={{ padding: "12px 8px" }}>Overdue Duration</th>
                        <th style={{ padding: "12px 8px", textAlign: "right" }}>Admin Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overdueBookings.map(b => {
                        const startedAt = new Date(b.updatedAt || b.createdAt);
                        const hoursOverdue = Math.round((Date.now() - startedAt.getTime()) / (1000 * 60 * 60));
                        const daysOverdue = Math.floor(hoursOverdue / 24);
                        const remainingHours = hoursOverdue % 24;
                        const overdueLabel = daysOverdue > 0 ? `${daysOverdue}d ${remainingHours}h` : `${hoursOverdue}h`;
                        const severityColor = hoursOverdue > 72 ? "#dc2626" : hoursOverdue > 48 ? "#ea580c" : "#f59e0b";
                        
                        // Find assigned worker name
                        const assignedWorker = workers.find(w => String(w._id) === String(b.worker_id));
                        
                        return (
                          <tr key={b._id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                            <td style={{ padding: "14px 8px", fontFamily: "monospace", fontSize: "var(--fs-xs, 12px)", fontWeight: 700 }}>#{b._id.substr(-6).toUpperCase()}</td>
                            <td style={{ padding: "14px 8px" }}>
                              <div style={{ fontWeight: 700, color: "var(--text-main)", fontSize: "13px" }}>{b.customer_name}</div>
                              <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{b.date} at {b.time}<br />Address: {b.address || "N/A"}</div>
                            </td>
                            <td style={{ padding: "14px 8px", fontWeight: 600, color: "var(--text-main)" }}>{b.service}</td>
                            <td style={{ padding: "14px 8px", fontWeight: 700, color: "var(--success)" }}>₹{b.price}</td>
                            <td style={{ padding: "14px 8px", fontSize: "var(--fs-xs, 12px)", color: "var(--text-muted)" }}>{startedAt.toLocaleString()}</td>
                            <td style={{ padding: "14px 8px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <span style={{ padding: "4px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: 800, backgroundColor: `${severityColor}15`, color: severityColor, border: `1px solid ${severityColor}30` }}>
                                  🔴 {overdueLabel} overdue
                                </span>
                              </div>
                              {assignedWorker && (
                                <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "4px", fontWeight: 600 }}>
                                  👷 Worker: {assignedWorker.name}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: "14px 8px", textAlign: "right" }}>
                              <button 
                                onClick={async () => {
                                  const workerName = assignedWorker ? assignedWorker.name : "Unknown";
                                  if(window.confirm(`⚠️ ADMIN FORCE-CANCEL\n\nBooking: #${b._id.substr(-6).toUpperCase()}\nService: ${b.service}\nWorker: ${workerName}\nOverdue: ${overdueLabel}\nAmount: ₹${b.price}\n\nThis will:\n• Cancel the booking\n• Refund ₹${b.price} to customer wallet\n• Notify the worker about forced cancellation\n\nProceed?`)) {
                                    try {
                                      const resp = await fetch(`/api/bookings/${b._id}/admin-force-cancel`, {
                                        method: "POST",
                                        headers: {
                                          "Authorization": `Bearer ${sessionStorage.getItem("authToken")}`,
                                          "Content-Type": "application/json"
                                        }
                                      });
                                      const data = await resp.json();
                                      if (!resp.ok) throw new Error(data.error || "Force-cancel failed");
                                      
                                      showAdminMessage(`✅ FORCE-CANCEL SUCCESSFUL!\n\n${data.message}`);
                                      
                                      // Remove from local overdue list immediately
                                      setOverdueBookings(prev => prev.filter(item => item._id !== b._id));
                                      
                                      // Refresh all data
                                      syncAdminStore();
                                    } catch(err) {
                                      showAdminMessage(`🛑 Force-Cancel Failed: ${err.message}`, "error");
                                    }
                                  }
                                }}
                                style={{ 
                                  backgroundColor: "var(--danger)", 
                                  color: "white", 
                                  border: "none", 
                                  padding: "8px 16px", 
                                  borderRadius: "8px", 
                                  fontWeight: 800, 
                                  fontSize: "var(--fs-xs, 12px)", 
                                  cursor: "pointer",
                                  boxShadow: "0 2px 8px rgba(220, 38, 38, 0.3)",
                                  transition: "all 0.2s ease"
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.05)"; e.currentTarget.style.boxShadow = "0 4px 12px rgba(220, 38, 38, 0.4)"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; e.currentTarget.style.boxShadow = "0 2px 8px rgba(220, 38, 38, 0.3)"; }}
                              >
                                🚫 Force Cancel & Refund
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {activeTab === "security-audit" && (
            <div className="fade-in">
              <h2 style={{ margin: "0 0 24px 0", fontSize: "28px", fontWeight: 800, color: "var(--text-main)" }}>
                Global Security & Audit Timeline
              </h2>
              <SecurityLogs userId="admin" />
            </div>
          )}

        </div>
      </div>

      {/* ⚖️ COMPLAINT REFUND DECISION MODAL */}
      {refundModal && (
        <div style={{
          position: "fixed",
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: "rgba(15, 23, 42, 0.75)",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          zIndex: 99999,
          fontFamily: "'Outfit', 'Inter', sans-serif",
          backdropFilter: "blur(8px)",
          animation: "fadeIn 0.2s ease-out forwards"
        }}>
          <div style={{
            maxWidth: "500px",
            width: "92%",
            backgroundColor: "var(--bg-card)",
            borderRadius: "20px",
            padding: "32px",
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.3)",
            border: "1px solid rgba(0,0,0,0.05)"
          }}>
            {/* Modal Header */}
            <h3 style={{ margin: "0 0 6px 0", fontSize: "22px", fontWeight: 800, color: refundModal.verdict === "Valid" ? "#b91c1c" : "#475569", display: "flex", alignItems: "center", gap: 8 }}>
              <span>{refundModal.verdict === "Valid" ? "⚖️" : "🔍"}</span>
              {refundModal.verdict === "Valid" ? "Mark Complaint Valid & Issue Refund" : "Dismiss Complaint"}
            </h3>
            <p style={{ margin: "0 0 20px 0", fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
              {refundModal.verdict === "Valid" 
                ? "This complaint will be marked as valid. You can issue a refund to the customer's wallet. Review the order details below."
                : "This complaint will be dismissed. You may still issue a partial refund if needed."}
            </p>

            {/* Order & Worker Details Card */}
            <div style={{ backgroundColor: "var(--bg-card-hover)", borderRadius: "12px", padding: "16px", marginBottom: "20px", border: "1px solid var(--border-color)" }}>
              <div style={{ fontSize: "var(--fs-xs, 12px)", color: "var(--text-secondary)", fontWeight: 600, marginBottom: "10px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Order & Worker Details</div>
              
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                {/* Worker */}
                <div style={{ backgroundColor: "var(--bg-card)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)" }}>
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600, marginBottom: "4px" }}>👷 WORKER</div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-main)" }}>
                    {refundModal.worker ? refundModal.worker.name : "Unknown"}
                  </div>
                  {refundModal.worker && (
                    <div style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
                      {refundModal.worker.speciality || refundModal.worker.specialty || "Worker"} • {refundModal.worker.city || ""}
                    </div>
                  )}
                </div>

                {/* Order Price */}
                <div style={{ backgroundColor: "var(--bg-card)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)" }}>
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600, marginBottom: "4px" }}>💰 ORDER PRICE</div>
                  <div style={{ fontSize: "22px", fontWeight: 800, color: "#1d4ed8" }}>
                    ₹{refundModal.booking ? refundModal.booking.price : "N/A"}
                  </div>
                </div>

                {/* Service */}
                <div style={{ backgroundColor: "var(--bg-card)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)" }}>
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600, marginBottom: "4px" }}>🛠️ SERVICE</div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-main)" }}>
                    {refundModal.booking ? refundModal.booking.service : "N/A"}
                  </div>
                </div>

                {/* Customer */}
                <div style={{ backgroundColor: "var(--bg-card)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--border-color)" }}>
                  <div style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 600, marginBottom: "4px" }}>👤 CUSTOMER</div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-main)" }}>
                    {refundModal.complaint.reported_by || "Customer"}
                  </div>
                </div>
              </div>

              {/* Complaint Type */}
              <div style={{ marginTop: "12px", padding: "8px 12px", backgroundColor: "var(--danger-light)", borderRadius: "8px", border: "1px solid #fecaca" }}>
                <span style={{ fontSize: "var(--fs-xs, 12px)", fontWeight: 700, color: "var(--danger)" }}>
                  ⚠️ {refundModal.complaint.issue_type}: </span>
                <span style={{ fontSize: "var(--fs-xs, 12px)", color: "#7f1d1d", fontStyle: "italic" }}>
                  "{refundModal.complaint.description || 'No description provided'}"
                </span>
              </div>
            </div>

            {/* Refund Amount Input */}
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "20px" }}>
              <label style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>Refund Amount to Customer Wallet</span>
                {refundModal.booking && (
                  <span style={{ fontSize: "11px", color: "var(--text-secondary)", fontWeight: 500 }}>
                    Max: ₹{refundModal.booking.price}
                  </span>
                )}
              </label>
              <div style={{ position: "relative" }}>
                <span style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", fontSize: "16px", fontWeight: 700, color: "var(--text-secondary)" }}>₹</span>
                <input 
                  type="number"
                  min="0"
                  max={refundModal.booking ? refundModal.booking.price : 99999}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="0"
                  style={{ 
                    width: "100%", 
                    padding: "12px 12px 12px 30px", 
                    borderRadius: "10px", 
                    border: "2px solid #cbd5e1", 
                    fontSize: "18px", 
                    fontWeight: 700, 
                    fontFamily: "inherit", 
                    boxSizing: "border-box",
                    outline: "none"
                  }}
                  onFocus={(e) => e.target.style.borderColor = "#4f46e5"}
                  onBlur={(e) => e.target.style.borderColor = "#cbd5e1"}
                />
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <button 
                  onClick={() => setRefundAmount("0")}
                  style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card-hover)", color: "var(--text-secondary)", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
                >
                  No Refund
                </button>
                {refundModal.booking && (
                  <>
                    <button 
                      onClick={() => setRefundAmount(String(Math.round(refundModal.booking.price * 0.25)))}
                      style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card-hover)", color: "var(--text-secondary)", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
                    >
                      25% (₹{Math.round(refundModal.booking.price * 0.25)})
                    </button>
                    <button 
                      onClick={() => setRefundAmount(String(Math.round(refundModal.booking.price * 0.5)))}
                      style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-card-hover)", color: "var(--text-secondary)", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
                    >
                      50% (₹{Math.round(refundModal.booking.price * 0.5)})
                    </button>
                    <button 
                      onClick={() => setRefundAmount(String(refundModal.booking.price))}
                      style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #dbeafe", backgroundColor: "#eff6ff", color: "#1d4ed8", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
                    >
                      Full (₹{refundModal.booking.price})
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: "flex", gap: "12px" }}>
              <button
                onClick={handleComplaintVerdict}
                style={{
                  flex: 1,
                  backgroundColor: refundModal.verdict === "Valid" ? "#dc2626" : "#475569",
                  color: "white",
                  border: "none",
                  padding: "14px",
                  borderRadius: "10px",
                  fontWeight: "bold",
                  cursor: "pointer",
                  fontSize: "14px",
                  transition: "all 0.2s"
                }}
              >
                {refundModal.verdict === "Valid" ? "⚖️ Confirm Valid & Process" : "🔍 Confirm Dismiss"}
                {Number(refundAmount) > 0 ? ` (₹${refundAmount} Refund)` : ""}
              </button>
              <button
                onClick={() => { setRefundModal(null); setRefundAmount(""); }}
                style={{
                  flex: 0.6,
                  backgroundColor: "#e2e8f0",
                  color: "var(--text-secondary)",
                  border: "none",
                  padding: "14px",
                  borderRadius: "10px",
                  fontWeight: "bold",
                  cursor: "pointer",
                  fontSize: "14px"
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

export default AdminDashboard;
