import { Parser } from '../types';

function findArray(json: any): any[] | null {
  if (Array.isArray(json?.Packages?.Item)) return json.Packages.Item;
  if (Array.isArray(json?.AmountList?.Amount)) return json.AmountList.Amount;
  return null;
}

export const amountParser: Parser = {
  name: 'AMOUNT',
  detect: (json) => !!findArray(json),
  normalize(json) {
    const arr = findArray(json) || [];
    const rows = arr.map((a: any, i: number) => ({
      id: String(a.code ?? a.id ?? i + 1),
      name: a.name ?? '',
      price: a.price ?? a.amount ?? '',
      bonus: a.bonus ?? '',
      ...a,
    }));
    const columns = Array.from(new Set(rows.flatMap(r => Object.keys(r)))) as string[];
    return { kind: 'AMOUNT', rows, columns, listFields: [], filterKey: 'id' };
  },
};
