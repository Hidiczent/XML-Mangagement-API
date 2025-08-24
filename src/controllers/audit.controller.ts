import { Request, Response } from "express";
import {
    AuditCreateSchema,
    AuditListQuerySchema,
} from "../parsers/audit.schema";
import {
    createAuditLog,
    listAuditLogs,
    listDistinctUsers,
} from "../services/audit.service";

export async function getLogs(req: Request, res: Response) {
    try {
        const q = AuditListQuerySchema.parse(req.query);
        const result = await listAuditLogs(q);
        res.json(result);
    } catch (err: any) {
        res.status(400).json({ error: err?.message ?? "Bad Request" });
    }
}

export async function postLog(req: Request, res: Response) {
    try {
        const body = AuditCreateSchema.parse(req.body);
        const created = await createAuditLog(body);
        res.status(201).json(created);
    } catch (err: any) {
        res.status(400).json({ error: err?.message ?? "Bad Request" });
    }
}

export async function getUsers(_req: Request, res: Response) {
    try {
        const users = await listDistinctUsers();
        res.json(users);
    } catch (err: any) {
        res.status(500).json({ error: err?.message ?? "Server Error" });
    }
}
