import { z } from "zod";

/** Query สำหรับ list */
export const AuditListQuerySchema = z.object({
    userId: z.string().trim().optional(),
    action: z.string().trim().optional(),
    resource: z.string().trim().optional(),
    ip: z.string().trim().optional(),
    from: z.string().datetime().optional(), // ISO-8601
    to: z.string().datetime().optional(),   // ISO-8601
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(20),
    sort: z.enum(["createdAt:desc", "createdAt:asc"]).default("createdAt:desc"),
});
export type AuditListQuery = z.infer<typeof AuditListQuerySchema>;

/** Body สำหรับ POST */
export const AuditCreateSchema = z.object({
    userId: z.string().optional(),
    action: z.string().min(1),
    resource: z.string().optional(),
    meta: z.any().optional(),
    ip: z.string().optional(),
});
export type AuditCreateInput = z.infer<typeof AuditCreateSchema>;
