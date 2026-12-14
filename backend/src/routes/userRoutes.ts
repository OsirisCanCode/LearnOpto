import { Router } from "express";
import { getPreferences, updatePreferences, getAnalytics, deleteAccount, exportMyData, getProfile } from "../controllers/userController";
import { requireAuth } from "../middleware/authMiddleware";

const router = Router();

router.use(requireAuth);

router.get("/preferences", getPreferences);
router.post("/preferences", updatePreferences);
router.get("/analytics", getAnalytics);
router.get("/profile", getProfile);
router.get("/export", exportMyData);
router.delete("/account", deleteAccount);

export default router;
