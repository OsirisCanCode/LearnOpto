import { Router } from "express";
import {
  logout,
  googleLoginRedirect,
  googleCallback,
  githubLoginRedirect,
  githubCallback,
  me,
} from "../controllers/authController";
import { requireAuth } from "../middleware/authMiddleware";

const router = Router();

router.get("/me", requireAuth, me);
router.post("/logout", logout);
router.get("/google/login", googleLoginRedirect);
router.get("/google/callback", googleCallback);
router.get("/github/login", githubLoginRedirect);
router.get("/github/callback", githubCallback);

export default router;
