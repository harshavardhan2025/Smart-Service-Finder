import mongoose from "mongoose";

// Singleton promise — prevents multiple parallel connection attempts
// across hot-reloaded serverless invocations (Vercel keeps the module cached).
let _connectionPromise = null;
let _listenersAttached = false;

function attachConnectionListeners() {
  if (_listenersAttached) return;
  _listenersAttached = true;
  mongoose.connection.on("error", (err) => {
    console.error("MongoDB runtime error:", err.message);
  });
  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected");
  });
}

const connectDB = async () => {
  attachConnectionListeners();

  // Already connected — reuse existing connection
  if (mongoose.connection.readyState === 1) {
    return;
  }

  // Return the in-flight connection promise if one is already running
  if (_connectionPromise) {
    return _connectionPromise;
  }

  // If Mongoose is already connecting externally, wait briefly for open/error
  if (mongoose.connection.readyState === 2) {
    return new Promise((resolve, reject) => {
      const onOpen = () => { cleanup(); resolve(); };
      const onErr = (err) => { cleanup(); reject(err); };
      const cleanup = () => {
        mongoose.connection.off("open", onOpen);
        mongoose.connection.off("error", onErr);
      };
      mongoose.connection.once("open", onOpen);
      mongoose.connection.once("error", onErr);
    });
  }

  const uri = process.env.MONGO_URI;
  if (!uri && process.env.NODE_ENV === "production") {
    throw new Error("MONGO_URI environment variable is required in production.");
  }

  _connectionPromise = mongoose
    .connect(uri || "mongodb://localhost:27017/workzy", {
      maxPoolSize: 5,
      waitQueueTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      serverSelectionTimeoutMS: 8000,
    })
    .then((conn) => {
      console.log(`MongoDB Connected: ${conn.connection.host} (Pool: 5)`);
      _connectionPromise = null;
    })
    .catch((error) => {
      _connectionPromise = null;
      console.error(`MongoDB connection error: ${error.message}`);
      throw error;
    });

  return _connectionPromise;
};

export default connectDB;
