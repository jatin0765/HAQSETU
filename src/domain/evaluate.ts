// Measures the keyword intent rules on the synthetic set. Text only: speech recognition accuracy is NOT measured.
import { EVAL_SET } from './evalSet';
import { parseIntentKeywords } from './keywordIntent';

export function evaluateIntent(split?: 'dev' | 'held') {
    const rows = EVAL_SET.filter((r) => !split || r.split === split).map((r) => ({ ...r, got: parseIntentKeywords(r.text) }));
    const errors = rows.filter((r) => r.got.peril !== r.peril || r.got.daysAgo !== r.daysAgo);
    return {
        total: rows.length,
        perilOk: rows.filter((r) => r.got.peril === r.peril).length,
        dayOk: rows.filter((r) => r.got.daysAgo === r.daysAgo).length,
        toHuman: rows.filter((r) => r.got.peril === 'not_sure').length,
        wrongPeril: rows.filter((r) => r.got.peril !== r.peril && r.got.peril !== 'not_sure').length,
        errors,
    };
}
