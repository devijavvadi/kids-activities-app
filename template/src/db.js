'use strict';
const { randomUUID } = require('crypto');

// In-memory repository: used when DATABASE_URL is not set (unit tests, quick local runs).
function createMemoryRepository() {
  const rows = [];
  return {
    kind: 'memory',
    async init() {},
    async ping() { return true; },
    async countsByClass() {
      const counts = {};
      for (const r of rows) counts[r.classId] = (counts[r.classId] || 0) + 1;
      return counts;
    },
    // Returns the saved enrollment, or null when the class is already full.
    async create({ childName, age, classId }, capacity) {
      const taken = rows.filter((r) => r.classId === classId).length;
      if (taken >= capacity) return null;
      const row = { id: randomUUID(), childName, age, classId, createdAt: new Date().toISOString() };
      rows.push(row);
      return row;
    },
    async close() {},
  };
}

// MySQL repository: used when DATABASE_URL is set (mysql://user:pass@host:3306/dbname).
function createMysqlRepository(connectionString) {
  const mysql = require('mysql2/promise'); // loaded only when a database is configured
  const pool = mysql.createPool({
    uri: connectionString,
    connectionLimit: 5,
    timezone: 'Z', // store and read timestamps as UTC
  });

  return {
    kind: 'mysql',

    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS enrollments (
          id          CHAR(36)         NOT NULL PRIMARY KEY,
          child_name  VARCHAR(80)      NOT NULL,
          age         TINYINT UNSIGNED NOT NULL,
          class_id    VARCHAR(64)      NOT NULL,
          created_at  TIMESTAMP(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          INDEX enrollments_class_idx (class_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    },

    async ping() {
      await pool.query('SELECT 1');
      return true;
    },

    async countsByClass() {
      const [rows] = await pool.query(
        'SELECT class_id, COUNT(*) AS n FROM enrollments GROUP BY class_id'
      );
      return Object.fromEntries(rows.map((r) => [r.class_id, Number(r.n)]));
    },

    // A named lock per class makes "check capacity, then insert" safe when
    // several replicas of this service sign children up at the same moment.
    // The lock belongs to one connection, so we hold that connection throughout.
    async create({ childName, age, classId }, capacity) {
      const conn = await pool.getConnection();
      const lockName = `enroll:${classId}`;
      let locked = false;
      try {
        const [[lock]] = await conn.query('SELECT GET_LOCK(?, 5) AS got', [lockName]);
        if (Number(lock.got) !== 1) throw new Error('could not get enrollment lock');
        locked = true;

        const [[count]] = await conn.query(
          'SELECT COUNT(*) AS n FROM enrollments WHERE class_id = ?',
          [classId]
        );
        if (Number(count.n) >= capacity) return null;

        const row = { id: randomUUID(), childName, age, classId, createdAt: new Date() };
        await conn.query(
          'INSERT INTO enrollments (id, child_name, age, class_id, created_at) VALUES (?, ?, ?, ?, ?)',
          [row.id, row.childName, row.age, row.classId, row.createdAt]
        );
        return { ...row, createdAt: row.createdAt.toISOString() };
      } finally {
        if (locked) await conn.query('SELECT RELEASE_LOCK(?)', [lockName]).catch(() => {});
        conn.release();
      }
    },

    async close() {
      await pool.end();
    },
  };
}

function createRepository() {
  return process.env.DATABASE_URL
    ? createMysqlRepository(process.env.DATABASE_URL)
    : createMemoryRepository();
}

module.exports = { createRepository, createMemoryRepository, createMysqlRepository };
