import { Parser, ParseResult } from '../types';

export const promotionParser: Parser = {
  name: 'PROMOTION',
  detect(json: any) {
    return Array.isArray(json?.Root?.Item);
  },
  normalize(json: any): ParseResult {
    const arr: unknown[] = Array.isArray(json?.Root?.Item) ? json.Root.Item : [];

    const rows: Record<string, unknown>[] = (arr as any[]).map((p: any) => ({
      id: String(p?.id ?? p?.user_id ?? ''),
      user_type: String(p?.user_type ?? ''),
      ip_address: String(p?.ip_address ?? ''),
      ltc_master: String(p?.ltc_master ?? ''),
      sms_header: String(p?.sms_header ?? ''),
      tpl_master: String(p?.tpl_master ?? ''),
      // เก็บของเดิมไว้ด้วย
      ...p,
    }));

    const columns: string[] = Array.from(
      new Set(rows.flatMap((r: Record<string, unknown>) => Object.keys(r)))
    );

    return {
      kind: 'PROMOTION',
      rows,
      columns,
      listFields: ['ip_address', 'sms_header'],
      filterKey: 'id',
    };
  },
};
