// src/utils/schema.ts
import { z } from "zod";

export type Format = "A" | "B" | "ROOT" | "UNKNOWN";
export type NormalizedUser = { id: string } & Record<string, string | undefined>;

/** ──────────────────────────────────────────────────────────────────────────
 *  Dynamic Mapping Config
 *  ใช้กำหนด path ไปยัง list ผู้ใช้ + key สำหรับ id/name (ถ้ามี)
 *  ตัวอย่าง:
 *    {
 *      listPath: "root.promotion.users",
 *      idKey: "user_id",
 *      nameKey: "user_name"
 *    }
 *  หากไม่ระบุ idKey/nameKey: จะพยายามเดาจาก field ที่พบบ่อย
 *  หากไม่มี list จริง โค้ดจะสร้าง `root.user = [...]` อัตโนมัติ
 *  ────────────────────────────────────────────────────────────────────────── */
export type MappingConfig = {
    listPath?: string;
    idKey?: string;
    nameKey?: string;
};

export type SchemaOptions = {
    config?: MappingConfig | null;
};

/* ──────────────────────────────────────────────────────────────────────── */
const baseKey = (k: string) => (k.includes(":") ? k.split(":").pop()! : k);
const isPlainObj = (v: any) => v && typeof v === "object" && !Array.isArray(v);
const arr = (v: any) => (Array.isArray(v) ? v : v == null ? [] : [v]);

const ciEntries = (o: any): Array<{ key: string; norm: string; value: any }> => {
    if (!o || typeof o !== "object") return [];
    return Object.keys(o).map((key) => ({
        key,
        norm: baseKey(key).toLowerCase(),
        value: (o as any)[key],
    }));
};

const splitPath = (p?: string): string[] => (!p ? [] : p.split(".").filter(Boolean));

/** หา root object (เมิน ?xml) และคืน key จริงของมัน (root vs Root) */
function getRootInfo(obj: any): { rootKey: string; rootObj: any } | undefined {
    if (!obj || typeof obj !== "object") return;
    const entries = ciEntries(obj);
    for (const { key, norm, value } of entries) {
        if (norm === "root") return { rootKey: key, rootObj: value };
    }
    for (const { key, value } of entries) {
        if (isPlainObj(value)) return { rootKey: key, rootObj: value };
    }
    return;
}

type UsersSlot =
    | { kind: "direct"; pathToParent: string[]; userKey: string }
    | { kind: "users.user"; pathToParent: string[]; usersKey: string; userKey: string }
    | { kind: "usersArray"; pathToParent: string[]; usersKey: string }
    | { kind: "array"; pathToParent: string[]; arrayKey: string };

function findUsersSlot(node: any, path: string[] = [], depth = 0): UsersSlot | undefined {
    if (node == null || depth > 8) return;

    if (Array.isArray(node)) {
        for (const el of node) {
            if (isPlainObj(el) || Array.isArray(el)) {
                const found = findUsersSlot(el, path, depth + 1);
                if (found) return found;
            }
        }
        return;
    }

    if (!isPlainObj(node)) return;

    const entries = ciEntries(node);

    // 1) parent.user
    const direct = entries.find((e) => e.norm === "user");
    if (direct) return { kind: "direct", pathToParent: path.slice(), userKey: direct.key };

    // 2) parent.users.user หรือ parent.users เป็น array
    const users = entries.find((e) => e.norm === "users");
    if (users) {
        const val = users.value;
        if (Array.isArray(val)) {
            return { kind: "usersArray", pathToParent: path.slice(), usersKey: users.key };
        }
        if (isPlainObj(val)) {
            const bag = ciEntries(val);
            const u = bag.find((e) => e.norm === "user");
            if (u) return { kind: "users.user", pathToParent: path.slice(), usersKey: users.key, userKey: u.key };
        }
    }

    // 3) array อื่น ๆ แต่ element ดูเหมือน user record
    for (const { key, value } of entries) {
        if (
            Array.isArray(value) &&
            value.some(
                (el: any) =>
                    isPlainObj(el) &&
                    ("user_id" in el || "id" in el || "uid" in el || "Id" in el || "ID" in el)
            )
        ) {
            return { kind: "array", pathToParent: path.slice(), arrayKey: key };
        }
    }

    // 4) ลงลึกทุก key
    for (const { key, value } of entries) {
        if (isPlainObj(value) || Array.isArray(value)) {
            const found = findUsersSlot(value, [...path, key], depth + 1);
            if (found) return found;
        }
    }

    return;
}

function getAtPath(obj: any, path: string[]) {
    let cur = obj;
    for (const k of path) {
        if (!isPlainObj(cur)) return undefined;
        cur = cur[k];
    }
    return cur;
}

function setAtPathImmutable(obj: any, path: string[], setKey: string, nextVal: any): any {
    if (path.length === 0) {
        return { ...(obj || {}), [setKey]: nextVal };
    }
    const [head, ...tail] = path;
    return {
        ...(obj || {}),
        [head]: setAtPathImmutable(obj?.[head] || {}, tail, setKey, nextVal),
    };
}

function getByListPath(base: any, listPath?: string): any {
    if (!listPath) return undefined;
    const p = splitPath(listPath);
    let cur = base;
    for (const seg of p) {
        if (!isPlainObj(cur)) return undefined;
        cur = cur[seg];
    }
    return cur;
}

function setByListPathImmutable(base: any, listPath: string, value: any): any {
    const p = splitPath(listPath);
    if (!p.length) return base;
    const parentPath = p.slice(0, -1);
    const lastKey = p[p.length - 1];
    const parent = getAtPath(base, parentPath) || {};
    const nextParent = { ...(parent || {}), [lastKey]: value };
    return setAtPathImmutable(base, parentPath, parentPath.slice(-1)[0] ?? "", nextParent);
}

/* ======================= Zod for A/B (ยังรองรับ) ======================= */
export const XmlA = z.object({
    Users: z.object({
        User: z.array(
            z.object({
                Id: z.string(),
                FullName: z.string().optional(),
                Email: z.string().email().optional(),
            })
        ),
    }),
});

export const XmlB = z.object({
    Root: z.object({
        Accounts: z.array(
            z.object({
                uid: z.string(),
                name: z.string().optional(),
            })
        ),
    }),
});

export type TXmlA = z.infer<typeof XmlA>;
export type TXmlB = z.infer<typeof XmlB>;

/* ========================= Core (Dynamic-ready) ========================= */

export function detectFormat(obj: any, options: SchemaOptions = {}): Format {
    const cfg = options.config;

    // หากมี mapping → treat เป็น ROOT
    if (cfg?.listPath) {
        const rootInfo = getRootInfo(obj);
        if (rootInfo) return "ROOT";
    }

    if (arr(obj?.Users?.User).length) return "A";
    if (arr(obj?.Root?.Accounts).length) return "B";

    const rootInfo = getRootInfo(obj);
    if (rootInfo) return "ROOT";
    return "UNKNOWN";
}

export function countUsers(obj: any, options: SchemaOptions = {}): number {
    const cfg = options.config;
    const f = detectFormat(obj, options);

    if (f === "A") return arr(obj?.Users?.User).length;
    if (f === "B") return arr(obj?.Root?.Accounts).length;

    if (f === "ROOT") {
        const { rootObj } = getRootInfo(obj)!;

        if (cfg?.listPath) {
            const list = getByListPath(obj, cfg.listPath);
            return arr(list).length;
        }

        const slot = findUsersSlot(rootObj);
        if (slot) {
            const parent = getAtPath(rootObj, slot.pathToParent);
            let list: any;
            if (slot.kind === "direct") list = parent?.[slot.userKey];
            else if (slot.kind === "users.user") list = parent?.[slot.usersKey]?.[slot.userKey];
            else if (slot.kind === "usersArray") list = parent?.[slot.usersKey];
            else list = parent?.[slot.arrayKey];
            return arr(list).length;
        }

        if (Array.isArray((rootObj as any)?.user)) return (rootObj as any).user.length;
        if (Array.isArray((rootObj as any)?.users)) return (rootObj as any).users.length;
        return 0;
    }

    return 0;
}

function pickIdKey(u: any, cfg?: MappingConfig): string {
    if (cfg?.idKey && u && cfg.idKey in u) return cfg.idKey;
    const candidates = ["user_id", "uid", "Id", "id", "ID"];
    for (const k of candidates) if (u && k in u) return k;
    return "id";
}
function pickNameKey(u: any, cfg?: MappingConfig): string | undefined {
    if (cfg?.nameKey && u && cfg.nameKey in u) return cfg.nameKey;
    const candidates = ["user_name", "FullName", "fullName", "name", "displayName"];
    for (const k of candidates) if (u && k in u) return k;
    return undefined;
}

export function normalizeUsers(
    obj: any,
    options: SchemaOptions = {}
): { format: Exclude<Format, "UNKNOWN">; users: NormalizedUser[] } {
    // 👇 ล้าง null ออกให้เหลือ MappingConfig | undefined เท่านั้น
    const cfg: MappingConfig | undefined = options.config ?? undefined;

    const f = detectFormat(obj, options);

    if (f === "A") {
        const list = arr(obj?.Users?.User);
        return {
            format: "A",
            users: list.map((u: any) => ({
                id: String(u?.Id ?? u?.id ?? ""),
                name: u?.FullName ?? u?.fullName ?? u?.name,
                email: u?.Email ?? u?.email,
            })),
        };
    }

    if (f === "B") {
        const list = arr(obj?.Root?.Accounts);
        return {
            format: "B",
            users: list.map((u: any) => ({
                id: String(u?.uid ?? u?.id ?? ""),
                name: u?.name ?? "",
            })),
        };
    }

    const { rootObj } = getRootInfo(obj)!;

    let list: any;
    if (cfg?.listPath) {
        list = getByListPath(obj, cfg.listPath);
    }

    if (!list) {
        const slot = findUsersSlot(rootObj);
        if (slot) {
            const parent = getAtPath(rootObj, slot.pathToParent);
            if (slot.kind === "direct") list = parent?.[slot.userKey];
            else if (slot.kind === "users.user") list = parent?.[slot.usersKey]?.[slot.userKey];
            else if (slot.kind === "usersArray") list = parent?.[slot.usersKey];
            else list = parent?.[slot.arrayKey];
        }
    }

    if (!list) list = (rootObj as any)?.user ?? (rootObj as any)?.users ?? [];

    const users: NormalizedUser[] = arr(list).map((u: any) => {
        const rec: Record<string, string> = {};
        for (const [k, v] of Object.entries(u || {})) rec[k] = v == null ? "" : String(v);

        const idKey = pickIdKey(u, cfg);          // ✅ cfg = MappingConfig | undefined (ไม่ใช่ null)
        rec.id = String((u as any)[idKey] ?? "");

        const nameKey = pickNameKey(u, cfg);      // ✅
        if (nameKey && u?.[nameKey] != null) rec.name = String(u[nameKey]);

        return rec as NormalizedUser;
    });

    return { format: "ROOT", users };
}


export function applyNormalizedUsers(
    base: any,
    format: Exclude<Format, "UNKNOWN">,
    users: NormalizedUser[],
    options: SchemaOptions = {}
) {
    const cfg = options.config;

    if (format === "A") {
        return { Users: { User: users.map((u) => ({ Id: u.id, FullName: u.name ?? "", Email: u.email ?? "" })) } };
    }
    if (format === "B") {
        return { Root: { Accounts: users.map((u) => ({ uid: u.id, name: u.name ?? "" })) } };
    }

    const rootInfo = getRootInfo(base);
    const rootKey = rootInfo?.rootKey ?? "root";
    const rootObj = rootInfo?.rootObj ?? {};

    const payload = users.map((u) => {
        const { id, name, ...rest } = u;
        const out: Record<string, string> = {};

        for (const [k, v] of Object.entries(rest)) {
            if (k === "user_id" || k === "user_name" || k === "id" || k === "name") continue;
            out[k] = v == null ? "" : String(v);
        }

        const idKey = cfg?.idKey ?? "user_id";
        const nameKey = cfg?.nameKey ?? "user_name";

        out[idKey] = id;
        if (name != null && name !== "") out[nameKey] = name as string;

        return out;
    });

    let newRoot = { ...(rootObj || {}) };

    // 1) ถ้ามี config.listPath → เขียนตรงนั้น (สร้างให้ถ้าไม่มี)
    if (cfg?.listPath) {
        const updated = setByListPathImmutable({ [rootKey]: newRoot }, cfg.listPath, payload);
        return updated;
    }

    // 2) หา slot เดิมแล้วเขียนทับ
    const slot = findUsersSlot(newRoot);
    if (slot) {
        const parent = getAtPath(newRoot, slot.pathToParent) || {};

        if (slot.kind === "direct") {
            const nextParent = { ...(parent || {}), [slot.userKey]: payload };
            newRoot = setAtPathImmutable(newRoot, slot.pathToParent, slot.pathToParent.slice(-1)[0] ?? "", nextParent);
        } else if (slot.kind === "users.user") {
            const bag = { ...(parent?.[slot.usersKey] || {}) };
            bag[slot.userKey] = payload;
            const nextParent = { ...(parent || {}), [slot.usersKey]: bag };
            newRoot = setAtPathImmutable(newRoot, slot.pathToParent, slot.pathToParent.slice(-1)[0] ?? "", nextParent);
        } else if (slot.kind === "usersArray") {
            const nextParent = { ...(parent || {}), [slot.usersKey]: payload };
            newRoot = setAtPathImmutable(newRoot, slot.pathToParent, slot.pathToParent.slice(-1)[0] ?? "", nextParent);
        } else {
            const nextParent = { ...(parent || {}), [slot.arrayKey]: payload };
            newRoot = setAtPathImmutable(newRoot, slot.pathToParent, slot.pathToParent.slice(-1)[0] ?? "", nextParent);
        }

        return { ...(base || {}), [rootKey]: newRoot };
    }

    // 3) fallback: สร้าง root.user
    newRoot = { ...(newRoot || {}), user: payload };
    return { ...(base || {}), [rootKey]: newRoot };
}
