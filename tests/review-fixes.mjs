// Regression tests for the defects found by the external panel review (6 Dec 2026).
// Each test failed before its fix and must pass after it.
import { build } from 'esbuild';
import path from 'node:path';

const mkStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, clear: () => m.clear() }; };
globalThis.window = globalThis;
globalThis.localStorage = mkStore();
globalThis.sessionStorage = mkStore();
globalThis.dispatchEvent ??= () => true;
globalThis.addEventListener ??= () => undefined;

const root = process.cwd();
const entry = `
export * as np from './src/input/numberParser';
export * as sms from './src/domain/smsCommands';
export * as cl from './src/domain/consentLedger';
export * as wd from './src/domain/withdrawal';
export * as out from './src/domain/outreach';
export * as hd from './src/domain/helpdesk';
export * as cs from './src/domain/caseStore';
export * as g from './src/domain/guardian';
export * as ty from './src/domain/types';
`;
const r = await build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', alias: { '@root': path.join(root, 'src') }, logLevel: 'error' });
const { np, sms, cl, wd, out, hd, cs, g, ty } = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));

let pass = 0, fail = 0;
const ok = (c, name, d = '') => { if (c) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, d); } };
const safe = async (name, fn) => { try { await fn(); } catch (e) { fail++; console.log('FAIL', name, '(threw)', String(e).slice(0, 160)); } };

const CONSENT = [{ key: '1', label: 'Yes, consent' }, { key: '2', label: 'No (ends call)' }];
const DAMAGE = [{ key: '1', label: 'Yes, damaged' }, { key: '2', label: 'No damage' }];
const CAUSE = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ key: String(k), label: `Option ${k}` }));

// R1: a sentence that only contains a number word is never consent
await safe('R1', async () => {
    for (const t of ['main ek kisan hoon', 'mera ek sawaal hai', 'pehle ek kaam karo', 'ek baat suniye ji']) {
        ok(np.parseBest([{ text: t, confidence: 0.95 }], CONSENT).key === null, `R1 consent refuses "${t}"`);
    }
    for (const t of ['ek', '1', 'haan', 'haan ji', 'ji haan', 'theek hai', 'bhai ek', 'nahi']) {
        ok(np.parseBest([{ text: t, confidence: 0.95 }], CONSENT).key !== null, `R1 consent still accepts "${t}"`);
    }
});
// R2: on other menus a number inside a sentence needs confirmation
await safe('R2', async () => {
    const s = np.parseSpoken('main ek kisan hoon', CAUSE);
    ok(s.key === '1' && s.sentence === true, 'R2 cause menu: number in a sentence is flagged for confirmation', JSON.stringify(s));
    ok(!np.parseSpoken('ek', CAUSE).sentence, 'R2 plain "ek" is not flagged');
});
// R3: "pata nahi" is never "No"
await safe('R3', async () => {
    for (const t of ['pata nahi', 'malum nahi', 'nahi pata', 'pata nahi bhai']) ok(np.parseSpoken(t, DAMAGE).key === null, `R3 damage question refuses "${t}"`);
    ok(np.parseSpoken('nahi', DAMAGE).key === '2', 'R3 plain "nahi" is still No');
});
// R4: identity uses the full number; a look-alike number never borrows a registered farmer's policy
await safe('R4', async () => {
    ok(hd.resolveCaller('9876543210')?.farmerId === hd.RAMESH.farmerId, 'R4 registered full number resolves');
    ok(hd.resolveCaller('9999993210') === null, 'R4 same last 4 digits does NOT resolve');
    const a = await sms.handleIncomingSms('9999993210', 'HAQ OLE KAL');
    const all = (await cs.listAllCases()).items; const c = all.find((x) => x.caseId === a.caseId);
    ok(c && c.farmerId.startsWith('UNVERIFIED-') && c.policyRef === '', 'R4 look-alike SMS case is unverified with no policy', JSON.stringify(c && { f: c.farmerId, p: c.policyRef }));
    globalThis.__lookalikeCase = a.caseId;
});
// R5: STATUS only shows the sender's own cases
await safe('R5', async () => {
    const mine = await sms.handleIncomingSms('9876543210', 'HAQ OLE AAJ');
    const st = await sms.handleIncomingSms('9876543210', 'STATUS');
    ok(st.caseId === mine.caseId && st.caseId !== globalThis.__lookalikeCase, 'R5 STATUS returns the farmer\'s own case, never a look-alike number\'s', `${st.caseId} vs ${globalThis.__lookalikeCase}`);
});
// R6: erasure never touches another person's data
await safe('R6', async () => {
    await out.bookCallback({ maskedPhone: '****3210', reason: 'FARMER_ASKED', note: 'another caller whose number also ends 3210' });
    await wd.withdrawAndErase(hd.RAMESH.farmerId, '****3210', 'hi', 'call');
    const left = (await out.listCallbacks()).items.filter((x) => x.note.includes('another caller'));
    ok(left.length === 1, 'R6 a different ****3210 caller\'s callback survives Ramesh\'s erasure', `left ${left.length}`);
});
// R7: an SMS-only farmer can give consent by SMS, so reminders can reach him
await safe('R7', async () => {
    localStorage.clear(); sessionStorage.clear(); cl.contactSuppressed.clear();
    const rep = await sms.handleIncomingSms('9876543210', 'HAQ OLE KAL');
    ok(/HAAN/.test(rep.reply.hi), 'R7 report reply tells him to reply HAAN for reminders', rep.reply.hi);
    ok((await cl.farmerContactAllowed(hd.RAMESH.farmerId)) === false, 'R7 no reminders before consent');
    const yes = await sms.handleIncomingSms('9876543210', 'HAAN');
    ok(yes.action === 'CONSENT_GIVEN_SMS', 'R7 HAAN records consent', yes.action);
    ok((await cl.farmerContactAllowed(hd.RAMESH.farmerId)) === true, 'R7 reminders allowed after HAAN');
    const stranger = await sms.handleIncomingSms('9999993210', 'HAAN');
    ok(stranger.action === 'CONSENT_REJECTED_UNREGISTERED', 'R7 HAAN from an unregistered number changes nothing', stranger.action);
});
// R8: the officer sees case details only with sharing consent (scope B)
await safe('R8', async () => {
    ok((await cl.sharingAllowed(hd.RAMESH.farmerId)) === false, 'R8 no scope B yet: details hidden from the officer');
    await cl.recordConsent(hd.RAMESH.farmerId, 'B', 'granted', 'hi', 'test');
    ok((await cl.sharingAllowed(hd.RAMESH.farmerId)) === true, 'R8 scope B granted: officer may see details');
    await cl.recordConsent(hd.RAMESH.farmerId, 'B', 'refused', 'hi', 'test');
    ok((await cl.sharingAllowed(hd.RAMESH.farmerId)) === false, 'R8 scope B refused: details hidden again');
});
// R9: a failed withdrawal stays fail-closed after a page reload (same tab)
await safe('R9', async () => {
    cl.suppressContact('FARMER-R9');
    cl.contactSuppressed.clear(); // what a reload does to in-memory state
    cl.loadSuppression();
    ok((await cl.contactDecision('FARMER-R9')) === 'suppressed', 'R9 suppression is restored after a reload');
});
// R10: the stated day is anchored at 00:00 IST, whatever the browser time zone
await safe('R10', async () => {
    const now = Date.parse('2026-12-05T20:00:00.000Z'); // 01:30 IST on 6 Dec
    ok(ty.istStartOfDayIso(now, 0) === '2026-12-05T18:30:00.000Z', 'R10 today = 6 Dec 00:00 IST', ty.istStartOfDayIso(now, 0));
    ok(ty.istStartOfDayIso(now, 1) === '2026-12-04T18:30:00.000Z', 'R10 yesterday = 5 Dec 00:00 IST', ty.istStartOfDayIso(now, 1));
});
// R11: a pest case is reported to the officer as PEST_REVIEW, not DROUGHT_REVIEW
await safe('R11', async () => {
    const res = await cs.submitEventReport({ farmerId: 'FARMER-PEST', farmerMaskedPhone: '****0001', policyRef: 'POL-X', surveyNumber: '1/1', plotId: 'P1', enrolledSurveyNumbers: ['1/1'], peril: 'pest_disease', statedEventIso: new Date().toISOString(), dateCertainty: 'certain', datePrecision: 'day', language: 'hi', channel: 'call' });
    const run = await g.runGuardianForCase(res.caseRecord, Date.now() + 3600e3, {});
    const keys = (run.events ?? []).map((e) => e.key);
    ok(keys.includes('PEST_REVIEW') && !keys.includes('DROUGHT_REVIEW'), 'R11 pest event key is PEST_REVIEW', JSON.stringify(keys));
});

console.log(`Review-fix tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
