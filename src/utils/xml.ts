// src/utils/xml.ts
import { XMLParser, XMLBuilder } from "fast-xml-parser";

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
