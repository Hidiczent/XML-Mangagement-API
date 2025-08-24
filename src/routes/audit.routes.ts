// src/routes/audit.routes.ts
import { Router } from "express";
import * as ctrl from "../controllers/audit.controller";

const router = Router();

console.log("[ROUTER] audit.routes loaded");

// ping เพื่อยืนยัน base path /api/audit
router.get("/_ping", (_req, res) => {
  console.log("[AUDIT] /_ping hit");
  res.json({ ok: true, where: "audit.routes" });
});

router.get("/logs", ctrl.getLogs);
router.post("/logs", ctrl.postLog);
router.get("/users", ctrl.getUsers);

export default router;
