// PM-KISAN stuck-payment follow-up, reached from the main menu (key 3) after language + consent.
// Everything is answered on the phone's keypad (or by voice): the last 4 digits of the scheme reference are
// typed on the keys, then the status category and the exact next step are spoken in Hindi or Odia, and a
// tracked case + SMS are created. HAQSETU never asks for an OTP and never promises a payment.
// The status SOURCE is simulated: the presenter picks what the demo adapter returns (Presenter controls).
import { useEffect, useRef, useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import WithdrawKeys from './WithdrawKeys';
import { withdrawAndErase, withdrawalAuditText } from '../domain/withdrawal';
import { resolveCaller } from '../domain/helpdesk';
import { phoneKey } from '../domain/types';
import { submitPmKisanCase } from '../domain/caseStore';
import { queueFarmerSms } from '../domain/farmerSms';
import { PmKisanCategory } from '../domain/types';
import StatusTag from './StatusTag';

type PkStep = 'identity' | 'identity_failed' | 'lookup' | 'status' | 'final' | 'withdrawn' | 'withdraw_failed' | 'unregistered';

export type PmkStatusKey = 'ekyc' | 'land' | 'bank' | 'name' | 'pending';
interface StatusInfo { label: string; category: PmKisanCategory; hi: string; or: string; en: string }

export const PMK_STATUS: Record<PmkStatusKey | 'source_down', StatusInfo> = {
    ekyc: { label: 'eKYC not completed', category: 'CITIZEN_ACTION',
        hi: 'Aapka eKYC poora nahi hua hai. Ise CSC par ya PM-KISAN portal par khud poora karein. HAQSETU kabhi OTP nahi maangta.',
        or: 'Apananka eKYC sampurna heini. CSC re kimba PM-KISAN portal re nije sampurna karantu. HAQSETU kebe OTP magena.',
        en: 'Your eKYC is not complete. Complete it at a CSC or on the PM-KISAN portal yourself. HAQSETU never asks for an OTP.' },
    land: { label: 'Land seeding not done', category: 'CITIZEN_ACTION',
        hi: 'Aapki zameen ki seeding baaki hai. Zameen ke kaagaz ke saath krishi ya rajasv daftar jaayein. Adhikari ki madad ke liye case khol diya gaya hai.',
        or: 'Apananka jami seeding baki achhi. Jami kagaja sahita krushi kimba rajaswa karyalaya jaantu. Adhikari sahayata pain case khola gala.',
        en: 'Your land seeding is pending. Visit the agriculture or revenue office with your land record. An officer-assisted case is opened.' },
    bank: { label: 'Aadhaar–bank (NPCI) seeding not enabled', category: 'CITIZEN_ACTION',
        hi: 'Aapka bank khata Aadhaar se nahi juda hai. Apni bank shakha jaakar NPCI seeding chalu karwaayein.',
        or: 'Apananka bank khata Aadhaar sahita juda heini. Bank shakha jaai NPCI seeding chalu karantu.',
        en: 'Your bank account is not linked to Aadhaar (NPCI seeding). Visit your bank branch and ask for NPCI seeding.' },
    name: { label: 'Name mismatch (Aadhaar vs PM-KISAN)', category: 'CITIZEN_ACTION',
        hi: 'Aapka naam Aadhaar aur PM-KISAN record mein alag hai. CSC par jaakar naam sudharwaayein.',
        or: 'Apananka naa Aadhaar o PM-KISAN record re alaga. CSC re naa sudharantu.',
        en: 'Your name differs between Aadhaar and the PM-KISAN record. Get it corrected at a CSC.' },
    pending: { label: 'Pending — instalment not yet released', category: 'TEMPORARY',
        hi: 'Aapki kist abhi jaari nahi hui hai. Case jaanch ke liye darj kar liya gaya hai, abhi aapko kuch nahi karna hai.',
        or: 'Apananka kisti ebe jari heini. Case jancha pain darj hela, ebe apananku kichhi karibaku padibani.',
        en: 'Your instalment has not been released yet. The case is registered for a recheck; nothing to do right now.' },
    source_down: { label: 'Source unreachable', category: 'UNKNOWN',
        hi: 'Jaankari abhi pakki nahi ho payi. Case pending darj kiya gaya hai, adhikari dobara jaanch karenge. Aap PM-KISAN helpline 155261 par bhi call kar sakte hain.',
        or: 'Khabar ebe pakka heini. Case pending darj hela, adhikari puni jancha karibe. PM-KISAN helpline 155261 re call kari paribe.',
        en: 'The status could not be confirmed now. The case is registered as pending and an officer will recheck. You can also call the PM-KISAN helpline 155261.' },
};
const STALE_HI = '28 November ki list ke hisaab se. Kuch bhi karne se pehle CSC ya adhikari se pakka karein.';
const STALE_OR = '28 November talika anusare. Kichhi kariba purbaru CSC kimba adhikari nku pachharantu.';
const ENROLLED_REFERENCE_LAST4 = '4821';

export default function PmKisanFlow({ language, unregistered = false, maskedPhone, phone, onExit }: { language: 'Hindi' | 'Odia' | null; unregistered?: boolean; maskedPhone: string; phone: string; onExit: () => void }) {
    const { sourceApiDown, theme, logAudit, smsFails, pmkStatus, pmkTier, bumpCases } = useDemoState();
    const p = getPalette(theme);
    const lang: 'hi' | 'or' = language === 'Odia' ? 'or' : 'hi';
    const farmerId = resolveCaller(phone)?.farmerId ?? `UNVERIFIED-${phoneKey(phone)}`;
    const say = (hi: string, or: string) => (lang === 'or' ? or : hi);
    const [step, setStep] = useState<PkStep>(unregistered ? 'unregistered' : 'identity');
    const [digits, setDigits] = useState('');
    const [attempts, setAttempts] = useState(0);
    const [wrong, setWrong] = useState(false);
    const [caseId, setCaseId] = useState('');
    const [saveError, setSaveError] = useState('');
    const [repeatTick, setRepeatTick] = useState(0);
    const stepRef = useRef(step);
    stepRef.current = step;

    const statusKey: PmkStatusKey | 'source_down' = sourceApiDown ? 'source_down' : pmkStatus;
    const info = PMK_STATUS[statusKey];
    const stale = pmkTier === 2 && statusKey !== 'source_down';
    const actionHi = `${stale ? STALE_HI + ' ' : ''}${info.hi}`;
    const actionOr = `${stale ? STALE_OR + ' ' : ''}${info.or}`;

    // Digits of the scheme reference come from the phone's keypad (or the keyboard).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (stepRef.current !== 'identity') return;
            if (/^[0-9]$/.test(e.key)) { e.stopImmediatePropagation(); setWrong(false); setDigits((d) => (d.length < 4 ? d + e.key : d)); }
            else if (e.key === '*' || e.key === 'Backspace') { e.stopImmediatePropagation(); setDigits((d) => d.slice(0, -1)); }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, []);

    useEffect(() => {
        if (step !== 'identity' || digits.length !== 4) return;
        const t = window.setTimeout(() => {
            if (digits === ENROLLED_REFERENCE_LAST4) {
                logAudit('farmer (PM-KISAN call)', 'IDENTITY_L1_PASSED', 'L1_LAST4_MATCH', 'Last 4 digits of the scheme reference matched the enrolled record (registered number + reference = L1)');
                setStep('lookup');
                return;
            }
            const n = attempts + 1;
            setAttempts(n);
            setDigits('');
            if (n >= 2) {
                logAudit('system', 'IDENTITY_CHECK_FAILED_RATE_LIMITED', 'L1_TWO_WRONG_ANSWERS', 'Two incorrect reference attempts — call ended with a generic message (shared-phone safety rule)');
                setStep('identity_failed');
            } else setWrong(true);
        }, 450);
        return () => window.clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [digits, step]);

    useEffect(() => {
        if (step !== 'lookup') return;
        const t = window.setTimeout(() => setStep('status'), 1400);
        return () => window.clearTimeout(t);
    }, [step]);

    async function withdraw() {
        const w = await withdrawAndErase(farmerId, maskedPhone, lang, 'pmkisan_call');
        if (!w.ok) {
            logAudit('farmer (PM-KISAN call)', 'CONSENT_WITHDRAW_FAILED', 'PILLAR1_FAIL_CLOSED', `Farmer pressed 0, then 1, during the PM-KISAN call. ${withdrawalAuditText(w)}`);
            setStep('withdraw_failed');
            return;
        }
        logAudit('farmer (PM-KISAN call)', 'CONSENT_WITHDRAWN', 'PILLAR1_WITHDRAW', `Farmer pressed 0, then 1, during the PM-KISAN call. ${withdrawalAuditText(w)}`);
        setStep('withdrawn');
    }

    async function registerCase() {
        setSaveError('');
        try {
            const rec = await submitPmKisanCase({
                farmerId, farmerMaskedPhone: maskedPhone, statusKey,
                category: info.category, actionGiven: info.en, sourceTier: pmkTier,
            });
            setCaseId(rec.caseId);
            await queueFarmerSms({
                kind: 'COMMAND_REPLY', caseId: rec.caseId, farmerMaskedPhone: maskedPhone, farmerId, language: lang, simulateFailure: smsFails,
                custom: { hi: `HAQSETU: PM-KISAN case ${rec.caseId}. ${actionHi} Hum kabhi OTP/PIN nahi maangte.`, or: `HAQSETU: PM-KISAN case ${rec.caseId}. ${actionOr} Ame kebe OTP/PIN magu nahun.`, en: `PM-KISAN case ${rec.caseId}. ${stale ? 'As of the 28 Nov list; confirm before acting. ' : ''}${info.en} We never ask for OTP/PIN.` },
            });
            logAudit('system', 'PMKISAN_CASE_CREATED', 'PMKISAN_TRACKED', `PM-KISAN case ${rec.caseId} persisted — category ${rec.category}, source tier ${pmkTier}; SMS with the next step sent (simulated gateway)`);
            bumpCases();
            setStep('final');
        } catch (err) {
            setSaveError(err instanceof Error ? err.message : 'unknown error');
        }
    }

    const opt = (k: string, label: string, onClick: () => void) => (
        <button className="hq-opt" style={{ textAlign: 'left' }} onClick={onClick}><b className="hq-k">{k}</b>{' '}<span className="hq-l">{label}</span></button>
    );
    const box = (i: number) => (
        <span key={i} style={{ width: 38, height: 44, borderRadius: 10, display: 'inline-grid', placeItems: 'center', fontSize: 22, fontWeight: 700, color: '#fff', background: 'rgba(255,255,255,.06)', border: `2px solid ${digits.length === i ? '#3ddc84' : 'rgba(255,255,255,.18)'}`, transition: 'border-color .2s, transform .3s cubic-bezier(.2,1.6,.4,1)', transform: digits[i] ? 'scale(1.06)' : 'none' }}>
            {digits[i] ? '•' : ''}
        </span>
    );

    return (
        <div className="hq-pk" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {step === 'unregistered' && (
                <>
                    <p className="hq-sys">SYSTEM — PM-KISAN · UNREGISTERED NUMBER</p>
                    <p data-hq-speech="1" className="hq-say">{say('"PM-KISAN ki jaankari sirf registered number par di jaati hai. Kripya registered number se call karein ya CSC se milein."', '"PM-KISAN tathya kebala registered number re diajae. Registered number ru call karantu kimba CSC nku bhetantu."')}</p>
                    <p className="hq-gloss">Identity ladder: status needs the registered number plus the scheme reference (L1). An unknown number hears nothing about the payment.</p>
                    {opt('*', say('Main menu', 'Mukhya menu'), onExit)}
                </>
            )}

            {step === 'identity' && (
                <div data-hq-digit-entry="1" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <p className="hq-sys">SYSTEM — PM-KISAN · IDENTITY CHECK (L1)</p>
                    <p data-hq-speech="1" className="hq-say">{wrong
                        ? say('"Yeh number record se mel nahi khata. Kripya aakhri 4 ank dobara dabaiye. Yeh aakhri koshish hai."', '"Ei number record sahita mela khauni. Shesha 4 anka puni dabantu. Eha shesha chesta."')
                        : say('"PM-KISAN kist ki jaankari ke liye, apne scheme reference number ke aakhri 4 ank dabaiye."', '"PM-KISAN kisti tathya pain, apananka scheme reference number ra shesha 4 anka dabantu."')}</p>
                    <div aria-label="Digits entered" style={{ display: 'flex', gap: 8, justifyContent: 'center', margin: '6px 0' }}>{[0, 1, 2, 3].map(box)}</div>
                    <p style={{ margin: 0, fontSize: 12, color: '#a7adc2', textAlign: 'center' }}>{say('Phone ke keypad se dabaiye · * = mitaaiye', 'Phone keypad re dabantu · * = libhantu')}</p>
                    <p className="hq-gloss">Typed on the phone's keys; checked against the enrolled record (demo reference ends 4821). This proves possession of the registered phone (L1), not full identity. Two wrong answers end the call with a generic message. HAQSETU never asks for an OTP.</p>
                </div>
            )}

            {step === 'identity_failed' && (
                <>
                    <p className="hq-sys">SYSTEM — IDENTITY CHECK NOT PASSED (2 WRONG ANSWERS)</p>
                    <p data-hq-speech="1" className="hq-say">{say('"Is number par abhi jaankari nahi di ja sakti. Kripya apne CSC ya PM-KISAN helpline 155261 par sampark karein."', '"Ei number re ebe tathya diajaipariba nahin. CSC kimba PM-KISAN helpline 155261 re jogajog karantu."')}</p>
                    <p className="hq-gloss">Deliberately generic: it does not say which digits were wrong or whether a record exists, so someone holding a shared phone cannot keep guessing. Nothing was looked up.</p>
                    {opt('*', say('Main menu', 'Mukhya menu'), onExit)}
                </>
            )}

            {step === 'lookup' && (
                <>
                    <p className="hq-sys">SYSTEM — PM-KISAN · SOURCE LOOKUP (TIER {pmkTier}, DEMO ADAPTER)</p>
                    <p data-hq-speech="1" className="hq-say">{say('"Dhanyavaad. Ek pal, aapka record dekh rahe hain."', '"Dhanyabad. Tike rahantu, apananka record dekhuchhu."')}</p>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 6, margin: '10px 0' }} aria-hidden>
                        {[0, 1, 2].map((i) => <span key={i} style={{ width: 9, height: 9, borderRadius: 5, background: '#3ddc84', animation: `hqPkDot 1s ${i * 0.15}s ease-in-out infinite` }} />)}
                    </div>
                    <style>{'@keyframes hqPkDot { 0%,100% { opacity: .25; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-4px); } }'}</style>
                    <p className="hq-gloss">Tier {pmkTier} source: {pmkTier === 1 ? 'PM-KISAN API (mock)' : pmkTier === 2 ? 'periodic CSV list as of 28 Nov (may be stale — the farmer is told to confirm)' : 'officer-entered status'}. Demo data.</p>
                </>
            )}

            {step === 'status' && (
                <>
                    <p className="hq-sys">SYSTEM — PM-KISAN STATUS · {info.label.toUpperCase()} · {info.category}</p>
                    <p data-hq-speech="1" className="hq-say" key={repeatTick}>{`"${say(actionHi, actionOr)} ${say('Dobara sunne ke liye 1. Case darj karke SMS paane ke liye 2.', 'Puni sunibaku 1. Case darj kari SMS pain 2.')}"`}</p>
                    <p className="hq-gloss">A named, fixable cause maps to one plain next step — never a guess, never an amount, never a payment promise. {stale ? 'Tier 2 list is dated, so the farmer is told to confirm before acting.' : ''}{statusKey === 'source_down' ? 'Source down: pending, not confirmed; an officer rechecks.' : ''}</p>
                    {saveError && <p className="hq-gloss" style={{ color: '#f0b35a', display: 'block' }}>⚠ Could not save the case: {saveError}</p>}
                    {opt('1', say('Dobara sunein', 'Puni sunantu'), () => setRepeatTick((n) => n + 1))}
                    {opt('2', say('Case darj karein + SMS', 'Case darj + SMS'), () => void registerCase())}
                    {opt('*', say('Main menu', 'Mukhya menu'), onExit)}
                </>
            )}

            {step === 'final' && (
                <>
                    <p className="hq-sys">SYSTEM — PM-KISAN CASE {caseId} REGISTERED · SMS SENT</p>
                    <p data-hq-speech="1" className="hq-say">{say(`"Aapka PM-KISAN case ${caseId} darj ho gaya hai, aur agla kadam SMS mein bhej diya gaya hai. Hum koi rakam ya bhugtaan ka vaada nahi karte. Main menu ke liye star dabaiye, ya call kaatne ke liye laal button."`, `"Apananka PM-KISAN case ${caseId} darj hela, agami padakshepa SMS re pathaa gala. Ame kounasi rashi kimba paisa pratishruti diu nahun. Mukhya menu pain star, call katibaku laal button."`)}</p>
                    <p className="hq-gloss">Case {caseId} is persisted and tracked; the SMS (simulated gateway) carries the case number and the next step only.</p>
                    {opt('*', say('Main menu', 'Mukhya menu'), onExit)}
                </>
            )}

            {step === 'withdraw_failed' && (
                <>
                    <p className="hq-sys">SYSTEM — WITHDRAWAL NOT SAVED · FARMER ON CONTACT-SUPPRESSED LIST</p>
                    <p data-hq-speech="1" className="hq-say">{say('"Anumati abhi save nahi ho payi. Aapse koi call ya SMS nahi hoga. Insaan se baat: 9"', '"Anumati ebe save hei parila nahin. Apananku kounasi call kimba SMS hebani. Manisha sahita katha: 9"')}</p>
                    <p className="hq-gloss">Fail-closed: the ledger could not be verified; no contact this session; CONSENT_WITHDRAW_FAILED is in the audit log.</p>
                </>
            )}
            {step === 'withdrawn' && (
                <>
                    <p className="hq-sys">SYSTEM — CONSENT WITHDRAWN</p>
                    <p data-hq-speech="1" className="hq-say">{say('"Anumati wapas le li gayi. HAQSETU ab aapko call ya SMS nahi karega. Aapka case officer ke paas rahega. Madad chahiye to khud 1800-000-4247 par call karein."', '"Anumati phera nia gala. HAQSETU au apananku call kimba SMS karibani. Apananka case officer nka pakhare rahiba. Sahayata darkar hele nije 1800-000-4247 re call karantu."')}</p>
                    <p className="hq-gloss">All four consent scopes (A, B, C, D) withdrawn and non-required data erased (one path: withdrawal.ts); no more farmer SMS or calls.</p>
                </>
            )}

            {['identity', 'lookup', 'status'].includes(step) && (
                <div className="hq-wrow" style={{ display: 'flex', justifyContent: 'flex-start', marginTop: 4 }}>
                    <WithdrawKeys style={{ padding: '4px 8px', fontSize: '12px', borderRadius: 14, border: '1px solid rgba(255,255,255,.12)', background: 'transparent', color: '#cfd3e1' }} onConfirm={withdraw} />
                </div>
            )}
            <p className="hq-gloss" style={{ color: p.textFaint }}><StatusTag kind="BUILT" /> identity check, case record, SMS text · <StatusTag kind="SIMULATED" /> PM-KISAN status source and SMS gateway</p>
        </div>
    );
}
