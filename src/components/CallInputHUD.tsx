import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDemoState } from './DemoState';
import { listVoiceChoices, getPreferredVoiceName, setPreferredVoiceName, currentVoiceLabel, warmUpSpeech, type VoiceChoice } from '../input/tts';
import { getPalette } from './theme';
import { useCallInput, type InputSource } from '../input/useCallInput';

const PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const SUB: Record<string, string> = { '2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL', '6': 'MNO', '7': 'PQRS', '8': 'TUV', '9': 'WXYZ' };
const SRC_LABEL: Record<InputSource, string> = { click: 'Mouse / touch', keyboard: 'Keyboard', voice: 'Voice' };
const SRC_ICON: Record<InputSource, string> = { click: '👆', keyboard: '⌨', voice: '🎙' };
const STATUS_TXT = { idle: 'Ready', speaking: 'Speaking…', listening: 'Listening…', thinking: 'Matching…' } as const;

const CSS = `
@keyframes hqPulse { 0% { box-shadow: 0 0 0 0 rgba(217,131,36,.55);} 70% { box-shadow: 0 0 0 12px rgba(217,131,36,0);} 100% { box-shadow: 0 0 0 0 rgba(217,131,36,0);} }
@keyframes hqGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(217,131,36,.0);} 50% { box-shadow: 0 0 0 3px rgba(217,131,36,.35);} }
.hq-hud { display: grid; grid-template-columns: minmax(220px, 1fr) minmax(200px, 270px); gap: 18px; align-items: start; }
@media (max-width: 860px) { .hq-hud { grid-template-columns: 1fr; } }
.hq-pad button:focus-visible, .hq-hud button:focus-visible { outline: 2px solid #d98324; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .hq-hud *, .hq-rail * { animation: none !important; } }
.hq-rail { position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 10px 6px; border-radius: 18px; width: 64px; flex: 0 0 64px; }
.hq-rbtn { position: relative; width: 50px; height: 50px; border-radius: 15px; display: grid; place-items: center; cursor: pointer; font-size: 19px; line-height: 1;
  transition: transform .3s cubic-bezier(.2,1.7,.4,1), background-color .2s, border-color .2s, box-shadow .2s; }
.hq-rbtn:active { transform: scale(.9); }
.hq-rbtn small { position: absolute; bottom: -15px; left: 50%; transform: translateX(-50%); font-size: 12px; font-weight: 700; white-space: nowrap; letter-spacing: .2px; }
.hq-rbtn.live::after { content: ''; position: absolute; inset: -3px; border-radius: 17px; border: 2px solid rgba(217,58,58,.6); animation: hqRing 1.3s ease-out infinite; }
@keyframes hqRing { from { opacity: 1; transform: scale(.94); } to { opacity: 0; transform: scale(1.18); } }
.hq-rgap { height: 10px; }
.hq-pop { position: absolute; left: calc(100% + 10px); top: 0; width: 300px; z-index: 30; border-radius: 14px; padding: 12px; box-shadow: 0 16px 40px rgba(10,14,30,.25); animation: hqPopIn .3s cubic-bezier(.2,1.6,.4,1) both; }
@keyframes hqPopIn { from { opacity: 0; transform: translateX(-6px) scale(.97); } to { opacity: 1; transform: none; } }
@media (max-width: 760px) { .hq-rail { flex-direction: row; width: auto; flex: 0 0 auto; justify-content: center; padding: 8px 6px 18px; } .hq-pop { left: 0; top: calc(100% + 6px); width: min(300px, 90vw); } }
`;

export default function CallInputHUD() {
    const { theme, uiLanguage } = useDemoState();
    const x = (en: string, hi: string) => (uiLanguage === 'hi' ? hi : en);
    const p = getPalette(theme);
    const c = useCallInput();
    const live = c.status === 'listening';
    const [voices, setVoices] = useState<VoiceChoice[]>([]);
    const [voicePref, setVoicePref] = useState(getPreferredVoiceName());
    useEffect(() => { void listVoiceChoices().then(setVoices); }, []);
    const lastVoice = c.history.find((h) => h.source === 'voice' && h.actMs != null);
    const toggle = (on: boolean): React.CSSProperties => ({
        padding: '6px 10px', borderRadius: '8px', fontSize: '12px', fontWeight: 700, cursor: 'pointer',
        border: `1px solid ${on ? p.success : p.border}`, backgroundColor: on ? p.successBg : 'transparent', color: on ? p.successText : p.textMuted,
    });
    const statusColor = c.status === 'idle' ? p.textFaint : c.status === 'listening' ? p.danger : p.accent;
    // Mic is ON by default: when a call connects the farmer just talks (or presses keys). The rail button mutes it.
    const [micPref, setMicPref] = useState<boolean>(() => { try { return window.localStorage.getItem('hq-pref-mic') !== '0'; } catch { return true; } });
    const [callLive, setCallLive] = useState(false);
    const [open, setOpen] = useState(false);
    const railRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        const on = (e: Event) => setCallLive(!!(e as CustomEvent<boolean>).detail);
        window.addEventListener('haqsetu:call-live', on);
        return () => window.removeEventListener('haqsetu:call-live', on);
    }, []);
    useEffect(() => {
        const want = callLive && micPref && c.asrOk;
        if (want !== c.voiceMode) c.setVoiceMode(want);
        if (callLive && !c.readAloud && c.ttsOk) c.setReadAloud(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [callLive, micPref, c.asrOk]);
    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => { if (railRef.current && !railRef.current.contains(e.target as Node)) setOpen(false); };
        const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
    }, [open]);
    const toggleMic = () => {
        const next = !micPref; setMicPref(next);
        try { window.localStorage.setItem('hq-pref-mic', next ? '1' : '0'); } catch { /* preference only */ }
        void warmUpSpeech();
    };
    const rb = (on: boolean, danger = false): React.CSSProperties => ({
        border: `1px solid ${on ? (danger ? p.danger : p.success) : p.border}`,
        backgroundColor: on ? (danger ? p.dangerBg : p.successBg) : p.cardBg,
        color: on ? (danger ? p.dangerText : p.successText) : p.textMuted,
        boxShadow: on ? '0 4px 12px rgba(0,0,0,.08)' : 'none',
    });
    const micOn = micPref && c.asrOk;
    const showLive = callLive && (c.voiceMode || !!c.heard || !!c.readBack || !!c.notice || !!lastVoice);
    const liveHost = typeof document !== 'undefined' ? document.getElementById('hq-voice-live') : null;
    const liveStrip = showLive ? (
        <section aria-label="Voice and input" style={{ background: p.cardBg, border: `1px solid ${p.border}`, borderRadius: 14, padding: '9px 12px', display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div aria-hidden style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 18 }}>
                    {[0.35, 0.6, 1, 0.6, 0.35].map((m, i) => (
                        <span key={i} style={{ width: 3, borderRadius: 2, backgroundColor: live ? p.danger : p.border, height: `${live ? 3 + Math.round(c.level * 15 * m) : 3}px`, transition: 'height .08s' }} />
                    ))}
                </div>
                <span style={{ flex: 1, fontSize: '13px', color: c.heard ? p.text : p.textFaint, fontStyle: c.heard ? 'normal' : 'italic' }}>{c.heard || (c.voiceMode ? x('Listening — say a number, "haan" or "nahi"…', 'सुन रहा है — नंबर, "हाँ" या "नहीं" बोलें…') : x('Mic muted — use the phone keys', 'माइक बंद — फ़ोन की कुंजियाँ दबाएँ'))}</span>
                <span aria-live="polite" style={{ fontSize: '12px', fontWeight: 700, color: statusColor }}>{uiLanguage === 'hi' ? ({ idle: 'तैयार', speaking: 'बोल रहा है…', listening: 'सुन रहा है…', thinking: 'मिला रहा है…' } as const)[c.status] : STATUS_TXT[c.status]}</span>
            </div>
            {c.readBack && <div role="status" style={{ fontSize: '12.5px', color: p.infoText, backgroundColor: p.infoBg, padding: '5px 9px', borderRadius: 8 }}>{x('Heard', 'सुना')}: <b>{c.readBack}</b> · {x('wrong? say "galat" or press', 'गलत? "गलत" बोलें या दबाएँ')} <b>*</b></div>}
            {lastVoice && <div style={{ fontSize: '12.5px', color: p.successText, backgroundColor: p.successBg, padding: '5px 9px', borderRadius: 8 }}>⚡ Key <b>{lastVoice.key}</b> in <b>{lastVoice.actMs} ms</b></div>}
            {c.notice && <div role="status" style={{ fontSize: '12.5px', color: p.dangerText, backgroundColor: p.dangerBg, padding: '5px 9px', borderRadius: 8 }}>{c.notice}</div>}
        </section>
    ) : null;

    return (
        <div ref={railRef} className="hq-rail" style={{ background: p.cardBg, border: `1px solid ${p.border}` }} aria-label="Call voice controls">
            <style>{CSS}</style>
            <button className={`hq-rbtn${live ? ' live' : ''}`} style={rb(micOn, live)} aria-pressed={micOn} disabled={!c.asrOk} onClick={toggleMic}
                title={!c.asrOk ? x('This browser has no speech recognition (use Chrome or Edge); the phone keys always work.', 'इस ब्राउज़र में आवाज़ पहचान नहीं है; फ़ोन की कुंजियाँ हमेशा काम करती हैं।') : micOn ? x('Microphone on during calls — click to mute', 'कॉल में माइक चालू — बंद करने के लिए दबाएँ') : x('Microphone muted — click to turn on', 'माइक बंद — चालू करने के लिए दबाएँ')}>
                {micOn ? '🎙' : '🔇'}<small>{micOn ? x('Mic on', 'माइक') : x('Muted', 'बंद')}</small>
            </button>
            <div className="hq-rgap" />
            <button className="hq-rbtn" style={rb(c.readAloud)} aria-pressed={c.readAloud} disabled={!c.ttsOk} onClick={() => c.setReadAloud(!c.readAloud)} title={x('IVR voice (prompts read aloud)', 'IVR की आवाज़')}>
                {c.readAloud ? '🔊' : '🔈'}<small>{x('Sound', 'आवाज़')}</small>
            </button>
            <div className="hq-rgap" />
            <button className="hq-rbtn" style={rb(c.slow)} aria-pressed={c.slow} onClick={c.toggleSlow} title={x('Slower voice', 'धीमी आवाज़')}>
                🐢<small>{x('Slower', 'धीरे')}</small>
            </button>
            <div className="hq-rgap" />
            <button className="hq-rbtn" style={rb(open)} aria-expanded={open} onClick={() => setOpen(!open)} title={x('Voice settings & input log', 'आवाज़ सेटिंग और इनपुट लॉग')}>
                ⚙<small>{x('Settings', 'सेटिंग')}</small>
            </button>
            <div className="hq-rgap" />
            <span title={STATUS_TXT[c.status]} style={{ width: 9, height: 9, borderRadius: '50%', backgroundColor: statusColor, animation: c.status !== 'idle' ? 'hqPulse 1.4s infinite' : 'none' }} />
            {open && (
                <div className="hq-pop" role="dialog" aria-label="Voice settings and input log" style={{ background: p.cardBg, border: `1px solid ${p.border}`, color: p.text }}>
                    <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
                        <b style={{ fontSize: 13 }}>{x('Voice settings & input log', 'आवाज़ सेटिंग और इनपुट लॉग')}</b>
                        <button onClick={() => setOpen(false)} aria-label="Close" style={{ marginLeft: 'auto', border: 'none', background: 'transparent', color: p.textMuted, cursor: 'pointer', fontSize: 16 }}>×</button>
                    </div>
                    <div style={{ display: 'grid', gap: 8 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            <button style={toggle(c.tones)} onClick={() => c.setTones(!c.tones)}>♪ {x('Key tones', 'कुंजी ध्वनि')}</button>
                            <button style={toggle(false)} onClick={c.repeat}>↻ {x('Repeat prompt', 'दोबारा सुनाएँ')}</button>
                        </div>
                        <label style={{ display: 'block', fontSize: '12px', color: p.textMuted }}>
                            {x('Voice', 'आवाज़')}
                            <select value={voicePref} onChange={(e) => { setVoicePref(e.target.value); setPreferredVoiceName(e.target.value); void warmUpSpeech(); }}
                                style={{ display: 'block', width: '100%', marginTop: 3, padding: '6px 8px', borderRadius: 8, border: `1px solid ${p.border}`, backgroundColor: p.cardBg, color: p.text, fontSize: '12.5px' }}>
                                <option value="">Best available (auto){voices.length ? ` · ${currentVoiceLabel('hi')}` : ''}</option>
                                {voices.map((v) => <option key={v.name} value={v.name}>{v.name} · {v.lang}{v.local ? ' · on-device' : ''}</option>)}
                            </select>
                        </label>
                        {c.voiceSource && <div style={{ fontSize: '12px', color: p.textMuted }}>Last prompt: {c.voiceSource === 'clip' ? '🎙 recorded human voice' : c.voiceSource === 'mixed' ? '🎙 recorded voice + speech engine' : '🤖 speech engine'}{c.ttsStartMs != null && c.voiceSource !== 'clip' ? ` · started in ${c.ttsStartMs} ms` : ''}</div>}
                        {(c.odiaVoiceApprox || c.odiaFallback) && <div style={{ fontSize: '12px', color: p.textMuted }}>Odia DRAFT: {c.odiaVoiceApprox && 'no Odia voice here, the Hindi voice reads an approximate rendering. '}{c.odiaFallback && 'Odia recognition unavailable, Hindi recogniser in use. '}</div>}
                        <ol aria-label="Recent inputs" style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: '12px', color: p.textMuted, display: 'grid', gap: 3 }}>
                            {c.history.length === 0 && <li>{x('No input yet.', 'अभी कोई इनपुट नहीं।')}</li>}
                            {c.history.slice(0, 6).map((h) => (
                                <li key={h.ts} style={{ display: 'flex', gap: 6 }}>
                                    <b style={{ color: p.text, minWidth: 14 }}>{h.key}</b><span>{SRC_ICON[h.source]}</span>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.label}{h.confidence != null ? ` · ${Math.round(h.confidence * 100)}%` : ''}{h.actMs != null ? ` · ${h.actMs} ms` : ''}</span>
                                </li>
                            ))}
                        </ol>
                        <p style={{ margin: 0, fontSize: '12px', color: p.textFaint, lineHeight: 1.55 }}>
                            {x('The mic and the IVR voice switch on by themselves when a call connects; keys always work. Keyboard: 0-9 answer · * change last answer · # continue · M mic · Backspace repeat · Esc silence. Speech is the browser\'s (a stand-in for Bhashini; accuracy not measured). Every voice answer is read back; audio is not stored.', 'कॉल जुड़ते ही माइक और IVR आवाज़ अपने आप चालू; कुंजियाँ हमेशा काम करती हैं। हर बोला जवाब दोहराया जाता है; आवाज़ सेव नहीं होती।')}
                        </p>
                    </div>
                </div>
            )}
            {liveHost && liveStrip ? createPortal(liveStrip, liveHost) : null}
        </div>
    );
}
