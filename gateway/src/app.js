'use strict';
const http = require('http');
const activities = require('../activities.json');

const known = new Map(activities.map((a) => [a.slug, a]));

// Where a service lives. In Docker/Kubernetes the service name is its DNS name.
// Override with e.g. CHESS_URL=http://chess.internal:3000
function targetFor(slug) {
  const envKey = `${slug.toUpperCase().replace(/-/g, '_')}_URL`;
  return new URL(process.env[envKey] || `http://${slug}:3000`);
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(data);
}

function createServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { status: 'ok', service: 'gateway' });
    }

    if (req.method === 'GET' && url.pathname === '/api/activities') {
      return sendJson(res, 200, { activities });
    }

    // Only two public routes per activity. Anything else (such as a list of
    // enrolled children) is never reachable from the internet.
    //   GET  /api/<slug>/classes -> http://<slug>:3000/classes
    //   POST /api/<slug>/enroll  -> http://<slug>:3000/enroll
    const match = url.pathname.match(/^\/api\/([a-z-]+)(\/classes|\/enroll)$/);
    const allowed = match && ((match[2] === '/classes' && req.method === 'GET') ||
                              (match[2] === '/enroll' && req.method === 'POST'));
    if (!match || !allowed || !known.has(match[1])) {
      return sendJson(res, 404, { error: 'unknown route' });
    }

    const target = targetFor(match[1]);
    const proxyReq = http.request(
      {
        hostname: target.hostname,
        port: target.port || 80,
        path: (match[2] || '/') + url.search,
        method: req.method,
        headers: { ...req.headers, host: target.host },
        timeout: 5000,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('timeout', () => proxyReq.destroy(new Error('upstream timeout')));
    proxyReq.on('error', () => {
      if (!res.headersSent) sendJson(res, 502, { error: `${match[1]} service unavailable` });
    });
    req.pipe(proxyReq);
  });
}

module.exports = { createServer };
