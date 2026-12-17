# 🌊 EcoFlow AI – Smarter Monitoring, Cleaner Water

**AI-Powered Industrial Wastewater Monitoring for Textile and Garment Factories in Bangladesh**

<p align="center">
  <strong>Making Industrial Wastewater Monitoring Smarter with AI</strong>
</p>

## 🌍 Live Demo

🚀 **Live Website:** [Visit EcoFlow AI](https://ecoflow-ai.vercel.app/)

## 📌 About the Project

EcoFlow AI is an AI-powered industrial wastewater monitoring platform designed for textile and garment factories in Bangladesh.

Industrial wastewater treatment conditions can change unexpectedly. Manual monitoring makes it difficult to identify unusual water-quality changes quickly.

EcoFlow AI helps factories monitor wastewater readings, detect unusual patterns using AI, generate early alerts, and maintain monitoring reports.

Our goal is to support better wastewater monitoring and contribute to a cleaner environment.

## ❗ Problem Statement

Textile and garment factories face several wastewater monitoring challenges:

- Unexpected changes in wastewater treatment conditions.
- Difficulty in continuous manual monitoring.
- Unusual water-quality readings may go unnoticed.
- Delayed detection can increase environmental risks.

## 💡 Our Solution

EcoFlow AI provides a centralized platform that:

- Collects wastewater quality readings.
- Analyzes readings using AI.
- Detects unusual patterns.
- Generates alerts for factory operators.
- Provides charts and monitoring reports.

## ✨ Key Features

### 1. Dashboard
Displays important wastewater monitoring information in one place.

### 2. Water Quality Monitoring
Displays important parameters such as:
- pH Level
- Temperature
- Turbidity

### 3. AI Anomaly Detection
Analyzes incoming readings and identifies unusual patterns compared with normal conditions.

### 4. AI Alerts
Generates alerts when unusual water-quality changes are detected.

### 5. Charts and Graphs
Visualizes water-quality readings and changes over time.

### 6. Reports
Provides:
- Daily monitoring summaries
- Weekly trend reports
- Alert investigation logs

### 7. User Management
Helps factories manage different users, such as ETP operators, environmental officers, and managers.

## 🤖 How AI Works

1. Wastewater readings are collected from sensors or sample data.
2. The system processes the readings.
3. AI analyzes the data and identifies unusual patterns.
4. The system generates alerts.
5. Operators investigate the issue.
6. Monitoring reports help managers review the results.

**Note:** The current prototype demonstrates AI anomaly detection using sample data. Real sensor integration and predictive monitoring are planned for future development.

## 🎯 Target Users

- Textile and garment factories with ETP facilities.
- ETP operators.
- Environmental officers.
- Factory managers.

## 💰 Business Model

EcoFlow AI follows a subscription-based business model.

**Revenue Streams:**
- Monthly subscriptions.
- Yearly subscriptions.
- Premium analytics services.
- Sensor integration services.

**Potential Customers:** Textile and garment factories in Bangladesh.

## 🌱 UN Sustainable Development Goals

EcoFlow AI supports:

**SDG 6 – Clean Water and Sanitation**

**Target 6.3:** Improve water quality by reducing pollution and minimizing the release of hazardous chemicals and materials.

### Potential Impact Indicators
- Wastewater anomaly detection time.
- Operator response time.
- Monitoring coverage.
- Number of investigated anomalies.

## 🛠️ Technology Stack

- React.js – Frontend development.
- Vite – Development and build tool.
- JavaScript – Application functionality.
- Recharts – Data visualization.
- Lucide React – Icons.
- CSS – User interface styling.


## 🧩 Backend Architecture

The backend is a Node.js/Express REST API in `backend/`. It stores application data in MongoDB Atlas through Mongoose and delegates AI inference to a Python FastAPI service in `ml-service/`.

```text
React + Vite (http://localhost:5173)
        |
        v
Node.js + Express (http://localhost:5000)
        |-- MongoDB Atlas (Mongoose)
        |
        v
Python FastAPI (http://127.0.0.1:8000)
        |
        v
Isolation Forest model (Member 1 integration pending)
```

Key modules:

- `backend/server.js` — Express app setup, CORS, JSON parsing and route mounting.
- `backend/config/db.js` — MongoDB Atlas connection (with public DNS servers for SRV lookup).
- `backend/middleware/auth.js` — JWT verification (`protect`) and role checks (`authorize`).
- `backend/models/` — Mongoose schemas for `User`, `Factory`, `WaterReading` and `AIAnalysis`.
- `backend/routes/authRoutes.js` — Login and current-user endpoints.
- `backend/routes/adminRoutes.js` — Administrator-only user management.
- `backend/routes/waterReadingRoutes.js` — Factory-scoped water reading create/list endpoints.
- `backend/routes/aiRoutes.js` — AI analysis, history and alerts endpoints.
- `backend/scripts/createAdmin.js` — Optional first administrator bootstrap script.
- `ml-service/api/main.py` — FastAPI health check and `/predict` endpoint.

## 🌐 API Endpoints

All endpoints return JSON. Except where noted, requests must include `Authorization: Bearer <token>` obtained from login.

| Method | Endpoint | Allowed roles | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | Authenticate with email/password; returns a JWT and user summary. |
| `GET` | `/api/auth/me` | All authenticated roles | Return the current user's profile. |
| `POST` | `/api/readings` | ETP Operator, ETP Supervisor, System Administrator | Save a factory-scoped water reading. |
| `GET` | `/api/readings` | All four roles | List the current factory's readings. Supports `from`, `to` and `limit`. |
| `POST` | `/api/ai/analyze` | ETP Operator, ETP Supervisor, System Administrator | Analyze pH/temperature/turbidity and persist the prediction. |
| `GET` | `/api/ai/history` | All four roles | List the current factory's AI analyses. Supports `page` and `limit`. |
| `GET` | `/api/ai/alerts` | All four roles | List anomaly analyses for the current factory. Supports `page` and `limit`. |
| `POST` | `/api/admin/users` | System Administrator | Create an employee in the administrator's factory. |
| `GET` | `/api/admin/users` | System Administrator | List employees in the administrator's factory. |
| `PATCH` | `/api/admin/users/:id` | System Administrator | Update an employee. |
| `PATCH` | `/api/admin/users/:id/status` | System Administrator | Activate/deactivate an employee. |
| `DELETE` | `/api/admin/users/:id` | System Administrator | Delete an employee. |
| `GET` | `/` | Public | Backend health check. |
| `GET` | `/` (FastAPI) | Public | Python service health check. |

`POST /api/ai/analyze` accepts `ph`, `temperature`, `turbidity`, and optional `readingId` and `source` (`manual`, `simulated`, `sensor`). When `readingId` is supplied, the submitted values and source must match the saved reading, and the reading must belong to the requester's factory. History and alerts return `success`, `total`, `page`, `limit` and `analyses`/`alerts`. The alerts endpoint includes records where the model flagged an anomaly (`isAnomaly: true`) or where the combined risk assessment set `severity` to `Warning` or `Critical`; a record that matches both conditions is returned once.

## 🔐 Authentication and Role Permissions

| Role | Can analyze AI | Can view AI history/alerts | Can save readings | Can manage users |
| --- | --- | --- | --- | --- |
| ETP Operator | Yes | Yes | Yes | No |
| ETP Supervisor | Yes | Yes | Yes | No |
| Factory Manager | **No** | Yes | No | No |
| System Administrator | Yes | Yes | Yes | Yes |

Authentication uses signed JWTs with a one-day expiry. Passwords are hashed with bcrypt. All readings and AI records are filtered by `req.user.factoryId`, so a user cannot fetch or analyze another factory's data. Factory Managers can monitor AI results but cannot initiate analysis.

## 🗄️ MongoDB Integration

Mongoose models live in `backend/models/`. The main collections are:

- `users` — login identity, hashed password, role, factory and active flag.
- `factories` — factory name, industry, location and active flag.
- `waterreadings` — pH, temperature, turbidity, `recordedAt`, `source`, factory and recorder.
- `aianalyses` — factory, linked reading, analyzer, submitted values, `isAnomaly`, `anomalyScore`, `severity`, `parameters`, `explanation`, `source` and timestamps.

`AIAnalysis` has indexes on `(factoryId, createdAt)` and `(factoryId, isAnomaly, createdAt)` to keep history and alert filtering fast. Every successful analysis is stored there.

`isAnomaly` is the Isolation Forest classification result (model anomaly decision). `severity` is the combined ML and threshold-based risk assessment (`Normal`, `Warning`, or `Critical`). `anomalyScore` is the model-dependent Isolation Forest `decision_function` score; it is not a probability or a percentage. Alerts are records where `isAnomaly` is `true` or `severity` is `Warning`/`Critical`.

## 🐍 Python FastAPI Integration

The Express backend calls `POST {ML_SERVICE_URL}/predict` with:

```json
{ "ph": 7.1, "temperature": 25.5, "turbidity": 1.2 }
```

The expected prediction response is:

```json
{
  "is_anomaly": false,
  "anomaly_score": 0.0,
  "severity": "Normal",
  "parameters": [],
  "explanation": "..."
}
```

`is_anomaly` is the model's Isolation Forest classification. `severity` is the combined ML and threshold-based risk assessment returned by the Python service. `anomaly_score` is the model-dependent Isolation Forest `decision_function` score (not a probability or percentage). `severity` must be `Normal`, `Warning` or `Critical`, and `parameters` must be an array of strings. The backend validates this response before saving it and does not modify prediction values. Requests are aborted after `ML_SERVICE_TIMEOUT_MS` milliseconds (default `10000`). Timeouts return `504`, connection failures return `503`, and upstream errors or malformed predictions return `502`. Internal error details are logged server-side and are not returned to clients.

## 🔄 Data Pipeline

1. A user logs in and receives a JWT.
2. A water reading is saved through `/api/readings`, or values are submitted directly to `/api/ai/analyze`.
3. Express validates the values, role and factory scope. For linked readings, it also verifies that the submitted values and source match the saved reading.
4. Express sends only `ph`, `temperature` and `turbidity` to FastAPI `/predict`.
5. The prediction is validated and saved as an `AIAnalysis` document.
6. `/api/ai/history` and `/api/ai/alerts` read factory-scoped results from MongoDB for the dashboard and insights screens.

## ⚙️ Backend Setup

Prerequisites: Node.js 18+ (for global `fetch` and `AbortSignal.timeout`) and Python 3.12.6.

```bash
# Backend
cd backend
npm install
# Create backend/.env using the variable names below
npm run dev      # or: npm start

# Python service
cd ml-service
python -m venv venv
# Activate the venv, then:
python -m pip install -r requirements.txt
uvicorn api.main:app --host 127.0.0.1 --port 8000

# Frontend (handled by Member 4)
cd ..
npm install
npm run dev
```

To create the first administrator, set the admin variables in `backend/.env` and run `node scripts/createAdmin.js` from `backend/`. Do not commit real `.env` values.

### Environment variable names

| Name | Used by | Purpose |
| --- | --- | --- |
| `PORT` | Backend | Express listener port (default `5000`). |
| `CLIENT_URL` | Backend | Additional allowed CORS origin. |
| `MONGODB_URI` | Backend | MongoDB Atlas connection string. |
| `JWT_SECRET` | Backend | Secret used to sign JWTs. |
| `ML_SERVICE_URL` | Backend | FastAPI base URL (default `http://127.0.0.1:8000`). |
| `ML_SERVICE_TIMEOUT_MS` | Backend | Prediction request timeout in milliseconds (default `10000`). |
| `ADMIN_NAME` | Admin bootstrap script | Administrator display name. |
| `ADMIN_EMAIL` | Admin bootstrap script | Administrator email. |
| `ADMIN_PASSWORD` | Admin bootstrap script | Administrator password. |

No real values for these variables are included in this repository documentation or in tests.

## 🧪 Backend Testing

```bash
cd backend
npm test
```

The test suite creates temporary factory/users/readings, stubs the Python prediction in-process, verifies auth, role rules, validation, MongoDB storage, history/alerts, factory isolation and upstream error handling, then deletes only the records it created. It does not stop or modify the running services.

Python dependency checks:

```bash
cd ml-service
./venv/Scripts/python.exe -m pip check     # Windows
```

Health checks:

```bash
curl http://127.0.0.1:5000/
curl http://127.0.0.1:8000/
```

Authenticated requests use `Authorization: Bearer <token>`; never commit or paste real tokens into test output.

## ⚠️ Current ML Limitation

`ml-service/api/main.py` currently returns a fixed mock prediction (`Normal`, score `0.0`). Therefore real alerts are expected to be empty until Member 1 integrates the trained Isolation Forest model. The backend anomaly path has been verified with an isolated mocked prediction, without changing the running Python service or the prediction algorithm.

## 🤖 AI Coding Tools Used

ChatGPT and OpenCode were used to assist with backend review, QA test design, bug fixes and documentation. Human team members remain responsible for all project decisions and final verification.

## 🔮 Future Development

- Real-time sensor integration.
- Backend and database development.
- Advanced AI anomaly detection.
- Automated notifications.
- Historical wastewater data analysis.
- Expansion to other wastewater-producing industries.

## 👥 Target Market

Our initial target market is textile and garment factories in Bangladesh that operate Effluent Treatment Plants (ETPs).

In the future, EcoFlow AI aims to expand to other industrial sectors that require wastewater monitoring.

## ❤️ Our Vision

We believe every step towards cleaner water is a step towards a healthier future.

Through EcoFlow AI, we hope to make industrial wastewater monitoring smarter, faster, and more accessible.

**Together, we can help build a cleaner and safer Bangladesh.**

---

<p align="center">
  <strong>🌊 EcoFlow AI – Smarter Monitoring, Cleaner Water.</strong>
  <br/>
  Built with ❤️ for a cleaner Bangladesh.
</p>
