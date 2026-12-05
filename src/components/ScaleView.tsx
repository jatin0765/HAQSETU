// Scale & cost (deck slide 6 pillar 6 + slide 9). Every number is COMPUTED from domain/scale.ts, so changing an input moves the maths.
// These are the deck's own arithmetic and assumptions - labelled as such. No load test was run against this prototype.
import { useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { kit } from './ui';
import StatusTag from './StatusTag';
import { smsMinutes, voiceHours, busyLines, cost, allocateLines, waveSchedule, LOAD_LEVELS, DEFAULT_RATES } from '../domain/scale';

function Num({ label, value, sub, k, p }: { label: string; value: string; sub?: string; k: Record<string, React.CSSProperties>; p: ReturnType<typeof getPalette> }) {
    return (
        <div style={{ ...k.card, padding: '12px 14px' }}>
            <div style={{ fontSize: '12px', color: p.textMuted }}>{label}</div>
            <div style={{ fontSize: '21px', fontWeight: 800, color: p.text }}>{value}</div>
            {sub && <div style={{ fontSize: '12px', color: p.textFaint }}>{sub}</div>}
        </div>
    );
}
const fmtINR = (n: number) => 'Rs ' + n.toLocaleString('en-IN');

export default function ScaleView() {
    const { uiLanguage, theme } = useDemoState();
    const p = getPalette(theme);
    const k = kit(p);
    const [farmers, setFarmers] = useState(50000);
    const [stormCalls, setStormCalls] = useState(20000);
    const [lines, setLines] = useState(30);
    const [minutes, setMinutes] = useState(3);
    const [peakCalls, setPeakCalls] = useState(300);
    const [reserved, setReserved] = useState(6);
    const [deadlineCalls, setDeadlineCalls] = useState(4);
    const [otherOffered, setOtherOffered] = useState(18);
    const [monthCalls, setMonthCalls] = useState(5000);
    const [monthSms, setMonthSms] = useState(50000);

    const normal = cost(monthCalls, monthSms);
    const storm = cost(stormCalls, stormCalls);
    const stormCallOnly = cost(stormCalls, 0);
    const stormSmsOnly = cost(0, stormCalls);
    const wave = waveSchedule(stormCalls, lines, minutes, lines * 2);
    const alloc = allocateLines(lines, reserved, deadlineCalls, otherOffered);
    const field = (label: string, v: number, set: (n: number) => void, step = 1) => (
        <label style={{ fontSize: '12px', color: p.textMuted, display: 'flex', flexDirection: 'column', gap: '3px' }}>{label}
            <input type="number" style={{ ...k.input, width: '120px' }} value={v} step={step} min={0} onChange={(e) => set(Math.max(0, Number(e.target.value) || 0))} />
        </label>
    );

    return (
        <div style={k.wrap}>
            <h2 style={k.h2}>{uiLanguage === 'hi' ? 'स्केल और लागत' : <>Scale &amp; cost</>}</h2>
            <p style={k.intro}>{uiLanguage === 'hi' ? 'एक तटीय ज़िला, लगभग 50,000 बीमित किसान (अनुमान)। कोई लोड टेस्ट नहीं हुआ; दरें डेक के अनुमान हैं।' : <>
                Pillar 6: one coastal district, about 50,000 insured farmers (assumed). The service must not break on a storm day. Change an input and watch the figures move; they come from the same functions the Testing tab asserts on.
                <StatusTag kind="BUILT" note="Arithmetic is real code" /> arithmetic and load-level logic · <StatusTag kind="DESIGNED" note="No load test was executed" /> no load test was run against this prototype. Rates are the deck's assumptions, not measurements.
            </>}</p>

            <div style={k.card}>
                <h3 style={k.h3}>{uiLanguage === 'hi' ? 'तूफ़ान के दिन कॉल क्षमता' : <>Storm-day voice capacity</>}</h3>
                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    {field(uiLanguage === 'hi' ? 'बीमित किसान' : 'Insured farmers', farmers, setFarmers, 1000)}
                    {field(uiLanguage === 'hi' ? 'तूफ़ान के दिन कॉल' : 'Storm-day calls', stormCalls, setStormCalls, 1000)}
                    {field(uiLanguage === 'hi' ? 'फ़ोन लाइनें' : 'Voice lines', lines, setLines)}
                    {field(uiLanguage === 'hi' ? 'प्रति कॉल मिनट' : 'Minutes per call', minutes, setMinutes, 0.5)}
                    {field(uiLanguage === 'hi' ? 'व्यस्त घंटे की कॉल' : 'Peak-hour inbound calls', peakCalls, setPeakCalls, 10)}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
                    <Num k={k} p={p} label={`SMS to ${stormCalls.toLocaleString('en-IN')} farmers at 500/min`} value={`${smsMinutes(stormCalls).toFixed(0)} min`} sub="SMS goes first, to everyone" />
                    <Num k={k} p={p} label={`Calling ${stormCalls.toLocaleString('en-IN')} on ${lines} lines`} value={`${voiceHours(stormCalls, lines, minutes).toFixed(1)} h`} sub={`at ${minutes} min a call (1.5 min: ${voiceHours(stormCalls, lines, 1.5).toFixed(1)} h · 3 min: ${voiceHours(stormCalls, lines, 3).toFixed(1)} h)`} />
                    <Num k={k} p={p} label={uiLanguage === 'hi' ? 'व्यस्त घंटे में औसत व्यस्त लाइनें' : 'Peak-hour busy lines (average)'} value={`${busyLines(peakCalls, minutes).toFixed(1)}`} sub={`${peakCalls} calls × ${minutes} min ÷ 60 · we plan ${lines} for bursts`} />
                    <Num k={k} p={p} label={uiLanguage === 'hi' ? 'जोखिम क्रम वाली कॉल लहरें' : 'Risk-ordered voice waves'} value={`${wave.waves}`} sub={`${(farmers ? Math.round((stormCalls / farmers) * 100) : 0)}% of farmers · ~${wave.hoursPerWave.toFixed(1)} h per wave of ${lines * 2}`} />
                </div>
                <p style={{ ...k.note, marginTop: '8px' }}>{uiLanguage === 'hi' ? 'इसलिए कॉल केवल जोखिम के क्रम में लहरों में जाती हैं।' : <>So voice goes only in risk-ordered waves (see Alerts &amp; outreach), never to everyone at once.</>}</p>
            </div>

            <div style={k.card}>
                <h3 style={k.h3}>{uiLanguage === 'hi' ? 'ओवरलोड: चार स्तर - समय-सीमा वाली कॉल कभी नहीं रुकती' : <>Overload: four load levels - and deadline calls never pause</>}</h3>
                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    {field(uiLanguage === 'hi' ? 'समय-सीमा कॉल के लिए आरक्षित लाइनें' : 'Lines reserved for deadline calls', reserved, setReserved)}
                    {field(uiLanguage === 'hi' ? 'प्रतीक्षा में 48 घंटे वाली कॉल' : '48 h deadline calls waiting', deadlineCalls, setDeadlineCalls)}
                    {field(uiLanguage === 'hi' ? 'इस मिनट की अन्य कॉल' : 'Other calls offered this minute', otherOffered, setOtherOffered)}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px', marginBottom: '10px' }}>
                    {LOAD_LEVELS.map((l) => (
                        <div key={l.level} style={{ ...k.card, padding: '10px 12px', borderColor: alloc.level === l.level ? p.danger : p.border, backgroundColor: alloc.level === l.level ? p.dangerBg : p.cardBg }}>
                            <div style={{ fontSize: '12.5px', fontWeight: 700, color: alloc.level === l.level ? p.dangerText : p.text }}>Level {l.level} · {l.name}{alloc.level === l.level ? '  ← now' : ''}</div>
                            <div style={{ fontSize: '12px', color: p.textMuted }}>{l.behaviour}</div>
                        </div>
                    ))}
                </div>
                <div style={k.info}>
                    Occupancy {(alloc.occupancy * 100).toFixed(0)}% of {lines} lines → <strong>Level {alloc.level} ({LOAD_LEVELS[alloc.level].name})</strong>. Deadline calls served: <strong>{alloc.deadlineCallsServed} of {alloc.deadlineCallsWaiting}</strong> (never paused, at any level). Other calls served: {alloc.otherCallsServed} · deferred to SMS + callback booking: {alloc.otherCallsDeferred}.
                </div>
                <p style={{ ...k.note, marginTop: '8px' }}>{uiLanguage === 'hi' ? 'स्तर की सीमाएँ (60 / 80 / 100%) डिज़ाइन का चुनाव हैं, माप नहीं।' : <>Level thresholds (60 / 80 / 100% occupancy) are a design choice, not a measurement.</>}</p>
            </div>

            <div style={k.card}>
                <h3 style={k.h3}>{uiLanguage === 'hi' ? 'लागत (डेक का अनुमान)' : <>Cost (deck estimate)</>} <StatusTag kind="DESIGNED" note="Assumed rates" /></h3>
                <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    {field(uiLanguage === 'hi' ? 'पायलट महीने की कॉल' : 'Pilot-month calls', monthCalls, setMonthCalls, 500)}
                    {field(uiLanguage === 'hi' ? 'पायलट महीने के SMS' : 'Pilot-month SMS', monthSms, setMonthSms, 5000)}
                </div>
                <div style={k.scroll}>
                    <table style={k.table}>
                        <thead><tr><th style={k.th}>{uiLanguage === 'hi' ? 'मद' : <>Item</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'मानी गई दर' : <>Assumed rate</>}</th><th style={k.th}>{uiLanguage === 'hi' ? 'लागत' : <>Cost</>}</th></tr></thead>
                        <tbody>
                            <tr><td style={k.td}>Voice call, 3 min</td><td style={k.td}>Rs {DEFAULT_RATES.callLow}–{DEFAULT_RATES.callHigh} (telephony Rs 1.5–3 + speech Rs 1–2); no live LLM in the call</td><td style={k.td}>-</td></tr>
                            <tr><td style={k.td}>SMS</td><td style={k.td}>Rs {DEFAULT_RATES.smsLow}–{DEFAULT_RATES.smsHigh} each</td><td style={k.td}>-</td></tr>
                            <tr><td style={k.td}><strong>Normal pilot month</strong> ({monthCalls.toLocaleString('en-IN')} calls + {monthSms.toLocaleString('en-IN')} SMS)</td><td style={k.td}>calls and SMS only</td><td style={k.td}><strong>{fmtINR(normal.low)} – {fmtINR(normal.high)}</strong></td></tr>
                            <tr><td style={k.td}><strong>Storm-day wave: {stormCalls.toLocaleString('en-IN')} three-minute calls</strong></td><td style={k.td}>extra</td><td style={k.td}><strong>{fmtINR(stormCallOnly.low)} – {fmtINR(stormCallOnly.high)}</strong></td></tr>
                            <tr><td style={k.td}><strong>Storm-day wave: {stormCalls.toLocaleString('en-IN')} SMS</strong></td><td style={k.td}>extra</td><td style={k.td}><strong>{fmtINR(stormSmsOnly.low)} – {fmtINR(stormSmsOnly.high)}</strong></td></tr>
                            <tr><td style={k.td}>Storm day, both</td><td style={k.td}>extra</td><td style={k.td}>{fmtINR(storm.low)} – {fmtINR(storm.high)}</td></tr>
                        </tbody>
                    </table>
                </div>
                <p style={{ ...k.note, marginTop: '8px' }}>{uiLanguage === 'hi' ? 'किसान कुछ नहीं देता। ये अनुमान हैं, मापी गई लागत नहीं।' : <>The farmer pays nothing. These are assumptions, not measured costs.</>}</p>
            </div>
        </div>
    );
}
