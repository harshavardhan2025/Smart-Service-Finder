import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { clearAuthState, getAuthToken, safeJsonParse } from "./utils/common";

import Home from "./pages/Home";
import GlobalCallManager from "./components/GlobalCallManager";
import CustomAlert from "./components/CustomAlert";
import Login from "./pages/Login";
import Signup from "./pages/Signup";

const SearchResults = lazy(() => import("./pages/SearchResults"));
const WorkerProfile = lazy(() => import("./pages/WorkerProfile"));
const BookingPage = lazy(() => import("./pages/BookingPage"));
const PaymentPage = lazy(() => import("./pages/PaymentPage"));
const UserDashboard = lazy(() => import("./pages/UserDashboard"));
const WorkerDashboard = lazy(() => import("./pages/WorkerDashboard"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const SupportPage = lazy(() => import("./pages/SupportPage"));
const MyBookings = lazy(() => import("./pages/MyBookings"));
const ReviewsRewards = lazy(() => import("./pages/ReviewsRewards"));
const Profile = lazy(() => import("./pages/Profile"));
const PlansOffers = lazy(() => import("./pages/PlansOffers"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const AiChatBot = lazy(() => import("./components/AiChatBot"));

function restoreSession() {
  if (sessionStorage.getItem("userId")) return;
  try {
    const raw = localStorage.getItem("authSession");
    if (!raw) return;
    const session = safeJsonParse(raw);
    if (!session || !session.expiry || Date.now() > session.expiry || !session.authToken || session.authToken === "undefined") {
      localStorage.removeItem("authSession");
      return;
    }
    sessionStorage.setItem("userRole", session.userRole || "user");
    sessionStorage.setItem("actualRole", session.actualRole || session.userRole || "user");
    sessionStorage.setItem("loginContext", session.loginContext || (session.userRole === "worker" ? "provider" : session.userRole === "admin" ? "admin" : "user"));
    sessionStorage.setItem("userName", session.userName || "");
    sessionStorage.setItem("userEmail", session.userEmail || "");
    sessionStorage.setItem("userId", session.userId || "");
    sessionStorage.setItem("authToken", session.authToken);
    sessionStorage.setItem("isWorker", String(Boolean(session.isWorker)));
    sessionStorage.setItem("workerProfileId", session.workerProfileId || "");

    const isWorkerMode = session.userRole === "worker" || Boolean(session.isWorker);
    if (isWorkerMode && (session.loggedInWorkerId || session.workerProfileId)) {
      const wId = session.workerProfileId || session.loggedInWorkerId;
      sessionStorage.setItem("loggedInWorkerId", String(wId));
      sessionStorage.setItem("workerSession_email", session.userEmail || "");
      sessionStorage.setItem("workerSession_profileId", String(wId));
      sessionStorage.setItem("workerSession_name", session.userName || "");
    } else {
      sessionStorage.removeItem("loggedInWorkerId");
      sessionStorage.removeItem("workerSession_email");
      sessionStorage.removeItem("workerSession_profileId");
      sessionStorage.removeItem("workerSession_name");
    }
    if (session.userCity) {
      sessionStorage.setItem("userCity", session.userCity);
      localStorage.setItem("userCity", session.userCity);
    }
  } catch (e) {
    console.error("Session restore failed:", e);
    localStorage.removeItem("authSession");
  }
}

restoreSession();

function PrivateRoute({ children, allowedRoles }) {
  const userId = sessionStorage.getItem("userId");
  const token = getAuthToken();
  if (!userId || !token) {
    return <Navigate to="/login" replace />;
  }
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const role = sessionStorage.getItem("userRole") || "user";
    const actualRole = sessionStorage.getItem("actualRole") || role;
    const isWorker = sessionStorage.getItem("isWorker") === "true";
    const permitted = allowedRoles.some(
      (r) => r === role || r === actualRole || (r === "worker" && isWorker)
    );
    if (!permitted) {
      return <Navigate to="/" replace />;
    }
  }
  return children;
}

const PageLoader = () => (
  <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh", color: "var(--primary)", fontWeight: 700, fontSize: "14px", gap: "10px" }}>
    <div style={{ width: "24px", height: "24px", border: "3px solid var(--primary)", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }}></div>
    <span>Loading Workzy...</span>
    <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
  </div>
);

function App() {
  // Verify restored/active auth token against server on mount so blocked/revoked sessions clear immediately
  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    let cancelled = false;
    fetch("/api/users/me", { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) {
          clearAuthState();
          if (window.location.pathname !== "/login" && window.location.pathname !== "/signup") {
            window.location.href = "/login";
          }
          return;
        }
        if (res.ok) {
          const user = await res.json();
          if (user && typeof user.walletBalance === "number" && Number.isFinite(user.walletBalance)) {
            localStorage.setItem("userWalletBalance", String(user.walletBalance));
          }
          if (user && Array.isArray(user.subscriptions)) {
            localStorage.setItem("userSubscriptions", JSON.stringify(user.subscriptions));
          }
        }
      })
      .catch(() => {
        // Offline / transient network error — keep current session
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/search" element={<SearchResults />} />
          <Route path="/worker" element={<WorkerProfile />} />
          <Route path="/booking" element={<PrivateRoute><BookingPage /></PrivateRoute>} />
          <Route path="/payment" element={<PrivateRoute><PaymentPage /></PrivateRoute>} />
          <Route path="/user-dashboard" element={<PrivateRoute><UserDashboard /></PrivateRoute>} />
          <Route path="/worker-dashboard" element={<PrivateRoute allowedRoles={["worker", "admin"]}><WorkerDashboard /></PrivateRoute>} />
          <Route path="/admin-dashboard" element={<PrivateRoute allowedRoles={["admin"]}><AdminDashboard /></PrivateRoute>} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/support" element={<SupportPage />} />
          <Route path="/my-bookings" element={<PrivateRoute><MyBookings /></PrivateRoute>} />
          <Route path="/reviews" element={<PrivateRoute><ReviewsRewards /></PrivateRoute>} />
          <Route path="/profile" element={<PrivateRoute><Profile /></PrivateRoute>} />
          <Route path="/plans-offers" element={<PlansOffers />} />
          <Route path="/plans" element={<PlansOffers />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
        </Routes>
        <AiChatBot />
      </Suspense>

      <GlobalCallManager />
      <CustomAlert />
    </BrowserRouter>
  );
}

export default App;
