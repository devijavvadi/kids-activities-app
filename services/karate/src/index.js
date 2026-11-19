'use strict';
const { createServer } = require('./app');
const { createRepository } = require('./db');
const config = require('../config.json');

const port = Number(process.env.PORT) || 3000;
const repo = createRepository();

// The database container can take a few seconds to accept connections.
async function connectWithRetry(attempts = 15) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await repo.init();
      return;
    } catch (err) {
      console.error(`database not ready (${i}/${attempts}): ${err.message}`);
      if (i === attempts) throw err;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

async function main() {
  await connectWithRetry();
  const server = createServer(config, repo);
  server.listen(port, () => {
    console.log(`${config.slug} service listening on port ${port} (storage: ${repo.kind})`);
  });

  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => {
      console.log(`${signal} received, shutting down`);
      server.close(async () => {
        await repo.close();
        process.exit(0);
      });
    });
  }
}

main().catch((err) => {
  console.error('failed to start:', err.message);
  process.exit(1);
});
