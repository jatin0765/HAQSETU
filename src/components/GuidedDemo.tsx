// One case, end to end, through the real domain functions. Demo farmer and demo ticket; no real telephony or filing.
import { useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { kit } from './ui';
import { recordConsent } from '../domain/consentLedger';
import { submitEventReport, officerAction } from '../domain/caseStore';
import { parseIntentKeywords } from '../domain/keywordIntent';
import type { CaseRecord } from '../domain/types';

const FARMER = 'FARMER-GUIDED-DEMO';
const SENTENCE = 'कल खेत में ओले गिरे';
const STEPS = ['Alert: demo farmer is called (no case yet)', 'Farmer gives consent A, B, C (D, family SMS, only if a family number is registered)', 'Farmer says what happened; case opens', 'CSC checks identity, records ticket and photo', 'Officer reviews', 'Farmer SMS and case timeline'];

export default function GuidedDemo() {
    const { theme, bumpCases, logAudit, smsFails } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);
    const [step, setStep] = useState(0);
    const [rec, setRec] = useState<CaseRecord | null>(null);
    const [log, setLog] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function next() {
        setBusy(true);
        setError('');
        try {
            let line = '';
            if (step === 0) line = 'Simulated rain alert for the block. An alert never opens a case or starts the 72 h clock.';
            if (step === 1) {
                for (const s of ['A', 'B', 'C'] as const) await recordConsent(FARMER, s, 'granted', 'hi', 'Guided demo');
                line = 'Demo farmer presses 1 for each: consent A, B, C written to the ledger (four scopes exist; D, family SMS, is asked only when a family number is registered).';
            }
            if (step === 2) {
                const i = parseIntentKeywords(SENTENCE);
                const r = await submitEventReport({
                    farmerId: FARMER, farmerMaskedPhone: '****7001', policyRef: `POL-GUIDED-${Date.now()}`, surveyNumber: '12/4', plotId: 'Plot 1', enrolledSurveyNumbers: ['12/4'],
                    peril: i.peril, statedEventIso: new Date(Date.now() - (i.daysAgo ?? 0) * 86400000).toISOString(), dateCertainty: 'certain', datePrecision: 'day', language: 'hi', smsFails,
                });
                setRec(r.caseRecord);
                line = `"${SENTENCE}" → keyword rules: ${i.peril}, ${i.daysAgo} day ago. Case ${r.caseRecord.caseId} opened, NOT filed.`;
            }
            if (step === 3 && rec) {
                await officerAction(rec.caseId, 'CSC_IDENTITY_CHECK', 'CSC/Saathi (demo)');
                await officerAction(rec.caseId, 'RECORD_TICKET', 'CSC/Saathi (demo)', undefined, { ticket: 'DEMO-TICKET', smsFails });
                const u = await officerAction(rec.caseId, 'CONFIRM_PHOTO_RECEIVED', 'CSC/Saathi (demo)', undefined, { photoRef: 'DEMO-PHOTO', smsFails });
                if (u) setRec(u);
                line = 'Identity matched (L2), demo ticket and photo reference recorded by a person.';
            }
            if (step === 4 && rec) {
                const u = await officerAction(rec.caseId, 'MARK_REVIEWED', 'Officer (demo)', undefined, { smsFails });
                if (u) setRec(u);
                line = 'Officer reviewed the file. This is not claim approval; the insurer decides.';
            }
            if (step === 5) line = 'Done. The same case is on the Officer dashboard.';
            await logAudit('guided demo', 'GUIDED_STEP', 'GUIDED_DEMO', line);
            setLog((l) => [...l, line]);
            setStep(step + 1);
            bumpCases();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'step failed');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div style={k.wrap}>
            <h2 style={k.h2}>3-minute guided demo{rec ? ` · ${rec.caseId}` : ''}</h2>
            <p style={k.intro}>Alert, consent, report, CSC, officer, farmer update on one case ID. Alert, call, ticket and photo are simulated.</p>
            <div style={k.card}>
                {STEPS.map((s, i) => (
                    <div key={s} style={{ marginBottom: '8px' }}>
                        <div style={{ ...k.small, fontWeight: i === step ? 800 : 500 }}>{i < step ? '✓' : i + 1 + '.'} {s}</div>
                        {log[i] && <div style={k.note}>{log[i]}</div>}
                    </div>
                ))}
                {step < STEPS.length
                    ? <button style={k.btnPrimary} onClick={next} disabled={busy}>{busy ? 'Working…' : 'Next step'}</button>
                    : <button style={k.btn} onClick={() => { setStep(0); setLog([]); setRec(null); }}>Run again</button>}
                {error && <p style={{ ...k.note, color: p.dangerText }}>{error}</p>}
            </div>
            {step === STEPS.length && rec && (
                <div style={k.card}>
                    <h3 style={k.h3}>{rec.caseId} timeline</h3>
                    {rec.timeline.map((t, i) => <div key={i} style={k.note}>{t.action}: {t.note}</div>)}
                </div>
            )}
        </div>
    );
}
