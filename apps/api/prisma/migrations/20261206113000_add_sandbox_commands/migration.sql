CREATE TYPE "SandboxCommandStatus" AS ENUM ('QUEUED', 'RUNNING', 'CANCELLING', 'COMPLETED', 'FAILED', 'KILLED');

CREATE TABLE "SandboxCommand" (
    "id" TEXT NOT NULL,
    "command" TEXT NOT NULL,
    "status" "SandboxCommandStatus" NOT NULL DEFAULT 'QUEUED',
    "output" TEXT NOT NULL DEFAULT '',
    "outputTruncated" BOOLEAN NOT NULL DEFAULT false,
    "exitCode" INTEGER,
    "errorMessage" TEXT,
    "timeoutMs" INTEGER NOT NULL DEFAULT 60000,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "sandboxId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SandboxCommand_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SandboxCommand_sandboxId_createdAt_idx" ON "SandboxCommand"("sandboxId", "createdAt");
CREATE INDEX "SandboxCommand_status_idx" ON "SandboxCommand"("status");

ALTER TABLE "SandboxCommand" ADD CONSTRAINT "SandboxCommand_sandboxId_fkey"
    FOREIGN KEY ("sandboxId") REFERENCES "Sandbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
