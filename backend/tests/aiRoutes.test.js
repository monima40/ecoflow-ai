/*
 * Isolated backend integration tests for auth, water readings and AI routes.
 *
 * These tests create their own temporary factory, users and readings, stub the
 * Python prediction response in-process, and delete only the records they
 * created. They do not touch the running backend or Python service.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const connectDB = require("../config/db");
const User = require("../models/User");
const Factory = require("../models/Factory");
const WaterReading = require("../models/WaterReading");
const AIAnalysis = require("../models/AIAnalysis");
const authRoutes = require("../routes/authRoutes");
const waterReadingRoutes = require("../routes/waterReadingRoutes");
const aiRoutes = require("../routes/aiRoutes");

const TEST_PASSWORD = "QaTestOnly123!";
const ROLES = [
  ["operator", "ETP Operator"],
  ["supervisor", "ETP Supervisor"],
  ["manager", "Factory Manager"],
  ["admin", "System Administrator"]
];

const makeJsonResponse = (payload) => ({
  ok: true,
  status: 200,
  headers: {
    get: (name) =>
      String(name).toLowerCase() === "content-type" ? "application/json" : null
  },
  json: async () => payload
});

const anomalyPrediction = {
  is_anomaly: true,
  anomaly_score: 0.97,
  severity: "Critical",
  parameters: ["pH", "turbidity"],
  explanation: "Mock anomaly response for isolated backend tests."
};

const normalPrediction = {
  is_anomaly: false,
  anomaly_score: 0.0,
  severity: "Normal",
  parameters: [],
  explanation: "Temporary mock prediction for isolated backend tests."
};

test("backend API integration with isolated test data", async (t) => {
  await connectDB();

  const tag = `m2-${Date.now()}-${process.pid}`;
  const factories = {};
  const users = {};
  const readings = {};
  const tokens = {};
  const realFetch = global.fetch;
  let server;

  try {
    factories.primary = await Factory.create({
      name: `[QA-M2] Primary ${tag}`,
      industry: "Textile",
      location: "Bangladesh"
    });
    factories.other = await Factory.create({
      name: `[QA-M2] Other ${tag}`,
      industry: "Textile",
      location: "Bangladesh"
    });

    const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10);

    for (const [key, role] of ROLES) {
      users[key] = await User.create({
        name: `QA ${role}`,
        email: `${key}.${tag}@example.invalid`,
        password: hashedPassword,
        role,
        factoryId: factories.primary._id,
        isActive: true
      });
    }

    users.otherOperator = await User.create({
      name: "QA Other Factory Operator",
      email: `other.${tag}@example.invalid`,
      password: hashedPassword,
      role: "ETP Operator",
      factoryId: factories.other._id,
      isActive: true
    });

    readings.primary = await WaterReading.create({
      factoryId: factories.primary._id,
      recordedBy: users.operator._id,
      ph: 7.1,
      temperature: 25.5,
      turbidity: 1.2,
      source: "sensor",
      recordedAt: new Date()
    });

    readings.other = await WaterReading.create({
      factoryId: factories.other._id,
      recordedBy: users.otherOperator._id,
      ph: 7.2,
      temperature: 26.0,
      turbidity: 1.3,
      source: "manual",
      recordedAt: new Date()
    });

    const app = express();
    app.use(express.json());
    app.use("/api/auth", authRoutes);
    app.use("/api/readings", waterReadingRoutes);
    app.use("/api/ai", aiRoutes);

    const mlFetchCalls = [];
    let mlMode = "normal";

    global.fetch = async (url, options) => {
      mlFetchCalls.push({
        url: String(url),
        body: JSON.parse(options.body)
      });

      switch (mlMode) {
        case "normal":
          return makeJsonResponse(normalPrediction);
        case "anomaly":
          return makeJsonResponse(anomalyPrediction);
        case "error":
          return {
            ok: false,
            status: 500,
            headers: {
              get: (name) =>
                String(name).toLowerCase() === "content-type"
                  ? "application/json"
                  : null
            },
            json: async () => ({ detail: "mock upstream failure" })
          };
        case "malformed":
          return makeJsonResponse({
            is_anomaly: "yes",
            anomaly_score: 0.5,
            severity: "Normal",
            parameters: [],
            explanation: "malformed"
          });
        case "timeout":
          throw Object.assign(new Error("mock timeout"), {
            name: "TimeoutError"
          });
        case "connection":
          throw new Error("mock connection failure");
        default:
          throw new Error(`Unexpected ML mock mode: ${mlMode}`);
      }
    };

    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const api = async (requestPath, { method = "GET", token, body } = {}) => {
      const headers = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      if (body !== undefined) headers["Content-Type"] = "application/json";

      const response = await realFetch(`${baseUrl}${requestPath}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      });

      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = text;
      }

      return { status: response.status, data };
    };

    const analyzeBody = {
      ph: 7.4,
      temperature: 26.2,
      turbidity: 1.1
    };

    await t.test("authentication endpoints", async () => {
      const missingFields = await api("/api/auth/login", {
        method: "POST",
        body: { email: users.operator.email }
      });
      assert.equal(missingFields.status, 400);

      const badPassword = await api("/api/auth/login", {
        method: "POST",
        body: { email: users.operator.email, password: "wrong-password" }
      });
      assert.equal(badPassword.status, 401);

      for (const [key, user] of Object.entries(users)) {
        const response = await api("/api/auth/login", {
          method: "POST",
          body: { email: user.email, password: TEST_PASSWORD }
        });
        assert.equal(response.status, 200, `login failed for ${key}`);
        assert.equal(typeof response.data.token, "string");
        assert.equal(response.data.user.role, user.role);
        tokens[key] = response.data.token;
      }

      const me = await api("/api/auth/me", { token: tokens.operator });
      assert.equal(me.status, 200);
      assert.equal(me.data.user.role, "ETP Operator");
      assert.equal(
        String(me.data.user.factoryId),
        String(factories.primary._id)
      );

      const noToken = await api("/api/auth/me");
      assert.equal(noToken.status, 401);
    });

    await t.test("AI endpoints require authentication", async () => {
      const history = await api("/api/ai/history");
      const alerts = await api("/api/ai/alerts");
      const analyze = await api("/api/ai/analyze", {
        method: "POST",
        body: analyzeBody
      });
      const invalidToken = await api("/api/ai/history", { token: "invalid" });

      assert.equal(history.status, 401);
      assert.equal(alerts.status, 401);
      assert.equal(analyze.status, 401);
      assert.equal(invalidToken.status, 401);
    });

    await t.test("water reading endpoints", async () => {
      const list = await api("/api/readings", { token: tokens.operator });
      assert.equal(list.status, 200);
      assert.ok(Array.isArray(list.data.readings));
      assert.ok(
        list.data.readings.some(
          (reading) => reading._id === String(readings.primary._id)
        )
      );
      assert.ok(
        !list.data.readings.some(
          (reading) => reading._id === String(readings.other._id)
        )
      );

      const invalidLimit = await api("/api/readings?limit=0", {
        token: tokens.operator
      });
      const invalidDate = await api("/api/readings?from=not-a-date", {
        token: tokens.operator
      });
      assert.equal(invalidLimit.status, 400);
      assert.equal(invalidDate.status, 400);

      const created = await api("/api/readings", {
        method: "POST",
        token: tokens.operator,
        body: { ph: 7, temperature: 25, turbidity: 1, source: "simulated" }
      });
      assert.equal(created.status, 201);
      assert.equal(created.data.reading.source, "simulated");

      const invalidValues = await api("/api/readings", {
        method: "POST",
        token: tokens.operator,
        body: { ph: "bad", temperature: 25, turbidity: 1 }
      });
      assert.equal(invalidValues.status, 400);

      const managerCreate = await api("/api/readings", {
        method: "POST",
        token: tokens.manager,
        body: { ph: 7, temperature: 25, turbidity: 1 }
      });
      assert.equal(managerCreate.status, 403);

      const otherList = await api("/api/readings", {
        token: tokens.otherOperator
      });
      assert.equal(otherList.status, 200);
      assert.ok(
        otherList.data.readings.some(
          (reading) => reading._id === String(readings.other._id)
        )
      );
      assert.ok(
        !otherList.data.readings.some(
          (reading) => reading._id === String(readings.primary._id)
        )
      );
    });

    await t.test("analyze endpoint validates input", async () => {
      mlMode = "normal";
      const before = await AIAnalysis.countDocuments({
        factoryId: factories.primary._id
      });

      const missingPh = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: { temperature: 25, turbidity: 1 }
      });
      const stringPh = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: { ph: "7", temperature: 25, turbidity: 1 }
      });
      const outOfRange = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: { ph: 15, temperature: 25, turbidity: 1 }
      });
      const invalidSource = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: { ...analyzeBody, source: "unknown" }
      });
      const invalidReadingId = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: { ...analyzeBody, readingId: "not-an-object-id" }
      });

      assert.equal(missingPh.status, 400);
      assert.equal(stringPh.status, 400);
      assert.equal(outOfRange.status, 400);
      assert.equal(invalidSource.status, 400);
      assert.equal(invalidReadingId.status, 400);

      const after = await AIAnalysis.countDocuments({
        factoryId: factories.primary._id
      });
      assert.equal(after, before);
    });

    await t.test("successful analysis is stored in MongoDB", async () => {
      mlMode = "normal";
      const before = await AIAnalysis.countDocuments({
        factoryId: factories.primary._id
      });

      const response = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: analyzeBody
      });

      assert.equal(response.status, 201);
      assert.equal(response.data.success, true);
      assert.equal(response.data.analysis.isAnomaly, false);
      assert.equal(response.data.analysis.severity, "Normal");
      assert.equal(response.data.analysis.source, "manual");
      assert.equal(response.data.analysis.readingId, null);

      const stored = await AIAnalysis.findById(response.data.analysis._id);
      assert.ok(stored);
      assert.equal(String(stored.factoryId), String(factories.primary._id));
      assert.equal(String(stored.analyzedBy), String(users.operator._id));
      assert.equal(stored.ph, analyzeBody.ph);

      const after = await AIAnalysis.countDocuments({
        factoryId: factories.primary._id
      });
      assert.equal(after, before + 1);
    });

    await t.test("linked readings must match submitted values and source", async () => {
      mlMode = "normal";
      const before = await AIAnalysis.countDocuments({
        factoryId: factories.primary._id
      });
      const linkedBody = {
        ph: readings.primary.ph,
        temperature: readings.primary.temperature,
        turbidity: readings.primary.turbidity,
        readingId: String(readings.primary._id)
      };

      const mismatchedValues = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: { ...linkedBody, ph: readings.primary.ph + 1 }
      });
      const mismatchedSource = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: { ...linkedBody, source: "manual" }
      });
      const crossFactoryReading = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: {
          ph: readings.other.ph,
          temperature: readings.other.temperature,
          turbidity: readings.other.turbidity,
          readingId: String(readings.other._id)
        }
      });

      assert.equal(mismatchedValues.status, 400);
      assert.equal(mismatchedSource.status, 400);
      assert.equal(crossFactoryReading.status, 404);

      const explicitSource = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: { ...linkedBody, source: "sensor" }
      });
      assert.equal(explicitSource.status, 201);
      assert.equal(
        String(explicitSource.data.analysis.readingId),
        String(readings.primary._id)
      );
      assert.equal(explicitSource.data.analysis.source, "sensor");

      const inheritedSource = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: linkedBody
      });
      assert.equal(inheritedSource.status, 201);
      assert.equal(inheritedSource.data.analysis.source, "sensor");

      const after = await AIAnalysis.countDocuments({
        factoryId: factories.primary._id
      });
      assert.equal(after, before + 2);
    });

    await t.test("role permissions for AI analysis and views", async () => {
      mlMode = "normal";

      for (const key of ["operator", "supervisor", "admin"]) {
        const response = await api("/api/ai/analyze", {
          method: "POST",
          token: tokens[key],
          body: analyzeBody
        });
        assert.equal(response.status, 201, `${key} should be allowed to analyze`);
      }

      const managerAnalyze = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.manager,
        body: analyzeBody
      });
      assert.equal(managerAnalyze.status, 403);

      for (const key of Object.keys(tokens)) {
        const history = await api("/api/ai/history?page=1&limit=5", {
          token: tokens[key]
        });
        const alerts = await api("/api/ai/alerts?page=1&limit=5", {
          token: tokens[key]
        });

        assert.equal(history.status, 200, `${key} history`);
        assert.equal(alerts.status, 200, `${key} alerts`);
        assert.equal(history.data.success, true);
        assert.equal(alerts.data.success, true);
        assert.equal(history.data.page, 1);
        assert.equal(history.data.limit, 5);
        assert.ok(Array.isArray(history.data.analyses));
        assert.ok(Array.isArray(alerts.data.alerts));
      }
    });

    await t.test("AI history and alerts validate pagination", async () => {
      const invalidPage = await api("/api/ai/history?page=0", {
        token: tokens.operator
      });
      const invalidLimit = await api("/api/ai/alerts?limit=abc", {
        token: tokens.operator
      });
      const fractionalPage = await api("/api/ai/history?page=1.5", {
        token: tokens.operator
      });
      const clampedLimit = await api("/api/ai/history?limit=101", {
        token: tokens.operator
      });

      assert.equal(invalidPage.status, 400);
      assert.equal(invalidLimit.status, 400);
      assert.equal(fractionalPage.status, 400);
      assert.equal(clampedLimit.status, 200);
      assert.equal(clampedLimit.data.limit, 100);
    });

    await t.test("Python request payload keeps the service contract", async () => {
      mlMode = "normal";
      const before = mlFetchCalls.length;

      const response = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.operator,
        body: {
          ph: readings.primary.ph,
          temperature: readings.primary.temperature,
          turbidity: readings.primary.turbidity,
          readingId: String(readings.primary._id),
          source: "sensor"
        }
      });

      assert.equal(response.status, 201);
      assert.equal(mlFetchCalls.length, before + 1);
      assert.deepEqual(Object.keys(mlFetchCalls.at(-1).body).sort(), [
        "ph",
        "temperature",
        "turbidity"
      ]);
    });

    await t.test("alerts include anomalies and threshold severities without duplicates", async () => {
      const baseAnalysis = {
        factoryId: factories.primary._id,
        readingId: null,
        analyzedBy: users.operator._id,
        ph: analyzeBody.ph,
        temperature: analyzeBody.temperature,
        turbidity: analyzeBody.turbidity,
        source: "manual"
      };

      const normal = await AIAnalysis.create({
        ...baseAnalysis,
        isAnomaly: false,
        anomalyScore: 0.2,
        severity: "Normal",
        parameters: [],
        explanation: "Normal and not an anomaly."
      });

      const warningThreshold = await AIAnalysis.create({
        ...baseAnalysis,
        isAnomaly: false,
        anomalyScore: 0.3,
        severity: "Warning",
        parameters: ["pH"],
        explanation: "Threshold warning, model normal."
      });

      const criticalThreshold = await AIAnalysis.create({
        ...baseAnalysis,
        isAnomaly: false,
        anomalyScore: 0.4,
        severity: "Critical",
        parameters: ["temperature"],
        explanation: "Threshold critical, model normal."
      });

      const anomalyOnly = await AIAnalysis.create({
        ...baseAnalysis,
        isAnomaly: true,
        anomalyScore: -0.2,
        severity: "Normal",
        parameters: ["turbidity"],
        explanation: "Model anomaly with normal severity."
      });

      const anomalyAndCritical = await AIAnalysis.create({
        ...baseAnalysis,
        isAnomaly: true,
        anomalyScore: -0.8,
        severity: "Critical",
        parameters: ["pH", "turbidity"],
        explanation: "Model anomaly and threshold critical."
      });

      const alerts = await api("/api/ai/alerts?limit=100", {
        token: tokens.operator
      });

      assert.equal(alerts.status, 200);
      assert.equal(alerts.data.success, true);

      const ids = alerts.data.alerts.map((alert) => alert._id);
      const uniqueIds = new Set(ids);

      assert.equal(ids.length, uniqueIds.size);
      assert.ok(!ids.includes(String(normal._id)));
      assert.ok(ids.includes(String(warningThreshold._id)));
      assert.ok(ids.includes(String(criticalThreshold._id)));
      assert.ok(ids.includes(String(anomalyOnly._id)));
      assert.ok(ids.includes(String(anomalyAndCritical._id)));
      assert.equal(
        ids.filter((id) => id === String(anomalyAndCritical._id)).length,
        1
      );

      const both = alerts.data.alerts.find(
        (alert) => alert._id === String(anomalyAndCritical._id)
      );
      assert.equal(both.isAnomaly, true);
      assert.equal(both.severity, "Critical");
    });

    await t.test("factory data is isolated in history and alerts", async () => {
      mlMode = "anomaly";

      const otherAnalysis = await api("/api/ai/analyze", {
        method: "POST",
        token: tokens.otherOperator,
        body: {
          ph: readings.other.ph,
          temperature: readings.other.temperature,
          turbidity: readings.other.turbidity
        }
      });
      assert.equal(otherAnalysis.status, 201);
      const otherAnalysisId = otherAnalysis.data.analysis._id;

      const primaryHistory = await api("/api/ai/history?limit=100", {
        token: tokens.operator
      });
      const primaryAlerts = await api("/api/ai/alerts?limit=100", {
        token: tokens.operator
      });
      const otherHistory = await api("/api/ai/history?limit=100", {
        token: tokens.otherOperator
      });
      const otherAlerts = await api("/api/ai/alerts?limit=100", {
        token: tokens.otherOperator
      });

      assert.ok(
        !primaryHistory.data.analyses.some(
          (item) => item._id === otherAnalysisId
        )
      );
      assert.ok(
        !primaryAlerts.data.alerts.some((item) => item._id === otherAnalysisId)
      );
      assert.ok(
        otherHistory.data.analyses.some((item) => item._id === otherAnalysisId)
      );
      assert.ok(
        otherAlerts.data.alerts.some((item) => item._id === otherAnalysisId)
      );
    });

    await t.test("Python service failures are handled safely", async () => {
      const before = await AIAnalysis.countDocuments({
        factoryId: factories.primary._id
      });

      try {
        mlMode = "error";
        const upstreamError = await api("/api/ai/analyze", {
          method: "POST",
          token: tokens.operator,
          body: analyzeBody
        });
        assert.equal(upstreamError.status, 502);

        mlMode = "malformed";
        const malformed = await api("/api/ai/analyze", {
          method: "POST",
          token: tokens.operator,
          body: analyzeBody
        });
        assert.equal(malformed.status, 502);

        mlMode = "timeout";
        const timeout = await api("/api/ai/analyze", {
          method: "POST",
          token: tokens.operator,
          body: analyzeBody
        });
        assert.equal(timeout.status, 504);

        mlMode = "connection";
        const connection = await api("/api/ai/analyze", {
          method: "POST",
          token: tokens.operator,
          body: analyzeBody
        });
        assert.equal(connection.status, 503);
      } finally {
        mlMode = "normal";
      }

      const after = await AIAnalysis.countDocuments({
        factoryId: factories.primary._id
      });
      assert.equal(after, before);
    });
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }

    global.fetch = realFetch;

    const factoryIds = Object.values(factories).map((factory) => factory._id);
    if (factoryIds.length > 0) {
      await AIAnalysis.deleteMany({ factoryId: { $in: factoryIds } });
      await WaterReading.deleteMany({ factoryId: { $in: factoryIds } });
      await User.deleteMany({ factoryId: { $in: factoryIds } });
      await Factory.deleteMany({ _id: { $in: factoryIds } });
    }

    await mongoose.disconnect();
  }
});
