# Worker

Background worker for CodeDock. It consumes BullMQ jobs from the `sandbox`
queue and manages Docker containers for sandboxes.

## How it fits together

```
API (producer)                          Worker (consumer)
POST /projects/:id/sandboxes  ──add──▶  sandbox.create  ──▶  Docker container
POST /sandboxes/:id/start     ──add──▶  sandbox.start   ──▶  docker start
POST /sandboxes/:id/stop      ──add──▶  sandbox.stop    ──▶  docker stop
POST /sandboxes/:id/commands  ──add──▶  sandbox.command ──▶  Docker exec
WS   /sandboxes/:id/terminal ─────────▶  Docker exec shell (xterm.js)
DELETE /sandboxes/:id         ──add──▶  sandbox.delete  ──▶  docker rm + DB row
POST /jobs/test               ──add──▶  test            ──▶  log + result
```

- Queue name: `sandbox`
- Job names: `sandbox.create`, `sandbox.start`, `sandbox.stop`,
  `sandbox.delete`, `sandbox.command`, `sandbox.files`, `test`
- Interactive terminal WebSocket: port `4001` by default (`TERMINAL_PORT`)
- Browser origins for WebSocket auth: `WEB_ORIGINS` (default `http://localhost:3000`)
- Redis: `REDIS_URL`
- Postgres: `DATABASE_URL`

## How a sandbox is provisioned

1. The API creates a `Sandbox` row with status `CREATING`.
2. The API enqueues a `sandbox.create` job with the sandbox id.
3. The worker pulls the runtime image if needed.
4. It creates a container named `codedock-sandbox-<sandboxId>`.
5. It starts the container and saves `containerId`, `image`, and status
   `RUNNING` on the sandbox row.
6. Failures are written to `status = FAILED` and `errorMessage`.

The container runs a portable shell keepalive in `/workspace`, so it stays
alive until the sandbox is stopped or deleted. Deleting a project also queues
deletion for all of its sandbox containers before the project row is removed.

## Run locally

Docker must be running and reachable through the local socket. Docker Desktop
is detected automatically on Windows and macOS.

```sh
docker compose up -d
pnpm --filter api dev
pnpm --filter worker dev
```

The configured image (`SANDBOX_IMAGE`) is pulled automatically on first use.

## Sandbox API flow

Register or log in first and use the returned token:

```sh
curl -X POST http://localhost:4000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Worker Test","email":"worker-test@example.com","password":"Password123!"}'
```

Create a project and a sandbox:

```sh
curl -X POST http://localhost:4000/api/v1/projects \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"My Project"}'

curl -X POST http://localhost:4000/api/v1/projects/<projectId>/sandboxes \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Dev Sandbox"}'
```

Poll the sandbox until its status is `RUNNING`:

```sh
curl http://localhost:4000/api/v1/sandboxes/<sandboxId> \
  -H "Authorization: Bearer <token>"
```

Start, stop, and delete:

```sh
curl -X POST http://localhost:4000/api/v1/sandboxes/<sandboxId>/start \
  -H "Authorization: Bearer <token>"

curl -X POST http://localhost:4000/api/v1/sandboxes/<sandboxId>/stop \
  -H "Authorization: Bearer <token>"

curl -X DELETE http://localhost:4000/api/v1/sandboxes/<sandboxId> \
  -H "Authorization: Bearer <token>"
```

Execute a command in the running sandbox (the timeout defaults to 60 seconds and
is capped at 5 minutes):

```sh
curl -X POST http://localhost:4000/api/v1/sandboxes/<sandboxId>/commands \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"command":"ls -la /workspace","timeoutMs":30000}'

curl http://localhost:4000/api/v1/sandboxes/<sandboxId>/commands/<commandId> \
  -H "Authorization: Bearer <token>"

curl -X POST http://localhost:4000/api/v1/sandboxes/<sandboxId>/commands/<commandId>/kill \
  -H "Authorization: Bearer <token>"
```

Command output is combined stdout/stderr and capped at 1 MiB per command.

Sandbox files are managed by `sandbox.files` jobs in the worker. The API
provides authenticated endpoints to list, read, write, create, delete, upload,
and download files relative to `/workspace`. Paths cannot escape that folder
or traverse symbolic links. Browser editing is limited to 1 MB per file, and
uploads/downloads are limited to 10 MB.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/sandboxes/:id/files?path=` | List a folder |
| `GET` | `/api/v1/sandboxes/:id/files/content?path=` | Read a text file |
| `PUT` | `/api/v1/sandboxes/:id/files/content` | Write a text file |
| `POST` | `/api/v1/sandboxes/:id/files` | Create a file or folder |
| `DELETE` | `/api/v1/sandboxes/:id/files` | Delete a file or folder |
| `PATCH` | `/api/v1/sandboxes/:id/files` | Rename a file or folder |
| `POST` | `/api/v1/sandboxes/:id/files/upload?path=&name=` | Upload a file |
| `GET` | `/api/v1/sandboxes/:id/files/download?path=` | Download a file |

The sandbox detail page also opens an interactive xterm.js shell over a
WebSocket served by this worker. The browser requests a short-lived, single-use
ticket through the authenticated API before connecting. Set `WEB_ORIGINS` in
the worker environment to the allowed frontend origins, and set
`TERMINAL_WS_URL` in the API environment to the browser-reachable worker URL.
The WebSocket listener is separate from the BullMQ worker and uses the same
Docker, Redis, and database configuration.

You can also queue a simple test job with `POST /api/v1/jobs/test`.

## Docker runtime settings

Set these in `apps/worker/.env`:

| Variable | Default | Description |
| --- | --- | --- |
| `SANDBOX_IMAGE` | `alpine:3.20` | Image used for sandbox containers |
| `SANDBOX_MEMORY_MB` | `512` | Memory limit per container |
| `SANDBOX_CPUS` | `1` | CPU limit per container |
| `SANDBOX_PIDS_LIMIT` | `256` | Process limit per container |
| `SANDBOX_NETWORK` | `none` | Docker network mode (`none` is isolated) |
| `WORKER_CONCURRENCY` | `5` | Jobs processed in parallel |

`DOCKER_HOST` is respected if set; otherwise the local Docker socket is used.

## Prisma client

The schema lives in `apps/api/prisma/schema.prisma` and generates two clients:
one for the API and one for this worker. Regenerate both after schema changes:

```sh
pnpm --filter worker db:generate
```
