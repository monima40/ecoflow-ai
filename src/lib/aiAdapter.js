
export function adaptAIRecord(record) {
    if (!record || !record.id) {
      return null;
    }

    const timestamp = record.createdAt
      ? new Date(record.createdAt).getTime()
      : null;

    return {
      id: record.id,
      workflow: record.workflow,
      stage: record.stage ?? 'unspecified',
      readingId: record.readingId ?? null,

      t: Number.isFinite(timestamp)
        ? timestamp
        : null,

      severity: record.severity,
      isAnomaly: record.isAnomaly,
      anomalyScore: record.anomalyScore,

      parameters: Array.isArray(record.parameters)
        ? record.parameters
        : [],

      values: {
        ph: record.ph ?? null,
        temp: record.temperature ?? null,
        turb: record.turbidity ?? null,
      },

      explanation: record.explanation ?? '',
      source: record.source ?? null,
      analyzedBy: record.analyzedBy ?? null,
      isMock: record.isMock ?? null,
    };
  }

  export function adaptAIHistory(records = []) {
    if (!Array.isArray(records)) {
      return [];
    }

    return records
      .map(adaptAIRecord)
      .filter(Boolean);
  }

  // Include both ML anomalies and elevated risk readings.
  export function adaptAIAlerts(records = []) {
    return adaptAIHistory(records).filter(
      (record) =>
        record.isAnomaly === true ||
        record.severity === 'Warning' ||
        record.severity === 'Critical'
    );
  }
