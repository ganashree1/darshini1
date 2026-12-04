import express from "express";
import mongoose from "mongoose";

import authRoutes from "./routes/auth";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "3mb" }));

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

app.use("/api", authRoutes);

const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  console.error("❌ MONGODB_URI is missing. Did you create the .env file? (see README Step 5)");
  process.exit(1);
}

try {
  await mongoose.connect(mongoUri);
  console.log("✅ Connected to MongoDB Atlas");
  app.listen(PORT, () => {
    console.log(`🚀 VV Login API is running at http://localhost:${PORT}`);
  });
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error("❌ Could not connect to MongoDB:", message);
  process.exit(1);
}
