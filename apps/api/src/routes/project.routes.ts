import { Router } from "express";
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from "../controllers/project.controller.js";
import {
  createSandbox,
  listSandboxes,
} from "../controllers/sandbox.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

router.use(authenticate);

router.post("/", createProject);
router.get("/", listProjects);
router.post("/:projectId/sandboxes", createSandbox);
router.get("/:projectId/sandboxes", listSandboxes);
router.get("/:id", getProject);
router.patch("/:id", updateProject);
router.delete("/:id", deleteProject);

export default router;
