// Static OpenAPI 3.0 contract. No live records, secrets or provider configuration.
const mlDocs = 'https://ecoflow-ai-ml.onrender.com/docs';
const admin = 'System Administrator';
const staff = ['ETP Operator', 'ETP Supervisor', 'Factory Manager'];
const everyone = [...staff, admin].join(', ');
const writers = [staff[0], staff[1], admin].join(', ');
const string = { type: 'string' };
const bool = { type: 'boolean' };
const integer = { type: 'integer' };
const time = { type: 'string', format: 'date-time' };
const id = { type: 'string', pattern: '^[0-9a-fA-F]{24}$', example: '000000000000000000000001' };
const email = { type: 'string', format: 'email', example: 'operator@example.invalid' };
const password = { type: 'string', format: 'password', writeOnly: true };
const newPassword = { ...password, minLength: 12, description: 'At least 12 characters after trimming, at most 72 bytes.' };
const choice = (...values) => ({ type: 'string', enum: values });
const ref = name => ({ $ref: '#/components/schemas/' + name });
const array = items => ({ type: 'array', items });
const object = (properties, required) => ({
  type: 'object', properties, ...(required && { required })
});
const message = object({ message: string }, ['message']);
const timestamps = { createdAt: time, updatedAt: time };
const person = { name: string, email, role: choice(...staff, admin) };
const actor = { oneOf: [id, object({ _id: id, ...person })] };
const source = choice('manual', 'simulated', 'sensor');
const stage = choice('inlet', 'treatment', 'outlet', 'unspecified');
const measurements = {
  ph: { type: 'number', minimum: 0, maximum: 14, example: 7.2 },
  temperature: { type: 'number', minimum: -10, maximum: 100, description: 'Degrees Celsius', example: 28 },
  turbidity: { type: 'number', minimum: 0, description: 'NTU', example: 10 }
};
const reading = object({ _id: id, factoryId: id, recordedBy: actor, ...measurements,
  recordedAt: time, stage, source, ...timestamps });
const analysis = {
  _id: id, factoryId: id, readingId: { oneOf: [{ ...id, nullable: true }, ref('Reading')] },
  analyzedBy: actor, ...measurements, source, isAnomaly: { ...bool, example: false },
  anomalyScore: { type: 'number', example: 0.2069, description: 'Raw decision score, never a confidence percentage.' },
  severity: choice('Normal', 'Warning', 'Critical'), parameters: array(string),
  explanation: string, ...timestamps
};
const state = choice('Open', 'Acknowledged', 'Resolved');
const summary = { _id: id, analysisId: id, status: state, acknowledgedAt: time, resolvedAt: time };
const plan = choice('starter', 'professional', 'enterprise');
const cycle = choice('monthly', 'yearly');
const industry = choice('Textile', 'Garment', 'Dyeing and Finishing', 'Other');
const text = { ...string, minLength: 1, maxLength: 150, description: 'Nonblank.' };
const factory = { name: text, location: text, industry };
const paymentId = { type: 'string', pattern: '^[a-f0-9]{28}$' };
const schemas = {
  Message: message,
  Account: object({ id, ...person, factoryId: id, factoryName: string }),
  Factory: object({ _id: id, ...factory, isActive: bool, createdBy: id, ...timestamps }),
  Reading: reading,
  Analysis: object(analysis),
  Alert: object({ ...analysis, workflow: object(summary) }),
  Investigation: object({ alert: object({ ...analysis, workflow: object({
    ...summary, factoryId: id, acknowledgedBy: id, resolvedBy: id, ...timestamps,
    notes: array(object({ _id: id, by: id, name: string, at: time, text: string })),
    events: array(object({ _id: id, by: id, at: time, action: choice('acknowledge', 'notes', 'resolve') }))
  }) }) }),
  Plan: object({ id: plan, name: string, description: string, price: integer, yearlyPrice: integer }),
  Receipt: object({ _id: id, factoryId: id, purchasedBy: id, plan, billingCycle: cycle,
    amountBDT: integer, reference: string, start: time, expiry: time, requestId: string }),
  SandboxTransaction: object({ _id: paymentId, plan, amount: integer, createdAt: time, paidAt: time,
    expires: time, status: choice('pending', 'successful', 'failed', 'cancelled') })
};

const paths = {};
const json = (schema, example) => ({ 'application/json': { schema, ...(example && { example }) } });
const plain = { 'text/plain': { schema: string } };
const errors = {
  400: 'Invalid request or identifier.', 401: 'Invalid credentials, expired session or inactive account or factory.',
  403: 'Role lacks permission.', 404: 'Resource unavailable in the authorized scope.',
  409: 'Conflict with existing data or workflow state.', 429: 'Too many attempts.',
  500: 'Server or persistence error.', 502: 'Invalid upstream response or upstream error.',
  503: 'Upstream service unavailable.', 504: 'Prediction service timed out.'
};
const query = (name, schema, description) => ({ name, schema, description, in: 'query' });
const pathParam = (name, schema = id) => ({ name, schema, in: 'path', required: true });
const page = [
  query('page', { ...integer, minimum: 1, default: 1 }, 'One-based page.'),
  query('limit', { ...integer, minimum: 1, default: 20 }, 'Values above 100 are capped at 100.')
];
const pagination = { success: bool, total: integer, page: integer, limit: integer };
const tags = ['Health', 'Authentication', 'Water readings', 'AI analysis', 'Investigations',
  'Factories', 'Users', 'Subscriptions', 'Payment sandbox'];

// Access and error defaults mirror the shared Express middleware.
function route(tag, method, path, summary, {
  roles = everyone, description = '', params = [], body, example, form, status = 200,
  result = ref('Message'), sample, failures = [], extra = {}, textErrors = [], successContent
} = {}) {
  const responses = {
    [status]: { description: summary, content: successContent || json(result, sample) }
  };
  const codes = [...failures, ...(roles ? [401] : []), ...(roles && roles !== everyone ? [403] : [])];
  if (tag !== 'Payment sandbox') codes.push(500);
  for (const code of codes) {
    responses[code] = { description: errors[code], content: textErrors.includes(code)
      ? plain : json(ref('Message')) };
  }
  const operation = {
    tags: [tag], summary, description: '**Access** — ' + (roles || 'Public') + '. ' + description,
    security: roles ? [{ bearerAuth: [] }] : [], parameters: params,
    responses: { ...responses, ...extra }
  };
  if (body) operation.requestBody = { required: true, content: form
    ? { 'application/x-www-form-urlencoded': { schema: body } } : json(body, example) };
  (paths[path] ||= {})[method] = operation;
}

route('Health', 'get', '/', 'Check Express availability', {
  roles: null, description: 'Process liveness only. Does not test FastAPI or run a prediction.',
  sample: { message: 'EcoFlow AI Backend is running!' }
});
route('Authentication', 'post', '/api/auth/login', 'Sign in', {
  roles: null, body: object({ email, password }, ['email', 'password']),
  description: 'Active user and active factory required. The returned JWT expires after one day.',
  result: object({ message: string, token: { ...string, description: 'Bearer JWT' }, user: ref('Account') }),
  failures: [400, 401]
});
route('Authentication', 'get', '/api/auth/me', 'Read the signed-in account', {
  result: object({ user: ref('Account') })
});
route('Authentication', 'post', '/api/auth/forgot-password', 'Request a recovery link', {
  roles: null, status: 202, body: object({ email }, ['email']),
  description: 'Generic acknowledgement even for unknown or throttled addresses. Delivery is not guaranteed. Up to 12 requests per IP and 3 per email per 15 minutes.',
  sample: { message: 'If the account is eligible, check your email for a reset link.' }
});
route('Authentication', 'post', '/api/auth/reset-password', 'Set a new password', {
  roles: null, body: object({ token: { ...string, writeOnly: true, pattern: '^[a-f0-9]{64}$' },
    password: newPassword }, ['token', 'password']),
  description: 'Single-use link valid for 15 minutes. Success invalidates previous sessions. Limit 20 attempts per IP per 15 minutes.',
  failures: [400, 429], sample: { message: 'Password updated. Sign in again.' }
});

route('Water readings', 'post', '/api/readings', 'Save an observation', {
  roles: writers, status: 201, failures: [400],
  description: 'Finite numbers or numeric strings within the indicated ranges. Defaults to server time, manual input and unspecified stage. Sensor is a source label, not a connectivity check.',
  body: object({ ...Object.fromEntries(Object.entries(measurements).map(([key, schema]) =>
    [key, { oneOf: [schema, { ...string, description: 'Numeric string within the same range.' }] }])),
    source, stage, recordedAt: time }, Object.keys(measurements)),
  example: { ph: 7.2, temperature: 28, turbidity: 10, source: 'manual', stage: 'outlet' },
  result: object({ message: string, reading: ref('Reading') })
});
route('Water readings', 'get', '/api/readings', 'List factory readings', {
  description: 'Newest observation first. Recorded user details are populated. The start cannot follow the end.',
  params: [query('from', string, 'Inclusive start date or timestamp.'),
    query('to', string, 'Inclusive end. A YYYY-MM-DD value includes the whole server-local day.'),
    query('limit', { ...integer, minimum: 1, default: 100 }, 'Capped at 500.')],
  failures: [400], result: object({ count: integer, readings: array(ref('Reading')) })
});
route('Water readings', 'get', '/api/readings/latest-by-stage', 'Latest observation per stage', {
  description: 'Missing stages return null. Historical observations without a stage remain unspecified.',
  result: object({ stages: object(Object.fromEntries(stage.enum.map(key => [key, { ...reading, nullable: true }]))) }),
  sample: { stages: { inlet: null, treatment: null, outlet: null, unspecified: null } }
});

route('AI analysis', 'post', '/api/ai/analyze', 'Analyze and save a reading', {
  roles: writers, status: 201, failures: [400, 404, 502, 503, 504],
  description: 'JSON numbers only. A linked reading must belong to the current factory and match all values and any supplied source. Otherwise the default source is manual. Only the three measurements go to FastAPI. After an interrupted response, check history before resubmitting.',
  body: object({ ...measurements, readingId: { ...id, nullable: true }, source }, Object.keys(measurements)),
  example: { ph: 3, temperature: 28, turbidity: 10, source: 'simulated' },
  result: object({ success: bool, message: string, analysis: ref('Analysis') }),
  sample: { success: true, message: 'AI analysis completed and saved.', analysis: {
    ph: 3, temperature: 28, turbidity: 10, source: 'simulated', readingId: null,
    isAnomaly: false, anomalyScore: 0.0814, severity: 'Critical', parameters: ['pH'],
    explanation: 'pH is outside the configured critical range.'
  } }
});
route('AI analysis', 'get', '/api/ai/history', 'Review saved analyses', {
  params: page, failures: [400], result: object({ ...pagination, analyses: array(ref('Analysis')) }),
  description: 'Newest first, with analyst and linked reading populated. Historical test entries may be present. Check the saved explanation before interpreting a score.'
});
route('Investigations', 'get', '/api/ai/alerts', 'List alerts and unresolved totals', {
  params: page, failures: [400],
  description: 'Includes every ML outlier or Warning/Critical result, including critical inliers. Totals span all matching records. Outstanding contains up to five recent unresolved incidents.',
  result: object({ ...pagination, alerts: array(ref('Alert')), outstanding: array(ref('Alert')),
    totals: object({ Open: integer, Acknowledged: integer, Resolved: integer, criticalUnresolved: integer }) })
});
const incident = '/api/ai/alerts/{id}';
const lookup = { params: [pathParam('id')], result: ref('Investigation'), failures: [400, 404], textErrors: [400, 404] };
route('Investigations', 'get', incident, 'Read an investigation', {
  ...lookup, description: 'Use the alert analysis ID. Eligible alerts without a workflow appear Open with empty notes and events.'
});
for (const action of ['acknowledge', 'resolve', 'notes']) {
  const note = action === 'notes';
  const resolve = action === 'resolve';
  route('Investigations', note ? 'post' : 'patch', incident + '/' + action,
    note ? 'Add an investigation note' : resolve ? 'Resolve an acknowledged incident' : 'Acknowledge an open incident', {
      ...lookup, roles: resolve ? staff[1] + ', ' + admin : writers, failures: [400, 404, 409],
      description: 'Use the analysis ID. A conflicting or repeated action returns 409. ' +
        (note ? 'Nonblank text, up to 200 notes before resolution. Use a unique request ID per note.'
          : 'No body. Actor and timestamp come from the server. Measurements and predictions remain unchanged.'),
      ...(note && {
        body: object({ text: { ...string, minLength: 1, maxLength: 1500 },
          requestId: { ...string, pattern: '^[a-fA-F0-9-]{32,36}$' } }, ['text', 'requestId']),
        example: { text: 'Repeat sample requested.', requestId: '00000000-0000-4000-8000-000000000001' },
        extra: { 400: { description: 'Invalid identifier or note.', content: { ...plain, ...json(ref('Message')) } } }
      })
    });
}

const employees = '/api/admin/users';
const employee = { name: string, email, role: choice(...staff), password: { ...password, minLength: 12 } };
const requiredEmployee = ['name', 'email', 'role'];
const userId = [pathParam('id')];
route('Users', 'get', employees, 'List accounts in the assigned factory', {
  roles: admin, result: object({ employees: array(object({ _id: id, ...person, isActive: bool, createdAt: time })) })
});
route('Users', 'post', employees, 'Add an employee to the assigned factory', {
  roles: admin, status: 201, failures: [400, 409], body: object(employee, [...requiredEmployee, 'password']),
  description: 'Email must be unique. The three employee roles exclude System Administrator.',
  result: object({ message: string, employee: object({ id, ...person, isActive: bool }) })
});
route('Users', 'patch', employees + '/{id}', 'Update an employee', {
  roles: admin, params: userId, body: object(employee, requiredEmployee), failures: [400, 404, 409],
  description: 'Supply name, email and employee role together. A new password is optional. Changing email or password invalidates previous sessions.'
});
route('Users', 'patch', employees + '/{id}/status', 'Activate or deactivate an employee', {
  roles: admin, params: userId, body: object({ isActive: bool }, ['isActive']), failures: [400, 404],
  result: object({ message: string, employee: object({ id, name: string, role: choice(...staff), isActive: bool }) })
});
route('Users', 'delete', employees + '/{id}', 'Delete an employee account', {
  roles: admin, params: userId, failures: [404], description: 'Restricted to non-administrator employees of the current factory.'
});
const factories = '/api/admin/factories';
route('Factories', 'get', factories, 'List manageable factories', {
  roles: admin, result: object({ factories: array(ref('Factory')) }),
  description: 'Assigned factory plus factories created by this administrator. Management rights do not grant operational data access.'
});
route('Factories', 'post', factories, 'Provision a factory and its administrator', {
  roles: admin, status: 201, failures: [400, 409],
  body: object({ ...factory, adminName: text, email: { ...email, maxLength: 150 }, password: newPassword },
    [...Object.keys(factory), 'adminName', 'email', 'password']),
  description: 'Creates both records together. Use a unique factory name and administrator email. The current session stays in its original factory.',
  result: object({ factory: ref('Factory') })
});
route('Factories', 'patch', factories + '/{id}', 'Update factory settings', {
  roles: admin, params: [pathParam('id', { ...id, pattern: '^[a-f0-9]{24}$' })],
  body: object({ ...factory, isActive: bool }, [...Object.keys(factory), 'isActive']),
  failures: [400, 404, 409], textErrors: [404], result: object({ factory: ref('Factory') }),
  description: 'Only the assigned factory or one created by this administrator. Cannot deactivate your own factory.'
});

const subscriptions = '/api/subscriptions';
const confirm = { plan, confirm: { type: 'boolean', enum: [true] } };
const uuid = { ...string, pattern: '^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$' };
route('Subscriptions', 'get', subscriptions, 'View plans and factory preview history', {
  description: 'Amounts in BDT. The latest ten receipts appear newest first. Active refers to the latest receipt. Older receipts default to monthly.',
  result: object({ sandbox: bool, plans: array(ref('Plan')), history: array(ref('Receipt')), active: bool })
});
route('Subscriptions', 'post', subscriptions, 'Confirm a subscription preview', {
  roles: admin, status: 201, failures: [400, 409],
  description: 'No charge. Server pricing only. Expiry is one UTC calendar month or year, clamped to month end. Reuse a requestId only for the same selection by the same buyer in the same factory. A conflicting reuse returns 409.',
  body: { ...object({ ...confirm, billingCycle: { ...cycle, default: 'monthly' }, requestId: uuid },
    ['plan', 'confirm']), additionalProperties: false },
  example: { plan: 'starter', billingCycle: 'yearly', confirm: true, requestId: '00000000-0000-4000-8000-000000000002' },
  result: object({ simulated: bool, receipt: ref('Receipt') }),
  extra: { 200: { description: 'Existing preview returned on replay.',
    content: json(object({ simulated: bool, receipt: ref('Receipt') })) } }
});

const sandbox = subscriptions + '/sandbox';
const sandboxOptions = {
  roles: admin, failures: [404, 503], textErrors: [400, 404, 503],
  extra: { 404: { description: 'Sandbox disabled, transaction unavailable or check too recent.', content: plain } }
};
route('Payment sandbox', 'get', sandbox, 'Read sandbox transaction status', {
  ...sandboxOptions, description: 'Up to 30 transactions for this factory, newest first.',
  result: object({ transactions: array(ref('SandboxTransaction')),
    active: { ...object({ _id: paymentId, plan, expires: time }), nullable: true } })
});
route('Payment sandbox', 'post', sandbox, 'Request a hosted test checkout', {
  ...sandboxOptions, status: 201, failures: [400, 502, 503],
  description: 'Sandbox only. Monthly plan price in BDT. A checkout link does not confirm a transaction.',
  body: { ...object(confirm, ['plan', 'confirm']), additionalProperties: false },
  result: object({ checkout: { ...string, format: 'uri' } })
});
route('Payment sandbox', 'post', sandbox + '/{id}/check', 'Reconcile a sandbox transaction', {
  ...sandboxOptions, params: [pathParam('id', paymentId)], successContent: plain,
  description: 'Factory-scoped, with a 15-second cooldown. Check history for the resulting status.',
  extra: { ...sandboxOptions.extra, 202: { description: 'Verification pending.', content: plain } }
});
route('Payment sandbox', 'post', sandbox + '/notify/{kind}', 'Receive a sandbox notification', {
  ...sandboxOptions, roles: null, failures: [400, 503], successContent: plain,
  params: [pathParam('kind', choice('ipn', 'success', 'fail', 'cancel'))], form: true,
  description: 'Provider callback only. No bearer token. The server independently verifies the transaction. IPN returns 200 or 503. Browser callbacks redirect to the plans page.',
  body: object({ tran_id: paymentId }, ['tran_id']),
  extra: { ...sandboxOptions.extra, 303: { description: 'Redirect to plans.',
    headers: { Location: { schema: { ...string, format: 'uri' } } } },
    413: { description: 'Form body exceeds 16 KB.' } }
});

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'EcoFlow AI API Documentation',
    version: '1.0.0',
    description: [
      'Read-only reference for factory wastewater monitoring. Examples are illustrative. Request execution is disabled here.',
      'Sign in to receive a bearer JWT. Express checks the active account, role and assigned factory on protected requests. Operational records are scoped on the server.',
      'Save a reading, analyze it and follow up on the resulting alerts. Simulated input can use the same trained model. Risk severity is separate from statistical anomaly classification.',
      '[OpenAPI JSON](/api-docs.json) · [FastAPI model documentation](' + mlDocs + ')'
    ].join('\n\n')
  },
  servers: [{ url: '/', description: 'EcoFlow AI Express' }],
  tags: tags.map(name => name === 'Payment sandbox'
    ? { name, description: 'Optional SSLCOMMERZ testing only. All routes return 404 in preview mode.' } : { name }),
  paths, components: { schemas, securitySchemes: {
    bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Use the token issued at login.' }
  } }
};
