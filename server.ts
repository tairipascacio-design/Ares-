import express from "express";
import path from "path";
import dotenv from "dotenv";
import {
  handleOrganizeDictation,
  handleRefineChapter,
  handleContinuationPrompts,
  handleBillingStatus,
  handleBillingWebhook,
} from "./server/apiRouter";

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(
  express.json({
    limit: "25mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf.toString("utf8");
    },
  })
);

// License-Protected AI endpoints
app.post("/api/organize-dictation", handleOrganizeDictation);
app.post("/api/refine-chapter", handleRefineChapter);
app.post("/api/continuation-prompts", handleContinuationPrompts);

// Lifetime License & Stripe Webhook endpoints
app.get("/api/billing/status", handleBillingStatus);
app.post("/api/billing/webhook", handleBillingWebhook);

// Serve static frontend in production
const distPath = path.resolve(process.cwd(), "dist");
app.use(express.static(distPath));

app.get("*", (_req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
