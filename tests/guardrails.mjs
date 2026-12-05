// Guardrail invariants (deck section G), tested on the real domain code, not on prose.
// G1  no farmer-facing line says "covered", "policy active" or "within the scope" (only "not confirmed" / a person decides)
// G2  an alert never starts the clock: deadlines count from the stated event, never from report or alert time
// G7  a closed case is locked: no officer action changes it
// G8  overdue steps fire at once, and a restarted Guardian rebuilds timers from the event (never from zero)
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
    clear: () => store.clear(),
};
globalThis.dispatchEvent ??= () => true;
globalThis.addEventListener ??= () => undefined;

const root = process.cwd();
const entry = `
export * as cs from './src/domain/caseStore';
export * as g from './src/domain/guardian';
export * as sp from './src/input/spokenScript';
export * as pc from './src/input/promptCatalog';
export * as wd from './src/domain/withdrawal';
`;
const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', alias: { '@root': path.join(root, 'src') }, logLevel: 'error' });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const { cs, g, sp, pc, wd } = m;

let pass = 0, fail = 0;
const ok = (cond, name, detail = '') => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, detail); } };

// ---------- G1 ----------
const FORBIDDEN = /\bcovered\b|policy (is )?active|policy active hai|dayre mein|दायरे|पॉलिसी चालू|sakriya achhi|antargata/i;
const farmerLines = [];
for (const e of sp.SPOKEN) { for (const s of e.screen) farmerLines.push(['spokenScript.screen', s]); for (const k of ['hi', 'or', 'orHi']) if (e[k]) farmerLines.push(['spokenScript.' + k, e[k]]); }
const catalog = Object.values(pc).find((v) => Array.isArray(v) && v.length && v[0] && typeof v[0].text === 'string') ?? [];
for (const p of catalog) farmerLines.push(['promptCatalog.' + p.id, p.text]);
const sim = fs.readFileSync(path.join(root, 'src/components/FarmerCallSimulator.tsx'), 'utf8');
for (const mm of sim.matchAll(/say\(\s*(['"`])((?:\\.|(?!\1).)*)\1\s*,\s*(['"`])((?:\\.|(?!\3).)*)\3/gs)) { farmerLines.push(['FarmerCallSimulator.say(hi)', mm[2]]); farmerLines.push(['FarmerCallSimulator.say(or)', mm[4]]); }
const sms = fs.readFileSync(path.join(root, 'src/domain/farmerSms.ts'), 'utf8');
for (const mm of sms.matchAll(/text(?:Hi|Or)?:\s*`([^`]*)`/g)) farmerLines.push(['farmerSms', mm[1]]);
const hits = farmerLines.filter(([, t]) => FORBIDDEN.test(t));
ok(farmerLines.length > 100, `G1 scanned ${farmerLines.length} farmer-facing lines`);
ok(hits.length === 0, 'G1 no farmer-facing line states coverage or an active policy', '\n   ' + hits.map(([w, t]) => `${w}: ${t.slice(0, 90)}`).join('\n   '));

// ---------- G2 + G8 ----------
const H = 3600e3;
const T = Date.parse('2026-12-01T12:00:00.000Z'); // the alert / report time
const base = {
    farmerId: 'FARMER-G', farmerMaskedPhone: '****0001', policyRef: 'POL-RAMESH-001', surveyNumber: '112/3', plotId: 'P1',
    enrolledSurveyNumbers: ['112/3'], peril: 'hail', dateCertainty: 'certain', datePrecision: 'exact', language: 'hi', channel: 'call', trigger: 'alert_call',
};
const realNow = Date.now; Date.now = () => T; // report filed at T, right after the alert
const res = await cs.submitEventReport({ ...base, statedEventIso: new Date(T - 20 * H).toISOString() });
Date.now = realNow;
const c = res.caseRecord;
ok(!!c && !!c.caseId, 'G2 case opened for an event 20 h before the alert');
const steps = (now, rec = c) => g.dueSteps(rec, now).map((s) => s.key).join(',');
ok(steps(T) === '', 'G2 at alert time (event +20 h): nothing due', steps(T));
ok(steps(T + 10 * H + 60e3) === 'SMS30', 'G2 at event +30 h (alert +10 h): SMS30 due, counted from the EVENT', steps(T + 10 * H + 60e3));
ok(steps(T + 29 * H) === 'SMS30,FLAG36,CALL48', 'G8 at event +49 h: all overdue steps due at once', steps(T + 29 * H));
const restarted = { ...c, guardian: g.emptyGuardian() }; // call drop / reload: Guardian state lost
ok(steps(T + 29 * H, restarted) === 'SMS30,FLAG36,CALL48', 'G8 restarted Guardian rebuilds from the event, not from zero', steps(T + 29 * H, restarted));
ok(g.hoursSince(c.statedEventIso, T) === 20, 'G2 clock origin is statedEventIso (20 h at alert time)', String(g.hoursSince(c.statedEventIso, T)));

// ---------- G7 ----------
const closed = await cs.officerAction(c.caseId, 'CLOSE', 'OFC-0231', 'Filed via 14447; test closure');
ok(closed && closed.status === 'CLOSED', 'G7 officer can close with a written outcome', closed?.status);
const before = JSON.stringify(closed);
for (const a of ['MARK_REVIEWED', 'CONFIRM_PHOTO_RECEIVED', 'ESCALATE', 'CSC_VISIT', 'RECORD_TICKET']) {
    const after = await cs.officerAction(c.caseId, a, 'OFC-0231', undefined, { ticket: 'T-1' });
    ok(JSON.stringify(after) === before, `G7 closed case is locked against ${a}`);
}

// ---------- G5 audit honesty: a verified withdrawal still records a session-clear failure ----------
const er = { totalErased: 2, smsErased: 1, callNotesErased: 1, contactsErased: 0, callbacksErased: 0, failed: 0, keptLegallyRequired: 1 };
const txt = wd.withdrawalAuditText({ ok: true, channel: 'call', scopesWithdrawn: ['A', 'B', 'C', 'D'], erasure: er, failures: ['saved call session could not be cleared'] });
ok(/also: saved call session could not be cleared/.test(txt), 'G5 verified withdrawal audit text still names a session-clear failure', txt);
console.log(`Guardrail tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
