// src/controllers/xml.controller.ts
import { RequestHandler } from "express";
import { prisma } from "../db/prisma";
import { jsonToXml, parseXml } from "../utils/xml";
import {
    applyNormalizedUsers,
    detectFormat,
    countUsers,
    NormalizedUser,
} from "../utils/schema";
import { saveXmlVersion } from "../services/xml.service";
import { z } from "zod";

/** ใช้ภายใน: ดึงเวอร์ชันล่าสุดหรือที่ระบุ */
async function getVersion(fileId: string, version?: number) {
    return version
        ? prisma.xmlVersion.findFirst({ where: { xmlFileId: fileId, versionNo: version } })
        : prisma.xmlVersion.findFirst({ where: { xmlFileId: fileId }, orderBy: { versionNo: "desc" } });
}

/** ---------- 1) อัปโหลด XML สร้างเวอร์ชันใหม่ ---------- */
export const uploadXml: RequestHandler = async (req, res) => {
    const f = req.file;
    const serviceType = String(req.body?.serviceType || "").trim();
    if (!f) return res.status(400).json({ ok: false, message: "no file" });
    if (!serviceType) return res.status(400).json({ ok: false, message: "serviceType required" });

    const rawXml = f.buffer.toString("utf8");
    const userId = (req.headers["x-user-id"] as string) || (req as any).user?.id || "anonymous";

    const { file, version } = await saveXmlVersion({
        fileName: f.originalname,
        serviceType,
        rawXml,
        uploadedBy: userId,
        uploadedIp: req.ip,
        mime: f.mimetype,
        size: f.size,
    });

    // หมายเหตุ: หากภายใน saveXmlVersion มีการนับ userCount อยู่แล้วก็ใช้ค่าเดิมได้
    res.json({ ok: true, fileId: file.id, version: version.versionNo, userCount: version.userCount });
};

/** ---------- 2) ดึง count จากเวอร์ชันล่าสุด ---------- */
export const countUsersByFile: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const latest = await prisma.xmlVersion.findFirst({
        where: { xmlFileId: fileId },
        orderBy: { versionNo: "desc" },
    });
    if (!latest) return res.status(404).json({ message: "not found" });
    res.json({ fileId, version: latest.versionNo, userCount: latest.userCount });
};

/** ---------- 3) รายการเวอร์ชัน ---------- */
export const listVersions: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const versions = await prisma.xmlVersion.findMany({
        where: { xmlFileId: fileId },
        select: { id: true, versionNo: true, userCount: true, createdAt: true },
        orderBy: { versionNo: "desc" },
    });
    if (!versions.length) return res.status(404).json({ message: "not found" });
    res.json(versions);
};

/** ---------- 4) JSON เต็มของไฟล์/เวอร์ชัน ---------- */
export const getJson: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const version = req.query.version ? Number(req.query.version) : undefined;
    const v = await getVersion(fileId, version);
    if (!v) return res.status(404).json({ message: "not found" });
    res.json({ fileId, version: v.versionNo, data: v.jsonData });
};

/** ---------- schema สำหรับ updateUsers (ยืดหยุ่นชนิดข้อมูล) ---------- */
const UpdateUsersSchema = z.object({
    baseVersion: z.coerce.number().int().nonnegative(),
    users: z
        .array(
            z
                .object({
                    // id รับทั้งเลข/สตริง → บังคับเป็นสตริง
                    id: z.coerce.string().min(1, "user.id is required"),
                })
                // คอลัมน์อื่น ๆ: รับ string | number | boolean | null
                .catchall(z.union([z.string(), z.number(), z.boolean(), z.null()]).optional())
        )
        .min(1, "users must contain at least 1 row"),
});

/** ---------- 6) อัปเดตตารางผู้ใช้ -> สร้างเวอร์ชันใหม่ ---------- */
export const updateUsers: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    console.log(
        `[XML] updateUsers -> fileId=${fileId} len=${req.headers["content-length"]} ct=${req.headers["content-type"]}`
    );

    // 1) validate
    const parsed = UpdateUsersSchema.safeParse(req.body);
    if (!parsed.success) {
        const flat = parsed.error.flatten();
        console.error("[XML] ZOD ERROR:", flat);
        return res.status(422).json({ error: "Invalid payload", details: flat });
    }
    const { baseVersion, users } = parsed.data;

    // 2) map → NormalizedUser[] (ทุกค่าเป็น string|undefined)
    const normalizedUsers: NormalizedUser[] = users.map((u) => {
        const out: Record<string, string | undefined> = {};
        for (const [k, v] of Object.entries(u)) out[k] = v == null ? undefined : String(v);
        out.id = String(u.id);
        return out as NormalizedUser;
    });

    // 3) โหลด base JSON (fallback parse rawXml หาก jsonData ว่าง)
    const cur = await getVersion(fileId, baseVersion);
    if (!cur) return res.status(404).json({ error: "base version not found" });

    let baseJson: any = (cur as any).jsonData;
    if (!baseJson || typeof baseJson !== "object") {
        if ((cur as any).rawXml && typeof (cur as any).rawXml === "string") {
            try {
                baseJson = parseXml((cur as any).rawXml);
                console.log("[XML] fallback parse from rawXml ok");
            } catch (e) {
                console.error("[XML] fallback parse failed:", e);
                return res.status(400).json({ error: "invalid base json/xml" });
            }
        }
    }

    // อ่าน config ของไฟล์ (สำหรับ dynamic mapping)
    const xmlFile = await prisma.xmlFile.findUnique({ where: { id: fileId } });
    const config = (xmlFile?.config as any) ?? null;

    const ru = (baseJson && typeof baseJson === "object") ? (baseJson.root || baseJson.Root) : undefined;
    console.log("[XML] root keys =", ru ? Object.keys(ru) : "(no root)");

    // 4) detect + apply (ส่ง config เข้าไปเสมอ)
    const format = detectFormat(baseJson, { config });
    if (format === "UNKNOWN") {
        const keys = baseJson && typeof baseJson === "object" ? Object.keys(baseJson) : [];
        console.error("[XML] detectFormat=UNKNOWN topKeys=", keys);
        return res.status(400).json({ error: "unknown format", topKeys: keys.slice(0, 10) });
    }

    let newJson: any;
    try {
        newJson = applyNormalizedUsers(baseJson, format, normalizedUsers, { config });
    } catch (e: any) {
        console.error("[XML] applyNormalizedUsers ERROR:", e);
        return res.status(500).json({ error: e?.message || "apply users failed" });
    }

    // 5) save version (นับด้วย config)
    const userCount = countUsers(newJson, { config });
    const last = await prisma.xmlVersion.findFirst({
        where: { xmlFileId: fileId },
        orderBy: { versionNo: "desc" },
    });
    const nextVer = (last?.versionNo ?? 0) + 1;

    const ver = await prisma.xmlVersion.create({
        data: {
            xmlFileId: fileId,
            versionNo: nextVer,
            rawXml: jsonToXml(newJson),
            jsonData: newJson as any,
            userCount,
        },
    });

    console.log(`[XML] updateUsers: saved version=${ver.versionNo} rows=${ver.userCount}`);
    return res.json({ ok: true, fileId, version: ver.versionNo, userCount: ver.userCount });
};

/** ---------- 7) Export XML ---------- */
export const exportXml: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const version = req.query.version ? Number(req.query.version) : undefined;
    const v = await getVersion(fileId, version);
    if (!v) return res.status(404).json({ message: "not found" });

    const file = await prisma.xmlFile.findUnique({ where: { id: fileId } });
    const base = (file?.fileName || "file").replace(/\.xml$/i, "");
    const name = `${base}-v${v.versionNo}.xml`;

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    res.send(v.rawXml || jsonToXml(v.jsonData));
};

/** ---------- 8) Update config/mapping ---------- */
export const updateConfig: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const rawMapping = (req.body?.mapping ?? null) as unknown;

    let mapping: any = null;
    if (typeof rawMapping === "string" && rawMapping.trim()) {
        try { mapping = JSON.parse(rawMapping); } catch { }
    } else if (rawMapping && typeof rawMapping === "object") {
        mapping = rawMapping;
    }

    const reqFormat = (req.body?.formatId as string | undefined)?.toUpperCase();

    if (!fileId) return res.status(400).json({ message: "fileId required" });
    if ((reqFormat === "GENERIC" || mapping) && !mapping?.listPath) {
        return res.status(400).json({ message: "mapping.listPath required for GENERIC" });
    }

    const file = await prisma.xmlFile.update({
        where: { id: fileId },
        data: {
            ...(reqFormat ? { formatId: reqFormat as any } : mapping ? { formatId: "GENERIC" as any } : {}),
            ...(mapping ? { config: mapping as any } : {}),
        },
    });

    res.json({ ok: true, fileId: file.id, formatId: file.formatId, config: file.config });
};

/** ---------- 5) ตารางผู้ใช้ (normalized) ---------- */
export const getUsers: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const version = req.query.version ? Number(req.query.version) : undefined;
    const userIdQ = (req.query.userId as string | undefined)?.trim();

    const v = await getVersion(fileId, version);
    if (!v) return res.status(404).json({ message: "not found" });

    // ตาราง normalized เก็บใน DocRow ตาม schema ที่เคย build แล้ว
    const schema = await prisma.docSchema.findUnique({ where: { versionId: v.id } });
    const filterKey = (schema?.filterKey as string) || "id";

    const rows = await prisma.docRow.findMany({
        where: { versionId: v.id },
        orderBy: { rowNo: "asc" },
    });
    let users = rows.map((r) => r.data as Record<string, any>);

    if (userIdQ) {
        const ids = userIdQ.split(",").map((s) => s.trim()).filter(Boolean);
        users = users.filter((u) => ids.includes(String(u[filterKey] ?? u.id ?? u.user_id)));
    }

    res.json({ fileId, version: v.versionNo, format: "ROOT", users });
};

/** ---------- 9) ดึง schema ของเวอร์ชัน ---------- */
export const getSchema: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const version = req.query.version ? Number(req.query.version) : undefined;

    const ver = await getVersion(fileId, version);
    if (!ver) return res.status(404).json({ message: "not found" });

    const schema = await prisma.docSchema.findUnique({ where: { versionId: ver.id } });
    const rowCount = await prisma.docRow.count({ where: { versionId: ver.id } });

    res.json({
        fileId,
        version: ver.versionNo,
        columns: (schema?.columns as unknown as string[]) ?? [],
        listFields: (schema?.listFields as unknown as string[]) ?? [],
        filterKey: (schema?.filterKey as string) ?? null,
        rowCount,
    });
};

/** ---------- 10) ดึง records ---------- */
export const getRecords: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const versionNo = req.query.version ? Number(req.query.version) : undefined;
    const limit = Math.min(Number(req.query.limit || 200), 1000);

    const ver = versionNo
        ? await prisma.xmlVersion.findFirst({ where: { xmlFileId: fileId, versionNo } })
        : await prisma.xmlVersion.findFirst({ where: { xmlFileId: fileId }, orderBy: { versionNo: "desc" } });

    if (!ver) return res.status(404).json({ message: "not found" });

    const field = (req.query.field as string) || undefined;
    const equals = (req.query.equals as string) || undefined;
    const contains = (req.query.contains as string) || undefined;
    const userId = (req.query.userId as string) || undefined;

    const schema = await prisma.docSchema.findUnique({ where: { versionId: ver.id } });
    const filterKey = (schema?.filterKey as string) || "id";

    const params: any[] = [ver.id, limit];
    let where = `WHERE "versionId" = $1`;

    if (userId) {
        params.push(filterKey); params.push(userId);
        where += ` AND jsonb_extract_path_text(data, $${params.length - 1}) = $${params.length}`;
    } else if (field && equals) {
        params.push(field); params.push(equals);
        where += ` AND jsonb_extract_path_text(data, $${params.length - 1}) = $${params.length}`;
    } else if (field && contains) {
        params.push(field); params.push(`%${contains}%`);
        where += ` AND jsonb_extract_path_text(data, $${params.length - 1}) ILIKE $${params.length}`;
    }

    const rows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "rowNo", data FROM "DocRow" ${where} ORDER BY "rowNo" ASC LIMIT $2`,
        ...params
    );

    res.json({ fileId, version: ver.versionNo, rows });
};

/** ---------- 11) บันทึกการแก้ไขแถวแบบ bulk ---------- */
export const updateRecords: RequestHandler = async (req, res) => {
    const fileId = req.params.fileId;
    const versionNo = req.body?.version ? Number(req.body.version) : undefined;
    const updates = (req.body?.updates as { rowNo: number; data: any }[]) || [];

    const ver = versionNo
        ? await prisma.xmlVersion.findFirst({ where: { xmlFileId: fileId, versionNo } })
        : await prisma.xmlVersion.findFirst({ where: { xmlFileId: fileId }, orderBy: { versionNo: "desc" } });

    if (!ver) return res.status(404).json({ message: "not found" });
    if (!updates.length) return res.json({ ok: true, updated: 0 });

    for (const u of updates) {
        await prisma.docRow.updateMany({
            where: { versionId: ver.id, rowNo: u.rowNo },
            data: { data: u.data as any },
        });
    }
    res.json({ ok: true, updated: updates.length });
};
