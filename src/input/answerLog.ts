// Per-answer metadata for the call in progress; handed to the case when it opens (CaseRecord.answersMeta).
import type { AnswerMeta } from '../domain/types';
let log: AnswerMeta[] = [];
export function addAnswer(a: Omit<AnswerMeta, 'atIso'>): void { log.push({ ...a, atIso: new Date().toISOString() }); if (log.length > 40) log.shift(); }
export function takeAnswers(): AnswerMeta[] { return log.map((a) => ({ ...a })); }
export function clearAnswers(): void { log = []; }
