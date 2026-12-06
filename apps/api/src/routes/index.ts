import {Router} from "express";

import healthRoutes from "./health.routes.js";
import authRoutes from "./auth.routes.js";
import projectRoutes from "./project.routes.js";
import sandboxRoutes from "./sandbox.routes.js";
import jobRoutes from "./job.routes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/projects", projectRoutes);
router.use("/sandboxes", sandboxRoutes);
router.use("/jobs", jobRoutes);

export default router;