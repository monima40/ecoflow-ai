# EcoFlow AI — Smarter Monitoring. Cleaner Water.
Frontend-only prototype of an AI-assisted wastewater (ETP) monitoring dashboard for textile factories in Bangladesh.

## Run
```
npm install
npm run dev
```
Open the URL Vite prints (usually http://localhost:5173).

## Demo flow
1. **Overview** – normal readings, 2 existing alerts.
2. **Water Monitoring** → click **Simulate New Reading** (first click creates an abnormal pH/turbidity reading; click again to simulate recovery).
3. An AI anomaly alert appears (toast, bell, Overview). Open it in **AI Insights & Alerts**.
4. As **ETP Operator** (default role, switch in the top bar) click *Acknowledge* and add an investigation note. Resolving needs Supervisor/Admin.
5. **Reports** – history, trends, resolution stats, CSV export.

## Honesty notes
All data is simulated. The "AI" is transparent simulated rule logic in `src/lib/engine.js`, not a trained production model. It checks configured ranges, deviations from a 12-reading baseline, changes between consecutive six-reading averages, and combinations such as falling pH alongside rising turbidity or temperature. Each generated alert records its evidence and severity rationale. The displayed rule signal is illustrative, not a probability or model accuracy. Alerts are investigation prompts, not confirmed compliance violations. State persists in localStorage (Settings → Reset demo data).

## Structure
`src/lib` engine + CSV · `src/components` shared UI · `src/pages` six pages · `src/store.jsx` app state & roles.
