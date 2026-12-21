const path = require('node:path');
const assets = require('swagger-ui-dist').getAbsoluteFSPath();
const spec = require('./openapi');

// Serve only the two assets we use, not the distribution's example application.
module.exports = function registerDocs(app) {
  app.get('/api-docs.json', (req, res) => res.json(spec));
  for (const file of ['swagger-ui.css', 'swagger-ui-bundle.js']) {
    app.get('/api-docs/' + file, (req, res) => res.sendFile(path.join(assets, file)));
  }
  app.get('/api-docs/init.js', (req, res) => res.type('js').send(`
    SwaggerUIBundle({
      dom_id: '#swagger-ui',
      url: '/api-docs.json',
      supportedSubmitMethods: [],
      tryItOutEnabled: false,
      persistAuthorization: false,
      queryConfigEnabled: false,
      validatorUrl: null,
      deepLinking: true,
      filter: true,
      defaultModelsExpandDepth: -1,
      plugins: [() => ({
        wrapComponents: {
          authorizeBtn: () => () => null,
          authorizeOperationBtn: () => () => null
        }
      })]
    });
  `));
  app.get('/api-docs', (req, res) => {
    res.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'");
    res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>EcoFlow AI API Documentation</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="/api-docs/swagger-ui.css">
  <style>
    body { margin:0; background:#f8fafc; border-top:5px solid #0f766e }
    .swagger-ui .info .title { color:#12324a; font-size:clamp(24px,4vw,36px) }
    .swagger-ui .info { margin:28px 0 }
    .swagger-ui .info a { color:#0f766e; font-weight:600 }
    .swagger-ui .scheme-container, .swagger-ui .authorization__btn { display:none }
  </style>
</head>
<body>
  <main id="swagger-ui"></main>
  <script src="/api-docs/swagger-ui-bundle.js"></script>
  <script src="/api-docs/init.js"></script>
</body>
</html>`);
  });
};
