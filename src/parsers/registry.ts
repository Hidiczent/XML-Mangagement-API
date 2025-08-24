import { Parser, ParseResult } from './types';
export type { Parser, ParseResult } from './types';

import { usersRootParser } from './special/usersRoot.parser';
import { promotionParser } from './special/promotion.parser';
import { amountParser } from './special/amount.parser';
import { genericParser } from './special/generic.parser';

const parsers: Parser[] = [
    usersRootParser,
    promotionParser,
    amountParser,
    genericParser, // ตัวสุดท้าย fallback
];

export function runParsers(json: any): ParseResult {
    for (const p of parsers) {
        try { if (p.detect(json)) return p.normalize(json); } catch { }
    }
    return genericParser.normalize(json);
}
