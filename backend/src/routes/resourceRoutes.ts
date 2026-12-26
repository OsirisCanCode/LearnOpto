import { Router } from "express";
import {
  saveResource,
  deleteSavedResource,
  getSavedResources,
  logInteraction,
  emailResources,
} from "../controllers/resourceController";
import { requireAuth } from "../middleware/authMiddleware";
import { emailRateLimiter } from "../middleware/rateLimiters";

const router = Router();

router.post("/save", requireAuth, saveResource);
router.delete("/save/:id", requireAuth, deleteSavedResource);
router.get("/saved", requireAuth, getSavedResources);
router.post("/interaction", requireAuth, logInteraction);
router.post("/email", requireAuth, emailRateLimiter, emailResources);

export default router;
