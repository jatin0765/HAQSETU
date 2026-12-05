import { saveCallNote, type ErasureReport } from '../domain/retention';
import { withdrawAndErase, withdrawalAuditText } from '../domain/withdrawal';
import { policySignal } from '../domain/caseStore';
import { bookCallback, recordContact } from '../domain/outreach';
import { queueFarmerSms } from '../domain/farmerSms';
import { useEffect, useRef, useState } from 'react';
import FlipPhone, { type PhoneKey } from './FlipPhone';
import CallCoach from './CallCoach';
import { takeAnswers, clearAnswers } from '../input/answerLog';
import DemoClockBar from './DemoClockBar';
import MiniOfficerQueue from './MiniOfficerQueue';
import PhoneHome, { type CallLogEntry, type PhoneHomeHandle } from './PhoneHome';
import { putPrivateItem, getPrivateItem } from '@root/platform/storage';
import DeadlineGuardian from './DeadlineGuardian';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { t } from './i18n';
import PmKisanFlow, { PMK_STATUS } from './PmKisanFlow';
import WithdrawKeys from './WithdrawKeys';
import VoiceButton from './VoiceButton';
import PhoneShell from './PhoneShell';
import FarmerSmsInbox, { useFarmerSms } from './FarmerSmsInbox';
import StatusTag, { Maturity } from './StatusTag';
import { submitEventReport, appendCaseTimeline, getCase, listAllCases } from '../domain/caseStore';
import { Peril, HarvestStatus, CoverageCheckResult } from '../domain/types';
import { evaluateCoverage } from '../domain/rulesEngine';
import { keywordReading, modelReading, compareReadings, type Reading, type Comparison } from '../domain/twoReader';
import { officerAction } from '../domain/caseStore';
import { recordConsent, withdrawAllConsent, hasActiveConsent, getConsents } from '../domain/consentLedger';
import CallInputHUD from './CallInputHUD';
import { startRinging, stopRinging, startRingback, stopRingback } from '../input/ringtone';
import { warmUpSpeech } from '../input/tts';
import { statusReadout, readoutText } from '../domain/statusReadout';
import { HAQSETU_TOLLFREE, RAMESH, FARMER_REGISTRY, resolveCaller, mockPolicyStatus, SLOTS, bookVisit, saveSession, loadSession, clearSession, resumePoint, type Slot, type CallSession } from '../domain/helpdesk';
import { extractFromFreeText, dateReferenceToWhenLabel, ExtractionResult } from '../domain/aiExtraction';

type Step =
    | 'idle'
    | 'ringing'
    | 'dialing'
    | 'missed_sent'
    | 'resume_offer'
    | 'main_menu'
    | 'status_inbound'
    | 'csc_info'
    | 'csc_booked'
    | 'human_help'
    | 'human_booked'
    | 'family_sms'
    | 'photo_help'
    | 'incoming'
    | 'no_damage'
    | 'language'
    | 'consent'
    | 'event_what'
    | 'event_what_ai'
    | 'event_when'
    | 'event_harvest'
    | 'event_plot'
    | 'low_confidence'
    | 'callback_booked'
    | 'hung_up'
    | 'call_dropped'
    | 'coverage_check'
    | 'intimation'
    | 'consent_share'
    | 'share_refused'
    | 'consent_saathi'
    | 'dossier'
    | 'officer_approval'
    | 'final_status'
    | 'withdrawn'
    | 'withdraw_failed'
    | 'consent_error';

type FlowMode = 'pmfby' | 'pmkisan';

const DEMO_BLOCK = 'Kendrapara Block 4';

const HARVEST_LABELS: Record<HarvestStatus, string> = {
    standing: 'Standing (not cut yet)',
    cut_within_14d: 'Cut within last 14 days',
    cut_over_14d: 'Cut over 14 days ago',
    unknown: 'Not sure',
};

const JOURNEY_STEPS: { key: Step[]; label: string; tag: Maturity }[] = [
    { key: ['idle', 'ringing', 'dialing', 'missed_sent'], label: '1. Trigger — an alert call, the farmer calls in, or a missed call is called back', tag: 'SIMULATED' },
    { key: ['resume_offer', 'main_menu', 'status_inbound', 'csc_info', 'csc_booked', 'human_help', 'human_booked'], label: 'Inbound menu — report, case status, PM-KISAN, nearest CSC, talk to a person', tag: 'BUILT' },
    { key: ['language', 'consent', 'incoming', 'no_damage'], label: '2. Language, consent A (OTP warning first), then the alert question', tag: 'BUILT' },
    { key: ['event_what', 'event_what_ai', 'event_when', 'event_harvest', 'event_plot', 'low_confidence', 'call_dropped'], label: '3-4. What happened, when, harvest, which plot (keypad, or voice/text)', tag: 'BUILT' },
    { key: ['coverage_check'], label: '5. Coverage pre-check (engine verdict, Tier 1-3)', tag: 'BUILT' },
    { key: ['intimation'], label: '6. Case opened — insurer intimation pending', tag: 'BUILT' },
    { key: ['consent_share', 'share_refused'], label: '7a. Consent B — share dossier with officer/insurer', tag: 'BUILT' },
    { key: ['photo_help'], label: '6b. Wild-animal photo help (app steps or Saathi home visit)', tag: 'BUILT' },
    { key: ['consent_saathi'], label: '7b. Consent C — Saathi may see case detail', tag: 'BUILT' },
    { key: ['family_sms'], label: '7b+. Consent D — SMS copy to a family member', tag: 'BUILT' },
    { key: ['dossier'], label: '7c. Saathi photo & dossier (photo step is simulated)', tag: 'SIMULATED' },
    { key: ['officer_approval'], label: '8. Dossier in officer queue — review pending', tag: 'BUILT' },
    { key: ['final_status'], label: 'Farmer hears status (SMS is simulated)', tag: 'SIMULATED' },
];

const RING_CSS = `
/* ---- the call, as it looks on the farmer's flip phone ---- */
.hq-callscreen { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; background: radial-gradient(ellipse at 50% -10%, #173a2c 0%, #0b0f1c 55%); animation: hqPop .38s cubic-bezier(.34,1.56,.64,1) both; }
.hq-callscreen .hq-callhead { padding: 6px 8px 4px !important; text-align: center; }
.hq-callscreen .hq-callhead p:first-child { font-size: 12px !important; color: #3ddc84 !important; font-weight: 700; letter-spacing: .5px; }
.hq-callscreen .hq-callhead p:last-child { font-size: 14px !important; margin: 1px 0 0 !important; }
.hq-call-scroll { flex: 1 1 auto; overflow-y: auto; padding: 4px 8px 8px; scroll-behavior: smooth; display: flex; flex-direction: column; gap: 6px; }
.hq-call-scroll > div { display: flex; flex-direction: column; gap: 6px; background: transparent !important; padding: 0 !important; border: none !important; box-shadow: none !important; min-height: 0 !important; }
.hq-callscreen .hq-gloss, .hq-callscreen .hq-sys, .hq-callscreen .hq-reset { display: none !important; }
.hq-callscreen .hq-say { font-size: 13px !important; line-height: 1.45 !important; color: #f4f5fa !important; background: rgba(255,255,255,.05); border-left: 3px solid #3ddc84; border-radius: 8px; padding: 7px 9px !important; margin: 0 !important; }
.hq-callscreen .hq-say::before { content: '🔊 '; font-size: 12px; }
.hq-callscreen [style*="grid-template-columns"] { display: flex !important; flex-direction: column !important; gap: 0 !important; }
.hq-callscreen .hq-wrow button { all: unset; box-sizing: border-box; border: 1px solid rgba(255,255,255,.12); padding: 4px 8px; font-size: 12px; border-radius: 14px; color: #cfd3e1; cursor: pointer; margin: 2px; }
.hq-callscreen .hq-opt { all: unset; box-sizing: border-box; font-family: inherit !important; display: flex !important; align-items: center; gap: 8px; width: 100% !important; padding: 7px 8px !important; font-size: 13px !important; color: #eef0f7; border-bottom: 1px solid rgba(255,255,255,.07); cursor: pointer; border-radius: 6px; transition: background .2s, padding-left .3s cubic-bezier(.34,1.56,.64,1); }
.hq-callscreen .hq-opt:hover, .hq-callscreen .hq-opt:focus-visible { background: rgba(61,220,132,.16); padding-left: 13px !important; outline: none; }
.hq-callscreen .hq-opt .hq-k { display: inline-grid; place-items: center; min-width: 22px; height: 22px; border-radius: 6px; background: #e9ebf1; color: #151824; font-size: 12.5px; font-weight: 800; flex: 0 0 auto; }
.hq-callscreen .hq-opt .hq-l { flex: 1 1 auto; text-align: left; }
.hq-callscreen .hq-cont { all: unset; box-sizing: border-box; display: block; width: 100%; text-align: center; padding: 8px !important; border-radius: 10px; background: linear-gradient(180deg, #2bb673, #1f9d55); color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; transition: transform .25s cubic-bezier(.34,1.56,.64,1); }
.hq-callscreen .hq-cont:active { transform: scale(.95); }
.hq-callscreen .hq-cont[disabled] { opacity: .6; }
.hq-callscreen textarea { font-size: 12.5px !important; }
.hq-callscreen .hq-help-row, .hq-callscreen .hq-wrow { justify-content: flex-start !important; }
.hq-callscreen .hq-help-row .hq-opt, .hq-callscreen .hq-wrow .hq-opt { width: auto !important; border: 1px solid rgba(255,255,255,.12); padding: 4px 8px !important; font-size: 12px !important; border-radius: 14px; }
.hq-callscreen .hq-ringing { padding-top: 26px; }
.hq-callscreen .hq-ring-actions { gap: 44px; margin-top: 30px; }
.hq-callscreen .hq-ring-btn { width: 56px; height: 56px; font-size: 22px; }
.hq-callscreen .hq-ring-btn span { top: 60px; font-size: 12px; }
/* demo controls beside the phone */
.hq-phone-col { display: flex; flex-direction: row; align-items: flex-start; gap: 12px; }
.hq-clock-row { margin: 0 0 12px; }
.hq-clock-row > div { padding: 6px 12px !important; }
.hq-more { margin-top: 10px; font-size: 12.5px; }
.hq-more > summary { cursor: pointer; font-weight: 700; padding: 6px 0; list-style: none; }
.hq-more > summary::before { content: '▸ '; display: inline-block; transition: transform .25s cubic-bezier(.34,1.56,.64,1); }
.hq-more[open] > summary::before { transform: rotate(90deg); }
.hq-demo-controls { border: 1px dashed #c9c2b2; border-radius: 14px; padding: 12px 14px; background: rgba(240,236,224,.35); }
.hq-right .hq-narration { margin: 0 !important; } .hq-narration .hq-more { margin-top: 0; }
.hq-dc-title { font-size: 13px; font-weight: 800; margin-bottom: 6px; cursor: pointer; list-style: none; } .hq-dc-title span { font-weight: 500; opacity: .7; }
.hq-dc-title::before { content: '▸ '; display: inline-block; transition: transform .25s cubic-bezier(.34,1.56,.64,1); } .hq-demo-controls[open] > .hq-dc-title::before { transform: rotate(90deg); }
.hq-coach { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 14px; box-shadow: 0 6px 18px rgba(227,151,47,.18); animation: hqCoachIn .45s cubic-bezier(.2,1.6,.4,1) both; }
@keyframes hqCoachIn { from { opacity: 0; transform: translateY(-6px) scale(.97); } to { opacity: 1; transform: none; } }
.hq-coach-icon { font-size: 18px; animation: hqNudge 2.4s ease-in-out infinite; }
@keyframes hqNudge { 0%, 100% { transform: rotate(0); } 50% { transform: rotate(-14deg); } }
.hq-spot { position: relative; z-index: 4; box-shadow: 0 0 0 3px #f0a53a, 0 0 0 9px rgba(240,165,58,.32) !important; animation: hqSpot 1.3s ease-in-out infinite !important; }
@keyframes hqSpot { 0%, 100% { box-shadow: 0 0 0 3px #f0a53a, 0 0 0 6px rgba(240,165,58,.35); } 50% { box-shadow: 0 0 0 3px #f0a53a, 0 0 0 13px rgba(240,165,58,0); } }
.hq-q-new { animation: hqQNew .6s cubic-bezier(.2,1.6,.4,1) both; }
@keyframes hqQNew { from { opacity: 0; transform: translateX(-10px) scale(.96); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .hq-coach, .hq-coach-icon, .hq-spot, .hq-q-new { animation: none !important; } }
.hq-dc-row { display: flex; gap: 8px; flex-wrap: wrap; }
.hq-dc-row button { padding: 8px 10px; border-radius: 9px; border: 1px solid #c9c2b2; background: #fff; color: #1e2230; font-weight: 700; font-size: 12.5px; cursor: pointer; transition: transform .25s cubic-bezier(.34,1.56,.64,1); }
.hq-dc-row button:active { transform: scale(.95); } .hq-dc-row button[disabled] { opacity: .5; cursor: not-allowed; }
.hq-dc-pmk { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 12.5px; margin-top: 8px; } .hq-dc-pmk select { padding: 5px 7px; border-radius: 8px; border: 1px solid #c9c2b2; font-size: 12.5px; background: #fff; color: #1e2230; }
.hq-dc-check { display: flex; gap: 6px; align-items: center; font-size: 12.5px; margin-top: 8px; }
.hq-dc-hint { font-size: 12px; line-height: 1.5; margin: 6px 0 0; opacity: .85; }
@media (prefers-color-scheme: dark) { .hq-demo-controls { background: rgba(255,255,255,.04); border-color: #3a3f52; } .hq-dc-row button { background: #1d2130; color: #eef0f7; border-color: #3a3f52; } }
.hq-ringing { display: flex; flex-direction: column; align-items: center; padding: 18px 0 6px; }
.hq-ring-avatar { width: 84px; height: 84px; border-radius: 50%; display: grid; place-items: center; font-size: 36px; background: #1f6f4a; color: #fff; animation: hqRingPulse 1.2s ease-out infinite, hqRingShake 3s ease-in-out infinite; }
@keyframes hqRingPulse { 0% { box-shadow: 0 0 0 0 rgba(46,180,110,.55); } 80% { box-shadow: 0 0 0 26px rgba(46,180,110,0); } 100% { box-shadow: 0 0 0 0 rgba(46,180,110,0); } }
@keyframes hqRingShake { 0%, 12%, 100% { transform: rotate(0); } 2%, 6%, 10% { transform: rotate(-12deg); } 4%, 8% { transform: rotate(12deg); } }
.hq-ring-actions { display: flex; gap: 56px; margin-top: 22px; }
.hq-ring-btn { width: 66px; height: 66px; border-radius: 50%; border: none; cursor: pointer; color: #fff; font-size: 26px; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; }
.hq-ring-btn span { position: absolute; top: 72px; font-size: 13px; color: #e4e5f2; font-weight: 600; }
.hq-ring-accept { background: #1fa463; animation: hqAcceptBob 1.2s ease-in-out infinite; }
.hq-ring-decline { background: #d93a3a; }
.hq-ring-btn:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
@keyframes hqAcceptBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
@media (prefers-reduced-motion: reduce) { .hq-ring-avatar, .hq-ring-accept { animation: none; } }
`;

// Mirrors the demo narration of the current call screen (hidden on the small phone screen) beside the phone.
function NowExplainer({ color, muted, hi = false }: { color: string; muted: string; hi?: boolean }) {
    const [txt, setTxt] = useState<{ sys: string; gloss: string[] }>({ sys: '', gloss: [] });
    useEffect(() => {
        const read = () => {
            const root = document.querySelector('.hq-callscreen');
            const ring = root?.querySelector('.hq-ringing') ? 'Phone ringing — answer with the green key, reject with red' : '';
            const sys = root?.querySelector('.hq-sys')?.textContent ?? (root ? ring || 'On a call' : '');
            const gloss = Array.from(root?.querySelectorAll('.hq-gloss') ?? []).map((n) => n.textContent ?? '').filter(Boolean);
            setTxt((cur) => (cur.sys === sys && cur.gloss.join('|') === gloss.join('|') ? cur : { sys, gloss }));
        };
        const mo = new MutationObserver(read);
        mo.observe(document.body, { subtree: true, childList: true, characterData: true });
        read();
        return () => mo.disconnect();
    }, []);
    return (
        <div aria-live="polite" style={{ fontSize: '12.5px', lineHeight: 1.55, color: muted, margin: '6px 0 10px' }}>
            <b style={{ color }}>{txt.sys ? txt.sys.replace(/^SYSTEM — /, '') : hi ? 'फ़ोन खाली — होम स्क्रीन' : 'Phone idle — home screen'}</b>
            {(txt.gloss.length ? txt.gloss : [hi ? 'प्रस्तुतकर्ता कंट्रोल से अलर्ट SMS भेजें या HAQSETU की कॉल करें, फिर किसान की तरह फ़ोन चलाएँ।' : 'Use the presenter controls to send the alert SMS or place HAQSETU\'s call, then work the phone like the farmer.']).map((g, i) => <p key={i} style={{ margin: '4px 0 0' }}>{g}</p>)}
        </div>
    );
}

export default function FarmerCallSimulator() {
    const { sourceApiDown, noisyAudio, callDropped, tiersDisagree, smsFails, theme, uiLanguage, logAudit, bumpCases, pmkStatus, setPmkStatus, pmkTier, setPmkTier } = useDemoState();
    const p = getPalette(theme);
    const strings = t(uiLanguage);

    const [flowMode, setFlowMode] = useState<FlowMode>('pmfby');
    const [step, setStep] = useState<Step>('idle');
    const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
    const [callSecs, setCallSecs] = useState(0);
    const [answer, setAnswer] = useState<null | 'why' | 'status' | 'photo_steps' | 'saathi_photo'>(null);
    const [trigger, setTrigger] = useState<'alert_call' | 'inbound_call' | 'missed_call'>('alert_call');
    const [unregistered, setUnregistered] = useState(false);
    const [resumeData, setResumeData] = useState<CallSession | null>(null);
    const [returnTo, setReturnTo] = useState<Step>('main_menu');
    const [bookedLine, setBookedLine] = useState('');
    // ---- the farmer's phone: call log, toast, home-screen handle ----
    const [callLog, setCallLog] = useState<CallLogEntry[]>([]);
    const [toast, setToast] = useState<string | null>(null);
    const homeRef = useRef<PhoneHomeHandle | null>(null);
    const dialTimer = useRef<number | undefined>(undefined);
    const PHONE_LOG = 'haqsetu-phone-calllog-v1';
    useEffect(() => { void getPrivateItem({ tableName: PHONE_LOG, key: 'log' }).then((r) => { if (r) setCallLog(JSON.parse(r.item.value)); }).catch(() => undefined); }, []);
    function addLog(e: Omit<CallLogEntry, 'id' | 'atIso'>) {
        setCallLog((cur) => {
            const next = [{ ...e, id: `CL-${Date.now()}-${Math.floor(Math.random() * 999)}`, atIso: new Date().toISOString() }, ...cur].slice(0, 30);
            void putPrivateItem({ tableName: PHONE_LOG, key: 'log', value: JSON.stringify(next) }).catch(() => undefined);
            return next;
        });
    }
    function showToast(t: string) { setToast(t); window.setTimeout(() => setToast((x) => (x === t ? null : x)), 2600); }
    const HQ_NAME = 'HAQSETU Krishi Sahayata';
    // The SMS column is exactly as tall as the phone beside it (wide screens).
    const layoutRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        const lay = layoutRef.current;
        const col = lay?.querySelector('.hq-phone-col') as HTMLElement | null;
        if (!lay || !col || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => lay.style.setProperty('--hq-phone-h', `${Math.round(col.getBoundingClientRect().height)}px`));
        ro.observe(col);
        return () => ro.disconnect();
    }, []);
    const xl = (en: string, hi: string) => (uiLanguage === 'hi' ? hi : en);
    // A connected call turns the microphone and the IVR voice on by themselves (no "Speak" button to press).
    const callLive = flowMode === 'pmkisan' || !['idle', 'dialing', 'ringing', 'missed_sent'].includes(step);
    useEffect(() => { window.dispatchEvent(new CustomEvent('haqsetu:call-live', { detail: callLive })); }, [callLive]);
    const [coachOn, setCoachOnState] = useState<boolean>(() => { try { return window.localStorage.getItem('hq-pref-coach') !== '0'; } catch { return true; } });
    const setCoachOn = (v: boolean) => { setCoachOnState(v); try { window.localStorage.setItem('hq-pref-coach', v ? '1' : '0'); } catch { /* preference only */ } };
    // Caller ID: the presenter picks which registered farmer is holding the phone; "unregistered" overrides it.
    const [callerProfileId, setCallerProfileId] = useState<string>(RAMESH.farmerId);
    const profile = FARMER_REGISTRY.find((f) => f.farmerId === callerProfileId) ?? RAMESH;
    const voiceHint = '🔊 speaker';
    const callerMasked = unregistered ? '****9090' : profile.maskedPhone; // unregistered = a number HAQSETU has no record of
    const caller = resolveCaller(callerMasked); // null for an unregistered number
    const farmerId = caller?.farmerId ?? `UNVERIFIED-${callerMasked.slice(-4)}`;
    const phoneUnread = useFarmerSms(profile.maskedPhone).unreadCount;
    const [statusLine, setStatusLine] = useState('');
    const [language, setLanguage] = useState<'Hindi' | 'Odia' | null>(null);
    const [cause, setCause] = useState<string | null>(null);
    const [when, setWhen] = useState<string | null>(null);
    const [plot, setPlot] = useState<string | null>(null);
    const [harvest, setHarvest] = useState<HarvestStatus | null>(null);
    const [retries, setRetries] = useState(0);
    const [ticket, setTicket] = useState('');
    const [caseId, setCaseId] = useState('');
    const [hasDropped, setHasDropped] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [coverageResult, setCoverageResult] = useState<CoverageCheckResult | null>(null);
    const [wasExistingCase, setWasExistingCase] = useState(false);
    const [farmerPhone] = useState('9876543210'); // demo farmer phone; masked everywhere it's shown

    const [saathiCanView, setSaathiCanView] = useState<boolean | null>(null);
    const [freeText, setFreeText] = useState('');
    const [aiExtracting, setAiExtracting] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [aiResult, setAiResult] = useState<ExtractionResult | null>(null);
    // D3 two-reader check
    const [readings, setReadings] = useState<{ kw: Reading; model: Reading | null; modelNote: string; cmp: Comparison } | null>(null);
    const [intakeNeedsReview, setIntakeNeedsReview] = useState(false);
    const [erasure, setErasure] = useState<ErasureReport | null>(null);
    const [resumeFailed, setResumeFailed] = useState(false);
    const [whyCall, setWhyCall] = useState(false);

    const activeLabel = JOURNEY_STEPS.find((j) => j.key.includes(step))?.label;

    const styles: Record<string, React.CSSProperties> = {
        layout: {},
        phoneOuter: {
            backgroundColor: p.phoneBody,
            borderRadius: '34px',
            padding: '10px',
            boxShadow: theme === 'light' ? '0 10px 30px rgba(22,33,62,0.25)' : '0 10px 30px rgba(0,0,0,0.5)',
            border: `6px solid ${theme === 'light' ? '#05070f' : '#000000'}`,
        },
        statusBar: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '6px 16px 2px',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 600,
        },
        notchWrap: { display: 'flex', justifyContent: 'center', marginTop: '-2px', marginBottom: '2px' },
        notch: { width: '90px', height: '18px', backgroundColor: '#05070f', borderRadius: '0 0 14px 14px' },
        phoneHeader: { textAlign: 'center', padding: '6px 0 2px' },
        phoneCaller: { fontSize: '13px', color: p.headerTextMuted, margin: 0 },
        phoneNumber: { fontSize: '17px', fontWeight: 700, margin: '2px 0', color: '#ffffff' },
        screen: {
            backgroundColor: p.phoneScreen,
            borderRadius: '18px',
            padding: '18px 16px',
            minHeight: '440px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            justifyContent: 'center',
            margin: '4px 0 10px',
        },
        sysLine: { fontSize: '12px', color: p.accent, fontWeight: 700, letterSpacing: '0.4px', margin: 0 },
        speech: { fontSize: '15px', lineHeight: 1.55, margin: 0, color: '#f5f3ee', fontWeight: 500 },
        gloss: { fontSize: '12px', color: '#9aa0c4', margin: 0, fontStyle: 'italic', lineHeight: 1.45 },
        keypad: {
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '8px',
            marginTop: '8px',
        },
        key: {
            padding: '12px 4px',
            borderRadius: '12px',
            border: `1px solid ${p.phoneKeyBorder}`,
            backgroundColor: p.phoneKey,
            color: '#ffffff',
            fontSize: '13px',
            cursor: 'pointer',
            fontFamily: 'monospace',
            lineHeight: 1.3,
        },
        answerBtn: {
            padding: '14px',
            borderRadius: '12px',
            border: 'none',
            backgroundColor: p.success,
            color: '#ffffff',
            fontSize: '15px',
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 4px 10px rgba(47,109,79,0.35)',
        },
        homeBar: { display: 'flex', justifyContent: 'center', paddingBottom: '6px' },
        homeIndicator: { width: '110px', height: '4px', borderRadius: '3px', backgroundColor: '#ffffff', opacity: 0.4 },

        narration: {
            backgroundColor: p.cardBg,
            border: `1px solid ${p.border}`,
            borderRadius: '14px',
            padding: '16px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            boxShadow: theme === 'light' ? '0 1px 3px rgba(0,0,0,0.04)' : 'none',
        },
        narrationTitle: { fontSize: '16px', fontWeight: 700, margin: 0, color: p.text },
        stepBadge: {
            display: 'inline-block',
            fontSize: '12px',
            fontWeight: 700,
            color: p.accentText,
            backgroundColor: p.accent,
            borderRadius: '999px',
            padding: '3px 10px',
            marginBottom: '6px',
            letterSpacing: '0.3px',
        },
        journeyList: { display: 'flex', flexDirection: 'column', gap: '6px', margin: 0, padding: 0, listStyle: 'none' },
        detailBox: {
            backgroundColor: p.bgSunken,
            border: `1px solid ${p.border}`,
            borderRadius: '10px',
            padding: '13px 15px',
            fontSize: '13px',
            color: p.text,
            lineHeight: 1.6,
        },
        detailLabel: { color: p.textMuted, fontWeight: 600 },
        ticketLine: { fontSize: '13px', color: p.success, fontWeight: 700 },
        resetBtn: {
            alignSelf: 'flex-start',
            padding: '9px 16px',
            borderRadius: '8px',
            border: `1px solid ${p.borderStrong}`,
            backgroundColor: 'transparent',
            color: p.text,
            fontSize: '12.5px',
            fontWeight: 600,
            cursor: 'pointer',
        },
        flagChip: {
            display: 'inline-block',
            fontSize: '12px',
            fontWeight: 700,
            color: '#ffffff',
            backgroundColor: p.danger,
            borderRadius: '6px',
            padding: '3px 8px',
            marginLeft: '8px',
        },
        footerNote: { fontSize: '12px', color: p.textFaint, marginTop: '2px', lineHeight: 1.5 },
        modeSwitch: { display: 'flex', gap: '8px', marginBottom: '2px' },
        tierChip: {
            display: 'inline-block',
            fontSize: '12px',
            fontWeight: 700,
            color: p.infoText,
            backgroundColor: p.infoBg,
            borderRadius: '6px',
            padding: '3px 8px',
            marginTop: '2px',
        },
        withdrawKeyRow: { display: 'flex', justifyContent: 'flex-end' },
        withdrawHint: { fontSize: '12px', color: '#9599b0', textAlign: 'right', margin: 0 },
    };

    function modeTabStyle(active: boolean): React.CSSProperties {
        return {
            padding: '6px 12px',
            borderRadius: '7px',
            border: `1px solid ${active ? p.accent : p.borderStrong}`,
            backgroundColor: active ? p.accent : 'transparent',
            color: active ? p.accentText : p.textMuted,
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
        };
    }

    function journeyItemStyle(active: boolean, done: boolean): React.CSSProperties {
        return {
            fontSize: '12.5px',
            padding: '7px 11px',
            borderRadius: '7px',
            backgroundColor: active ? (theme === 'light' ? '#fdf0de' : '#2e2410') : 'transparent',
            color: active ? (theme === 'light' ? '#8f4c06' : p.accent) : done ? p.success : p.textFaint,
            fontWeight: active ? 700 : 500,
        };
    }

    function reset() {
        clearAnswers();
        stopRinging();
        setStep('idle');
        setTrigger('alert_call');
        setResumeData(null);
        setBookedLine('');
        setCallStartedAt(null);
        setAnswer(null);
        setStatusLine('');
        setLanguage(null);
        setCause(null);
        setWhen(null);
        setPlot(null);
        setHarvest(null);
        setRetries(0);
        setTicket('');
        setCaseId('');
        setHasDropped(false);
        setCoverageResult(null);
        setWasExistingCase(false);
        setSaathiCanView(null);
        setSubmitError(null);
        setFreeText('');
        setAiExtracting(false);
        setAiError(null);
        setAiResult(null);
        setReadings(null);
        setIntakeNeedsReview(false);
        setErasure(null);
        setWhyCall(false);
    }

    // Audience-language helper: the speech line follows the language the farmer chose on the
    // language screen. (Odia lines are romanised like the Hindi ones and are a DRAFT for review
    // by a native Odia speaker before any real deployment.)
    // ---- Incoming call: ring until the farmer answers, like a real phone ----
    function placeCall() {
        clearAnswers();
        setStep('ringing');
        startRinging();
        logAudit('system', 'OUTBOUND_CALL_RINGING', 'ALERT_STARTS_CALL_NOT_CLOCK', 'Outbound call to the opted-in demo farmer is ringing (simulated telephony). No case, no clock.');
    }
    function answerCall() {
        stopRinging();
        addLog({ name: HQ_NAME, number: HAQSETU_TOLLFREE.display, dir: 'in' });
        void warmUpSpeech();
        setCallStartedAt(Date.now());
        setCallSecs(0);
        setStep('language');
        logAudit('farmer (call)', 'CALL_ANSWERED', 'OUTBOUND_CALL', 'Farmer picked up; ringing stopped; the call opens with the language menu and the OTP warning.');
    }
    async function missOrDeclineCall(kind: 'declined' | 'missed') {
        stopRinging();
        await recordContact({ maskedPhone: callerMasked, kind: 'CALL', outcome: 'NO_ANSWER', reason: kind === 'declined' ? 'Farmer declined the call' : 'Not answered within 30 s' });
        await queueFarmerSms({ kind: 'DISTRUST_FOLLOWUP', caseId: 'your report', farmerMaskedPhone: callerMasked, language: langCode, simulateFailure: smsFails });
        logAudit('system', kind === 'declined' ? 'CALL_DECLINED' : 'CALL_MISSED', 'DISTRUST_NOT_REACHED', `Call ${kind}: registered-sender SMS sent; farmer shows as "not reached"; a retry follows in the next wave`);
        bumpCases();
        addLog({ name: HQ_NAME, number: HAQSETU_TOLLFREE.display, dir: 'missed' });
        setStep('idle');
        showToast(kind === 'declined' ? 'Call rejected · SMS sent by HAQSETU' : 'Missed call from HAQSETU');
    }
    useEffect(() => {
        if (step !== 'ringing') return;
        const t = window.setTimeout(() => { void missOrDeclineCall('missed'); }, 30000);
        return () => window.clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step]);
    useEffect(() => () => stopRinging(), []);
    useEffect(() => {
        if (!callStartedAt) return;
        const t = window.setInterval(() => setCallSecs(Math.floor((Date.now() - callStartedAt) / 1000)), 1000);
        return () => window.clearInterval(t);
    }, [callStartedAt]);
    useEffect(() => { setAnswer(null); document.querySelector('.hq-call-scroll')?.scrollTo({ top: 0 }); }, [step]);
    // Resume support: remember where the reporting part of the call is, so a dropped call can continue.
    useEffect(() => {
        if (unregistered || !['event_what', 'event_when', 'event_harvest', 'event_plot', 'coverage_check'].includes(step)) return;
        void saveSession({ step, language, cause, when, harvest, plot, trigger });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step, cause, when, harvest, plot]);

    async function readStatus() {
        if (!caseId) return;
        const r = await getCase(caseId);
        if (r.item) setStatusLine(readoutText(statusReadout(r.item), caseId, langCode));
        else setStatusLine(langCode === 'or' ? 'Case ra sthiti ebe milila nahin. CSC nku bhetantu.' : 'Case ka haal abhi nahi mila. CSC se milein.');
        setAnswer('status');
        logAudit('farmer (call)', 'STATUS_READOUT', 'CITIZEN_AUDIT_TRAIL', `Farmer pressed 2: heard the last steps of ${caseId} from its own timeline (no amounts, bank or scheme status)`);
    }

    function say(hi: string, or: string): string {
        return language === 'Odia' ? or : hi;
    }
    const langCode: 'hi' | 'or' = language === 'Odia' ? 'or' : 'hi';

    /** A consent that cannot be stored is not given: show the ledger-unavailable screen and look nothing up. */
    async function writeConsent(scope: 'A' | 'B' | 'C' | 'D', status: 'granted' | 'refused', purpose: string): Promise<boolean> {
        try {
            await recordConsent(farmerId, scope, status, langCode, purpose);
            return true;
        } catch (e) {
            logAudit('system', 'CONSENT_WRITE_FAILED', 'PILLAR1_FAIL_CLOSED', `Consent ${scope} (${status}) could not be saved (${e instanceof Error ? e.message : 'unknown'}); nothing was looked up.`);
            setStep('consent_error');
            return false;
        }
    }

    async function withdrawConsent() {
        // Await the ledger write first, then transition the screen (no race).
        const w = await withdrawAndErase(farmerId, callerMasked, langCode, 'call');
        setErasure(w.erasure);
        // One path for every channel (withdrawal.ts). The "withdrawn" screen only after the re-read verified it.
        if (!w.ok) {
            setStep('withdraw_failed');
            logAudit('farmer (call)', 'CONSENT_WITHDRAW_FAILED', 'PILLAR1_FAIL_CLOSED', `Farmer pressed 0, then 1. ${withdrawalAuditText(w)}`);
            return;
        }
        setStep('withdrawn');
        logAudit('farmer (call)', 'CONSENT_WITHDRAWN', 'PILLAR1_WITHDRAW', `Farmer pressed 0, then 1. ${withdrawalAuditText(w)}`);
    }

    async function goEventWhat() {
        if (!(await writeConsent('A', 'granted', 'record lookup and alerts'))) return;
        if (trigger === 'alert_call') { setStep('incoming'); return; } // alert question AFTER the OTP warning and consent (deck slide 4)
        // Farmer called in (or missed call called back): offer to resume a dropped call, else the main menu.
        const ld = unregistered ? { session: null, failed: false } : await loadSession();
        setResumeFailed(ld.failed); // shown on the menu: "Pichhli call jaari nahi ho sakti" (resume is a convenience, never a blocker)
        const sess = ld.session;
        if (sess && ['event_what', 'event_when', 'event_harvest', 'event_plot', 'coverage_check'].includes(sess.step)) { setResumeData(sess); setStep('resume_offer'); return; }
        setStep('main_menu');
    }

    // ---- Inbound: Ramesh calls HAQSETU, or gives a missed call and is called back ----
    function farmerCallsIn() {
        clearAnswers();
        setTrigger('inbound_call');
        setStep('dialing');
        void warmUpSpeech();
        logAudit('farmer (call)', 'INBOUND_CALL', 'FARMER_INITIATED', `${unregistered ? 'Unregistered number' : 'Registered farmer'} dialled the HAQSETU number (simulated telephony). No case and no clock until he reports a loss.`);
        startRingback();
        addLog({ name: HQ_NAME, number: HAQSETU_TOLLFREE.display, dir: 'out' });
        window.clearTimeout(dialTimer.current);
        dialTimer.current = window.setTimeout(() => { stopRingback(); setCallStartedAt(Date.now()); setCallSecs(0); setStep('language'); }, 3600);
    }
    // Red key while it is still ringing on HAQSETU's side = a missed call: HAQSETU calls him back, free.
    function cancelDialToMissedCall() {
        window.clearTimeout(dialTimer.current);
        stopRingback();
        setStep('idle');
        setTrigger('missed_call');
        showToast('Missed call given · HAQSETU will call back');
        logAudit('farmer (call)', 'MISSED_CALL', 'FARMER_INITIATED', 'Farmer hung up before the IVR answered: treated as a missed call; HAQSETU calls back so the farmer pays nothing (simulated telephony).');
        window.setTimeout(() => { setStep('ringing'); startRinging(); }, 2600);
    }
    function onDial(number: string, name: string) {
        const d = number.replace(/\D/g, '');
        if (d === HAQSETU_TOLLFREE.digits || name.startsWith('HAQSETU')) { farmerCallsIn(); return; }
        addLog({ name, number, dir: 'out' });
        showToast(d === '14447' ? '14447 is not simulated in this demo' : 'Only HAQSETU calls are simulated');
    }
    function endCall() {
        const secs = callStartedAt ? Math.floor((Date.now() - callStartedAt) / 1000) : 0;
        window.clearTimeout(dialTimer.current);
        stopRingback();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        logAudit('farmer (call)', 'CALL_ENDED_BY_FARMER', 'RED_KEY', `Farmer ended the call with the red key after ${secs} s at step ${step}. Any report in progress is saved for resume; the 72 h clock is unaffected.`);
        const wasPk = flowMode === 'pmkisan';
        reset();
        if (wasPk) setFlowMode('pmfby');
        showToast(`Call ended · ${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`);
    }
    function sendAreaAlertSms() {
        void queueFarmerSms({ kind: 'ALERT_INFO', caseId: 'alert', detail: DEMO_BLOCK, farmerMaskedPhone: profile.maskedPhone, farmerId: profile.farmerId, language: 'hi', simulateFailure: smsFails });
        logAudit('system', 'AREA_ALERT_SMS', 'ALERT_STARTS_CALL_NOT_CLOCK', `Official alert for ${DEMO_BLOCK}: Hindi SMS with HAQSETU's toll-free number sent to opted-in farmers (simulated gateway). No case, no clock.`);
    }
    function sendPestAlertSms() {
        void queueFarmerSms({ kind: 'PEST_ALERT', caseId: 'alert', detail: DEMO_BLOCK, farmerMaskedPhone: profile.maskedPhone, farmerId: profile.farmerId, language: 'hi', simulateFailure: smsFails });
        logAudit('system', 'PEST_ALERT_SMS', 'ALERT_STARTS_CALL_NOT_CLOCK', `Pest/disease risk notice for ${DEMO_BLOCK}: Hindi SMS pointing to the Kisan Call Centre / block agriculture officer and HAQSETU's number (simulated gateway). No pesticide advice, no case, no clock.`);
    }
    // Physical keys of the flip phone.
    function onPhoneKey(k: PhoneKey) {
        const inCall = !(flowMode === 'pmfby' && step === 'idle');
        if (!inCall) { homeRef.current?.handleKey(k); return; }
        if (step === 'ringing') { if (k === 'call' || k === 'softL' || k === 'ok') answerCall(); else if (k === 'end' || k === 'softR') void missOrDeclineCall('declined'); return; }
        if (step === 'dialing') { if (k === 'end' || k === 'softR') cancelDialToMissedCall(); return; }
        if (step === 'missed_sent') return;
        if (k === 'end') { endCall(); return; }
        const scr = document.querySelector('.hq-callscreen .hq-call-scroll');
        if (k === 'up' || k === 'down') { scr?.scrollBy({ top: k === 'up' ? -80 : 80, behavior: 'smooth' }); return; }
        if (k === 'ok' || k === 'softL' || k === 'call') { window.dispatchEvent(new KeyboardEvent('keydown', { key: '#' })); return; }
        if (k === 'softR') { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace' })); return; }
        if (/^[0-9*#]$/.test(k)) window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
    }
    useEffect(() => {
        const on = () => { setTrigger('alert_call'); placeCall(); };
        window.addEventListener('haqsetu:place-demo-call', on);
        return () => window.removeEventListener('haqsetu:place-demo-call', on);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    function farmerGivesMissedCall() {
        setTrigger('missed_call');
        setStep('missed_sent');
        logAudit('farmer (call)', 'MISSED_CALL', 'FARMER_INITIATED', 'Missed call received; HAQSETU calls back within seconds so the farmer pays nothing (simulated telephony).');
        window.setTimeout(() => { setStep('ringing'); startRinging(); }, 2200);
    }
    function resumeCall(yes: boolean) {
        if (yes && resumeData) {
            setCause(resumeData.cause); setWhen(resumeData.when); setHarvest((resumeData.harvest as HarvestStatus | null) ?? null); setPlot(resumeData.plot);
            setStep(resumeData.step as Step);
            logAudit('farmer (call)', 'CALL_RESUMED', 'RESUME_SESSION', `Resumed the dropped call at ${resumeData.step} (answers kept; the 72 h clock was never tied to the call)`);
        } else {
            void clearSession();
            setStep('main_menu');
            logAudit('farmer (call)', 'CALL_RESUME_DECLINED', 'RESUME_SESSION', 'Farmer chose to start fresh; the saved call session was cleared');
        }
        setResumeData(null);
    }
    async function inboundStatus() {
        setStep('status_inbound');
        if (unregistered) { setStatusLine(''); logAudit('system', 'STATUS_REFUSED_UNREGISTERED', 'IDENTITY_L1', 'Status refused: unregistered number (it may report a loss, marked unverified, but may not hear status)'); return; }
        const all = await listAllCases();
        const mine = all.items.filter((c) => c.farmerMaskedPhone === callerMasked).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))[0];
        if (mine) { setCaseId(mine.caseId); setStatusLine(readoutText(statusReadout(mine), mine.caseId, langCode)); }
        else setStatusLine('');
        logAudit('farmer (call)', 'STATUS_READOUT', 'CITIZEN_AUDIT_TRAIL', mine ? `Registered farmer heard the last steps of ${mine.caseId}` : 'Registered farmer: no case found for this number');
    }
    function openCsc(from: Step) { setReturnTo(from); setStep('csc_info'); }
    async function bookCsc(slot: Slot) {
        const b = await bookVisit({ maskedPhone: callerMasked, caseId: caseId || undefined, kind: 'csc_visit', slot });
        const sl = SLOTS.find((x) => x.slot === slot)!;
        setBookedLine(sl.hi);
        await queueFarmerSms({ kind: 'VISIT_BOOKED', caseId: caseId || 'your report', detail: b.slotLabel, farmerMaskedPhone: callerMasked, language: langCode, simulateFailure: smsFails });
        if (caseId) await appendCaseTimeline(caseId, 'farmer (call)', 'CSC_VISIT_REQUESTED', `CSC visit booked by the farmer on the call: ${b.slotLabel}`);
        logAudit('farmer (call)', 'CSC_VISIT_BOOKED', 'HELPDESK', `CSC visit booked for ${b.slotLabel}; SMS with address and document list sent`);
        bumpCases();
        setStep('csc_booked');
    }
    function openHuman(from: Step) { setReturnTo(from); setStep('human_help'); }
    async function bookHuman(slot: 'soon' | 'evening' | 'tomorrow') {
        const label = slot === 'soon' ? 'agle aadhe ghante mein' : slot === 'evening' ? 'aaj shaam' : 'kal subah';
        const en = slot === 'soon' ? 'within 30 minutes' : slot === 'evening' ? 'this evening' : 'tomorrow morning';
        await bookCallback({ maskedPhone: callerMasked, reason: 'FARMER_ASKED', caseId: caseId || undefined, note: 'Farmer asked to talk to a person', preferredSlot: en });
        await queueFarmerSms({ kind: 'HUMAN_CALLBACK', caseId: caseId || 'your report', detail: label, farmerMaskedPhone: callerMasked, language: langCode, simulateFailure: smsFails });
        logAudit('farmer (call)', 'HUMAN_CALLBACK_BOOKED', 'HELPDESK', `Farmer asked for a person; callback booked for ${en}`);
        setBookedLine(label);
        bumpCases();
        setStep('human_booked');
    }
    async function familySms(yes: boolean) {
        if (!(await writeConsent('D', yes ? 'granted' : 'refused', `SMS copy to family member (${caller?.family?.relation ?? 'family'})`))) return;
        if (yes && caseId) {
            await queueFarmerSms({ kind: 'FAMILY_COPY', caseId, detail: caller?.name ?? '', farmerMaskedPhone: caller!.family!.maskedPhone, farmerId, language: 'hi', simulateFailure: smsFails });
            await appendCaseTimeline(caseId, 'farmer (call)', 'FAMILY_SMS_SENT', `With consent D, an SMS copy went to the farmer's ${caller?.family?.relation} (${caller?.family?.maskedPhone}); no amounts or bank details`);
        }
        logAudit('farmer (call)', yes ? 'CONSENT_D_GRANTED' : 'CONSENT_D_REFUSED', 'PILLAR1_CONSENT_D', yes ? 'Family SMS copy sent with consent D' : 'Farmer declined a family SMS copy');
        await goToDossier();
    }
    async function bookSaathiPhoto() {
        const b = await bookVisit({ maskedPhone: callerMasked, caseId: caseId || undefined, kind: 'saathi_home_photo', slot: 'tomorrow_morning' });
        if (caseId) await appendCaseTimeline(caseId, 'farmer (call)', 'CSC_VISIT_REQUESTED', `Saathi home visit for the geotagged app photo: ${b.slotLabel}`);
        logAudit('farmer (call)', 'SAATHI_PHOTO_VISIT', 'HELPDESK', `Saathi home visit booked for the wild-animal photo: ${b.slotLabel}`);
        setAnswer('saathi_photo');
        bumpCases();
    }

    function afterDamageYes() {
        if (noisyAudio && retries < 1) {
            setStep('low_confidence');
        } else {
            setStep('event_what');
        }
    }

    async function refuseConsent() {
        if (!(await writeConsent('A', 'refused', 'record lookup and alerts'))) return;
        reset();
    }

    function declineAlertCall() {
        logAudit('farmer (call)', 'ALERT_CALL_NO_DAMAGE', 'FARMER_PRESSED_2', 'Farmer pressed 2 on the alert call: no crop damage — nothing recorded, call ends politely');
        setStep('no_damage');
    }

    function handleLowConfidenceRetry() {
        setRetries((r) => r + 1);
        setStep('event_what');
        logAudit('system', 'SPEECH_FALLBACK', 'ASR_LOW_CONFIDENCE', 'Speech not understood twice — fell back to numbered keypad, never guessed');
    }

    // Failure drill 1: speech not understood twice -> keypad -> still no input -> human callback, low-confidence flag.
    async function hangUpDistrust() {
        const masked = callerMasked;
        await recordContact({ maskedPhone: masked, kind: 'CALL', outcome: 'HUNG_UP', caseId: caseId || undefined, reason: 'Farmer hung up mid-call (did not trust it)' });
        await queueFarmerSms({ kind: 'DISTRUST_FOLLOWUP', caseId: caseId || 'your report', farmerMaskedPhone: masked, language: langCode, simulateFailure: smsFails });
        if (caseId) await officerAction(caseId, 'CSC_VISIT', 'system', undefined, { smsFails });
        logAudit('system', 'FARMER_HUNG_UP', 'DISTRUST_NOT_REACHED', 'Farmer hung up; registered-sender SMS sent, CSC visit requested, shown as not reached');
        bumpCases();
        setStep('hung_up');
    }

    async function noKeyPressed() {
        const cb = await bookCallback({ maskedPhone: callerMasked, reason: noisyAudio ? 'LOW_CONFIDENCE_SPEECH' : 'KEYPAD_FALLBACK_FAILED', note: 'No keypad input after fallback' });
        await queueFarmerSms({ kind: 'CALLBACK_BOOKED', caseId: 'your report', farmerMaskedPhone: callerMasked, language: langCode, simulateFailure: smsFails });
        logAudit('system', 'CALLBACK_BOOKED', 'KEYPAD_FALLBACK_FAILED', `Speech not understood twice and keypad got no input -> human callback ${cb.id} booked with a low-confidence flag; never guessed what the farmer meant`);
        setStep('callback_booked');
    }

    function pickCause(c: string) {
        setCause(c);
        setHarvest(null);
        setIntakeNeedsReview(false);
        setStep('event_when');
    }

    // Q3 (harvest) matters only for the post-harvest cover, so it is asked only for "rain after harvest".
    // Every other peril skips it: one question fewer on a phone call.
    const needsHarvestQuestion = (c: string | null) => causeToPeril(c) === 'rain_after_harvest';

    // * on Q2/Q3/Q4: change the previous answer (the safety net for the fast voice path; also for keypad slips).
    function goBack() {
        if (step === 'event_when') { setCause(null); setStep('event_what'); }
        else if (step === 'event_harvest') { setWhen(null); setStep('event_when'); }
        else if (step === 'event_plot') {
            if (needsHarvestQuestion(cause)) { setHarvest(null); setStep('event_harvest'); } else { setWhen(null); setStep('event_when'); }
        }
        logAudit('farmer (call)', 'ANSWER_CHANGED', 'BACK_KEY', `Farmer pressed * on ${step}: previous answer cleared and asked again`);
    }

    function afterWhenAnswered(c: string | null = cause) {
        if (callDropped && !hasDropped) {
            setHasDropped(true);
            setStep('call_dropped');
            bookCallback({ maskedPhone: callerMasked, reason: 'CALL_DROPPED', note: 'Line dropped after Q2; timers are derived from the stated event time, so nothing restarts' });
            logAudit('system', 'CALL_DROPPED', 'LOW_BANDWIDTH_DROP', 'Session saved mid-journey after Q2; automatic callback booked, timers not restarted');
        } else {
            setStep(needsHarvestQuestion(c) ? 'event_harvest' : 'event_plot');
        }
    }

    function pickWhen(w: string) {
        setWhen(w);
        afterWhenAnswered();
    }

    function resumeAfterDrop() {
        setStep(needsHarvestQuestion(cause) ? 'event_harvest' : 'event_plot');
    }

    function pickHarvest(h: HarvestStatus) {
        setHarvest(h);
        setStep('event_plot');
    }

    function pickPlot(pl: string) {
        setPlot(pl);
        setStep('coverage_check');
    }

    function causeToPeril(c: string | null): Peril {
        if (!c) return 'not_sure';
        if (c.includes('Rain')) return 'rain_after_harvest';
        if (c.includes('Hail')) return 'hail';
        if (c.includes('Water')) return 'water_logging';
        if (c.includes('Landslide')) return 'landslide_cloudburst';
        if (c.includes('Fire')) return 'natural_fire';
        if (c.includes('Wild')) return 'wild_animal';
        if (c.includes('Drought')) return 'drought';
        if (c.includes('Pest')) return 'pest_disease';
        return 'not_sure';
    }

    // Reverse of causeToPeril — lets the AI-extracted peril feed back into the same
    // `cause` string state the keypad path uses, so the rest of the flow (coverage
    // check, case submission) is identical regardless of which intake path was used.
    function perilToCauseLabel(peril: Peril): string {
        if (peril === 'rain_after_harvest') return 'Rain after harvest (cut crop)';
        if (peril === 'hail') return 'Hail';
        if (peril === 'water_logging') return 'Water-logging (paddy inundation)';
        if (peril === 'landslide_cloudburst') return 'Landslide / cloudburst';
        if (peril === 'natural_fire') return 'Fire (lightning)';
        if (peril === 'wild_animal') return 'Wild animal';
        if (peril === 'drought') return 'Drought (area-level)';
        if (peril === 'pest_disease') return 'Pest / disease';
        return 'Not sure';
    }

    // D3 — two readers. Reader 1 (keyword rules, no model) always runs. Reader 2 (language model) runs only
    // when the optional backend is up. Agreement -> farmer confirms and continues. Disagreement or an unsure
    // reader -> the farmer still picks the right reading, and the case is flagged for a person
    // (rules engine reason INTAKE_READERS_DISAGREE). Neither reader decides coverage.
    async function runAiExtraction() {
        setAiExtracting(true);
        setAiError(null);
        setAiResult(null);
        setReadings(null);
        await saveCallNote({ farmerId: farmerId, maskedPhone: callerMasked, kind: 'FREE_TEXT', text: freeText });
        const kw = keywordReading(freeText);
        const outcome = await extractFromFreeText(freeText);
        setAiExtracting(false);
        const model = outcome.ok ? modelReading(outcome.result) : null;
        const modelNote = outcome.ok ? '' : (outcome as { errorMessage: string }).errorMessage;
        const cmp = compareReadings(kw, model);
        setReadings({ kw, model, modelNote, cmp });
        if (outcome.ok) setAiResult(outcome.result);
        logAudit(
            'system',
            'TWO_READER_CHECK',
            cmp.needsReview ? 'INTAKE_READERS_DISAGREE' : cmp.agree ? 'INTAKE_READERS_AGREE' : 'INTAKE_SINGLE_READER',
            `Free text read twice. Keyword rules: ${kw.peril}/${kw.dateReference} (${kw.confidence}). Model: ${model ? `${model.peril}/${model.dateReference} (${model.confidence})` : `not run — ${modelNote}`}. ${cmp.needsReview ? `Flag for a person: ${cmp.reasons.join('; ')}.` : 'No flag.'} Neither reader decides coverage.`,
        );
    }

    // The farmer confirms ONE reading before it feeds the rules engine — the AI never silently drives the case.
    function confirmReading(r: Reading) {
        if (!readings) return;
        const c = perilToCauseLabel(r.peril);
        setCause(c);
        setWhen(dateReferenceToWhenLabel(r.dateReference));
        setHarvest(null);
        setIntakeNeedsReview(readings.cmp.needsReview);
        logAudit('farmer (call)', 'READING_CONFIRMED', 'HUMAN_CONFIRMED_READING', `Farmer confirmed the ${r.source === 'model' ? 'model' : 'keyword-rules'} reading (peril=${r.peril}, date=${r.dateReference}) before it was used${readings.cmp.needsReview ? ' — case will be flagged for a person because the readers did not agree' : ''}`);
        afterWhenAnswered(c);
    }

    function rejectAiExtraction() {
        // The farmer disagrees with both readings — never forced through. Back to the keypad menu.
        setAiResult(null);
        setReadings(null);
        setFreeText('');
        logAudit('farmer (call)', 'READINGS_REJECTED', 'HUMAN_REJECTED_READINGS', 'Farmer said neither reading was right — falling back to the keypad menu, not re-guessing');
        setStep('event_what');
    }

    // The farmer only gives a DAY (today / yesterday / 2 days ago), never a clock time. So the
    // stored event anchor is the START of that day — the worst case for the 72h window — instead
    // of a made-up "exactly 24h ago". "Earlier / not sure" has no trustworthy anchor at all: the
    // case is stored as uncertain and the UI says "report immediately" instead of a countdown.
    function whenToIso(w: string | null): string {
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const day = 24 * 3600 * 1000;
        if (w === 'Today') return startOfToday.toISOString();
        if (w === 'Yesterday') return new Date(startOfToday.getTime() - day).toISOString();
        if (w === '2 days ago') return new Date(startOfToday.getTime() - 2 * day).toISOString();
        return new Date(startOfToday.getTime() - 3 * day).toISOString(); // placeholder anchor only; flagged uncertain
    }

    const whenUncertain = when === 'Earlier / not sure';
    const surveyNumber = caller ? (plot?.includes('Plot 1') ? caller.plots[0] : caller.plots[1])?.surveyNumber ?? '' : '';
    const policyRef = caller?.policyRef ?? '';
    const enrolledSurveys = caller ? caller.plots.map((x) => x.surveyNumber) : [];
    const policyStatus = caller ? mockPolicyStatus(caller.policyRef) : 'unknown';

    // Same engine call the case store makes on submit, so the farmer hears the engine's own verdict
    // (not a hardcoded "covered event") BEFORE the case is opened. evaluateCoverage is pure.
    function previewCoverage(): CoverageCheckResult {
        return evaluateCoverage({
            peril: causeToPeril(cause),
            policyRef,
            surveyNumber,
            enrolledSurveyNumbers: enrolledSurveys,
            sources: [{ tier: 1, sourceName: 'Tier1Mock', policyActive: sourceApiDown ? false : policySignal(policyStatus), timestampIso: new Date().toISOString() }],
            forceConflict: tiersDisagree,
            forceSourceDown: sourceApiDown,
            harvestStatus: harvest ?? undefined,
            intakeNeedsReview,
        });
    }
    const coveragePreview = step === 'coverage_check' && plot ? previewCoverage() : null;

    async function proceedToIntimation() {
        setSubmitting(true);
        try {
            const consents = await getConsents(farmerId);
        if (consents.failed) { logAudit('system', 'CONSENT_UNREADABLE', 'PILLAR1_FAIL_CLOSED', 'Consent ledger could not be read: sharing blocked.'); setStep('consent_error'); return; }
            if (consents.failed) { logAudit('system', 'CONSENT_UNREADABLE', 'PILLAR1_FAIL_CLOSED', 'Consent ledger could not be read: lookup blocked.'); setStep('consent_error'); return; }
            if (!hasActiveConsent(consents, 'A')) {
                // Real enforcement: even if a UI step were skipped or state were stale,
                // the actual ledger is checked before any lookup proceeds.
                logAudit('system', 'LOOKUP_BLOCKED_NO_CONSENT', 'CONSENT_A_MISSING', 'Lookup blocked — consent scope A is not granted in the ledger');
                setStep('withdrawn');
                setSubmitting(false);
                return;
            }
            const result = await submitEventReport({
                farmerId: farmerId,
                farmerMaskedPhone: callerMasked,
                policyRef,
                surveyNumber,
                plotId: plot ?? 'unknown',
                enrolledSurveyNumbers: enrolledSurveys,
                policyStatus,
                peril: causeToPeril(cause),
                statedEventIso: whenToIso(when),
                dateCertainty: whenUncertain ? 'uncertain' : 'certain',
                datePrecision: whenUncertain ? undefined : 'day',
                harvestStatus: harvest ?? undefined,
                block: DEMO_BLOCK,
                language: langCode,
                forceConflict: tiersDisagree,
                forceSourceDown: sourceApiDown,
                intakeNeedsReview,
                answersMeta: takeAnswers(),
                channel: 'call',
                trigger,
                unverifiedReporter: unregistered,
                smsFails,
            });
            await saveCallNote({ farmerId: farmerId, maskedPhone: callerMasked, kind: 'CALL_SUMMARY', text: `${language ?? 'Hindi'} call: ${cause ?? 'unknown'}, ${when ?? 'unknown'}, ${plot ?? 'unknown'}` });
            setTicket('');
            setCaseId(result.caseRecord.caseId);
            void clearSession();
            setCoverageResult(result.caseRecord.coverage);
            setWasExistingCase(result.wasExistingCase);
            setSubmitError(null);
            setStep('intimation');
            logAudit(
                'system',
                result.wasExistingCase ? 'DUPLICATE_DETECTED' : 'CASE_OPENED',
                result.caseRecord.coverage.reasonCode,
                `Case ${result.caseRecord.caseId} opened, NO 14447 ticket yet — insurer intimation still pending (made via 14447 / app / CSC, not by this build); verdict ${result.caseRecord.coverage.verdict} (rule ${result.caseRecord.coverage.ruleVersion})${result.wasExistingCase ? ' — matched existing case, not duplicated' : ''}${result.dedupCheckDegraded ? ' — dedup check was degraded this call, flagged for officer awareness' : ''}`,
            );
        } catch (err) {
            // A SequenceGenerationError (or any other submission failure) is shown to the
            // farmer/demo operator instead of silently retrying with a guessed ID.
            const message = err instanceof Error ? err.message : 'unknown error';
            setSubmitError(message);
            logAudit('system', 'CASE_SUBMIT_FAILED', 'STORE_WRITE_ERROR', `Submission failed: ${message}`);
            setStep('coverage_check'); // stay put rather than silently pretending success
        } finally {
            setSubmitting(false);
        }
    }

    // Consent order after the case is opened:  B (share with officer/insurer)  ->  C (Saathi may see
    // detail)  ->  Saathi photo + dossier.  B is asked BEFORE any photo/dossier step, and C is asked
    // explicitly instead of being skipped.
    function proceedToDossierGate() {
        if (causeToPeril(cause) === 'wild_animal') { setStep('photo_help'); return; }
        setStep('consent_share');
    }

    async function grantShareConsent() {
        if (!(await writeConsent('B', 'granted', 'claim sharing with officer and insurer'))) return;
        logAudit('farmer (call)', 'CONSENT_B_GRANTED', 'PILLAR1_CONSENT_B', 'Consent scope B (claim sharing) granted — dossier may now be shared with officer/insurer');
        if (caseId) await appendCaseTimeline(caseId, 'farmer (call)', 'CONSENT_B_GRANTED', 'Farmer agreed to share the dossier with the officer and insurer');
        setStep('consent_saathi');
    }

    async function refuseShareConsent() {
        if (!(await writeConsent('B', 'refused', 'claim sharing with officer and insurer'))) return;
        logAudit('system', 'CONSENT_B_REFUSED_BLOCKED', 'PILLAR1_CONSENT_B_BLOCK', 'Consent scope B refused — dossier sharing genuinely blocked; farmer told to use 14447 directly instead');
        if (caseId) await appendCaseTimeline(caseId, 'farmer (call)', 'CONSENT_B_REFUSED', 'Farmer refused sharing — dossier handoff blocked; farmer told to report via 14447 himself');
        setStep('share_refused');
    }

    async function grantSaathiViewConsent() {
        if (!(await writeConsent('C', 'granted', 'Saathi assisted-view access'))) return;
        logAudit('farmer (call)', 'CONSENT_C_GRANTED', 'PILLAR1_CONSENT_C', 'Consent scope C (Saathi view) granted — Saathi may now see case detail, not just status');
        setStep(!caller?.family ? 'dossier' : 'family_sms');
        if (unregistered) await goToDossier();
    }

    async function refuseSaathiViewConsent() {
        if (!(await writeConsent('C', 'refused', 'Saathi assisted-view access'))) return;
        logAudit('farmer (call)', 'CONSENT_C_REFUSED', 'PILLAR1_CONSENT_C_REFUSED', 'Consent scope C refused — Saathi will see status only, no case detail');
        setStep(!caller?.family ? 'dossier' : 'family_sms');
        if (unregistered) await goToDossier();
    }

    // Real enforcement: the ledger is read (not the button that was pressed). B must be granted or
    // nothing is shared; C decides what the Saathi's screen may show.
    async function goToDossier() {
        const consents = await getConsents(farmerId);
        if (consents.failed) { logAudit('system', 'CONSENT_UNREADABLE', 'PILLAR1_FAIL_CLOSED', 'Consent ledger could not be read: sharing blocked.'); setStep('consent_error'); return; }
        if (!hasActiveConsent(consents, 'B')) {
            logAudit('system', 'DOSSIER_SHARE_BLOCKED_NO_CONSENT_B', 'CONSENT_B_MISSING', 'Dossier sharing blocked — consent scope B is not granted in the ledger');
            setStep('consent_share');
            return;
        }
        const saathiAllowed = hasActiveConsent(consents, 'C');
        setSaathiCanView(saathiAllowed);
        if (!saathiAllowed) {
            logAudit('system', 'SAATHI_VIEW_NOT_GRANTED', 'CONSENT_C_MISSING', 'Consent scope C (Saathi view) not granted — Saathi sees status only, no case detail, until granted');
        }
        setStep('dossier');
    }

    async function grantSaathiViewLater() {
        if (!(await writeConsent('C', 'granted', 'Saathi assisted-view access'))) return;
        logAudit('farmer (call)', 'CONSENT_C_GRANTED', 'PILLAR1_CONSENT_C', 'Consent scope C (Saathi view) granted later — Saathi may now see case detail');
        setSaathiCanView(true);
    }

    async function proceedToApproval() {
        // Honest handover: the dossier is now WAITING in the officer's queue. Nobody has reviewed it —
        // the officer does that on the Officer dashboard (Mark reviewed / Confirm photo).
        if (caseId) await appendCaseTimeline(caseId, 'system', 'DOSSIER_HANDED_TO_OFFICER', 'Dossier handed to the block officer queue — review and photo confirmation still pending');
        setStep('officer_approval');
        logAudit('system', 'DOSSIER_HANDED_TO_OFFICER', 'OFC_QUEUE_PENDING', 'Dossier placed in the officer queue — NOT yet reviewed; review happens on the Officer dashboard; insurer still decides any claim');
    }

    function proceedToFinal() {
        // caseId is already set from the real submission result in proceedToIntimation() —
        // never overwrite it: the farmer hears the SAME Case ID on every screen.
        setStep('final_status');
        if (caseId) void queueFarmerSms({ kind: 'CALL_SUMMARY', caseId, farmerMaskedPhone: callerMasked, language: langCode, simulateFailure: smsFails });
    }

    const hoursElapsed = when && !whenUncertain ? (Date.now() - new Date(whenToIso(when)).getTime()) / 3600000 : 0;
    // ^ Derived from the exact same whenToIso() the submission uses, so this screen's Deadline
    // Guardian always matches what the Officer Dashboard computes for the same stored case.
    const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

    // What the farmer hears at the coverage step comes from the ENGINE's verdict (never a hardcoded
    // "covered event"). Each branch matches a verdict / reason code that evaluateCoverage can return.
    function coverageCopy(r: CoverageCheckResult): { speech: string; gloss: string; chip: string } {
        if (r.verdict === 'conflicting') {
            return {
                speech: say('"Jaankari abhi confirm nahi ho payi — alag-alag source alag jawaab de rahe hain."', '"Khabar ebe pakka heini — alag alag source alag uttara dauchhanti."'),
                gloss: '"Tier 1 says active, Tier 2\'s list says lapsed — sources disagree. No silent override: the engine says \'conflicting\' and routes to human review." (demo switch: tiers disagree)',
                chip: 'Tier 1 vs Tier 2 · conflicting · human review',
            };
        }
        if (r.reasonCode === 'SOURCE_UNREACHABLE') {
            return {
                speech: say('"Jaankari abhi confirm nahi ho payi. Case phir bhi khola ja raha hai."', '"Khabar ebe pakka heini. Tathapi case khola jauchhi."'),
                gloss: '"Not confirmed yet — the policy/rule source is unreachable. The system never says \'not covered\'; the case is still opened for an officer." (demo switch: source API down)',
                chip: 'Tier 3 fallback · officer entry',
            };
        }
        if (r.reasonCode === 'COVER_ANNOUNCED_CONFIRM_NOTIFICATION') {
            return {
                speech: say('"Khet mein paani bharne ka cover ghoshit hua hai, par antim niyam abhi pakke nahi. Report 72 ghante mein zaroor karein. Ek adhikari dekhega; case phir bhi khulega."', '"Khetare paani bharibara cover ghoshana hoichhi, kintu antima niyama ebe pakka nuhen. 72 ghanta bhitare report nischaya kara. Gote adhikari dekhibe; case tathapi khulijibe."'),
                gloss: `Engine verdict: pending_review (${r.reasonCode}). Paddy inundation was ANNOUNCED as a localised cover for Kharif 2026 (PIB, 18 Nov 2025), but the final guidelines and the Odisha notification are not confirmed. The engine says neither "covered" nor "not covered"; the 72 h report still goes in and a person confirms.`,
                chip: 'Announced cover · confirm State notification',
            };
        }
        if (r.reasonCode === 'INTAKE_READERS_DISAGREE') {
            return {
                speech: say('"Aapki baat do tareeke se padhi gayi aur dono mel nahi khaye. Ek adhikari dekhega; case phir bhi khulega."', '"Apananka katha dui prakare padha gala, dui ti mela khaila nahin. Gote adhikari dekhibe; case tathapi khulijibe."'),
                gloss: `Engine verdict: pending_review (${r.reasonCode}). The keyword rules and the language model read the farmer's words differently (or one was unsure). The farmer confirmed a reading, but a person checks before anything is treated as settled. Never a rejection; the case still opens.`,
                chip: 'D3 two-reader check · human review',
            };
        }
        if (r.reasonCode === 'PERIL_UNCLEAR_HUMAN_REVIEW') {
            return {
                speech: say('"Aapne bataya ki pata nahi kya hua. Isliye ek adhikari dekhega; case phir bhi khulega."', '"Apane kahile kana hela jana nahin. Tena gote adhikari dekhibe; case tathapi khulijibe."'),
                gloss: `Engine verdict: pending_review (${r.reasonCode}). "Not sure" is NOT a confirmation that this is a covered event and NOT a rejection — the cause is unidentified, so an officer decides. The case is still opened.`,
                chip: 'pending_review · human review',
            };
        }
        if (r.reasonCode.startsWith('HARVEST_') || r.reasonCode === 'POST_HARVEST_WINDOW_EXCEEDED') {
            return {
                speech: say('"Katai ki jaankari, katai ke baad baarish wale cover se mel nahi khati. Ek adhikari dekhega; case phir bhi khulega."', '"Fasal kata tathya, kata pare barsa sange mela khauni. Gote adhikari dekhibe; case tathapi khulijibe."'),
                gloss: `Engine verdict: pending_review (${r.reasonCode}). Post-harvest rain cover needs a cut crop within 14 days; the harvest answer does not confirm that, so a person checks — never a silent "no".`,
                chip: 'pending_review · harvest answer needs a check',
            };
        }
        if (r.reasonCode === 'PEST_DISEASE_HUMAN_REVIEW') {
            return {
                speech: say('"Keet ya rog ka case ek adhikari dekhega. Hum 72 ghante ka koi vaada nahi karte."', '"Poka kimba roga case gote adhikari dekhibe. 72 ghanta ra kauni pratishruti nahin."'),
                gloss: 'Engine verdict: pending_review (PEST_DISEASE_HUMAN_REVIEW, rules v2.5). Pest attack or crop disease goes to a person; no 72 h promise and no rejection. (Odia line: DRAFT.)',
                chip: 'pest/disease · human review · no 72 h promise',
            };
        }
        if (r.reasonCode === 'AREA_BASED_HUMAN_REVIEW') {
            return {
                speech: say('"Sookhe ka case ek adhikari dekhega. Hum 72 ghante ka koi vaada nahi karte."', '"Sukha case gote adhikari dekhibe. 72 ghanta ra kauni pratishruti nahin."'),
                gloss: 'Engine verdict: pending_review (AREA_BASED_HUMAN_REVIEW). Drought goes to human review; no 72 h promise and no rejection.',
                chip: 'drought · human review · no 72 h promise',
            };
        }
        if (r.verdict === 'pending_review') {
            return {
                speech: say('"Jaankari abhi pakki nahi hui. Ek adhikari dekhega; case phir bhi khola ja raha hai."', '"Khabar ebe pakka heini. Gote adhikari dekhibe; tathapi case khola jauchhi."'),
                gloss: `Engine verdict: pending_review (${r.reasonCode}). Never "not covered" — a person confirms.`,
                chip: 'pending_review · officer confirms',
            };
        }
        // covered_individual
        const peril = causeToPeril(cause);
        const note =
            peril === 'water_logging'
                ? 'Paddy inundation is a localised calamity cover again from Kharif 2026 (PIB, 18 Nov 2025) — 72h individual report needed.'
                : peril === 'wild_animal'
                  ? 'Wild-animal attack is an add-on cover that applies only where the State has notified it — the officer confirms the notification.'
                  : 'This peril needs an individual report within 72 hours.';
        return {
            speech: say('"Record mein aapki policy mili. Is nuksan ki report aap khud karwa sakte hain. Faisla bima company karegi."', '"Record re apananka policy milila. Ei kshati ra report apana nije karei paribe. Nirnaya bima company nebe."'),
            gloss: `Engine verdict: covered_individual (${r.reasonCode}). ${note}`,
            chip: 'Tier 1 mock adapter · demo data',
        };
    }

    return (
        <div>
            <style>{RING_CSS}</style>
            <div className="hq-clock-row"><DemoClockBar /></div>
            <div className="hq-call-layout" ref={layoutRef}>
            <div className="hq-phone-col">
            <CallInputHUD />
            <FlipPhone onKey={onPhoneKey} ringing={step === 'ringing'} notify={phoneUnread > 0}>
                {flowMode === 'pmfby' && step === 'idle' ? (
                    <PhoneHome ref={homeRef} callLog={callLog} onDial={onDial} toast={toast} />
                ) : (
            <div className="hq-phone hq-callscreen" data-lang={language ?? ''}>
                <div style={styles.phoneHeader} className="hq-callhead">
                    <p style={styles.phoneCaller}>{step === 'ringing' ? strings.incomingCall : step === 'dialing' ? 'Calling…' : callStartedAt ? `● ${String(Math.floor(callSecs / 60)).padStart(2, '0')}:${String(callSecs % 60).padStart(2, '0')}${flowMode === 'pmkisan' ? ' · PM-KISAN' : ''}` : 'HAQSETU'}</p>
                    <p style={styles.phoneNumber}>HAQSETU · {HAQSETU_TOLLFREE.display}</p>
                </div>
                <div className="hq-call-scroll">
                {flowMode === 'pmkisan' ? (
                    <PmKisanFlow language={language} unregistered={unregistered} maskedPhone={callerMasked} onExit={() => { setFlowMode('pmfby'); setStep('main_menu'); }} />
                ) : (
                <div style={styles.screen}>
                    {step === 'dialing' && (
                        <div className="hq-ringing" role="status">
                            <div className="hq-ring-avatar" aria-hidden>☎</div>
                            <p style={{ ...styles.speech, textAlign: 'center', margin: '8px 0 2px' }}>Calling HAQSETU · {HAQSETU_TOLLFREE.display}</p>
                            <p className="hq-gloss" style={{ ...styles.gloss, textAlign: 'center', margin: 0 }}>Toll-free · connecting…</p>
                        </div>
                    )}

                    {step === 'missed_sent' && (
                        <div className="hq-ringing" role="status">
                            <div className="hq-ring-avatar" aria-hidden>📵</div>
                            <p style={{ ...styles.speech, textAlign: 'center', margin: '8px 0 2px' }}>Missed call given</p>
                            <p className="hq-gloss" style={{ ...styles.gloss, textAlign: 'center', margin: 0 }}>HAQSETU calls back in a few seconds, so the call costs the farmer nothing.</p>
                        </div>
                    )}

                    {step === 'resume_offer' && resumeData && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — RESUME THE DROPPED CALL</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say(`"Pichhli baar aapki call ${resumePoint(resumeData).hi} pahunchkar kat gayi thi. Wahin se shuru karne ke liye 1, nayi shuruaat ke liye 2."`, `"Gata thara apananka call ${resumePoint(resumeData).or} pahanchi kati jaithila. Sethiru arambha pain 1, nua arambha pain 2."`)}</p>
                            <p className="hq-gloss" style={styles.gloss}>Answers from the dropped call were saved (cause / day / plot). The 72-hour clock never depended on the call, so nothing restarts.</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => resumeCall(true)}><b className="hq-k">1</b>{" "}<span className="hq-l">Continue where I stopped</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => resumeCall(false)}><b className="hq-k">2</b>{" "}<span className="hq-l">Start fresh</span></button>
                            </div>
                        </>
                    )}

                    {step === 'main_menu' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — MAIN MENU (FARMER CALLED IN){unregistered ? ' · UNREGISTERED NUMBER' : ''}</p>
                            {resumeFailed && <p className="hq-say" style={{ fontSize: 12, opacity: 0.85 }}>{say('Pichhli call jaari nahi ho sakti; nayi call shuru.', 'Purba call jari rahiparila nahin; nua call arambha.')}</p>}
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Fasal nuksan ki report ke liye 1. Apne case ka haal sunne ke liye 2. PM-KISAN kist ke liye 3. Nazdeeki CSC aur kaagazon ke liye 4. Insaan se baat ke liye 9. Dhyan dein: HAQSETU muavze ki rakam ya manzoori nahi batata, faisla bima company karti hai."', '"Fasal kshati report pain 1. Case sthiti pain 2. PM-KISAN kisti pain 3. Nikata CSC o kagaja pain 4. Manisha sahita katha pain 9. HAQSETU kshatipurana rashi kimba manjuri kahena, nirnaya bima company kare."')}</p>
                            <p className="hq-gloss" style={styles.gloss}>"1 report crop loss, 2 hear my case status, 3 PM-KISAN instalment, 4 nearest CSC and documents, 9 talk to a person. HAQSETU never states a compensation amount or approval — the insurer decides."</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={afterDamageYes}><b className="hq-k">1</b>{" "}<span className="hq-l">Report crop loss</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => void inboundStatus()}><b className="hq-k">2</b>{" "}<span className="hq-l">My case status</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => { logAudit('farmer (call)', 'MENU_PMKISAN', 'INBOUND_MENU', 'Farmer chose PM-KISAN from the main menu'); setFlowMode('pmkisan'); }}><b className="hq-k">3</b>{" "}<span className="hq-l">PM-KISAN</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => openCsc('main_menu')}><b className="hq-k">4</b>{" "}<span className="hq-l">Nearest CSC &amp; documents</span></button>
                            </div>
                        </>
                    )}

                    {step === 'status_inbound' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CASE STATUS (CITIZEN AUDIT TRAIL)</p>
                            {unregistered ? (
                                <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Case ka haal sirf registered number par bataya jaata hai. Registered number se call karein ya CSC se milein. Nuksan ki report ke liye 1."', '"Case sthiti kebala registered number re kahajae. Registered number ru call kara kimba CSC nku bhetantu. Kshati report pain 1."')}</p>
                            ) : statusLine ? (
                                <p data-hq-speech="1" className="hq-say" style={styles.speech}>"{statusLine}"</p>
                            ) : (
                                <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Is number par koi case nahi mila. Nuksan ki report ke liye 1."', '"Ei number re kaunasi case milila nahin. Kshati report pain 1."')}</p>
                            )}
                            <p className="hq-gloss" style={styles.gloss}>Built from the case's own timeline. Never amounts, bank details or scheme status. Unregistered numbers may report (marked unverified) but cannot hear status.</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={afterDamageYes}><b className="hq-k">1</b>{" "}<span className="hq-l">Report crop loss</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => setStep('main_menu')}><b className="hq-k">*</b>{" "}<span className="hq-l">Main menu</span></button>
                            </div>
                        </>
                    )}

                    {step === 'csc_info' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — NEAREST CSC &amp; WHAT TO CARRY</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Aapka nazdeeki CSC Raghunathpur mein, Panchayat Bhawan par hai. Yeh Somvaar se Shanivaar, subah 10 se shaam 5 baje tak khula hai. Zameen aur policy ki jaankari record se jaanch li gayi hai, sirf apna Aadhaar card saath le jaayein. Visit book karne ke liye: kal subah 1, kal shaam 2, parson subah 3."', '"Apananka nikata CSC Raghunathpur, Panchayat Bhawan re. Somabara ru Shanibara, sakala 10 ru sandhya 5. Jami o policy tathya record ru jancha heigala, kebala Aadhaar card nebe. Bhet book pain: kali sakala 1, kali sandhya 2, parasu sakala 3."')}</p>
                            <p className="hq-gloss" style={styles.gloss}>{profile.csc.name} · {profile.csc.address} · {profile.csc.hours}. Land, policy and bank seeding are checked against the source systems (simulated demo adapters), so he carries only his Aadhaar card for the identity check; paper is asked for only if a record does not match. The booking appears on the CSC desk.</p>
                            <div style={styles.keypad}>
                                {SLOTS.map((sl) => <button key={sl.slot} className="hq-opt" style={styles.key} onClick={() => void bookCsc(sl.slot)}><b className="hq-k">{sl.key}</b>{' '}<span className="hq-l">{sl.en}</span></button>)}
                                <button className="hq-opt" style={styles.key} onClick={() => setStep(returnTo)}><b className="hq-k">*</b>{" "}<span className="hq-l">Back</span></button>
                            </div>
                        </>
                    )}

                    {step === 'csc_booked' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CSC VISIT BOOKED</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say(`"Theek hai, aapka CSC visit ${bookedLine} ke liye book ho gaya. Pata aur kaagazon ki list SMS mein bhej di gayi hai."`, `"Thik achhi, apananka CSC bhet ${bookedLine} pain book hela. Thikana o kagaja talika SMS re pathaa gala."`)}</p>
                            <p className="hq-gloss" style={styles.gloss}>SMS sent with the CSC address and the document list. The CSC desk sees the booking and ticks the documents when he arrives.</p>
                            <div style={styles.keypad}><button className="hq-opt" style={styles.key} onClick={() => setStep(returnTo)}><b className="hq-k">*</b>{" "}<span className="hq-l">Back</span></button></div>
                        </>
                    )}

                    {step === 'human_help' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — TALK TO A PERSON</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Ek vyakti aapko call karega. Kab? Agle aadhe ghante mein 1, aaj shaam 2, kal subah 3."', '"Jane byakti apananku call karibe. Kebe? Adha ghanta bhitare 1, aji sandhya 2, kali sakala 3."')}</p>
                            <p className="hq-gloss" style={styles.gloss}>Every real helpline has a way out to a person. The callback appears in the officer's callback queue with the time the farmer chose.</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => void bookHuman('soon')}><b className="hq-k">1</b>{" "}<span className="hq-l">Within 30 minutes</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => void bookHuman('evening')}><b className="hq-k">2</b>{" "}<span className="hq-l">This evening</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => void bookHuman('tomorrow')}><b className="hq-k">3</b>{" "}<span className="hq-l">Tomorrow morning</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => setStep(returnTo)}><b className="hq-k">*</b>{" "}<span className="hq-l">Back</span></button>
                            </div>
                        </>
                    )}

                    {step === 'human_booked' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CALLBACK BY A PERSON BOOKED</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say(`"Theek hai. Ek vyakti aapko ${bookedLine} call karega. Hum kabhi OTP ya PIN nahi maangte."`, `"Thik achhi. Jane byakti apananku ${bookedLine} call karibe. Ame kebe OTP kimba PIN magu nahun."`)}</p>
                            <div style={styles.keypad}><button className="hq-opt" style={styles.key} onClick={() => setStep(returnTo)}><b className="hq-k">*</b>{" "}<span className="hq-l">Back</span></button></div>
                        </>
                    )}

                    {step === 'ringing' && (
                        <div className="hq-ringing" role="group" aria-label="Incoming call">
                            <div className="hq-ring-avatar" aria-hidden>📞</div>
                            <p style={{ ...styles.speech, textAlign: 'center', margin: '8px 0 2px' }}>HAQSETU · Krishi Sahayata</p>
                            <p className="hq-gloss" style={{ ...styles.gloss, textAlign: 'center', margin: 0 }}>Registered sender · calling after your opt-in at the CSC</p>
                            <p aria-live="polite" className="hq-gloss" style={{ ...styles.gloss, textAlign: 'center', margin: '4px 0 0' }}>Ringing…</p>
                            <div className="hq-ring-actions">
                                <button className="hq-ring-btn hq-ring-decline" aria-label="Decline call" onClick={() => void missOrDeclineCall('declined')}>✕<span>Decline</span></button>
                                <button className="hq-ring-btn hq-ring-accept" aria-label="Answer call" onClick={answerCall}>✆<span>Answer</span></button>
                            </div>
                        </div>
                    )}

                    {step === 'incoming' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — ALERT QUESTION</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Aapke block mein bemausam baarish ki chetavani hai. Kya fasal kharab hui? Haan 1, Nahi 2."', '"Apananka block re asamaya barsa chetavani achhi. Fasal nasta hela ki? Han 1, Na 2."')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>
                                "There is an unseasonal-rain warning for your block. Is your crop damaged? Press 1 for yes, 2 for no." The alert prompted the call; the 72-hour clock only starts from the loss date he gives.
                            </p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={afterDamageYes}><b className="hq-k">1</b>{" "}<span className="hq-l">Yes, damaged</span></button>
                                <button className="hq-opt" style={styles.key} onClick={declineAlertCall}><b className="hq-k">2</b>{" "}<span className="hq-l">No damage</span></button>
                            </div>
                        </>
                    )}

                    {step === 'no_damage' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — NO DAMAGE REPORTED</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>"Theek hai, dhanyavaad. Agar baad mein nuksan ho, to is number par dobara call karein ya 14447 par report karein."</p>
                            <p className="hq-gloss" style={styles.gloss}>"Okay, thank you. If damage happens later, call this number again or report on 14447." Nothing is recorded and no case is opened; the 72-hour clock only ever starts from a farmer-stated loss.</p>
                            <button className="hq-reset" style={styles.resetBtn} onClick={reset}>↺ {strings.restart}</button>
                        </>
                    )}

                    {step === 'language' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — LANGUAGE</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>"Namaste, HAQSETU se call. Hindi ke liye 1 dabayein. Odia pain 2 dabantu."</p>
                            <p className="hq-gloss" style={styles.gloss}>"Hello, this is HAQSETU. Press 1 for Hindi, 2 for Odia." (Odia line is a DRAFT for native-speaker review.)</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => { setLanguage('Hindi'); setStep('consent'); }}><b className="hq-k">1</b>{" "}<span className="hq-l">Hindi</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => { setLanguage('Odia'); setStep('consent'); }}><b className="hq-k">2</b>{" "}<span className="hq-l">Odia</span></button>
                            </div>
                        </>
                    )}

                    {step === 'consent' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CONSENT (SCOPE A) · IDENTITY L0→L1</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say(
                                    `"HAQSETU se call. ${caller ? `Pehchaan ke liye aapka HAQSETU code hai ${caller.trustCode}. ` : ''}Hum kabhi OTP, PIN ya bank details nahi maangte. Shak ho to call kaatiye aur khud 1800-000-4247 par call kijiye; wahi case milega. Record dekhein? Haan 1, Nahi 2. Kabhi bhi 0 dabakar anumati wapas le sakte hain."`,
                                    `"HAQSETU ru call. ${caller ? `Parichaya pain apananka HAQSETU code ${caller.trustCode}. ` : ''}Ame kebe OTP, PIN kimba bank bibaran magu nahun. Sandeha hele call kati nije 1800-000-4247 re call karantu; sei case miliba. Apananka record dekhibaku anumati debe? Han 1, Na 2. Jebe bi 0 chapi anumati phera nei paribe."`,
                                )}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>
                                "This is HAQSETU{caller ? ` — your HAQSETU code is ${caller.trustCode}` : ''}. We never ask for your OTP, PIN or bank details. If in doubt, hang up and call 1800-000-4247 yourself; you will reach the same case. May we look up your record? Press 1 for yes, 2 for no. Press 0 any time to withdraw consent."
                            </p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={goEventWhat}><b className="hq-k">1</b>{" "}<span className="hq-l">Yes, consent</span></button>
                                <button className="hq-opt" style={styles.key} onClick={refuseConsent}><b className="hq-k">2</b>{" "}<span className="hq-l">No (ends call)</span></button>
                            </div>
                        </>
                    )}

                    {step === 'withdraw_failed' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — WITHDRAWAL NOT SAVED · FARMER ON CONTACT-SUPPRESSED LIST</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Anumati abhi save nahi ho payi. Aapse koi call ya SMS nahi hoga. Insaan se baat: 9"', '"Anumati ebe save hei parila nahin. Apananku kounasi call kimba SMS hebani. Manisha sahita katha: 9"')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>Fail-closed: the consent ledger could not be verified after the withdrawal, so the farmer is on the in-memory contact-suppressed list (no SMS or call this session) and an officer sees CONSENT_WITHDRAW_FAILED in the audit log. {erasure && erasure.failed > 0 ? `Erase incomplete (${erasure.failed} failed).` : ''} (Odia line: DRAFT.)</p>
                            <button className="hq-opt" onClick={() => openHuman('main_menu')}><b className="hq-k">9</b> <span className="hq-l">{say('Insaan se baat', 'Manisha sahita katha')}</span></button>
                        </>
                    )}
                    {step === 'consent_error' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CONSENT LEDGER UNAVAILABLE · NOTHING LOOKED UP</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Anumati ki jaankari abhi padhi nahi ja saki. Insaan se baat: 9"', '"Anumati tathya ebe padhi heuni. Manisha sahita katha: 9"')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>Fail-closed: a consent that cannot be read or saved counts as not given, so no record is looked up and nothing is shared. (Odia line: DRAFT.)</p>
                            <button className="hq-opt" onClick={() => openHuman('main_menu')}><b className="hq-k">9</b> <span className="hq-l">{say('Insaan se baat', 'Manisha sahita katha')}</span></button>
                        </>
                    )}
                    {step === 'withdrawn' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CONSENT WITHDRAWN (PRESS 0)</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Anumati wapas le li gayi. HAQSETU ab aapko call ya SMS nahi karega. Aapka case officer ke paas rahega. Madad chahiye to khud 1800-000-4247 par call karein."', '"Anumati phera nia gala. HAQSETU au apananku call kimba SMS karibani. Apananka case officer nka pakhare rahiba. Sahayata darkar hele nije 1800-000-4247 re call karantu."')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>
                                Consent withdrawn in the ledger for all four scopes (A lookup, B sharing, C Saathi view, D family SMS): no more farmer SMS or calls, including the Deadline Guardian; the officer keeps the case.
                                {erasure && erasure.failed > 0 ? ` Erase incomplete (${erasure.failed} failed): some data could not be deleted and the audit log says so.` : ''}
                                {erasure ? ` Data that is not legally required was ERASED now: ${erasure.smsErased} SMS, ${erasure.callNotesErased} call note(s), ${erasure.contactsErased} contact-log entr${erasure.contactsErased === 1 ? 'y' : 'ies'}, ${erasure.callbacksErased} open callback(s), language preference on ${erasure.casesStripped} case(s). KEPT: ${erasure.keptLegallyRequired} case record(s), because the insurer report is legally required, and the hash-chained audit log (pseudonymous IDs only).` : ''}
                            </p>
                            <button className="hq-reset" style={styles.resetBtn} onClick={reset}>
                                ↺ {strings.restart}
                            </button>
                        </>
                    )}

                    {step === 'low_confidence' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — SPEECH NOT UNDERSTOOD (demo switch on)</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Maaf kijiye, samajh nahi aaya. Kripya dobara boliye." (asked again, still unclear — 2nd time)', '"Khyama kara, bujhi paarilu nahin. Dayakari phera kuhantu." (asked again, still unclear — 2nd time)')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>
                                "Sorry, I didn't understand. Please say that again." — after two failed attempts, the system never guesses; it books a human callback or falls back to the numbered keypad, shown here.
                            </p>
                            <button className="hq-cont" style={styles.answerBtn} data-hq-continue="1" onClick={handleLowConfidenceRetry}>
                                ▸ Fall back to keypad menu
                            </button>
                        </>
                    )}

                    {step === 'event_what' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — Q1: WHAT HAPPENED</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say(
                                    '"Kya hua? Katai ke baad baarish 1, Ole 2, Khet mein paani 3, Bhooskhalan/badal phatna 4, Jaanwar 5, Sookha 6, Pata nahi 7, Keet ya rog 8."',
                                    '"Kana hela? Kata pare barsa 1, Shila 2, Khetare paani 3, Mati dhasa kimba megha phata 4, Banya jantu 5, Sukha 6, Jana nahin 7, Poka kimba roga 8."',
                                )}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>"1 rain after harvest, 2 hail, 3 water-logging (paddy inundation), 4 landslide / cloudburst, 5 wild animal, 6 drought, 7 not sure, 8 pest or disease." (Drought and pest/disease go to a person, never a 72 h promise.)</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => pickCause('Rain after harvest (cut crop)')}><b className="hq-k">1</b>{" "}<span className="hq-l">Rain/cut crop</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickCause('Hail')}><b className="hq-k">2</b>{" "}<span className="hq-l">Hail</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickCause('Water-logging (paddy inundation)')}><b className="hq-k">3</b>{" "}<span className="hq-l">Water-logging</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickCause('Landslide / cloudburst')}><b className="hq-k">4</b>{" "}<span className="hq-l">Landslide / cloudburst</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickCause('Wild animal')}><b className="hq-k">5</b>{" "}<span className="hq-l">Wild animal</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickCause('Drought (area-level)')}><b className="hq-k">6</b>{" "}<span className="hq-l">Drought</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickCause('Not sure')}><b className="hq-k">7</b>{" "}<span className="hq-l">Not sure</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickCause('Pest / disease')}><b className="hq-k">8</b>{" "}<span className="hq-l">Pest / disease</span></button>
                                <button className="hq-opt" style={styles.key} onClick={noKeyPressed}><b className="hq-k">—</b>{' '}<span className="hq-l">No key pressed</span></button>
                            </div>
                            <button className="hq-reset" style={styles.resetBtn} onClick={() => setStep('event_what_ai')}>
                                ⌨ On a smartphone? Describe it in your own words instead
                            </button>
                        </>
                    )}

                    {step === 'event_what_ai' && (() => {
                        const card = (r: Reading | null, title: string, note: string, n: '1' | '2') => (
                            <div style={{ flex: '1 1 150px', minWidth: 0, border: `1px solid ${p.phoneKeyBorder}`, borderRadius: 10, padding: '9px 10px', backgroundColor: p.phoneKey }}>
                                <div style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '.4px', color: '#c9cbe0' }}>{title}</div>
                                {r ? (
                                    <>
                                        <div style={{ fontSize: '14px', fontWeight: 700, color: '#ffffff', marginTop: 4 }}>{r.peril.replace(/_/g, ' ')}</div>
                                        <div style={{ fontSize: '12.5px', color: '#e4e5f2' }}>when: {dateReferenceToWhenLabel(r.dateReference)} · {r.confidence}</div>
                                        <div style={{ fontSize: '12px', color: '#b9bbd3', marginTop: 3, overflowWrap: 'anywhere' }}>{r.detail}</div>
                                        {readings?.cmp.needsReview && (
                                            <button className="hq-opt" style={{ ...styles.key, marginTop: 8, width: '100%' }} onClick={() => confirmReading(r)}><b className="hq-k">{n}</b>{' '}<span className="hq-l">Use this reading</span></button>
                                        )}
                                    </>
                                ) : (
                                    <div style={{ fontSize: '12.5px', color: '#b9bbd3', marginTop: 4 }}>{note}</div>
                                )}
                            </div>
                        );
                        return (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — DESCRIBE WHAT HAPPENED · D3 TWO-READER CHECK</p>
                            <p className="hq-gloss" style={styles.gloss}>
                                For a Saathi / CSC helper or a smartphone user (a keypad farmer uses the menu). The words are read twice:
                                by plain keyword rules, and by a language model if the optional backend is running. If the two disagree or
                                either is unsure, the case goes to a person. Neither reader decides coverage, and the farmer confirms first.
                            </p>
                            <VoiceButton lang={langCode} className="hq-cont" style={styles.answerBtn} onText={(v) => { setFreeText(v); setAiResult(null); setReadings(null); }} />
                            <textarea
                                value={freeText}
                                onChange={(e) => { setFreeText(e.target.value); setReadings(null); }}
                                placeholder="e.g. kal raat baarish se mera khet mein paani bhar gaya"
                                rows={3}
                                aria-label="Describe what happened"
                                style={{
                                    padding: '10px 12px', borderRadius: '10px', border: `1px solid ${p.phoneKeyBorder}`,
                                    backgroundColor: p.phoneKey, color: '#ffffff', fontSize: '14px', width: '100%',
                                    boxSizing: 'border-box', fontFamily: 'inherit', resize: 'vertical',
                                }}
                            />
                            {!readings && (
                                <button className="hq-cont" style={styles.answerBtn} onClick={runAiExtraction} disabled={aiExtracting || !freeText.trim()}>
                                    {aiExtracting ? '▸ Reading twice…' : '▸ Read my words (two readers)'}
                                </button>
                            )}
                            {readings && (
                                <>
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                        {card(readings.kw, 'READER 1 · KEYWORD RULES (no AI)', '', '1')}
                                        {card(readings.model, 'READER 2 · LANGUAGE MODEL (optional)', `Not run: ${readings.modelNote}`, '2')}
                                    </div>
                                    <p role="status" style={{ ...styles.ticketLine, color: readings.cmp.needsReview ? '#f0b35a' : '#7fd6a4' }}>
                                        {readings.cmp.agree === true && !readings.cmp.needsReview && '✓ Both readers agree.'}
                                        {readings.cmp.agree === null && !readings.cmp.needsReview && 'One reader only (AI backend not running). Keyword rules are clear.'}
                                        {readings.cmp.needsReview && `⚠ A person will review this case: ${readings.cmp.reasons.join('; ')}. Pick the reading that is right.`}
                                    </p>
                                    {!readings.cmp.needsReview && (
                                        <button className="hq-cont" style={styles.answerBtn} data-hq-continue="1" onClick={() => confirmReading(readings.model ?? readings.kw)}>✓ That's right, continue</button>
                                    )}
                                    <button className="hq-reset" style={styles.resetBtn} onClick={rejectAiExtraction}>✗ Neither is right — use the keypad menu</button>
                                </>
                            )}
                            <button className="hq-reset" style={styles.resetBtn} onClick={() => setStep('event_what')}>
                                ↺ Back to keypad menu
                            </button>
                        </>
                        );
                    })()}

                    {step === 'event_when' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — Q2: WHEN</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Kab? Aaj 1, Kal 2, Do din pehle 3, Pehle/pata nahi 4."', '"Kebe? Aji 1, Gatakali 2, Dui dina aage 3, Aaru aage/Jana nahin 4."')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>"When? 1 today, 2 yesterday, 3 two days ago, 4 earlier/not sure." Only the day is asked, so the 72h clock is shown as a worst case, never an exact time.</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => pickWhen('Today')}><b className="hq-k">1</b>{" "}<span className="hq-l">Today</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickWhen('Yesterday')}><b className="hq-k">2</b>{" "}<span className="hq-l">Yesterday</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickWhen('2 days ago')}><b className="hq-k">3</b>{" "}<span className="hq-l">2 days ago</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickWhen('Earlier / not sure')}><b className="hq-k">4</b>{" "}<span className="hq-l">Not sure</span></button>
                                <button className="hq-opt" style={styles.key} onClick={goBack}><b className="hq-k">*</b>{" "}<span className="hq-l">Pichhla jawab badlein</span></button>
                            </div>
                        </>
                    )}

                    {step === 'event_harvest' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — Q3: HARVEST</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say(
                                    '"Fasal ki katai hui hai? Abhi khadi hai 1, 14 din ke andar kati 2, 14 din se pehle kati 3, Pata nahi 4."',
                                    '"Fasal kata heichi ki? Ebe bi ubha achhi 1, 14 dina bhitare kata heichi 2, 14 dina ru aage kata heichi 3, Jana nahin 4."',
                                )}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>"Has the crop been harvested? 1 still standing, 2 cut within 14 days, 3 cut over 14 days ago, 4 not sure." The post-harvest (rain after cutting) cover only applies to a cut crop within 14 days, so the engine needs this answer.</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => pickHarvest('standing')}><b className="hq-k">1</b>{" "}<span className="hq-l">Standing</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickHarvest('cut_within_14d')}><b className="hq-k">2</b>{" "}<span className="hq-l">Cut ≤ 14 days</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickHarvest('cut_over_14d')}><b className="hq-k">3</b>{" "}<span className="hq-l">Cut &gt; 14 days</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickHarvest('unknown')}><b className="hq-k">4</b>{" "}<span className="hq-l">Not sure</span></button>
                                <button className="hq-opt" style={styles.key} onClick={goBack}><b className="hq-k">*</b>{" "}<span className="hq-l">Pichhla jawab badlein</span></button>
                            </div>
                        </>
                    )}

                    {step === 'event_plot' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — Q4: WHICH PLOT</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Aapka khet number 1 ya 2? Jo khet kharab hua wahi dabayein."', '"Apananka khet number 1 na 2? Jehi khet nasta heichi sethi chapantu."')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>"Which of your enrolled plots — 1 or 2? Press the one that's damaged."</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => pickPlot('Plot 1 (0.8 ha, paddy)')}><b className="hq-k">1</b>{" "}<span className="hq-l">Plot 1</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => pickPlot('Plot 2 (1.2 ha, paddy)')}><b className="hq-k">2</b>{" "}<span className="hq-l">Plot 2</span></button>
                                <button className="hq-opt" style={styles.key} onClick={goBack}><b className="hq-k">*</b>{" "}<span className="hq-l">Pichhla jawab badlein</span></button>
                            </div>
                        </>
                    )}

                    {step === 'callback_booked' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — HUMAN CALLBACK BOOKED</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Aapki baat poori nahi ho payi. Hum aapko dobara call karenge."', '"Apananka katha sarila nahin. Ame phera call karibu."')}</p>
                            <p className="hq-gloss" style={styles.gloss}>Asked twice, fell back to the keypad, still no input. The system never guesses what he meant: a human callback is booked with a low-confidence flag, an SMS goes out, and the officer dashboard's callback count goes up.</p>
                            <button className="hq-reset" style={styles.resetBtn} onClick={reset}>↺ {strings.restart}</button>
                        </>
                    )}

                    {step === 'hung_up' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>FARMER HUNG UP — HE DID NOT TRUST THE CALL</p>
                            <p className="hq-gloss" style={styles.gloss}>Fake PM-KISAN calls are common, so ignoring an unknown number is sensible. A registered-sender SMS has gone out (we never ask for OTP, PIN or bank details; he can call 14447 himself), a CSC visit is requested and he shows as "not reached" on the officer screen.</p>
                            <button className="hq-reset" style={styles.resetBtn} onClick={reset}>↺ {strings.restart}</button>
                        </>
                    )}

                    {step === 'call_dropped' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CALL DROPPED (demo switch on)</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>— line disconnected —</p>
                            <p className="hq-gloss" style={styles.gloss}>
                                The 2G line dropped right after Q2. The session is saved exactly where it was — nothing
                                is lost, nothing restarts. HAQSETU books an automatic callback within about 5 minutes
                                instead of making the farmer start over.
                            </p>
                            <button className="hq-cont" style={styles.answerBtn} onClick={resumeAfterDrop}>
                                ▸ Simulate callback — resume session
                            </button>
                        </>
                    )}

                    {step === 'coverage_check' && coveragePreview && (() => {
                        const c = unregistered
                            ? { speech: say('"Aapki report darj ho rahi hai. Policy ki jaankari pehchaan ke baad CSC par milegi."', '"Apananka report darj heuchhi. Parichaya pare CSC re policy tathya miliba."'),
                                gloss: 'Unregistered number (L1): no policy or coverage information is read out. The report is still opened, filed as UNVERIFIED-…, and goes to a person; details come after an identity check at the CSC. (Odia line: DRAFT, needs a native-speaker check.)',
                                chip: 'Unverified caller · L1 · nothing read out' }
                            : coverageCopy(coveragePreview);
                        return (
                            <>
                                <p className="hq-sys" style={styles.sysLine}>SYSTEM — COVERAGE PRE-CHECK · {unregistered ? 'UNVERIFIED CALLER — NO STATUS READ OUT' : `ENGINE VERDICT: ${coveragePreview.verdict.replace(/_/g, ' ').toUpperCase()}`}</p>
                                <p data-hq-speech="1" className="hq-say" style={styles.speech}>{c.speech}</p>
                                <p className="hq-gloss" style={styles.gloss}>{c.gloss}</p>
                                <span style={styles.tierChip}>{c.chip}</span>
                                {submitError && (
                                    <p className="hq-gloss" style={{ ...styles.gloss, color: '#e3972f' }}>
                                        ⚠ Submission failed: {submitError} — not silently retried with a guessed ID; try again.
                                    </p>
                                )}
                                <button className="hq-cont" style={styles.answerBtn} data-hq-continue="1" onClick={proceedToIntimation} disabled={submitting}>
                                    {submitting ? '▸ Opening case…' : '▸ Open case now'}
                                </button>
                            </>
                        );
                    })()}

                    {step === 'intimation' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CASE OPENED · INSURER INTIMATION PENDING</p>
                            {wasExistingCase ? (
                                <>
                                    <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                        {say('"Yeh report pehle se darj hai. Wahi case istemal kiya ja raha hai."', '"Ei report purbaru achhi. Sei case byabahara hauchhi."')}
                                    </p>
                                    <p className="hq-gloss" style={styles.gloss}>
                                        Real dedup match by policy + survey number + event date + peril — the existing case is reused, not duplicated. Insurer intimation is still pending.
                                    </p>
                                </>
                            ) : (
                                <>
                                    <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                        {['drought', 'pest_disease'].includes(causeToPeril(cause)) ? say(
                                            '"Case khul gaya hai. Bima company ko report abhi darj NAHI hui. Ek adhikari aapse sampark karega."',
                                            '"Case khuligala. Bima company ku report ebe darj HAIN nahin. Jane adhikari apananku jogajog karibe."',
                                        ) : say(
                                            '"Case khul gaya hai. Bima company ko report abhi darj NAHI hui. 72 ghante ke andar Saathi ya CSC ke saath 14447 ya app se report karni hogi."',
                                            '"Case khuligala. Bima company ku report ebe darj HAIN nahin. 72 ghanta bhitare Saathi kimba CSC sange 14447 kimba app dwara report kara."',
                                        )}
                                    </p>
                                    <p className="hq-gloss" style={styles.gloss}>"Case opened, insurer intimation pending." The case exists inside HAQSETU; the report to the insurance company is made through 14447, the Crop Insurance App or a CSC (see the panel on the right).</p>
                                </>
                            )}
                            <p style={styles.ticketLine}>Case: {caseId} · 14447 ticket: NONE yet (a CSC / Saathi / officer records it after filing; HAQSETU does not file)</p>
                            {coverageResult && (
                                <p className="hq-gloss" style={styles.gloss}>
                                    Rules engine verdict: {coverageResult.verdict} ({coverageResult.reasonCode}, rule {coverageResult.ruleVersion})
                                </p>
                            )}
                            <button className="hq-cont" style={styles.answerBtn} data-hq-continue="1" onClick={proceedToDossierGate}>
                                ▸ Next: sharing consent (B)
                            </button>
                        </>
                    )}

                    {step === 'photo_help' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — WILD-ANIMAL DAMAGE: PHOTO NEEDED</p>
                            {answer === 'photo_steps' ? (
                                <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Crop Insurance App kholiye. Nuksan ki report chuniye. Khet mein khade hokar, kharab fasal ki photo app ke andar se hi lijiye, taaki jagah aur samay apne aap jud jaaye. Photo 72 ghante ke andar bhejiye. Aage badhne ke liye 3."', '"Crop Insurance App kholantu. Kshati report bachhantu. Khetare thia hoi, nasta fasala photo app bhitaru nianatu. 72 ghanta bhitare pathantu. Aagaku 3."')}</p>
                            ) : answer === 'saathi_photo' ? (
                                <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Theek hai. Saathi kal subah aapke ghar aakar app se photo lenge. Aage badhne ke liye 3."', '"Thik achhi. Saathi kali sakala apananka ghara asi app re photo nebe. Aagaku 3."')}</p>
                            ) : (
                                <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Jaanwar se nuksan mein Crop Insurance App se, jagah ke saath li gayi photo 72 ghante mein zaroori hai. Photo kaise lein, sunne ke liye 1. Saathi ghar aakar photo le, iske liye 2. Aage badhne ke liye 3."', '"Jantu kshati re Crop Insurance App ru geotag photo 72 ghanta bhitare darkar. Photo kemiti nebe sunibaku 1. Saathi ghara asi photo nebe, pain 2. Aagaku 3."')}</p>
                            )}
                            <p className="hq-gloss" style={styles.gloss}>Rule unchanged: for wild-animal damage the geotagged photo must be taken in the Crop Insurance App. HAQSETU only explains the steps or books a Saathi visit (synthetic booking).</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => setAnswer('photo_steps')}><b className="hq-k">1</b>{" "}<span className="hq-l">How to take the photo</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => void bookSaathiPhoto()}><b className="hq-k">2</b>{" "}<span className="hq-l">Saathi visits for the photo</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => setStep('consent_share')}><b className="hq-k">3</b>{" "}<span className="hq-l">Continue</span></button>
                            </div>
                        </>
                    )}

                    {step === 'family_sms' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CONSENT (SCOPE D) · SMS COPY TO FAMILY</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>{say('"Kya hum is case ki jaankari aapke bete ke number par bhi SMS karein, taaki woh madad kar sakein? Haan 1, Nahi 2."', '"Ei case ra tathya apananka pua nka number re SMS karibu ki, jemiti se sahayata karipariba? Han 1, Na 2."')}</p>
                            <p className="hq-gloss" style={styles.gloss}>{caller?.name}'s {caller?.family?.relation} works in {caller?.family?.city}. With consent D he gets an SMS copy ({caller?.family?.maskedPhone}): case number and next step only — no amounts, bank or scheme details. Withdrawal (0 then 1) also withdraws D.</p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => void familySms(true)}><b className="hq-k">1</b>{" "}<span className="hq-l">Yes, SMS my son</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => void familySms(false)}><b className="hq-k">2</b>{" "}<span className="hq-l">No</span></button>
                            </div>
                        </>
                    )}

                    {step === 'consent_share' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CONSENT (SCOPE B) · SHARE WITH OFFICER/INSURER</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Report ki jaankari officer aur bima company ko dein? Haan 1, Nahi 2."', '"Report ra tathya officer o bima company ku debe? Han 1, Na 2."')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>
                                "Share this report with the officer and insurer so the dossier can be reviewed? Press 1 for yes, 2 for no. Without this, no photo or dossier is taken and nothing is handed over." Asked before any photo step.
                            </p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={grantShareConsent}><b className="hq-k">1</b>{" "}<span className="hq-l">Yes, share</span></button>
                                <button className="hq-opt" style={styles.key} onClick={refuseShareConsent}><b className="hq-k">2</b>{" "}<span className="hq-l">No, don't share</span></button>
                            </div>
                        </>
                    )}

                    {step === 'share_refused' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — SHARING BLOCKED (CONSENT B REFUSED)</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Theek hai. Dossier share nahi hoga. Aap seedhe 14447 par ja sakte hain."', '"Thik achhi. Dossier share hebani. Apane sidha 14447 re jaiparibe."')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>
                                Consent B refused is genuinely enforced here — the Saathi/CSC dossier handoff does not proceed. The farmer can still report directly via 14447 himself; HAQSETU does not gate the official route.
                            </p>
                            <button className="hq-reset" style={styles.resetBtn} onClick={reset}>
                                ↺ {strings.restart}
                            </button>
                        </>
                    )}

                    {step === 'consent_saathi' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SYSTEM — CONSENT (SCOPE C) · SAATHI MAY SEE CASE DETAIL</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>
                                {say('"Kya Saathi aapke case ka poora byora dekh sakta hai? Haan 1, Nahi 2."', '"Saathi apananka case ra puro bibaran dekhi paribe ki? Han 1, Na 2."')}
                            </p>
                            <p className="hq-gloss" style={styles.gloss}>
                                "May the Saathi/CSC volunteer see the full case detail while helping with the photo? Press 1 for yes, 2 for no." If no, the Saathi sees status only. This is read back from the consent ledger, not assumed from consent B.
                            </p>
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={grantSaathiViewConsent}><b className="hq-k">1</b>{" "}<span className="hq-l">Yes, full detail</span></button>
                                <button className="hq-opt" style={styles.key} onClick={refuseSaathiViewConsent}><b className="hq-k">2</b>{" "}<span className="hq-l">No, status only</span></button>
                            </div>
                        </>
                    )}

                    {step === 'dossier' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>SAATHI / CSC VOLUNTEER {saathiCanView === false ? '(CONSENT C NOT GRANTED)' : saathiCanView === true ? '(CONSENT C GRANTED)' : ''}</p>
                            {saathiCanView === false ? (
                                <>
                                    <p data-hq-speech="1" className="hq-say" style={styles.speech}>Saathi sees status only — case detail is withheld until consent C is granted.</p>
                                    <p className="hq-gloss" style={styles.gloss}>
                                        A real, checked gate: consent scope C is not granted in the ledger, so the Saathi's screen shows status only (e.g. "case open, photo due"), never the plot, policy, or event detail. Grant it below to let the Saathi see full case detail for this handoff.
                                    </p>
                                    <button className="hq-cont" style={styles.answerBtn} onClick={grantSaathiViewLater}>▸ Grant Saathi view (consent C)</button>
                                </>
                            ) : (
                                <>
                                    <p data-hq-speech="1" className="hq-say" style={styles.speech}>Geotagged photo taken by the Saathi; land &amp; policy details checked against the record.</p>
                                    <p className="hq-gloss" style={styles.gloss}>Photo step is simulated here. The case stays PHOTO DUE until an officer confirms the photo was received. Draft assistance file (dossier) is ready for the block officer queue.</p>
                                </>
                            )}
                            <button className="hq-cont" style={styles.answerBtn} data-hq-continue="1" onClick={proceedToApproval}>
                                ▸ Hand dossier to officer queue
                            </button>
                        </>
                    )}

                    {step === 'officer_approval' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>OFFICER QUEUE — REVIEW PENDING</p>
                            <p data-hq-speech="1" className="hq-say" style={styles.speech}>Dossier is waiting in the block officer's queue. Not reviewed yet.</p>
                            <p className="hq-gloss" style={styles.gloss}>
                                Review and photo confirmation are done by the officer on the Officer dashboard tab — this call screen never marks a case reviewed. Even then it is not claim approval: the insurer assesses and decides. HAQSETU never approves or rejects a claim.
                            </p>
                            <button className="hq-cont" style={styles.answerBtn} data-hq-continue="1" onClick={proceedToFinal}>
                                ▸ Notify farmer
                            </button>
                        </>
                    )}

                    {step === 'final_status' && (
                        <>
                            <p className="hq-sys" style={styles.sysLine}>{smsFails ? 'SMS FAILED — READ OUT ON CALL' : 'SMS TO FARMER (simulated)'}</p>
                            {smsFails ? (
                                <>
                                    <p data-hq-speech={answer ? undefined : '1'} style={styles.speech}>
                                        {say(`"SMS bhejne mein dikkat hui. Toh Case number abhi bata rahe hain: ${caseId}."`, `"SMS pathaibare asubidha hela. Case number ebe kahuchhu: ${caseId}."`)}
                                    </p>
                                    <p className="hq-gloss" style={styles.gloss}>
                                        "The SMS gateway failed to deliver — a real failure mode (#6), so the system reads the Case ID out loud on the call itself instead of leaving the farmer without it: {caseId}."
                                    </p>
                                </>
                            ) : (
                                <>
                                    <p data-hq-speech={answer ? undefined : '1'} style={styles.speech}>
                                        {say(
                                            `"Baat note hui, Case ${caseId}. Bima report abhi darj NAHI hui. Dossier officer ko bheja gaya, review baaki hai. Anumati wapas: 0, phir 1. Call kyun aayi: 8. Case ka haal: 2. CSC aur kaagaz: 4. Insaan se baat: 9."`,
                                            `"HAQSETU: Case ${caseId}. Dossier officer ku pathaa jaichi, review baki. ${['drought', 'pest_disease'].includes(causeToPeril(cause)) ? 'Jane adhikari apananku jogajog karibe.' : '72 ghanta bhitare 14447 kimba app re bima report nischaya kara.'}"`,
                                        )}
                                    </p>
                                    <p className="hq-gloss" style={styles.gloss}>
                                        "Case {caseId}: your dossier has been sent to the officer and is awaiting review. Please still lodge the insurance report within 72 hours via 14447 or the app. The insurer will decide the claim." (No SMS is actually sent by this build.)
                                    </p>
                                </>
                            )}
                            {answer === 'status' && <p data-hq-speech="1" style={{ ...styles.speech, borderLeft: '3px solid #e3972f', paddingLeft: 10 }}>"{statusLine}"</p>}
                            {answer === 'why' && <p data-hq-speech="1" style={{ ...styles.speech, borderLeft: '3px solid #e3972f', paddingLeft: 10 }}>{say('"Block mein baarish ki chetavani aayi thi, isliye aapko pehle call kiya. Anumati wapas: 0, phir 1."', '"Block re barsa chetavani thila, tenu apananku aage call kali. Anumati phera: 0, tapare 1."')}</p>}
                            <div style={styles.keypad}>
                                <button className="hq-opt" style={styles.key} onClick={() => { setWhyCall(true); setAnswer('why'); }}><b className="hq-k">8</b>{" "}<span className="hq-l">Why did you call?</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => void readStatus()}><b className="hq-k">2</b>{" "}<span className="hq-l">Case ka haal (status)</span></button>
                                <button className="hq-opt" style={styles.key} onClick={() => openCsc('final_status')}><b className="hq-k">4</b>{" "}<span className="hq-l">Nearest CSC &amp; documents</span></button>
                            </div>
                            {false && whyCall && <p className="hq-gloss" style={styles.gloss}>{say('"Block mein baarish ki chetavani aayi thi, isliye aapko pehle call kiya. Anumati wapas: 0, phir 1."', '"Block re barsa chetavani thila, tenu apananku aage call kali. Anumati phera: 0, tapare 1."')} (We called because an official alert covered your block. The alert did not start any clock. Press 0, then 1, to withdraw consent.)</p>}
                            <button className="hq-reset" style={styles.resetBtn} onClick={reset}>
                                ↺ {strings.restart}
                            </button>
                        </>
                    )}

                    {callStartedAt && !['idle', 'ringing', 'dialing', 'missed_sent', 'language', 'human_help', 'human_booked', 'withdrawn', 'hung_up', 'callback_booked', 'no_damage', 'call_dropped'].includes(step) && (
                        <div className="hq-help-row" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', marginTop: 6 }}>
                            <button className="hq-opt" style={{ ...styles.key, padding: '6px 10px', fontSize: '12px' }} onClick={() => openHuman(step)}>9 — Insaan se baat</button>
                            <button data-hq-lang-switch="1" className="hq-opt" style={{ ...styles.key, padding: '6px 10px', fontSize: '12px' }} onClick={() => { const next = language === 'Odia' ? 'Hindi' : 'Odia'; setLanguage(next); logAudit('farmer (call)', 'LANGUAGE_SWITCHED', 'EASE_OF_USE', `Language switched mid-call to ${next}`); }}>अ⇄ଓ {language === 'Odia' ? 'Hindi' : 'Odia'}</button>
                        </div>
                    )}

                    {step !== 'idle' && step !== 'ringing' && step !== 'dialing' && step !== 'missed_sent' && step !== 'language' && step !== 'no_damage' && step !== 'withdrawn' && step !== 'final_status' && step !== 'call_dropped' && step !== 'callback_booked' && step !== 'hung_up' && step !== 'share_refused' && (
                        <div className="hq-wrow" style={styles.withdrawKeyRow}>
                            <button className="hq-opt" style={{ ...styles.key, padding: '6px 10px', fontSize: '12px' }} onClick={hangUpDistrust}>✕ Hang up (doesn't trust the call)</button>
                            <WithdrawKeys className="hq-opt" style={{ ...styles.key, padding: '6px 10px', fontSize: '12px' }} onConfirm={withdrawConsent} />
                        </div>
                    )}
                </div>
                )}
                </div>
                <div className="hq-softbar" aria-hidden>
                    {step === 'ringing' ? <><span>Answer</span><span>📞</span><span>Reject</span></> : step === 'dialing' ? <><span></span><span>ringing…</span><span>End</span></> : <><span>OK</span><span>{voiceHint}</span><span>Repeat</span></>}
                </div>
            </div>
                )}
            </FlipPhone>
            </div>
            <div className="hq-side">
            <FarmerSmsInbox maskedPhone={callerMasked} />
            </div>

            <div className="hq-right">
                {coachOn && <CallCoach step={flowMode === 'pmkisan' ? 'pmkisan' : step} onClose={() => setCoachOn(false)} />}
                <div id="hq-voice-live" />
            <div className="hq-narration" style={styles.narration}>
                <div>
                    <span style={styles.stepBadge}>{strings.liveNarration}</span>
                    <h3 style={styles.narrationTitle}>{activeLabel ?? 'HAQSETU voice/keypad journey'}</h3>
                    <NowExplainer color={p.text} muted={p.textMuted} hi={uiLanguage === 'hi'} />
                </div>

                <details className="hq-more">
                    <summary>{xl('Key map, full journey and status labels', 'की-मैप, पूरी यात्रा और स्टेटस लेबल')}</summary>
                    <div aria-label="Key guide" style={{ fontSize: '12px', lineHeight: 1.6, color: p.textMuted, border: `1px solid ${p.border}`, borderRadius: 10, padding: '8px 10px', margin: '6px 0 10px' }}>
                        <b style={{ color: p.text }}>One key map for the whole call</b><br />
                        <b>1–8</b> cause answers · <b>*</b> back / change last answer · <b>#</b> continue · <b>0 then 1</b> withdraw consent · <b>8</b> why did you call · <b>9</b> talk to a person ·
                        main menu: <b>1</b> report loss, <b>2</b> case status, <b>3</b> PM-KISAN, <b>4</b> nearest CSC. Voice: "dheere boliye" (slower), "bhasha badlo" (switch language), "insaan" (a person).
                    </div>
                <ol style={styles.journeyList}>
                    {JOURNEY_STEPS.map((j) => (
                        <li key={j.label} style={journeyItemStyle(j.key.includes(step), JOURNEY_STEPS.indexOf(j) < JOURNEY_STEPS.findIndex((x) => x.key.includes(step)))}>
                            {j.label} <StatusTag kind={j.tag} />
                        </li>
                    ))}
                </ol>
                    <p style={styles.footerNote}>{strings.builtNote}</p>
                </details>

                {(step === 'event_harvest' || step === 'event_plot' || step === 'coverage_check' || step === 'intimation' || step === 'consent_share' || step === 'consent_saathi' || step === 'dossier' || step === 'officer_approval' || step === 'final_status') && when && (
                    <div>
                        {!['drought', 'pest_disease'].includes(causeToPeril(cause)) && <DeadlineGuardian hoursElapsed={hoursElapsed} precision={whenUncertain ? 'unknown' : 'day'} compact />}
                    </div>
                )}

                {(step === 'intimation' || step === 'consent_share' || step === 'consent_saathi' || step === 'dossier' || step === 'officer_approval' || step === 'final_status') && (
                    <details className="hq-more" style={styles.detailBox}>
                        <summary style={{ fontWeight: 700, marginBottom: '4px' }}>How the real insurance report is made <StatusTag kind="DESIGNED" note="HAQSETU does not file with the insurer in this build" /></summary>
                        <div>HAQSETU opens a case and prepares the dossier. The report to the insurer is lodged by the farmer, Saathi or CSC through one of:</div>
                        <ul style={{ margin: '4px 0 6px', paddingLeft: '18px' }}>
                            <li><strong>14447</strong> — national crop-insurance helpline (you get a docket number)</li>
                            <li><strong>Crop Insurance App</strong> — with geotagged photos</li>
                            <li><strong>CSC / bank branch / agriculture office</strong> — the Saathi helps file</li>
                        </ul>
                        <div>Until a docket number exists, the report is treated as <strong>not filed</strong>, and the case stays red for the officer.</div>
                        <details style={{ marginTop: '8px' }}>
                            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>14447 already exists — why HAQSETU?</summary>
                            <div style={{ marginTop: '4px' }}>
                                14447 is a reporting channel; it waits for the farmer to call, in time, with the right details. HAQSETU does not replace it. It adds what happens around it: it phones the farmer first when a weather alert hits, starts the 72h clock from the farmer-stated event, takes the details in Hindi/Odia on a keypad phone with consent, gets the Saathi/CSC photo and dossier ready, and keeps the case visible to the officer with a deadline ladder until a docket exists. The report itself still goes through 14447 / app / CSC.
                            </div>
                        </details>
                    </details>
                )}

            </div>
            <MiniOfficerQueue />
            {(cause || when || plot) && <div style={styles.detailBox}>
                    <div><span style={styles.detailLabel}>{strings.caseSoFar}</span></div>
                    <div>{strings.language}: {language ?? '—'}</div>
                    <div>{strings.whatHappened}: {cause ?? '—'}</div>
                    <div>{strings.when}: {when ?? '—'}</div>
                    <div>{strings.harvest}: {harvest ? HARVEST_LABELS[harvest] : '—'}</div>
                    <div>
                        {strings.plot}: {plot ?? '—'}
                        {noisyAudio && retries > 0 && <span style={styles.flagChip}>low-confidence flag</span>}
                        {sourceApiDown && step !== 'incoming' && <span style={styles.flagChip}>source api down</span>}
                        {tiersDisagree && (step === 'coverage_check' || step === 'intimation' || step === 'consent_share' || step === 'consent_saathi' || step === 'dossier' || step === 'officer_approval' || step === 'final_status') && <span style={styles.flagChip}>tiers disagree</span>}
                        {wasExistingCase && <span style={styles.flagChip}>duplicate reused (real dedup match)</span>}
                        {hasDropped && <span style={styles.flagChip}>call dropped &amp; resumed</span>}
                    </div>
                </div>}
            <details className="hq-demo-controls" open>
                <summary className="hq-dc-title">{xl('Presenter controls', 'प्रस्तुतकर्ता कंट्रोल')} <span>{xl('· events around the farmer', '· किसान के आसपास की घटनाएँ')}</span></summary>
                <div className="hq-dc-row">
                    <button className="hq-dc-alert" onClick={sendAreaAlertSms}>⚡ {xl('Send area alert SMS', 'इलाके का अलर्ट SMS भेजें')}</button>
                    <button onClick={sendPestAlertSms}>🐛 {xl('Send pest alert SMS', 'कीट अलर्ट SMS भेजें')}</button>
                    <button onClick={() => { setTrigger('alert_call'); placeCall(); }} disabled={step !== 'idle'}>📞 {xl('HAQSETU calls Ramesh', 'HAQSETU रमेश को कॉल करे')}</button>
                    {!coachOn && <button onClick={() => setCoachOn(true)}>🧭 {xl('Guide me', 'गाइड दिखाएँ')}</button>}
                </div>
                <div className="hq-dc-pmk">
                    <span>{xl('PM-KISAN demo source:', 'PM-KISAN डेमो स्रोत:')}</span>
                    <select aria-label="PM-KISAN status the demo source returns" value={pmkStatus} onChange={(e) => setPmkStatus(e.target.value as typeof pmkStatus)}>
                        {(Object.keys(PMK_STATUS).filter((k) => k !== 'source_down') as (typeof pmkStatus)[]).map((k) => <option key={k} value={k}>{PMK_STATUS[k].label}</option>)}
                    </select>
                    <select aria-label="Source tier" value={pmkTier} onChange={(e) => setPmkTier(Number(e.target.value) as 1 | 2 | 3)}>
                        <option value={1}>Tier 1 · API (mock)</option><option value={2}>Tier 2 · list of 28 Nov</option><option value={3}>Tier 3 · officer entry</option>
                    </select>
                </div>
                <div className="hq-dc-pmk">
                    <span>{xl('Registered caller:', 'रजिस्टर्ड कॉलर:')}</span>
                    <select aria-label="Registered caller" value={callerProfileId} disabled={step !== 'idle'} onChange={(e) => setCallerProfileId(e.target.value)}>
                        {FARMER_REGISTRY.map((f) => <option key={f.farmerId} value={f.farmerId}>{f.name} · {f.maskedPhone} · policy {f.policyStatus} (mock)</option>)}
                    </select>
                </div>
                <label className="hq-dc-check"><input type="checkbox" checked={unregistered} onChange={(e) => setUnregistered(e.target.checked)} disabled={step !== 'idle'} /> {xl('Unregistered number', 'अनरजिस्टर्ड नंबर')}</label>
                <p className="hq-dc-hint">{xl('On the phone: Messages → read SMS → ', 'फ़ोन पर: Messages → SMS पढ़ें → ')}<b style={{ color: theme === 'light' ? p.successText : '#c6f6dc' }}>{xl('green', 'हरी')}</b>{xl(' calls HAQSETU. ', ' से HAQSETU को कॉल। ')}<b style={{ color: theme === 'light' ? p.dangerText : '#ffdcd6' }}>{xl('Red', 'लाल')}</b>{xl(' before it connects = missed call; red during a call hangs up.', ' जुड़ने से पहले = मिस्ड कॉल; कॉल के दौरान लाल = कॉल कटे।')}</p>
            </details>
            </div>
            </div>
        </div>
    );
}
