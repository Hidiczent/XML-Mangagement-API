// src/utils/xml.ts
import { XMLParser, XMLBuilder } from "fast-xml-parser";
import crypto from 'node:crypto'; // <= ใช้ทำแฮชถ้าต้องการ

const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: true,
    allowBooleanAttributes: true,
    processEntities: false, // กัน XXE
});

const builder = new XMLBuilder({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    format: true,
});

export function parseXml(xml: string): any {
    return parser.parse(xml);
}

export function jsonToXml(obj: any): string {
    // ไม่ครอบ root ซ้ำ ปล่อยให้แปลงตามโครงเดิม
    return builder.build(obj);
}

export function xmlToJson(xml: string) {
    return parser.parse(xml);
}

export const collectColumns = (
    rows: ReadonlyArray<Record<string, unknown>>
): string[] => Array.from(new Set(rows.flatMap((r) => Object.keys(r))));



function deepSort(obj: any): any {
    if (Array.isArray(obj)) return obj.map(deepSort);
    if (obj && typeof obj === 'object') {
        const out: Record<string, any> = {};
        Object.keys(obj)
            .sort((a, b) => a.localeCompare(b))
            .forEach((k) => {
                out[k] = deepSort(obj[k]);
            });
        return out;
    }
    return obj;
}

/** ลบ processing instruction และทำ deep-sort → string เดียวไว้เทียบ */
export function canonicalizeForCompare(input: any): string {
    const clone = JSON.parse(JSON.stringify(input ?? {}));
    // ตัด ?xml ที่ parser เก็บไว้บ้างบางเคส
    if (clone && typeof clone === 'object' && clone['?xml'] != null) {
        delete clone['?xml'];
    }
    return JSON.stringify(deepSort(clone));
}

/** (ออปชัน) hash ไว้เทียบเร็ว ๆ */
export function hashCanonical(input: any): string {
    const s = canonicalizeForCompare(input);
    return crypto.createHash('sha256').update(s).digest('hex');
}
