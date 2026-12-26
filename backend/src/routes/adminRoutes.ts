import { Router } from "express";
import {
  deleteUser,
  getAuditLog,
  getOverview,
  getSystemStatus,
  getUserDetail,
  listUsers,
  resetUserQuota,
  sendPolicyUpdateEmailBroadcast,
  setUserSuspended,
  signOutUser,
} from "../controllers/adminController";
import { requireAdmin, requireAuth } from "../middleware/authMiddleware";

const router = Router();

// Every admin route: a valid, unrevoked session whose current email is on the server's
// ADMIN_EMAILS allow-list. Anyone else gets the same 404 as an unknown route.
router.use(requireAuth, requireAdmin);

router.get("/overview", getOverview);
router.get("/users", listUsers);
router.get("/users/:id", getUserDetail);
router.post("/users/:id/suspend", setUserSuspended);
router.post("/users/:id/sign-out", signOutUser);
router.post("/users/:id/reset-quota", resetUserQuota);
router.delete("/users/:id", deleteUser);
router.get("/audit-log", getAuditLog);
router.get("/system", getSystemStatus);
router.post("/emails/policy-update", sendPolicyUpdateEmailBroadcast);

export default router;
