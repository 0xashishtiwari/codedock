import { Router } from "express";
import {
  enqueueTestJob,
  getJobStatus,
} from "../controllers/job.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

router.use(authenticate);

router.post("/test", enqueueTestJob);
router.get("/:id", getJobStatus);

export default router;
