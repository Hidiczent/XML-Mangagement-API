import { prisma } from '../db/prisma';
import { canonicalizeForCompare, xmlToJson } from '../utils/xml';
import { runParsers } from '../parsers/registry';
export async function saveXmlVersion(params: {
  fileName: string;
  serviceType: string;
  rawXml: string;
  uploadedBy?: string;
  uploadedIp?: string;
  mime?: string;
  size?: number;
  checksum?: string;
}) {
  const json = xmlToJson(params.rawXml);

  // 1) อัปเดต/สร้าง XmlFile ตาม fileName (คงโครงเดิมของโปรเจกต์)
  const file = await prisma.xmlFile.upsert({
    where: { fileName: params.fileName },
    create: {
      fileName: params.fileName,
      serviceType: params.serviceType,
      uploadedBy: params.uploadedBy,
      uploadedIp: params.uploadedIp,
      mime: params.mime,
      size: params.size,
      checksum: params.checksum,
    },
    update: {
      serviceType: params.serviceType,
      uploadedBy: params.uploadedBy,
      uploadedIp: params.uploadedIp,
      mime: params.mime,
      size: params.size,
      checksum: params.checksum,
    },
  });

  // 2) เวอร์ชันล่าสุดของไฟล์นี้
  const last = await prisma.xmlVersion.findFirst({
    where: { xmlFileId: file.id },
    orderBy: { versionNo: 'desc' },
  });

  // 3) เทียบความเท่ากันของเนื้อหาแบบ canonical
  if (last) {
    const lastJson = last.jsonData ?? (last.rawXml ? xmlToJson(last.rawXml) : null);
    if (lastJson) {
      const nowCanon = canonicalizeForCompare(json);
      const lastCanon = canonicalizeForCompare(lastJson);
      if (nowCanon === lastCanon) {
        // ✅ เนื้อหาไม่เปลี่ยน → ไม่สร้างเวอร์ชันใหม่
        return { file, version: last, unchanged: true as const };
      }
    }
  }

  // 4) มีการเปลี่ยนแปลงจริง → normalize แล้วสร้างเวอร์ชันใหม่ในทรานแซกชัน
  const normalized = runParsers(json);
  const userCount = normalized.rows.length;

  const result = await prisma.$transaction(async (tx) => {
    const versionNo = (last?.versionNo ?? 0) + 1;
    const ver = await tx.xmlVersion.create({
      data: {
        xmlFileId: file.id,
        versionNo,
        rawXml: params.rawXml,
        jsonData: json as any,
        userCount,
        stats: {
          kind: normalized.kind,
          columns: normalized.columns,
          listFields: normalized.listFields,
        } as any,
      },
    });

    await tx.docSchema.create({
      data: {
        versionId: ver.id,
        columns:
          (normalized.columns ??
            Array.from(new Set(normalized.rows.flatMap((r) => Object.keys(r))))) as any,
        listFields: (normalized.listFields ?? []) as any,
        filterKey: normalized.filterKey,
      },
    });

    if (normalized.rows.length) {
      await tx.docRow.createMany({
        data: normalized.rows.map((r, i) => ({
          versionId: ver.id,
          rowNo: i + 1,
          data: r as any,
        })),
        skipDuplicates: true,
      });
    }

    return ver;
  });

  return { file, version: result, unchanged: false as const };
}
