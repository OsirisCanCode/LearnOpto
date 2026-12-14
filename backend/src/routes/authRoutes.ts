import { Router } from "express";
import {
  logout,
  googleLoginRedirect,
  googleCallback,
  githubLoginRedirect,
  githubCallback,
  me,
  logoutEverywhere,
} from "../controllers/authController";
import { optionalAuth, requireAuth } from "../middleware/authMiddleware";

const router = Router();

// Signed-out visitors get 200 { user: null } so public pages don't log a 401 on every load.
router.get("/me", optionalAuth, me);
router.post("/logout", logout);
router.post("/logout-all", requireAuth, logoutEverywhere);
router.get("/google/login", googleLoginRedirect);
router.get("/google/callback", googleCallback);
router.get("/github/login", githubLoginRedirect);
router.get("/github/callback", githubCallback);

export default router;
