import express, { Router } from "express";
import {
  createSandboxFile,
  deleteSandboxFile,
  downloadSandboxFile,
  listSandboxFiles,
  renameSandboxFile,
  readSandboxFile,
  uploadSandboxFile,
  writeSandboxFile,
} from "../controllers/sandbox-file.controller.js";
import {
  deleteSandbox,
  getSandbox,
  startSandbox,
  stopSandbox,
} from "../controllers/sandbox.controller.js";
import {
  createSandboxCommand,
  getSandboxCommand,
  killSandboxCommand,
} from "../controllers/sandbox-command.controller.js";
import { createSandboxTerminalTicket } from "../controllers/sandbox-terminal.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

router.use(authenticate);

router.get("/:id", getSandbox);
router.post("/:id/start", startSandbox);
router.post("/:id/stop", stopSandbox);
router.post("/:id/commands", createSandboxCommand);
router.get("/:id/commands/:commandId", getSandboxCommand);
router.post("/:id/commands/:commandId/kill", killSandboxCommand);
router.get("/:id/files", listSandboxFiles);
router.post("/:id/files", createSandboxFile);
router.delete("/:id/files", deleteSandboxFile);
router.patch("/:id/files", renameSandboxFile);
router.get("/:id/files/content", readSandboxFile);
router.put("/:id/files/content", writeSandboxFile);
router.post(
  "/:id/files/upload",
  express.raw({ type: "application/octet-stream", limit: "10mb" }),
  uploadSandboxFile,
);
router.get("/:id/files/download", downloadSandboxFile);
router.post("/:id/terminal-ticket", createSandboxTerminalTicket);
router.delete("/:id", deleteSandbox);

export default router;
