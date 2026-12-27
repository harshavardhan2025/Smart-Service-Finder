import { getAuthToken } from "./common";

// Display cache only — authoritative balance ALWAYS comes from server (`user.walletBalance`).
export const getWalletBalance = () => {
  try {
    const val = localStorage.getItem("userWalletBalance");
    if (val !== null && val.trim() !== "") {
      const parsed = Number.parseFloat(val);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
  } catch {}
  return 0;
};

export const setWalletBalance = (newBalance) => {
  const num = Number(newBalance);
  const rounded = Number.isFinite(num) ? Math.max(0, Math.round(num * 100) / 100) : 0;
  try {
    localStorage.setItem("userWalletBalance", String(rounded));
    window.dispatchEvent(new CustomEvent("walletUpdated", { detail: { balance: rounded } }));
  } catch {}
  return rounded;
};

export const syncWalletFromServer = async () => {
  try {
    const token = getAuthToken();
    if (!token) return getWalletBalance();

    const res = await fetch("/api/users/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const user = await res.json();
      if (user && typeof user.walletBalance === "number" && Number.isFinite(user.walletBalance)) {
        setWalletBalance(user.walletBalance);
        if (Array.isArray(user.subscriptions)) {
          localStorage.setItem("userSubscriptions", JSON.stringify(user.subscriptions));
        }
        return user.walletBalance;
      }
    }
  } catch (e) {
    console.error("Wallet sync error:", e);
  }
  return getWalletBalance();
};

// Local UI balance update helpers (authoritative debits/credits happen strictly inside server endpoints)
export const addToWallet = async (amount) => {
  const synced = await syncWalletFromServer();
  void amount;
  return synced;
};

export const deductFromWallet = async (amount) => {
  const current = getWalletBalance();
  if (current < amount) {
    return { success: false, balance: current, error: `Insufficient balance. Required ₹${amount}, Available ₹${current}` };
  }
  return { success: true, balance: current };
};
