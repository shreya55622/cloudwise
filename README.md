# CloudWise — Service-Model & Cost Advisor

## 1. Project overview

- **Project name:** CloudWise
- **Name:** `[YOUR FULL NAME]`
- **University roll number:** `[YOUR ROLL NUMBER]`
- **Section:** `[CSE 1 / CSE 2 / CSE 3 / CSE AIML / CSE DS]`
- **Problem chosen:** Problem 2 · CloudWise
- **Summary (≤ 15 words):** Startup cloud advisor recommending models, comparing ABES Cloud costs, and simulating 24-hour elasticity.

---

## 2. System parameters

Every calculation across the UI, REST API, elasticity simulator, recommendation engine, and PDF export reads from **one single config file**: [`src/config/cloudwise.config.ts`](./src/config/cloudwise.config.ts).

| Parameter | Value | Config key |
| --- | --- | --- |
| Target utilisation | `70%` per instance (`0.7`) | `SYSTEM_PARAMETERS.targetUtilisation` |
| Minimum instances | `1`, at every hour | `SYSTEM_PARAMETERS.minInstances` |
| Scale-up delay | `1` hour (new instance serves traffic next hour) | `SYSTEM_PARAMETERS.scaleUpDelayHours` |
| Billing month | `30` days (`720` hours) | `SYSTEM_PARAMETERS.monthDays` / `SYSTEM_PARAMETERS.monthHours` |

**Core sizing formula:**

```text
instancesNeeded(h) = max(minInstances, ceil(rps(h) ÷ (instanceCapacity × targetUtilisation)))
```

All prices come from the fictional **ABES Cloud rate card** defined in `ABES_RATE_CARD` inside [`src/config/cloudwise.config.ts`](./src/config/cloudwise.config.ts).

---

## 3. Technical architecture

![CloudWise Architecture Diagram](./docs/architecture-diagram.png)

| Layer | Technology / Service | Where it runs | Service model | Why |
| --- | --- | --- | --- | --- |
| **Frontend (UI)** | Next.js 15 App Router, React 19, Tailwind CSS, Recharts | Vercel Hobby (Global Edge CDN) | **PaaS** | Zero server patching, automatic preview & production deploys from GitHub, built-in HTTPS and CDN caching. |
| **Backend (API)** | Next.js Route Handlers (`GET /health`, `POST /api/estimate`, `/api/scenarios`, `/api/ai-parse`) | Vercel Serverless Functions (Node.js) | **PaaS** (Serverless) | Stateless, scales to zero when idle, automatically bursts with concurrent traffic, zero cold ops burden. |
| **Database** | Managed PostgreSQL (`scenarios` table with `JSONB` payload) | Neon Free **or** Supabase Free | **PaaS** (DBaaS) | Persistent, ACID-compliant cloud storage across serverless restarts and redeploys with automatic TLS pooling. |
| **Object Storage** | Not needed | Browser-side (`jsPDF` + `jspdf-autotable`) | N/A | Scenario PDF reports are generated directly in the client browser; nothing is written to server disk. |
| **Optional AI Parser** | Hugging Face Router Inference API (`Qwen/Qwen2.5-7B-Instruct`) | Hugging Face (free tier) | **SaaS** | Optional plain-English workload parsing; gracefully falls back to a built-in deterministic parser if `HF_TOKEN` is unset. |
| **Source & CI/CD** | GitHub public repository | GitHub | **SaaS** | Version control and automatic Vercel builds injecting `VERCEL_GIT_COMMIT_SHA` for `GET /health`. |

---

## 4. Proof of zero cost

Every service used in CloudWise runs strictly on free tiers:

- **Vercel Hobby** — Personal, non-commercial plan (~100 GB bandwidth, 100 GB-hours of serverless compute, 100,000 function calls/month). Project pauses on limit instead of billing.
- **Neon Free** (or **Supabase Free**) — Free-tier PostgreSQL (Neon: 1 GB storage, 100 compute-hours, no expiry; Supabase: 500 MB Postgres, 5 GB egress).
- **GitHub Free** — Public repository hosting and commit history.
- **Hugging Face Free Tier (optional)** — Card-free inference token for natural-language form auto-fill (local heuristic fallback works with zero external calls).

**Confirmation:** No credit or debit card was entered on any platform, and no paid or pay-as-you-go plan or trial was started.

---

## 5. Scaling to 800 users

If all **800 students** opened CloudWise simultaneously:

1. **Static UI & Client Estimator:** Served from Vercel's global Edge CDN. The live cost simulator, recommendation engine, Recharts visualizations, and PDF export run entirely in each student's browser, so CDN assets absorb 800 simultaneous page loads with negligible origin load.
2. **Stateless API Routes (`POST /api/estimate`, `GET /health`):** Vercel spawns concurrent serverless function instances automatically to match request bursts — no single VM or fixed thread pool sits in the way.
3. **What fails first:** The **free-tier PostgreSQL database** (Neon or Supabase) becomes the bottleneck first if hundreds of students click **Save & Share** at the exact same second:
   - Cold-start wake-up latency on scale-to-zero Neon Postgres (~0.5–2 s for the first query).
   - Free-tier connection pool exhaustion (max concurrent direct connections).
   - Optional AI endpoint (`POST /api/ai-parse`) could hit free Hugging Face rate limits, in which case CloudWise automatically falls back to its built-in deterministic parser.
4. **How elasticity handles it:**
   - **Frontend/API:** Vercel Serverless automatically scales out horizontally per request and scales back to zero afterward.
   - **Database:** Using a pooled connection string (`-pooler` on Neon / Transaction Pooler on Supabase) with a capped `pg` pool (`max: 5` per warm lambda) prevents connection storms. Read-heavy routes can also leverage CDN/stale-while-revalidate caching.
   - **No lost state:** Because the app is stateless (nothing stored in server memory or local disk), scaling up/down or restarting instances never drops saved scenarios.

---

## 6. Setup and API

### Run locally

```bash
git clone <YOUR_GITHUB_REPO_URL>
cd "cloud project"
npm install
cp .env.example .env.local   # Add DATABASE_URL, STUDENT_ROLL_NO, etc.
npm run dev                  # http://localhost:3000
```

Verify the calculation engine tests:

```bash
npm run test:engine
```

Build for production:

```bash
npm run typecheck
npm run build
npm run start
```

### Environment variable names (`.env.example`)

Only variable names are committed — **no secrets are ever stored in Git**:

- `DATABASE_URL` — PostgreSQL connection string (Neon or Supabase free tier)
- `STUDENT_ROLL_NO` — Your ABES university roll number returned by `GET /health`
- `STUDENT_NAME` — Your full name (metadata)
- `STUDENT_SECTION` — Your section (metadata)
- `COMMIT_SHA` — Optional override for `GET /health` commit SHA (`VERCEL_GIT_COMMIT_SHA` is auto-injected on Vercel)
- `HF_TOKEN` — Optional card-free Hugging Face access token for `POST /api/ai-parse`
- `HF_MODEL` — Optional Hugging Face model override (defaults to `Qwen/Qwen2.5-7B-Instruct`)

### API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Mandatory health check returning `{ "roll_no", "problem": 2, "commit" }` |
| `GET` | `/api/estimate` | Returns endpoint documentation and a sample request JSON |
| `POST` | `/api/estimate` | Validates workload JSON and returns full cost breakdown, recommendation, elasticity simulation, mixed plan, and break-even analysis |
| `GET` | `/api/scenarios` | Lists saved scenarios from Postgres (returns `503` if `DATABASE_URL` is unset) |
| `POST` | `/api/scenarios` | Saves a validated workload scenario to Postgres and returns `{ scenario, shareUrl }` |
| `GET` | `/api/scenarios/[id]` | Fetches a single saved scenario and its live estimate JSON |
| `DELETE` | `/api/scenarios/[id]` | Deletes a saved scenario by ID |
| `POST` | `/api/ai-parse` | Optional AI bonus: converts plain-English description into validated workload JSON |

#### Sample `POST /api/estimate` request

```bash
curl -X POST https://<your-app>.vercel.app/api/estimate \
  -H "Content-Type: application/json" \
  -d '{
    "name": "CampusBites Food Delivery",
    "users": 1800,
    "trafficCurve": [30,18,10,8,8,12,25,65,110,140,190,460,620,510,210,160,240,350,580,740,690,480,240,90],
    "storageGb": 180,
    "dataOutGb": 340,
    "needsOsControl": false,
    "dataOnCampus": false,
    "sharedCommunityWorkload": false,
    "preferredVmSize": "auto"
  }'
```

#### Sample `POST /api/estimate` response (key fields)

```json
{
  "workload": { "name": "CampusBites Food Delivery", "users": 1800, "storageGb": 180, "dataOutGb": 340 },
  "parameters": { "targetUtilisation": 0.7, "minInstances": 1, "scaleUpDelayHours": 1, "monthDays": 30, "monthHours": 720, "currency": "INR" },
  "recommendation": {
    "serviceModel": "PaaS",
    "deploymentModel": "Public",
    "headline": "Recommended: PaaS on Public Cloud"
  },
  "costs": {
    "onDemandIaas": { "storageCostInr": 360, "transferCostInr": 1700, "totalMonthlyInr": 13700 },
    "reservedIaas": { "totalMonthlyInr": 21068 },
    "mixedIaas": { "totalMonthlyInr": 12356 },
    "paas": { "totalMonthlyInr": 14840 },
    "saas": { "totalMonthlyInr": 272060 },
    "onPrem": { "totalMonthlyInr": 31060 }
  },
  "mixedPlan": { "reservedCount": 2, "maxInstancesNeeded": 11, "savingsVsOnDemandInr": 1344 },
  "elasticity": { "overProvisioningWastePct": 63.02, "monthlySavedByScalingInr": 21780, "slaBreachCount": 7 },
  "breakEven": { "breakEvenVsBestCloudMonth": 556 }
}
```

---

## 7. Important links

- **Live demo (frontend):** `[PASTE YOUR VERCEL URL HERE]`
- **Health endpoint:** `[PASTE YOUR VERCEL URL]/health`
- **Public GitHub repository:** `[PASTE YOUR GITHUB REPO URL HERE]`
- **Demo video (2–3 min, unlisted YouTube / Drive):** `[PASTE YOUR DEMO VIDEO URL HERE]`
- **Architecture diagram:** [`docs/architecture-diagram.png`](./docs/architecture-diagram.png) ([SVG source](./docs/architecture-diagram.svg))

---

## 8. Declaration

I declare that this project submission is my own individual work completed for ABES Cloud Hackathon 2026 (Fundamental Cloud Computing · 25VA302), and that I can explain every file and make live changes during the viva.

- **AI tools used and what for:** Built with assistance from Antigravity (Google DeepMind coding assistant) for initial Next.js scaffolding, TypeScript calculation engine structure, Recharts UI components, architecture diagram SVG, and README drafting. All system parameters, rate card formulas, and deployment setup were reviewed and verified.
