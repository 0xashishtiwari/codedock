import { Router } from "express";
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
router.post("/:id/terminal-ticket", createSandboxTerminalTicket);
router.delete("/:id", deleteSandbox);

export default router;
