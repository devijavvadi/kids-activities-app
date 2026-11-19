'use strict';
const http = require('http');

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data),
  });
  res.end(data);
}

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1e5) {
        reject(badRequest('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(badRequest('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function createServer(config, repo) {
  return http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');

    try {
      // Liveness: the process is up.
      if (req.method === 'GET' && pathname === '/health') {
        return send(res, 200, { status: 'ok', service: config.slug });
      }

      // Readiness: the process can reach its database.
      if (req.method === 'GET' && pathname === '/ready') {
        try {
          await repo.ping();
          return send(res, 200, { status: 'ready', database: repo.kind });
        } catch {
          return send(res, 503, { status: 'database unavailable' });
        }
      }

      if (req.method === 'GET' && pathname === '/classes') {
        const counts = await repo.countsByClass();
        const classes = config.classes.map((c) => ({ ...c, enrolled: counts[c.id] || 0 }));
        return send(res, 200, { activity: config.title, classes });
      }

      if (req.method === 'POST' && pathname === '/enroll') {
        const { childName, age, classId } = await readJson(req);
        const cls = config.classes.find((c) => c.id === classId);

        if (!childName || typeof childName !== 'string' || !childName.trim()) {
          return send(res, 400, { error: 'childName is required' });
        }
        if (childName.trim().length > 80) {
          return send(res, 400, { error: 'childName must be 80 characters or fewer' });
        }
        if (!Number.isInteger(age) || age < 3 || age > 18) {
          return send(res, 400, { error: 'age must be a whole number from 3 to 18' });
        }
        if (!cls) {
          return send(res, 404, { error: 'class not found' });
        }
        if (age < cls.minAge || age > cls.maxAge) {
          return send(res, 422, { error: `this class is for ages ${cls.minAge} to ${cls.maxAge}` });
        }

        const saved = await repo.create(
          { childName: childName.trim(), age, classId },
          cls.capacity
        );
        if (!saved) {
          return send(res, 409, { error: 'class is full' });
        }
        return send(res, 201, saved);
      }

      return send(res, 404, { error: 'not found' });
    } catch (err) {
      const status = err.status || 500;
      if (status === 500) console.error(err);
      return send(res, status, { error: status === 500 ? 'internal error' : err.message });
    }
  });
}

module.exports = { createServer };
