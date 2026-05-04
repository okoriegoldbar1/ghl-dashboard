require("dotenv").config();
const express = require("express");
const cors = require("cors");
const low = require("lowdb");
const FileSync = require("lowdb/adapters/FileSync");

const app = express();
const PORT = process.env.PORT || 4000;

// DB setup
const adapter = new FileSync("db.json");
const db = low(adapter);

db.defaults({
  leads: [],
  lastUpdated: null,
}).write();

app.use(cors({ origin: process.env.FRONTEND_URL || "*" }));
app.use(express.json());

// ─── STAGES & SOURCES ────────────────────────────────────────────────────────
const TRACKED_STAGES = [
  "Application Screening",
  "Qualified for Group Interview",
  "Group Interview Booked",
  "Approved for Academy",
  "Website Live",
];

const SOURCE_MAP = {
  "facebook": "Meta Ads",
  "fb": "Meta Ads",
  "meta": "Meta Ads",
  "instagram": "Meta Ads",
  "indeed": "Indeed",
  "onlinejobs": "OnlineJobs.ph",
  "onlinejobs.ph": "OnlineJobs.ph",
  "ojph": "OnlineJobs.ph",
};

function normalizeSource(raw) {
  if (!raw) return "Unknown";
  const lower = raw.toLowerCase().trim();
  for (const [key, val] of Object.entries(SOURCE_MAP)) {
    if (lower.includes(key)) return val;
  }
  return raw;
}

// ─── WEBHOOK FROM GHL ────────────────────────────────────────────────────────
// GHL sends a POST to this endpoint when a contact's pipeline stage changes.
// Trigger: Workflow → Webhook action → POST https://yourdomain.com/webhook/ghl
app.post("/webhook/ghl", (req, res) => {
  try {
    const body = req.body;

    // GHL webhook payload structure (adjust field names to match your GHL setup)
    const contactId = body.contact_id || body.id || body.contactId;
    const contactName = body.full_name || body.name || body.contact?.name || "Unknown";
    const stage = body.pipeline_stage_name || body.stageName || body.stage?.name;
    const rawSource = body.lead_source || body.source || body.contact?.source || body.customField?.lead_source;
    const source = normalizeSource(rawSource);
    const email = body.email || body.contact?.email || "";
    const phone = body.phone || body.contact?.phone || "";
    const timestamp = new Date().toISOString();

    if (!contactId || !stage) {
      return res.status(400).json({ error: "Missing contactId or stage" });
    }

    const existing = db.get("leads").find({ contactId }).value();

    if (existing) {
      // Update stage history
      const stageHistory = existing.stageHistory || [];
      stageHistory.push({ stage, timestamp });
      db.get("leads")
        .find({ contactId })
        .assign({ currentStage: stage, source, stageHistory, updatedAt: timestamp })
        .write();
    } else {
      db.get("leads")
        .push({
          contactId,
          name: contactName,
          email,
          phone,
          source,
          currentStage: stage,
          stageHistory: [{ stage, timestamp }],
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .write();
    }

    db.set("lastUpdated", timestamp).write();
    res.json({ success: true, contactId, stage, source });
  } catch (err) {
    console.error("Webhook error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ─── STATS ENDPOINT ──────────────────────────────────────────────────────────
app.get("/api/stats", (req, res) => {
  const leads = db.get("leads").value();
  const lastUpdated = db.get("lastUpdated").value();
  const { source } = req.query;

  const filtered = source && source !== "all"
    ? leads.filter((l) => l.source === source)
    : leads;

  const sources = ["Meta Ads", "Indeed", "OnlineJobs.ph"];

  // Stage counts per source
  const stageCounts = {};
  TRACKED_STAGES.forEach((s) => {
    stageCounts[s] = { total: 0 };
    sources.forEach((src) => { stageCounts[s][src] = 0; });
  });

  filtered.forEach((lead) => {
    const stage = lead.currentStage;
    if (stageCounts[stage]) {
      stageCounts[stage].total++;
      if (stageCounts[stage][lead.source] !== undefined) {
        stageCounts[stage][lead.source]++;
      }
    }
  });

  // Source totals (always from all leads, not filtered)
  const sourceTotals = {};
  sources.forEach((src) => {
    sourceTotals[src] = leads.filter((l) => l.source === src).length;
  });

  // Recent leads
  const recent = [...filtered]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 20)
    .map(({ contactId, name, source, currentStage, updatedAt, createdAt }) => ({
      contactId, name, source, currentStage, updatedAt, createdAt,
    }));

  res.json({
    totalLeads: filtered.length,
    stageCounts,
    sourceTotals,
    recentLeads: recent,
    lastUpdated,
    stages: TRACKED_STAGES,
    sources,
  });
});

// ─── SEED DEMO DATA ──────────────────────────────────────────────────────────
app.post("/api/seed", (req, res) => {
  const demo = [
    { contactId: "d1", name: "Alex Rivera", source: "Meta Ads", currentStage: "Application Screening" },
    { contactId: "d2", name: "Jordan Lee", source: "Meta Ads", currentStage: "Qualified for Group Interview" },
    { contactId: "d3", name: "Sam Patel", source: "Meta Ads", currentStage: "Group Interview Booked" },
    { contactId: "d4", name: "Casey Nguyen", source: "Meta Ads", currentStage: "Approved for Academy" },
    { contactId: "d5", name: "Riley Kim", source: "Meta Ads", currentStage: "Website Live" },
    { contactId: "d6", name: "Morgan Chen", source: "Indeed", currentStage: "Application Screening" },
    { contactId: "d7", name: "Taylor Brooks", source: "Indeed", currentStage: "Qualified for Group Interview" },
    { contactId: "d8", name: "Drew Santos", source: "Indeed", currentStage: "Group Interview Booked" },
    { contactId: "d9", name: "Quinn Adams", source: "Indeed", currentStage: "Approved for Academy" },
    { contactId: "d10", name: "Avery Gomez", source: "OnlineJobs.ph", currentStage: "Application Screening" },
    { contactId: "d11", name: "Blake Torres", source: "OnlineJobs.ph", currentStage: "Qualified for Group Interview" },
    { contactId: "d12", name: "Charlie Reyes", source: "OnlineJobs.ph", currentStage: "Website Live" },
  ];
  const now = new Date().toISOString();
  demo.forEach((d) => {
    db.get("leads").push({ ...d, email: "", phone: "", stageHistory: [], createdAt: now, updatedAt: now }).write();
  });
  db.set("lastUpdated", now).write();
  res.json({ success: true, seeded: demo.length });
});

// ─── CLEAR DATA ──────────────────────────────────────────────────────────────
app.delete("/api/leads", (req, res) => {
  db.set("leads", []).set("lastUpdated", null).write();
  res.json({ success: true });
});

app.get("/health", (req, res) => res.json({ status: "ok", leads: db.get("leads").value().length }));

app.listen(PORT, () => console.log(`GHL Dashboard backend running on port ${PORT}`));

// ─── DAILY SUMMARY ENDPOINT ──────────────────────────────────────────────────
app.get("/api/summary", (req, res) => {
  const leads = db.get("leads").value();
  const today = new Date().toISOString().split("T")[0];

  const todayLeads = leads.filter(l =>
    l.createdAt && l.createdAt.startsWith(today)
  );

  const stageCounts = {};
  const TRACKED_STAGES_LOCAL = [
    "Application Screening",
    "Qualified for Group Interview",
    "Group Interview Booked",
    "Approved for Academy",
    "Website Live",
  ];

  TRACKED_STAGES_LOCAL.forEach(s => {
    stageCounts[s] = leads.filter(l => l.currentStage === s).length;
  });

  const sourceTotalsToday = {};
  todayLeads.forEach(l => {
    sourceTotalsToday[l.source] = (sourceTotalsToday[l.source] || 0) + 1;
  });

  const topSource = Object.entries(sourceTotalsToday)
    .sort((a, b) => b[1] - a[1])[0];

  res.json({
    date: today,
    todayCount: todayLeads.length,
    topSource: topSource ? { name: topSource[0], count: topSource[1] } : null,
    stageCounts,
    totalLeads: leads.length,
  });
});
