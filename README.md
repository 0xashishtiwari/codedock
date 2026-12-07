# CodeDock

### Cloud Development Environments, Powered by Docker

CodeDock is a Docker-powered cloud sandbox platform designed to provide isolated development environments through containers.

It enables developers to create and manage sandbox environments, execute commands, and interact with containers through a browser-based terminal. Each sandbox runs in its own container, providing an independent environment for development and experimentation.

---

## Architecture

CodeDock follows a modular architecture with separate applications for the frontend, API server, and background worker.

### High-Level Architecture

```mermaid
flowchart TB
    User([User])

    subgraph Frontend
        Web[Next.js Application]
        Terminal[Browser Terminal]
        FileExplorer[File Explorer]
    end

    subgraph Backend
        API[Express API]
        Auth[Authentication]
        Project[Project Management]
        Sandbox[Sandbox Management]
    end

    subgraph Infrastructure
        DB[(PostgreSQL)]
        Redis[(Redis)]
        Queue[BullMQ]
    end

    subgraph Execution
        Worker[Background Worker]
        Orchestrator[Sandbox Orchestrator]
        Runtime[Docker Runtime]
        Engine[Docker Engine]
        Container[Sandbox Containers]
    end

    User --> Web
    Web --> Terminal
    Web --> FileExplorer
    Web --> API

    API --> Auth
    API --> Project
    API --> Sandbox

    API --> DB
    API --> Queue
    Queue <--> Redis

    Queue --> Worker
    Worker --> Orchestrator
    Orchestrator --> Runtime
    Runtime --> Engine
    Engine --> Container

    Orchestrator --> DB
```

### Sandbox Creation Lifecycle

Sandbox creation is handled asynchronously to prevent long-running container operations from blocking API requests.

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant A as API
    participant D as PostgreSQL
    participant R as Redis / BullMQ
    participant W as Worker
    participant C as Docker Engine

    U->>F: Create sandbox
    F->>A: POST sandbox request
    A->>D: Create sandbox record
    A->>R: Enqueue creation job
    A-->>F: Return accepted response
    R->>W: Deliver job
    W->>C: Create and start container
    C-->>W: Container details
    W->>D: Update sandbox status
    F->>A: Fetch sandbox details
    A-->>F: Return sandbox information
```

### Main Components

| Component | Responsibility |
|---|---|
| Web Application | User interface and sandbox dashboard |
| API Server | Authentication, projects and sandbox APIs |
| PostgreSQL | Persistent application data |
| Redis | Job queue infrastructure |
| BullMQ | Background job processing |
| Worker | Executes sandbox lifecycle jobs |
| Sandbox Orchestrator | Coordinates sandbox operations |
| Docker Runtime | Communicates with Docker Engine |
| Docker Containers | Isolated execution environments |

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| UI | Tailwind CSS, shadcn/ui |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Queue | BullMQ |
| Queue Infrastructure | Redis |
| Containerization | Docker |
| Docker Integration | Dockerode |
| Terminal | xterm.js, WebSocket |
| Monorepo | Turborepo |
| Package Manager | pnpm |

---

## Repository Structure

CodeDock uses a pnpm workspace and Turborepo to manage applications and shared packages.

```text
codedock/
│
├── apps/
│   ├── web/                  # Next.js frontend
│   │
│   ├── api/                  # Express API server
│   │
│   └── worker/               # Background job processor
│
├── packages/                 # Shared packages
│
├── docker-compose.yml        # Local infrastructure
├── pnpm-workspace.yaml
├── turbo.json
├── package.json
└── README.md
```

---

## Core Features

### 1. Project Management

Projects provide an organizational layer for sandbox environments.

- Create projects
- Retrieve project details
- Update projects
- Delete projects
- Associate sandboxes with projects

### 2. Sandbox Management

Sandboxes represent individual development environments backed by Docker containers.

- Create and manage sandboxes
- Start and stop containers
- Retrieve sandbox details
- List project sandboxes
- Delete sandbox environments
- Manage sandbox lifecycle operations

### 3. Command Execution

Execute commands inside running sandbox containers through the Docker execution interface.

- Execute shell commands
- Capture standard output (`stdout`)
- Capture standard error (`stderr`)
- Retrieve exit codes
- Configure execution timeouts

### 4. Interactive Terminal

Access sandbox environments directly from the browser through an interactive terminal.

- Interactive shell access
- Real-time input and output
- WebSocket-based communication
- Container-specific terminal sessions

### 5. Background Job Processing

Long-running sandbox operations are delegated to a background worker.

BullMQ and Redis handle asynchronous operations such as:

- Sandbox creation
- Sandbox startup
- Sandbox shutdown
- Sandbox deletion

### 6. Filesystem Management

Manage files and directories within sandbox environments.

- Browse directories
- Create and delete files
- Read and write file contents
- Upload and download files
- Manage directory structures
- Edit files from a VS Code-style explorer on the sandbox detail page

---

## API Overview

CodeDock exposes REST APIs for project and sandbox management.

### Project APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/projects` | Create a project |
| GET | `/api/v1/projects` | List projects |
| GET | `/api/v1/projects/:id` | Retrieve project details |
| PATCH | `/api/v1/projects/:id` | Update a project |
| DELETE | `/api/v1/projects/:id` | Delete a project |

### Sandbox APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/projects/:projectId/sandboxes` | Create a sandbox |
| GET | `/api/v1/projects/:projectId/sandboxes` | List project sandboxes |
| GET | `/api/v1/sandboxes/:id` | Retrieve sandbox details |
| POST | `/api/v1/sandboxes/:id/start` | Start a sandbox |
| POST | `/api/v1/sandboxes/:id/stop` | Stop a sandbox |
| DELETE | `/api/v1/sandboxes/:id` | Delete a sandbox |

### Sandbox File APIs

All paths are relative to the sandbox's `/workspace` directory.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/sandboxes/:id/files?path=` | List files and folders |
| GET | `/api/v1/sandboxes/:id/files/content?path=` | Read a file |
| PUT | `/api/v1/sandboxes/:id/files/content` | Write a file |
| POST | `/api/v1/sandboxes/:id/files` | Create a file or folder |
| DELETE | `/api/v1/sandboxes/:id/files` | Delete a file or folder |
| PATCH | `/api/v1/sandboxes/:id/files` | Rename a file or folder |
| POST | `/api/v1/sandboxes/:id/files/upload?path=&name=` | Upload a file |
| GET | `/api/v1/sandboxes/:id/files/download?path=` | Download a file |

### Command Execution APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/sandboxes/:id/commands` | Execute a command |
| GET | `/api/v1/sandboxes/:id/commands/:commandId` | Retrieve command details |
| POST | `/api/v1/sandboxes/:id/commands/:commandId/kill` | Terminate a running command |

*The API overview describes the intended interface. Refer to the application routes for the exact implementation and request schemas.*

---

## Getting Started

### Prerequisites

Install the following tools:

- Node.js
- pnpm
- Docker Desktop or Docker Engine
- Git
- PostgreSQL
- Redis

### 1. Clone the repository

```bash
git clone https://github.com/0xashishtiwari/codedock.git

cd codedock
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment variables

Create the required environment files for the applications.

Example configuration:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/codedock"

REDIS_HOST="localhost"
REDIS_PORT="6379"
```

Refer to the individual application configurations for additional environment variables.

Never commit credentials, API keys, or production secrets.

### 4. Start infrastructure

Start PostgreSQL and Redis using Docker Compose:

```bash
docker compose up -d
```

Ensure both services are running before starting the applications.

### 5. Run database migrations

Execute Prisma commands from the workspace containing the Prisma schema:

```bash
pnpm exec prisma migrate dev
pnpm exec prisma generate
```

### 6. Start development servers

```bash
pnpm dev
```

Individual applications can also be started using the scripts defined in their respective `package.json` files.

---

## Security Considerations

Executing user-provided commands inside containers requires careful isolation.

Important security considerations include:

- Validate sandbox ownership before allowing operations.
- Apply CPU, memory, and process limits.
- Restrict container privileges.
- Validate filesystem paths to prevent directory traversal.
- Enforce command execution timeouts.
- Authenticate WebSocket terminal connections.
- Never expose the Docker socket to sandbox users.
- Restrict access between individual sandbox environments.

Docker containers provide process isolation but should not be treated as equivalent to virtual machines when executing arbitrary untrusted workloads. Stronger isolation may be required for public multi-tenant deployments.

---

## Contributing

Contributions, suggestions, and bug reports are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Commit your changes with a descriptive message.
5. Open a pull request.

For larger changes, open an issue first to discuss the proposed implementation.

---

## License

A license has not yet been added. All rights are reserved unless otherwise stated.

---

**Repository:** https://github.com/0xashishtiwari/codedock