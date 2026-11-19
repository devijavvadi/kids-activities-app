'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { createServer } = require('../src/app');

const listen = (server) =>
  new Promise((resolve) => server.listen(0, () => resolve(server.address().port)));

test('lists all nine activities', async () => {
  const gw = createServer();
  const port = await listen(gw);
  const body = await (await fetch(`http://127.0.0.1:${port}/api/activities`)).json();
  assert.strictEqual(body.activities.length, 9);
  gw.close();
});

test('proxies to a service and strips the prefix', async () => {
  const upstream = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ path: req.url }));
  });
  const upPort = await listen(upstream);
  process.env.CHESS_URL = `http://127.0.0.1:${upPort}`;

  const gw = createServer();
  const port = await listen(gw);
  const body = await (await fetch(`http://127.0.0.1:${port}/api/chess/classes`)).json();
  assert.strictEqual(body.path, '/classes');

  gw.close();
  upstream.close();
});

test('returns 404 for unknown activity and 502 when service is down', async () => {
  const gw = createServer();
  const port = await listen(gw);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/api/cricket/classes`)).status, 404);
  process.env.TENNIS_URL = 'http://127.0.0.1:1';
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/api/tennis/classes`)).status, 502);
  gw.close();
});

test('does not expose enrollments or other service routes', async () => {
  const gw = createServer();
  const port = await listen(gw);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/api/chess/enrollments`)).status, 404);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/api/chess/ready`)).status, 404);
  assert.strictEqual((await fetch(`http://127.0.0.1:${port}/api/chess/enroll`)).status, 404); // wrong method
  gw.close();
});
