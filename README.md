# GHL Pipeline Dashboard

A live dashboard for tracking leads through your GoHighLevel pipelines — **Application Screening** and **Interviews Screening** — broken down by source: **Meta Ads**, **Indeed**, and **OnlineJobs.ph**.

---

## Features

- Live data via GHL webhooks (auto-updates every 30s)
- 5 key tracked stages: Application Screening → Qualified → Interview Booked → Approved → Website Live
- Filter by lead source
- Funnel with per-stage conversion rates
- Stage × Source breakdown table
- Recent activity feed

---

## Project Structure

```
ghl-dashboard/
├── backend/          # Express.js API + webhook receiver
│   ├── server.js
│   ├── db.json       # auto-created on first run
│   └── .env.example
├── frontend/         # React + Vite dashboard
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   └── hooks/
│   └── .env.example
└── README.md
```

---

## Quick Start

### 1. Install dependencies

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 2. Set up environment variables

```bash
# Backend
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env
```

Edit `frontend/.env`:
```
VITE_API_URL=http://localhost:4000/api
```

### 3. Run locally

Open two terminals:

```bash
# Terminal 1 — backend
cd backend && npm run dev

# Terminal 2 — frontend
cd frontend && npm run dev
```

Dashboard opens at **http://localhost:5173**

### 4. Seed demo data (optional)

```bash
curl -X POST http://localhost:4000/api/seed
```

---

## GHL Webhook Setup

### Step 1: Deploy the backend

Deploy `backend/` to any Node.js host:
- **Railway** (recommended, free tier): `railway up` inside `/backend`
- **Render**: Connect GitHub repo → set root to `/backend`
- **Heroku**, **Fly.io**, **DigitalOcean App Platform** all work too

Your webhook URL will be: `https://your-backend-url.railway.app/webhook/ghl`

### Step 2: Create a GHL Workflow

In GoHighLevel:

1. Go to **Automation → Workflows → + New Workflow**
2. **Trigger**: Pipeline Stage Changed
3. **Filter**: Select your pipeline(s)
4. **Action**: Webhook
   - Method: `POST`
   - URL: `https://your-backend-url/webhook/ghl`
   - Headers: `Content-Type: application/json`
   - Body (Custom): Map these fields:

```json
{
  "contact_id": "{{contact.id}}",
  "full_name": "{{contact.full_name}}",
  "email": "{{contact.email}}",
  "phone": "{{contact.phone}}",
  "pipeline_stage_name": "{{opportunity.pipeline_stage_name}}",
  "lead_source": "{{contact.source}}"
}
```

> **Note**: The `lead_source` field should contain "Meta", "Facebook", "Indeed", or "OnlineJobs" — the backend normalizes these automatically.

### Step 3: Test it

Manually move a contact to a new stage in GHL. Check:
```bash
curl https://your-backend-url/health
```

---

## Frontend Deployment (Vercel / Netlify)

```bash
cd frontend
npm run build
```

- **Vercel**: Connect GitHub repo → set root to `/frontend` → set env var `VITE_API_URL=https://your-backend-url/api`
- **Netlify**: Same as above, build command `npm run build`, publish dir `dist`

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/webhook/ghl` | Receives GHL stage change events |
| `GET` | `/api/stats?source=all` | Returns all dashboard stats |
| `POST` | `/api/seed` | Seeds demo data |
| `DELETE` | `/api/leads` | Clears all data |
| `GET` | `/health` | Health check |

---

## Customizing Stages

Edit the `TRACKED_STAGES` array in `backend/server.js` to match your exact stage names from GHL:

```js
const TRACKED_STAGES = [
  "Application Screening",
  "Qualified for Group Interview",
  "Group Interview Booked",
  "Approved for Academy",
  "Website Live",
];
```

Stage names must match **exactly** (including capitalization) what GHL sends in the webhook.

---

## Tech Stack

- **Backend**: Node.js, Express, lowdb (file-based JSON database)
- **Frontend**: React, Vite, Recharts
- **Deployment**: Any Node host (Railway / Render) + Vercel/Netlify for frontend
