// Alerts & outreach (deck: step 1 TRIGGER, slide 8 "Rainfall and alerts", slide 6 pillar 6 "risk-ordered waves").
// An official alert reaches opted-in farmers FIRST, by outbound call. It never opens a case and never starts the 72-hour clock.
import { RAMESH } from '../domain/helpdesk';
import { useEffect, useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { kit } from './ui';
import StatusTag from './StatusTag';
import { BLOCKS, fetchRainfall, sampleAlertFeed, planOutboundCalls, ensureRegistrySeeded, REGISTRY, HEAVY_RAIN_MM, RainfallData, OfficialAlert, OutboundCallPlan } from '../domain/alerts';
import { getConsents, hasActiveConsent } from '../domain/consentLedger';
import { listAllCases } from '../domain/caseStore';
import { recordContact } from '../domain/outreach';
import { syntheticPopulation, simulateQueue, WEIGHTS, type SimResult } from '../domain/priority';

export default function OutreachView({ onPlaceDemoCall }: { onPlaceDemoCall: () => void }) {
    const { uiLanguage, theme, farmerUnreachable, logAudit, bumpCases } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);
    const [alerts] = useState<OfficialAlert[]>(() => sampleAlertFeed());
    const [sel, setSel] = useState<OfficialAlert>(alerts[0]);
    const [rain, setRain] = useState<Record<string, RainfallData>>({});
    const [plan, setPlan] = useState<OutboundCallPlan[] | null>(null);
    const [skipped, setSkipped] = useState<string[]>([]);
    const [proof, setProof] = useState<{ before: number; after: number } | null>(null);
    const [consentState, setConsentState] = useState<Record<string, boolean>>({});
    const [waveResult, setWaveResult] = useState<string | null>(null);
    const [simLines, setSimLines] = useState(30);
    const [simMin, setSimMin] = useState(1.5);
    const [sim, setSim] = useState<{ risk: SimResult; random: SimResult } | null>(null);
    function runSim() {
        const pop = syntheticPopulation(20000);
        const risk = simulateQueue(pop, 'risk', simLines, simMin, sel.severity);
        const random = simulateQueue(pop, 'random', simLines, simMin, sel.severity);
        setSim({ risk, random });
        void logAudit('system', 'STORM_DAY_SIMULATION', 'PRIORITY_SIM', `Synthetic storm day: 20,000 farmers, ${simLines} lines, ${simMin} min/call. Cut-crop farmers reached within 6 h: risk order ${Math.round(risk.reachedHighWithin6h * 100)}% vs random ${Math.round(random.reachedHighWithin6h * 100)}%. Order only; SMS to all; deadline calls never paused.`);
    }

    async function loadConsents() {
        await ensureRegistrySeeded();
        const m: Record<string, boolean> = {};
        for (const f of REGISTRY) m[f.farmerId] = hasActiveConsent(await getConsents(f.farmerId), 'A');
        setConsentState(m);
    }
    useEffect(() => {
        loadConsents();
        BLOCKS.forEach((b) => fetchRainfall(b.name).then((r) => setRain((cur) => ({ ...cur, [b.name]: r }))));
    }, []);

    async function runPlan() {
        const before = (await listAllCases()).items.length;
        await loadConsents();
        const lastDay = rain[sel.block]?.days.slice(-1)[0]?.mm ?? 0;
        const res = await planOutboundCalls(sel, 30, 60, lastDay);
        const after = (await listAllCases()).items.length;
        setPlan(res.plan);
        setSkipped(res.skippedNoConsent.map((f) => f.maskedPhone));
        setProof({ before, after });
        await logAudit('system', 'ALERT_OUTBOUND_PLAN', 'ALERT_STARTS_CALL_NOT_CLOCK', `Alert ${sel.id} (${sel.block}, ${sel.severity}): ${res.plan.length} opted-in farmer(s) queued for outbound calls in risk order; ${res.skippedNoConsent.length} skipped (no consent A in the ledger); cases opened: 0; 72 h clock started: no`);
    }
    async function runWave1() {
        if (!plan) return;
        const wave1 = plan.filter((x) => x.wave === 1);
        let reached = 0, missed = 0;
        for (const w of wave1) {
            const isDemo = w.farmer.farmerId === RAMESH.farmerId;
            const answered = !farmerUnreachable || isDemo;
            await recordContact({ maskedPhone: w.farmer.maskedPhone, kind: 'CALL', outcome: answered ? 'REACHED' : 'NO_ANSWER', reason: `alert ${sel.id} outbound call (wave 1)` });
            answered ? reached++ : missed++;
        }
        setWaveResult(`Wave 1 (SIMULATED telephony): ${wave1.length} call(s) placed in risk order - ${reached} reached, ${missed} not answered${missed ? ' (they now show as "not reached" on the officer dashboard)' : ''}. No case was opened and no clock started: a case exists only once a farmer states a loss.`);
        await logAudit('system', 'ALERT_WAVE_1_PLACED', 'OUTBOUND_WAVE', `Alert ${sel.id}: wave 1 placed (${reached} reached, ${missed} not answered) — simulated telephony`);
        bumpCases();
    }

    return (
        <div style={k.wrap}>
            <h2 style={k.h2}>{uiLanguage === 'hi' ? 'अलर्ट और आउटरीच' : <>Alerts &amp; outreach</>}</h2>
            <p style={k.intro}>{uiLanguage === 'hi' ? 'बारिश या चक्रवात का अलर्ट आने पर HAQSETU पहले सहमति देने वाले किसानों को कॉल करता है। अलर्ट से न केस खुलता है, न 72 घंटे की घड़ी शुरू होती है। कॉल जोखिम के क्रम में लहरों में जाती हैं।' : <>
                A rain or cyclone alert hits a block and HAQSETU <strong>calls opted-in farmers first</strong>. The alert only starts calls: it never opens a case and never starts the 72-hour clock - that starts at the event the farmer states.
                Voice goes out in <strong>risk-ordered waves</strong> because 30 lines cannot call everyone at once (see Scale &amp; cost). Consent is read from the real ledger; a farmer who withdrew is skipped.
            </>}</p>

            <div style={k.grid2}>
                <div style={k.card}>
                    <h3 style={k.h3}>{uiLanguage === 'hi' ? 'सरकारी अलर्ट फ़ीड' : <>Official alert feed</>} <StatusTag kind="SIMULATED" note="Sample feed, not live SACHET/IMD" /></h3>
                    <p style={k.note}>{uiLanguage === 'hi' ? 'नमूना सरकारी अलर्ट (डेमो डेटा, लाइव SACHET/IMD नहीं)। एक चुनें।' : <>Sample official alerts (demo data, not a live SACHET/IMD feed). Pick one.</>}</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                        {alerts.map((a) => (
                            <button key={a.id} onClick={() => { setSel(a); setPlan(null); setProof(null); setWaveResult(null); }} style={{ textAlign: 'left', padding: '10px 12px', borderRadius: '8px', cursor: 'pointer', border: `1px solid ${sel.id === a.id ? p.accent : p.border}`, backgroundColor: sel.id === a.id ? p.accent + '1f' : 'transparent', color: p.text }}>
                                <strong>{a.block}</strong> · {a.hazard}<br />
                                <span style={{ fontSize: '12px', color: p.textMuted }}>{a.severity} · issued {new Date(a.issuedIso).toLocaleTimeString()} · valid {a.validHours} h · {a.id}</span>
                            </button>
                        ))}
                    </div>
                    <div style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button style={k.btnPrimary} onClick={runPlan}>{uiLanguage === 'hi' ? 'इस अलर्ट के लिए कॉल शुरू करें' : <>Start outbound calls for this alert</>}</button>
                        <button style={k.btn} onClick={onPlaceDemoCall}>{uiLanguage === 'hi' ? '▸ डेमो किसान के फ़ोन पर कॉल करें' : <>📞 Ring the demo farmer's phone now</>}</button>
                    </div>
                </div>

                <div style={k.card}>
                    <h3 style={k.h3}>{uiLanguage === 'hi' ? 'बारिश' : <>Rainfall</>} <StatusTag kind={(Object.values(rain) as RainfallData[]).some((r) => r.source === 'open-meteo-live') ? 'BUILT' : 'SIMULATED'} note="Live Open-Meteo through the bundled backend, else sample data" /></h3>
                    {BLOCKS.map((b) => {
                        const r = rain[b.name];
                        if (!r) return <p key={b.name} style={k.note}>Loading {b.name}…</p>;
                        const max = Math.max(HEAVY_RAIN_MM * 1.5, ...r.days.map((d) => d.mm));
                        return (
                            <div key={b.name} style={{ marginBottom: '10px' }}>
                                <div style={{ fontSize: '12.5px', fontWeight: 700, color: p.text }}>{b.name} <span style={{ fontWeight: 400, color: r.source === 'open-meteo-live' ? p.successText : p.textFaint }}>· {r.source === 'open-meteo-live' ? 'LIVE Open-Meteo' : 'SAMPLE demo data'}</span></div>
                                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '5px', height: '70px', position: 'relative', borderBottom: `1px solid ${p.border}`, marginTop: '4px' }}>
                                    <div style={{ position: 'absolute', left: 0, right: 0, bottom: `${(HEAVY_RAIN_MM / max) * 100}%`, borderTop: `1px dashed ${p.danger}` }} title={`${HEAVY_RAIN_MM} mm`} />
                                    {r.days.map((d) => (
                                        <div key={d.dateIso} title={`${d.dateIso}: ${d.mm} mm`} style={{ flex: 1, height: `${Math.max(2, (d.mm / max) * 100)}%`, backgroundColor: d.mm >= HEAVY_RAIN_MM ? p.danger : p.info, borderRadius: '3px 3px 0 0' }} />
                                    ))}
                                </div>
                                <div style={{ display: 'flex', gap: '5px', fontSize: '12px', color: p.textFaint }}>{r.days.map((d) => <span key={d.dateIso} style={{ flex: 1, textAlign: 'center' }}>{d.dateIso.slice(5)}<br />{d.mm}</span>)}</div>
                                {r.note && <p style={{ ...k.note, marginTop: '4px' }}>{r.note}</p>}
                            </div>
                        );
                    })}
                    <p style={k.note}>{uiLanguage === 'hi' ? 'टूटी रेखा भारी बारिश की सीमा है। यह केवल संकेत है, कवरेज तय नहीं करती।' : <>Dashed line = {HEAVY_RAIN_MM} mm/day. Used only as a "supports / not shown" hint on the officer queue. It never decides coverage.</>}</p>
                </div>
            </div>

            {proof && (
                <div style={k.ok}>
                    ✓ Alert {sel.id} queued {plan?.length ?? 0} call(s). Case store before: {proof.before} · after: {proof.after} → <strong>{proof.before === proof.after ? 'no case was opened' : 'UNEXPECTED: case count changed'}</strong>. 72 h clock started: <strong>no</strong>.
                </div>
            )}

            {plan && (
                <div style={k.card}>
                    <h3 style={k.h3}>{uiLanguage === 'hi' ? 'कॉल कतार - जोखिम के क्रम में, लहरों में' : <>Outbound call queue - risk order, in waves</>}</h3>
                    <div style={k.scroll}>
                        <table style={k.table}>
                            <thead><tr><th style={k.th}>{uiLanguage === 'hi' ? 'लहर' : <>Wave</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'किसान' : <>Farmer</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'जोखिम स्कोर' : <>Risk score</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'कारण' : <>Why</>}</th></tr></thead>
                            <tbody>{plan.map((x) => <tr key={x.farmer.farmerId}><td style={k.td}>{x.wave}</td><td style={k.td}>{x.farmer.maskedPhone}</td><td style={k.td}>{x.risk}</td><td style={k.td}>{x.reason}</td></tr>)}</tbody>
                        </table>
                    </div>
                    {skipped.length > 0 && <p style={{ ...k.note, marginTop: '8px' }}>Skipped, no consent (A) in the ledger: {skipped.join(', ')}</p>}
                    <div style={{ marginTop: '10px' }}><button style={k.btn} onClick={runWave1}>{uiLanguage === 'hi' ? 'पहली लहर की कॉल करें (सिम्युलेटेड)' : <>Place wave 1 (simulated telephony)</>}</button></div>
                    {waveResult && <p style={{ ...k.small, marginTop: '8px' }}>{waveResult}</p>}
                </div>
            )}

            <div style={k.card}>
                <h3 style={k.h3}>Storm-day prioritisation <span style={{ fontWeight: 500, color: p.textMuted }}>· explainable score, who to call first</span> <StatusTag kind="BUILT" note="Score + simulation; synthetic population" /></h3>
                <p style={k.note}>
                    30 lines cannot call 20,000 farmers at once. HAQSETU orders voice calls by a score whose every point is shown
                    (alert {WEIGHTS.severity.YELLOW}/{WEIGHTS.severity.ORANGE}/{WEIGHTS.severity.RED} · cut crop in field +{WEIGHTS.cropStage.cut_drying} · standing +{WEIGHTS.cropStage.standing} · keypad phone +{WEIGHTS.keypadOnly} ·
                    each earlier unanswered call +{WEIGHTS.perEarlierUnanswered} · heavy rain in 24 h +{WEIGHTS.heavyRain24h} · acres up to +{WEIGHTS.acresCap}).
                    The score changes only the <b>order</b>: everyone still gets the SMS (about 40 min), deadline calls for open cases never pause, no one is dropped, and it never touches coverage or the 72 h clock.
                    Weights are a design choice to be calibrated on pilot data.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', margin: '8px 0' }}>
                    <label style={{ fontSize: '12.5px', color: p.textMuted }}>Voice lines<input type="number" min={5} max={200} value={simLines} onChange={(e) => setSimLines(Math.max(5, Math.min(200, Number(e.target.value) || 30)))} style={{ display: 'block', width: 90, marginTop: 3, padding: '6px 8px', borderRadius: 8, border: `1px solid ${p.border}`, backgroundColor: p.cardBg, color: p.text }} /></label>
                    <label style={{ fontSize: '12.5px', color: p.textMuted }}>Minutes per call
                        <select value={simMin} onChange={(e) => setSimMin(Number(e.target.value))} style={{ display: 'block', marginTop: 3, padding: '6px 8px', borderRadius: 8, border: `1px solid ${p.border}`, backgroundColor: p.cardBg, color: p.text }}>
                            <option value={1.5}>1.5</option><option value={3}>3</option>
                        </select>
                    </label>
                    <button style={k.btnPrimary} onClick={runSim}>Run storm-day simulation (20,000 synthetic farmers)</button>
                </div>
                {sim && (
                    <div>
                        {(['risk', 'random'] as const).map((o) => {
                            const r = sim[o];
                            return (
                                <div key={o} style={{ margin: '8px 0' }}>
                                    <div style={{ fontSize: '13px', color: p.text, fontWeight: 700 }}>{o === 'risk' ? 'Risk order (HAQSETU)' : 'Random / enrolment order'}: {Math.round(r.reachedHighWithin6h * 100)}% of cut-crop farmers reached within 6 h · median {r.medianHoursHigh?.toFixed(1) ?? '—'} h</div>
                                    <div style={{ height: 14, borderRadius: 7, backgroundColor: p.bgSunken, overflow: 'hidden', marginTop: 4 }} aria-hidden>
                                        <div style={{ width: `${Math.round(r.reachedHighWithin6h * 100)}%`, height: '100%', backgroundColor: o === 'risk' ? p.success : p.borderStrong }} />
                                    </div>
                                </div>
                            );
                        })}
                        <p style={{ ...k.note, marginTop: 6 }}>
                            {sim.risk.highExposure.toLocaleString('en-IN')} of 20,000 synthetic farmers have a cut crop in the field. Calling everyone once, plus one retry for unanswered calls, takes about {sim.risk.hoursToCallEveryone.toFixed(0)} h either way; the order decides who hears first.
                            Honest limit: risk order reaches the farmers the score ranks high first <i>by design</i>; the simulation shows how much sooner. Whether these factors really predict missed reports is what the pilot must measure.
                        </p>
                    </div>
                )}
            </div>

            <div style={k.card}>
                <h3 style={k.h3}>{uiLanguage === 'hi' ? 'सहमति रजिस्टर' : <>Opt-in registry</>} <StatusTag kind="SIMULATED" note="Synthetic farmers - no real personal data" /></h3>
                <div style={k.scroll}>
                    <table style={k.table}>
                        <thead><tr><th style={k.th}>{uiLanguage === 'hi' ? 'किसान' : <>Farmer</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'ब्लॉक' : <>Block</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'फसल की अवस्था' : <>Crop stage</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'फ़ोन' : <>Phone</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'सहमति A (लेजर)' : <>Consent A (ledger)</>}</th></tr></thead>
                        <tbody>{REGISTRY.map((f) => (
                            <tr key={f.farmerId}><td style={k.td}>{f.maskedPhone}{f.farmerId === RAMESH.farmerId ? ' (demo farmer)' : ''}</td><td style={k.td}>{f.block}</td><td style={k.td}>{f.cropStage.replace('_', ' ')}</td><td style={k.td}>{f.smartphone ? 'smartphone' : 'keypad'}</td>
                                <td style={k.td}>{consentState[f.farmerId] === undefined ? '…' : consentState[f.farmerId] ? <span style={{ color: p.successText, fontWeight: 700 }}>granted</span> : <span style={{ color: p.dangerText, fontWeight: 700 }}>not granted / withdrawn</span>}</td></tr>
                        ))}</tbody>
                    </table>
                </div>
                <p style={{ ...k.note, marginTop: '8px' }}>{uiLanguage === 'hi' ? 'डेमो किसान की सहमति कॉल पर तय होती है। 0 फिर 1 दबाने (या STOP भेजने) पर वह अगली योजना से हट जाता है।' : <>The demo farmer's consent is decided live on the call. Press 0 then 1 (or text STOP) and he drops out of the next outbound plan.</>}</p>
            </div>
        </div>
    );
}
