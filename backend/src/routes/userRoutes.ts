import { Router } from "express";
import {
  getPreferences,
  updatePreferences,
  getAnalytics,
  deleteAccount,
  exportMyData,
  getProfile,
  unsubscribeDigestGet,
  unsubscribeDigestPost,
  sendDigestPreview,
} from "../controllers/userController";
import { requireAuth } from "../middleware/authMiddleware";
import { emailRateLimiter } from "../middleware/rateLimiters";

const router = Router();

// Public stateless HMAC one-click unsubscribe endpoints (require no login cookie).
router.get("/digest/unsubscribe", unsubscribeDigestGet);
router.post("/digest/unsubscribe", unsubscribeDigestPost);

router.use(requireAuth);

router.get("/preferences", getPreferences);
router.post("/preferences", updatePreferences);
router.post("/digest/preview", emailRateLimiter, sendDigestPreview);
router.get("/analytics", getAnalytics);
router.get("/profile", getProfile);
router.get("/export", exportMyData);
router.delete("/account", deleteAccount);

export default router;
