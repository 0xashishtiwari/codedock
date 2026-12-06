-- AlterTable
ALTER TABLE "Sandbox" ADD COLUMN     "containerId" TEXT,
ADD COLUMN     "errorMessage" TEXT,
ADD COLUMN     "image" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Sandbox_containerId_key" ON "Sandbox"("containerId");
