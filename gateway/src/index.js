'use strict';
const { createServer } = require('./app');

const port = Number(process.env.PORT) || 4000;
const server = createServer();

server.listen(port, () => console.log(`gateway listening on port ${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
