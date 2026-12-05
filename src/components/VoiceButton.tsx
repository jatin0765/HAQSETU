// Free-text dictation for the D3 two-reader screen. Reuses the call's recogniser wrapper (asr.listenOnce),
// so Odia falls back to Hindi visibly, partial words show while speaking, and a timeout re-enables the button.
import { useEffect, useRef, useState } from 'react';
import StatusTag from './StatusTag';
import { listenOnce, asrSupported, type ListenHandle } from '../input/asr';

const TIMEOUT_MS = 9000;

export default function VoiceButton({ lang, style, onText }: { lang: 'hi' | 'or'; style: React.CSSProperties; onText: (t: string) => void }) {
    // Lives on the phone screen, which is dark in both themes: phone-screen text colours (AA on the screen).
    const p = { text: '#f5f3ee', textMuted: '#d2d4e6', textFaint: '#b9bbd3', dangerText: '#f0b35a' };
    const [listening, setListening] = useState(false);
    const [partial, setPartial] = useState('');
    const [error, setError] = useState('');
    const [note, setNote] = useState('');
    const h = useRef<ListenHandle | null>(null);
    const timer = useRef<number | undefined>(undefined);
    useEffect(() => () => { h.current?.abort(); window.clearTimeout(timer.current); }, []);

    function stop() { h.current?.abort(); h.current = null; window.clearTimeout(timer.current); setListening(false); }

    function start() {
        if (!asrSupported()) { setError('This browser has no speech recognition. Type, or use the keypad.'); return; }
        setError(''); setPartial(''); setListening(true);
        timer.current = window.setTimeout(() => { stop(); setError('Nothing heard. Try again, type, or use the keypad.'); }, TIMEOUT_MS);
        h.current = listenOnce(lang, {
            onInterim: (t) => setPartial(t),
            onFinal: (alts) => { const t = alts[0]?.text ?? ''; stop(); setPartial(''); if (t) onText(t); },
            onError: (code) => { if (code === 'aborted') return; stop(); setError(`Voice not understood (${code}). Type, or use the keypad.`); },
            onEnd: () => stop(),
            onFallback: () => setNote('Odia recognition unavailable in this browser — using the Hindi recogniser.'),
        });
    }
    return (
        <div>
            <button style={style} onClick={listening ? stop : start}>{listening ? '■ Sun rahe hain… (tap to stop)' : lang === 'or' ? '🎤 Odia re kuhantu' : '🎤 Hindi mein boliye'}</button>
            {partial && <p style={{ fontSize: '13px', color: p.text, margin: '6px 0 0' }}>“{partial}”</p>}
            <p style={{ fontSize: '12px', color: p.textFaint, margin: '4px 0 0' }}><StatusTag kind="BUILT" /> browser speech recognition; audio goes to the browser vendor, not stored by HAQSETU. Needs internet and microphone permission.</p>
            {note && <p style={{ fontSize: '12px', color: p.textMuted, margin: '4px 0 0' }}>{note}</p>}
            {error && <p role="alert" style={{ fontSize: '12.5px', color: p.dangerText, margin: '4px 0 0' }}>{error}</p>}
        </div>
    );
}
