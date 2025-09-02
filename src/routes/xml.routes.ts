// src/routes/xml.routes.ts
import { Router } from "express";
import multer from "multer";
import { audit } from "../middlewares/audit";

import {
    uploadXml,
    countUsersByFile,
    exportXml,
    listVersions,
    getJson,
    getUsers,
    updateUsers,
    updateConfig,
    getSchema,
    getRecords,
    updateRecords,
    listFiles,
    listServiceTypes,
} from "../controllers/xml.controller";

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
});

const router = Router();

/* === Write actions (มี audit) === */
router.post("/upload", upload.single("file"), audit("IMPORT_XML"), uploadXml);
router.put("/:fileId/users", audit("UPDATE_USERS", req => req.params.fileId), updateUsers);
router.put("/:fileId/config", audit("UPDATE_CONFIG", req => req.params.fileId), updateConfig);
router.put("/:fileId/records", audit("UPDATE_RECORDS", req => req.params.fileId), updateRecords);

/* === Read actions === */
router.get("/:fileId/count", countUsersByFile);
router.get("/:fileId/export", audit("EXPORT_XML", req => req.params.fileId), exportXml);
router.get("/:fileId/versions", listVersions);
router.get("/:fileId/json", getJson);
router.get("/:fileId/users", getUsers);
router.get("/:fileId/schema", getSchema);
router.get("/:fileId/records", getRecords);

router.get("/services", listServiceTypes);      
router.get("/service-types", listServiceTypes);  
router.get("/files", listFiles);

export default router;
