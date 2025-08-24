import { prisma } from '../db/prisma';
import { xmlToJson } from '../utils/xml';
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

  // 1) บันทึก/อัปเดต XmlFile (คงของเดิม + เก็บ meta เพิ่ม)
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

  // 2) หาเวอร์ชันถัดไป
  const last = await prisma.xmlVersion.findFirst({
    where: { xmlFileId: file.id },
    orderBy: { versionNo: 'desc' },
  });
  const versionNo = (last?.versionNo ?? 0) + 1;

  // 3) Normalize → ได้ rows/columns/listFields/filterKey
  const normalized = runParsers(json);
  const userCount = normalized.rows.length;

  // 4) สร้างเวอร์ชัน
  const ver = await prisma.xmlVersion.create({
    data: {
      xmlFileId: file.id,
      versionNo,
      rawXml: params.rawXml,
      jsonData: json as any,
      userCount,
      stats: { kind: normalized.kind, columns: normalized.columns, listFields: normalized.listFields },
    },
  });

  // 5) เก็บ DocSchema + DocRow
  await prisma.docSchema.create({
    data: {
      versionId: ver.id,
      columns: (normalized.columns ?? Array.from(new Set(normalized.rows.flatMap(r => Object.keys(r))))) as any,
      listFields: (normalized.listFields ?? []) as any,
      filterKey: normalized.filterKey,
    },
  });

  if (normalized.rows.length) {
    await prisma.docRow.createMany({
      data: normalized.rows.map((r, i) => ({
        versionId: ver.id, rowNo: i + 1, data: r as any
      })),
      skipDuplicates: true,
    });
  }

  return { file, version: ver };
}
