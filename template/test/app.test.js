'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createServer } = require('../src/app');
const { createMemoryRepository } = require('../src/db');
const config = require('../config.json');

function start() {
  return new Promise((resolve) => {
    const server = createServer(config, createMemoryRepository());
    server.listen(0, () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const post = (base, payload) =>
  fetch(`${base}/enroll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

test('health and readiness respond ok', async () => {
  const { server, base } = await start();
  assert.strictEqual((await fetch(`${base}/health`)).status, 200);
  assert.strictEqual((await fetch(`${base}/ready`)).status, 200);
  server.close();
});

test('lists classes', async () => {
  const { server, base } = await start();
  const body = await (await fetch(`${base}/classes`)).json();
  assert.strictEqual(body.activity, config.title);
  assert.ok(body.classes.length > 0);
  server.close();
});

test('enrolls a child and rejects bad input', async () => {
  const { server, base } = await start();
  const cls = config.classes[0];

  assert.strictEqual((await post(base, { childName: 'Asha', age: cls.minAge, classId: cls.id })).status, 201);
  assert.strictEqual((await post(base, { age: cls.minAge, classId: cls.id })).status, 400);
  assert.strictEqual((await post(base, { childName: 'Asha', age: cls.minAge, classId: 'nope' })).status, 404);
  assert.strictEqual((await post(base, { childName: 'Asha', age: cls.maxAge + 1, classId: cls.id })).status, 422);
  server.close();
});

test('returns 409 once a class is full', async () => {
  const { server, base } = await start();
  const cls = config.classes[0];
  for (let i = 0; i < cls.capacity; i++) {
    assert.strictEqual((await post(base, { childName: `Kid ${i}`, age: cls.minAge, classId: cls.id })).status, 201);
  }
  assert.strictEqual((await post(base, { childName: 'One more', age: cls.minAge, classId: cls.id })).status, 409);
  const body = await (await fetch(`${base}/classes`)).json();
  assert.strictEqual(body.classes[0].enrolled, cls.capacity);
  server.close();
});

test('does not expose a public list of enrolled children', async () => {
  const { server, base } = await start();
  assert.strictEqual((await fetch(`${base}/enrollments`)).status, 404);
  server.close();
});
