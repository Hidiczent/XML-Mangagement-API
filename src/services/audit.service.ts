import { Prisma } from "@prisma/client";
import {prisma} from "../db/prisma";
import { AuditCreateInput, AuditListQuery } from "../parsers/audit.schema";

export async function listAuditLogs(q: AuditListQuery) {
    const where: Prisma.AuditLogWhereInput = {};

    if (q.userId) where.userId = { contains: q.userId, mode: "insensitive" };
    if (q.action) where.action = { contains: q.action, mode: "insensitive" };
    if (q.resource) where.resource = { contains: q.resource, mode: "insensitive" };
    if (q.ip) where.ip = { contains: q.ip, mode: "insensitive" };
    if (q.from || q.to) {
        where.createdAt = {};
        if (q.from) (where.createdAt as any).gte = new Date(q.from);
        if (q.to) (where.createdAt as any).lte = new Date(q.to);
    }

    const orderBy =
        q.sort === "createdAt:asc" ? { createdAt: "asc" as const } : { createdAt: "desc" as const };

    const skip = (q.page - 1) * q.pageSize;
    const take = q.pageSize;

    const [total, items] = await Promise.all([
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({
            where,
            orderBy,
            skip,
            take,
            select: {
                id: true,
                userId: true,
                action: true,
                resource: true,
                meta: true,
                ip: true,
                createdAt: true,
            },
        }),
    ]);

    return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function createAuditLog(input: AuditCreateInput) {
    return prisma.auditLog.create({ data: input });
}

export async function listDistinctUsers() {
    const rows = await prisma.auditLog.findMany({
        select: { userId: true },
        where: { userId: { not: null } },
        distinct: ["userId"],
        orderBy: { userId: "asc" },
    });
    return rows.map((r) => r.userId).filter(Boolean) as string[];
}
