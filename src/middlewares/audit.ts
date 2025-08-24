import { Request, RequestHandler } from "express";
import { prisma } from "../db/prisma";
import type { Prisma } from "@prisma/client";

type ResourceArg = string | ((req: Request) => string | undefined);

export const audit = (action: string, resource?: ResourceArg): RequestHandler => {
    return async (req, _res, next) => {
        const userId = (req as any).user?.id ?? req.header("x-user-id") ?? undefined;

        const xfwd = req.headers["x-forwarded-for"];
        const ip =
            (Array.isArray(xfwd) ? xfwd[0] : xfwd)?.split(",")[0]?.trim() ||
            req.ip ||
            req.socket.remoteAddress ||
            undefined;

        const resourceValue = typeof resource === "function" ? resource(req) : resource;

        const meta: Prisma.InputJsonValue = {
            path: req.path,
            method: req.method,
            query: req.query,
            ua: req.headers["user-agent"],
        };

        try {
            await prisma.auditLog.create({
                data: { userId, action, resource: resourceValue, ip, meta },
            });
        } catch {
            /* อย่าขว้างทิ้ง เพื่อไม่ให้รบกวน flow หลัก */
        }
        next();
    };
};
