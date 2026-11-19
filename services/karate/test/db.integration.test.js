'use strict';
// Runs against a real MySQL only when TEST_DATABASE_URL is set (CI does this).
const test = require('node:test');
const assert = require('node:assert');

const url = process.env.TEST_DATABASE_URL;

test('mysql repository stores, counts and enforces capacity', { skip: !url && 'TEST_DATABASE_URL not set' }, async () => {
  const { createMysqlRepository } = require('../src/db');
  const repo = createMysqlRepository(url);
  const classId = `itest-${Date.now()}`;

  await repo.init();
  await repo.init(); // safe to run twice
  assert.ok(await repo.ping());

  const first = await repo.create({ childName: 'Asha', age: 7, classId }, 2);
  assert.ok(first.id);
  await repo.create({ childName: 'Ravi', age: 8, classId }, 2);
  assert.strictEqual(await repo.create({ childName: 'Mia', age: 7, classId }, 2), null);

  // A second connection sees the same data: it is stored in the database.
  const other = createMysqlRepository(url);
  assert.strictEqual((await other.countsByClass())[classId], 2);

  await other.close();
  await repo.close();
});

test('mysql repository never over-fills under concurrent sign-ups', { skip: !url && 'TEST_DATABASE_URL not set' }, async () => {
  const { createMysqlRepository } = require('../src/db');
  const repo = createMysqlRepository(url);
  const classId = `race-${Date.now()}`;
  await repo.init();

  const results = await Promise.all(
    Array.from({ length: 10 }, (_, i) => repo.create({ childName: `Kid ${i}`, age: 7, classId }, 3))
  );
  assert.strictEqual(results.filter(Boolean).length, 3);
  await repo.close();
});
