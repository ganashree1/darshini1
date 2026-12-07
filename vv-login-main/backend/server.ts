import express from "express";
import mongoose from "mongoose";

import adminRoutes from "./routes/admin";
import authRoutes from "./routes/auth";

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(express.json({ limit: "3mb" }));

app.get("/", (_req, res) => {
  res.json({
    message: "VV Login API is running.",
    frontend: "Start the frontend with `bun run dev:frontend` and open http:// darshini.duckdns.org:5173.",
  });
});

const frontendOrigin = process.env.FRONTEND_ORIGIN;
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && frontendOrigin && origin === frontendOrigin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  }
  if (req.method === "OPTIONS") {
    res.sendStatus(origin && frontendOrigin && origin === frontendOrigin ? 204 : 403);
    return;
  }
  next();
});

app.use("/api/admin", adminRoutes);
app.use("/api", authRoutes);

const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  console.error("❌ MONGODB_URI is missing. Did you create the .env file? (see README Step 5)");
  process.exit(1);
}

if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
  console.error("❌ JWT_SECRET must be set to a random secret of at least 32 bytes.");
  process.exit(1);
}

try {
  await mongoose.connect(mongoUri);
  console.log("✅ Connected to MongoDB Atlas");
  app.listen(PORT, () => {
    console.log(`🚀 VV Login API is running at http:// darshini.duckdns.org:${PORT}`);
  });
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error("❌ Could not connect to MongoDB:", message);
  process.exit(1);
}
