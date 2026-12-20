# 🌊 EcoFlow AI – Smarter Monitoring, Cleaner Water

**AI-Powered Industrial Wastewater Monitoring for Textile and Garment Factories in Bangladesh**

<p align="center">
  <strong>Making Industrial Wastewater Monitoring Smarter with AI</strong>
</p>

## 🌍 Live Demo

🚀 **Live Website:** [Visit EcoFlow AI](https://ecoflow-ai.vercel.app/)

The live dashboard runs on Vercel and uses two Render services and MongoDB Atlas. No local server is needed for the verified monitoring and AI workflow.

> **First visit after inactivity**
> Render's free services can take time to start. Keep Insights open while analysis runs. If the result is uncertain, wait and refresh history before submitting again. The dashboard checks for a saved result for that reading and never automatically repeats the analysis POST.

### Cloud services

| Component | Public URL | Configuration |
|---|---|---|
| React on Vercel | [Dashboard](https://ecoflow-ai.vercel.app/) | Set `VITE_API_URL` to the Express origin without `/api` and rebuild after changes. |
| Express on Render | [Backend](https://ecoflow-ai-q0uf.onrender.com/) | Use the Vercel origin for `CLIENT_URL`, the FastAPI origin for `ML_SERVICE_URL` and `120000` for `ML_SERVICE_TIMEOUT_MS`. Keep `MONGODB_URI` and `JWT_SECRET` private. |
| FastAPI on Render | [ML service](https://ecoflow-ai-ml.onrender.com/) | Start from the repository root so both `ml-service/` and `ml/` are available. |

The browser allows 180 seconds for the analysis POST and 90 seconds per request for readings, AI history, alerts and authentication. Other requests retain the 15-second default. Startup delays and temporary gateway errors can still occur.

**Cloud verification** at [`2e19366`](https://github.com/monima40/ecoflow-ai/commit/2e193667d392950f64c2844fec854126f2259c42) covered browser login, API-created readings, real dashboard predictions, Atlas persistence and page refresh. The three readings produced three saved analyses and two alerts, including a critical pH reading classified as an ML inlier. API checks confirmed Factory Manager analysis denial, factory separation and a simulated Starter receipt. The generic password recovery response was verified. External email delivery still requires a verified sender, provider configuration and an inbox test.

[How it works](#architecture) · [Evaluation](#model-and-evaluation) · [Local setup](#local-setup) · [API](#api-reference) · [Team](#team-contributions)

## About the Project

EcoFlow AI is a BRAC Hackathon project for the people who operate effluent treatment plants (ETPs) in Bangladesh. It brings pH, temperature and turbidity readings together so a team can spot a change, understand why it matters and review the same evidence across shifts.

## Problem Statement

Wastewater treatment conditions can change between manual checks. A single value can cross an operating limit even when the combination of readings looks familiar. Conversely, an unusual combination can be worth investigating while individual measurements remain within range. Operators need to see both signals without confusing either one with proof of safe discharge.

## Our Solution

EcoFlow AI pairs an Isolation Forest with a custom threshold-based risk engine. The dashboard shows the model's classification alongside the combined risk severity, affected parameters and explanation.

**Why two signals matter:** In a verified local test, a reading of pH 3.0, temperature 28 °C and turbidity 10 NTU received an inlier score of +0.0814. The pH threshold still triggered a **Critical** alert. An operator reviewing the alerts list could see the reading and the reason for escalation.

## Key Features

| Workflow | What the prototype does today |
| --- | --- |
| Sign in | An authenticated dashboard displays the assigned factory. Role checks govern reading entry, analysis and administration. |
| Monitor water quality | Record manual or simulated readings and review charts. Recent trends show the change per minute between the two latest distinct observation times for each parameter. |
| Analyze a reading | Run the saved Isolation Forest on a linked reading. Inspect the signed raw score, classification, risk severity, parameters and explanation. |
| Review history and alerts | Retrieve saved analyses from MongoDB Atlas. Alerts include ML outliers **or** readings with Warning or Critical severity. |
| Report | Review factory-specific summaries, filter by date and export CSV reports. The dashboard uses up to 500 recent readings, 100 analyses and 100 alerts. |
| Manage access | Provision factories and dedicated administrators, manage employees and recover passwords through a time-limited reset link. |
| Explore subscriptions | Compare plans, confirm a simulated checkout and view the current plan, dates and recent demo receipts. |

The separate Insights demonstration uses local rules. Its acknowledgments and resolutions do not update the saved backend alerts. EcoFlow AI does not control treatment equipment or certify discharge safety.

## Target Users

- **ETP operators** record readings and investigate alerts.
- **Supervisors and environmental officers** review changes across shifts and follow up on unusual readings.
- **Factory managers** review monitoring reports and AI results.
- **System administrators** manage factory profiles, accounts and demonstration subscriptions.

## Target Market

Our initial market is textile and garment factories in Bangladesh that operate ETPs, including dyeing and finishing facilities. Other wastewater-producing sectors are a potential future market, subject to local validation and sector-specific requirements.

## Business Model

The prototype demonstrates a subscription service priced in Bangladeshi taka. These are proposed hackathon prices and product packages.

| Plan | Monthly price | Proposed package |
| --- | ---: | --- |
| Starter | BDT 2,999 | Single-factory monitoring, AI anomaly detection and basic reporting |
| Professional | BDT 7,999 | Up to five factories, AI alerts and advanced reporting |
| Enterprise | BDT 14,999 | Multi-factory management and enterprise-oriented features |

Only the assigned factory's System Administrator can confirm a plan. The server validates the plan and sets its price. A confirmation starts a one-month demonstration period and records a simulated receipt.

**Checkout is simulated.** No financial credentials are collected, no real transactions or automatic renewals occur, and plan limits are not enforced. Expiry does not remove demo access.

### Revenue Streams

Proposed revenue streams include monthly or yearly subscriptions, premium analytics for deeper operational review, and future sensor integration and support services. Annual billing and physical sensor integration are future work.

## SDG Alignment

| Sustainable Development Goal | How EcoFlow AI could contribute |
| --- | --- |
| **SDG 6 — Clean Water and Sanitation** | Support **Target 6.3** on improving water quality and reducing pollution by helping operators identify readings that need investigation. |
| **SDG 9 — Industry, Innovation and Infrastructure** | Give ETP teams a shared digital record and a way to review model and threshold signals together. |
| **SDG 12 — Responsible Consumption and Production** | Help production teams examine recurring wastewater issues and document follow-up priorities. |

### Potential Impact Indicators

A future factory pilot could compare these indicators against a baseline. The project has not measured environmental impact.

| Indicator | Proposed measurement |
| --- | --- |
| Wastewater anomaly detection time | Time from the first independently identified abnormal reading to an alert |
| Operator response time | Time from an alert to the first documented operator action |
| Monitoring coverage | Share of scheduled checks with complete readings |
| Number of investigated anomalies | Distinct alerts with a documented investigation during the reporting period |

## Architecture

The diagram shows the verified cloud and local application flow. The browser calls Express. Only the backend accesses the database and calls FastAPI.

```mermaid
flowchart TD
    UI["React + Vite dashboard"] -->|Login or authenticated request| API["Node.js + Express"]
    API -->|Check identity, role and factory| Auth["Authentication and factory scope"]
    Auth <-->|Account and factory lookup| DB[("MongoDB Atlas")]
    Auth -->|Authorized analysis| Check["Verify linked reading and source"]
    Check <-->|Factory-scoped reading| DB
    Check -->|pH, temperature, turbidity| ML["Python FastAPI · POST /predict"]
    ML --> Scale["Saved StandardScaler"]
    Scale --> IF["Isolation Forest"]
    ML -->|Original measurements| Risk["Custom risk engine"]
    IF -->|Classification and raw score| Risk
    Risk -->|Score, severity, parameters and explanation| Result["Express analysis handler"]
    Result -->|Save linked analysis| DB
    Result -->|Analysis response| UI
    Auth -->|Authorized history, alerts and reports| Read["Express factory-scoped queries"]
    Read <-->|Readings and analyses| DB
    Read -->|History, alerts and monitoring data| UI
```

### Factory isolation and permissions

Each account has one assigned factory. Express verifies the JWT, active user, active factory and permitted role. It derives the data scope from the authenticated account. Users cannot select an arbitrary factory ID.

A System Administrator can provision a factory with a dedicated administrator, edit their own factory profile and manage the profiles and active status of factories they created. Provisioning does not grant access to another factory's readings or billing. Use User Management while signed in to the appropriate factory to assign employees.

| Role | View readings, history and alerts | Record and analyze | Manage users, factories and plans |
| --- | :---: | :---: | :---: |
| ETP Operator | Yes | Yes | No |
| ETP Supervisor | Yes | Yes | No |
| Factory Manager | Yes | No | No |
| System Administrator | Yes | Yes | Yes, within authorized scope |

### Technology Stack

| Layer | Technologies |
| --- | --- |
| Dashboard | React, Vite, JavaScript, Axios, Recharts, Tailwind CSS and Lucide React |
| API and authentication | Node.js, Express, JWT and bcrypt |
| Storage | MongoDB Atlas and Mongoose |
| ML service | Python, FastAPI, Uvicorn, scikit-learn, pandas, NumPy and Joblib |

## Model and Evaluation

Isolation Forest can learn from normal examples when labeled incidents are scarce. The saved `ml/model_improved.pkl` bundle contains the estimator and its fitted StandardScaler. Inference transforms features in the exact order `ph`, `temperature`, `turbidity`. The estimator uses 200 trees, contamination 0.01 and random state 42.

Positive decision scores indicate inliers, negative scores indicate outliers and zero is the decision boundary. A score is **not a confidence percentage**. The risk engine separately checks the original measurements against demonstration thresholds.

### Dataset methodology

| Stage | Readings |
| --- | ---: |
| Total inputs | 435 |
| Combined-file duplicates removed | 216 |
| Invalid records removed | 0 |
| Cleaned records | 219 |
| Unlabeled MongoDB readings excluded from the split | 3 |
| Labeled synthetic readings | 216 |
| Normal training readings | 48 |
| Original validation readings | 168 (88 normal, 80 anomaly) |

The first 48 of 72 normal readings formed the training set. The remaining 24 normal readings joined 72 gradual-deterioration and 72 sudden-pollution readings for validation. Labels and scenario metadata stayed outside the feature matrix.

### Results

| Metric | Original validation | Independent synthetic | Supplementary filtered |
|---|---:|---:|---:|
| Samples | 168 | 600 | 590 |
| Accuracy | 98.81% | 79.17% | 80.34% |
| Precision | 97.56% | 96.12% | 96.11% |
| Recall | 100% | 68.32% | 69.97% |
| F1-score | 98.77% | 79.87% | 80.98% |
| False-positive rate | 2.27% | 4.22% | 4.22% |
| Confusion matrix | `[[86, 2], [0, 80]]` | `[[227, 10], [115, 248]]` | `[[227, 10], [106, 247]]` |

Matrix rows are actual classes and columns are predicted classes, both ordered normal then anomaly. Anomaly is the positive class.

1. **Original validation** informed model selection. False positives fell from 18 for the baseline to 2 for the selected model. Training and validation share a synthetic generation method.
2. **Independent synthetic testing** used a separate set generated with seed `731904`, with 100 readings in each of six scenarios. It contained 237 normal and 363 anomaly labels. The model missed 115 labeled anomalies, including all 50 anomalous borderline cases.
3. **Supplementary filtering** reuses the same prediction CSV. Applying the backend ranges of pH 0–14, temperature −10–100 °C and nonnegative turbidity excludes ten negative turbidity readings. They accounted for nine false negatives and one true positive. The 590-row result is a subset analysis of the same experiment.

### What the evidence supports

- Labels follow synthetic thresholds. In the multiple-parameter scenario, 25 readings violated one range, 46 violated two and 29 violated three.
- The metrics evaluate the model's classifications. Combined ML and threshold-engine performance has not been comprehensively evaluated.
- Only three water-quality features are analyzed. The small training set and synthetic tests cannot establish real-world industrial performance or regulatory compliance.
- The team investigated **1,495 historical Bangladesh river water-quality records** separately. Their original provenance was not fully verified. They were excluded from model training, validation and independent testing.

[ML methodology](ml/README.md) · [Dataset quality summary](ml/datasets/processed/quality_summary.json) · [Model selection](ml/model_improvement_report.md) · [Evaluation report](ml/independent_evaluation_report.md) · [Metrics CSV](ml/independent_evaluation_metrics.csv) · [Prediction rows](ml/datasets/independent_test/predictions.csv)

## Local Setup

### Prerequisites

Use Node.js 24 with npm, Python 3.12, PowerShell and a MongoDB Atlas database with network access configured. Factory provisioning requires transaction support. Start with an authorized administrator account and a trusted copy of the model files.

### Install dependencies

Run from the repository root in a **disposable clean checkout**. The repository historically tracks generated files. Keep dependency changes and build output out of source commits. The Python environment below lives outside the checkout.

```powershell
npm.cmd ci
npm.cmd ci --prefix backend
py -3.12 -m venv ..\ecoflow-venv
..\ecoflow-venv\Scripts\python.exe -m pip install -r ml-service/requirements.txt
..\ecoflow-venv\Scripts\python.exe -m pip check
```

Use a scikit-learn version compatible with the saved model. Load only trusted Joblib artifacts.

### Environment configuration

Store private backend settings in `backend/.env`. Keep secrets out of Git and out of all `VITE_` variables, which are visible to browsers.

| Variables | Purpose |
| --- | --- |
| `MONGODB_URI`, `JWT_SECRET` | Required Atlas connection and strong random JWT signing secret |
| `HOST`, `PORT`, `CLIENT_URL` | Express listener and allowed browser origin |
| `ML_SERVICE_URL`, `ML_SERVICE_TIMEOUT_MS` | FastAPI address and request timeout |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | Separate administrator bootstrap script only. Do not seed a shared database automatically. |
| `RESET_APP_URL`, `RESET_EMAIL_FROM`, `RESEND_API_KEY` | Trusted HTTPS frontend origin, verified sender and private Resend API key for password recovery |
| `VITE_API_URL` | Public Express origin for the frontend. Axios appends `/api`. |

### Start the application

Open three PowerShell terminals at the repository root. Leave each service running.

**Terminal 1 · FastAPI**

```powershell
..\ecoflow-venv\Scripts\python.exe -m uvicorn api.main:app --app-dir ml-service --host 127.0.0.1 --port 8001
```

**Terminal 2 · Express**

```powershell
$env:HOST="127.0.0.1"
$env:PORT="5055"
$env:CLIENT_URL="http://localhost:5173"
$env:ML_SERVICE_URL="http://127.0.0.1:8001"
$env:ML_SERVICE_TIMEOUT_MS="10000"
npm.cmd start --prefix backend
```

**Terminal 3 · React and Vite**

```powershell
$env:VITE_API_URL="http://127.0.0.1:5055"
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

| Local service | URL |
| --- | --- |
| Dashboard | http://localhost:5173 |
| Express health | http://127.0.0.1:5055/ |
| FastAPI health | http://127.0.0.1:8001/ |
| Interactive ML API documentation | http://127.0.0.1:8001/docs |

### Password recovery

Choose **Forgot password?** on the login page. The request returns a generic response. When the provider is configured, the email link opens the Reset Password form. The 256-bit token expires after 15 minutes, works once and is stored only as a SHA-256 digest. Reset requires at least 12 characters and at most 72 bytes. The server hashes the new password with bcrypt and invalidates previous sessions.

Without the provider settings, no external email is sent. The automated checks used an isolated test mailer. Verify sender setup, link routing and delivery before rollout. Request throttling currently runs in process.

### Regression tests and production build

Run the backend tests **only with a designated test database**. They create and clean up fixtures and substitute ML responses. The separate full-stack smoke test used the actual model.

```powershell
npm.cmd test --prefix backend
```

Set the public API origin for the target environment before building. This example targets the local backend. Choose a fresh external output directory.

```powershell
$env:VITE_API_URL="http://127.0.0.1:5055"
npm.cmd run build -- --outDir ../ecoflow-build
```

## API Reference

Express routes below use the `/api` prefix. Protected requests use a Bearer JWT. The browser sends analysis requests through Express.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/login` | Sign in |
| GET | `/api/auth/me` | Current user, role and factory |
| POST | `/api/auth/forgot-password`, `/api/auth/reset-password` | Request recovery and confirm a new password |
| GET, POST | `/api/readings` | List or record factory measurements |
| POST | `/api/ai/analyze` | Analyze and save a reading, returning HTTP 201 on creation |
| GET | `/api/ai/history`, `/api/ai/alerts` | Retrieve `analyses` or `alerts` with `page` and `limit` up to 100 per page |
| GET, POST | `/api/admin/users` | List or provision employees |
| PATCH, DELETE | `/api/admin/users/:id` | Update or remove an employee |
| PATCH | `/api/admin/users/:id/status` | Activate or deactivate an employee |
| GET, POST | `/api/admin/factories` | List managed factories or provision one with its administrator |
| PATCH | `/api/admin/factories/:id` | Update an authorized factory profile or status |
| GET, POST | `/api/subscriptions` | View plans and recent receipts or confirm a simulated subscription |

For linked analysis, Express verifies `readingId`, `source` and the submitted measurements against the saved factory reading. It forwards `ph`, `temperature` and `turbidity` to FastAPI at `POST /predict`. The saved `analysis` includes `isAnomaly`, `anomalyScore`, `severity`, `parameters` and `explanation`.

## Verified Testing Results

The team verified the following locally for application commit [`73ee3d4`](https://github.com/monima40/ecoflow-ai/commit/73ee3d4045bf149c5eeecc9906c377f754bb32c4).

| Check | Result |
| --- | --- |
| Backend regression suite | 13/13 passed |
| Frontend production build | Passed with a bundle-size warning |
| Chrome full-stack smoke test | Passed login, protected views, analysis, observed trends and history refresh |
| MongoDB Atlas | Verified linked records, three history entries and exactly two alerts |
| Factory isolation and management | Verified provisioning, permissions, status changes, account switching and delayed-response isolation |
| Simulated subscriptions | Verified plan authorization, server pricing, checkout and receipt isolation |
| Password recovery | Verified expiry, single use and session invalidation with an isolated test email transport |

All three live prediction scenarios passed through the frontend, Express and FastAPI.

| pH | Temperature (°C) | Turbidity (NTU) | ML classification | Raw score | Risk | Alert |
| ---: | ---: | ---: | --- | ---: | --- | --- |
| 7.2 | 28 | 10 | Inlier | +0.2069 | Normal | No |
| 3.0 | 28 | 10 | Inlier | +0.0814 | Critical | Yes |
| 7.0 | 90 | 500 | Outlier | −0.0028 | Critical | Yes |

These local checks do not verify external email delivery, real payments or production hosting.

## Team Contributions

| Team member | Responsibilities |
| --- | --- |
| Member 1 | ML, FastAPI, custom risk engine and evaluation |
| Member 2 | Backend, database, authentication, integration, multi-factory management, subscription demonstration, password recovery, testing and final GitHub publication |
| Member 3 | Dataset development, validation, research, business research, SDG alignment and presentation preparation |
| Member 4 | Frontend AI dashboard, history, alerts and dynamic water-quality monitoring |

**AI-tool acknowledgments** — ChatGPT, Codex and OpenCode assisted implementation, QA and documentation. The team remains responsible for project decisions and verification.

## Future Development

- Connect physical sensors and introduce automatic polling. Current monitoring relies on saved observations and refreshes.
- Validate the system with independently labeled field measurements across sites and seasons. Evaluate the combined model and risk engine.
- Add audited alert follow-up, automated notifications and full history pagination.
- Verify external email delivery, introduce shared rate limits and reduce frontend bundle size.

## Our Vision

We believe every step towards cleaner water is a step towards a healthier future.

Through EcoFlow AI, we hope to make industrial wastewater monitoring smarter, faster, and more accessible.

**Together, we can help build a cleaner and safer Bangladesh.**

**🌊 EcoFlow AI – Smarter Monitoring, Cleaner Water.**

Built with ❤️ for a cleaner Bangladesh.
