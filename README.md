# Kids Activities

Nine activity services (chess, guitar, swimming, karate, freestyle dance,
basketball, tennis, badminton, piano), an API gateway and a small web frontend.
Plain Node.js 20, no npm dependencies. Each component has its own Dockerfile.

```
Browser -> frontend (nginx :80) -> gateway (:4000) -> <activity>:3000
```

## Run locally with Docker

```bash
docker compose up --build
# open http://localhost:8080
```

## Run tests

```bash
npm test                       # all services and the gateway
cd services/chess && npm test  # one service
```

## API (through the gateway)

| Method | Path                      | Purpose                    |
|--------|---------------------------|----------------------------|
| GET    | /api/activities           | List the nine activities   |
| GET    | /api/<activity>/classes   | Classes and spots taken    |
| POST   | /api/<activity>/enroll    | `{childName, age, classId}`|

Sign-ups are stored in MySQL. The gateway only exposes the classes and
enroll routes, so there is no public list of enrolled children.

## Database

Each activity service owns its own database (`chess_db`, `guitar_db`, ...) with
one `enrollments` table, created automatically at startup. Locally all nine
databases live on a single MySQL 8.4 container (data kept in the `mysqldata`
volume); in AWS this maps to one RDS for MySQL instance with a database per
service, or one instance per service if you want full isolation.

- A service reads `DATABASE_URL` (`mysql://user:password@host:3306/dbname`).
  Without it, the service falls back to in-memory storage (used by the unit tests).
- `GET /ready` checks the database connection; `GET /health` only checks that
  the process is up. Use `/ready` for Kubernetes readiness probes and
  load balancer target checks.
- Set real passwords: `cp .env.example .env` and edit it. The init script only
  runs when the volume is first created, so run `docker compose down -v` after
  changing database names or passwords.
- Inspect data: `docker compose exec mysql mysql -ukids -p chess_db -e "select * from enrollments"`

## Change or add an activity

Edit the `activities` list in `scripts/generate-services.js`, then run
`npm run generate`. It rebuilds every service from `template/`, the gateway
list and `docker-compose.yml`.

## CI/CD (GitHub Actions)

`.github/workflows/ci.yml`:

1. `detect-changes` finds which components changed (`scripts/changed-services.sh`).
   A change to `template/`, `scripts/` or the workflow rebuilds everything.
2. `build-test-push` runs once per changed component in parallel: unit tests
   plus database tests against a real MySQL service container, Docker build, and on `main` a push to GitHub Container Registry as
   `ghcr.io/<owner>/<repo>/<component>:latest` and `:<commit sha>`.

Pull requests build and test but do not push.
