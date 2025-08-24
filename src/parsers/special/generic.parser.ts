import { Parser } from '../types';

function guessArray(json: any): any[] {
    const q = [json]; let best: any[] = [];
    while (q.length) {
        const cur = q.shift();
        if (Array.isArray(cur) && cur.length > best.length) best = cur;
        if (cur && typeof cur === 'object') Object.values(cur).forEach(v => q.push(v));
    }
    return Array.isArray(best) ? best : [];
}
function pickFilterKey(cols: string[]) {
    for (const c of ['id', 'user_id', 'userId', 'code', 'uid']) if (cols.includes(c)) return c;
    return cols[0] ?? 'id';
}

export const genericParser: Parser = {
    name: 'GENERIC',
    detect: () => true,
    normalize(json) {
        const arr = guessArray(json).map((r: any, i: number) =>
            (typeof r === 'object' ? { id: r?.id ?? r?.user_id ?? r?.code ?? String(i + 1), ...r } : { id: String(i + 1), value: r })
        );
        const sample = arr.slice(0, 50);
        const columns = Array.from(new Set(sample.flatMap(r => Object.keys(r)))) as string[];
        const listFields = columns.filter(c => typeof sample[0]?.[c] === 'string' && String(sample[0][c]).includes(';'));
        return { kind: 'GENERIC', rows: arr, columns, listFields, filterKey: pickFilterKey(columns) };
    },
};
