// Voice pack: record a real person saying each fixed IVR line, so the call sounds like a human helpline.
// Recordings stay in this browser (IndexedDB) and can be exported/imported as one file for the demo laptop.
import { useEffect, useRef, useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import StatusTag from './StatusTag';
import { PROMPT_CATALOG, type CatalogItem } from '../input/promptCatalog';
import { hasClip, saveClip, deleteClip, playClip, stopClip, clipCount, exportPack, importPack, loadVoicePack, VOICEPACK_CHANGED } from '../input/voicePack';
import { speak, stopSpeaking } from '../input/tts';

const GROUP_LABEL: Record<CatalogItem['group'], string> = { prompt: 'Call prompts', readback: 'Read-backs ("Theek hai, …")', system: 'System lines' };
const MAX_SECONDS = 20;

export default function VoicePackView() {
    const { theme, logAudit } = useDemoState();
    const p = getPalette(theme);
    const [, setTick] = useState(0);
    const [recId, setRecId] = useState<string | null>(null);
    const [secs, setSecs] = useState(0);
    const [msg, setMsg] = useState('');
    const media = useRef<{ rec: MediaRecorder; stream: MediaStream; timer: number } | null>(null);
    const fileRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        void loadVoicePack().then(() => setTick((t) => t + 1));
        const on = () => setTick((t) => t + 1);
        window.addEventListener(VOICEPACK_CHANGED, on);
        return () => { window.removeEventListener(VOICEPACK_CHANGED, on); stopRec(false); stopClip(); stopSpeaking(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    async function startRec(item: CatalogItem) {
        stopClip(); stopSpeaking(); setMsg('');
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setMsg('This browser cannot record audio. Use Chrome or Edge.'); return; }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
            const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
            const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
            const chunks: Blob[] = [];
            rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
            rec.onstop = async () => {
                stream.getTracks().forEach((t) => t.stop());
                if ((rec as unknown as { _discard?: boolean })._discard) return;
                const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
                if (blob.size < 2000) { setMsg('Recording too short — try again.'); return; }
                await saveClip(item.text, blob);
                void logAudit('team', 'VOICEPACK_CLIP_SAVED', 'VOICE_PACK', `Recorded human clip saved for line ${item.id} (stored in this browser only).`);
            };
            rec.start();
            setSecs(0);
            const timer = window.setInterval(() => setSecs((s) => { if (s + 1 >= MAX_SECONDS) stopRec(true); return s + 1; }), 1000);
            media.current = { rec, stream, timer };
            setRecId(item.id);
        } catch {
            setMsg('Microphone blocked. Allow the microphone for this page and try again.');
        }
    }

    function stopRec(keep: boolean) {
        const m = media.current;
        if (!m) return;
        window.clearInterval(m.timer);
        if (!keep) (m.rec as unknown as { _discard?: boolean })._discard = true;
        try { if (m.rec.state !== 'inactive') m.rec.stop(); } catch { /* already stopped */ }
        media.current = null;
        setRecId(null);
    }

    async function doExport() {
        const json = await exportPack();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        a.download = `haqsetu-voicepack-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
    }

    async function doImport(f: File) {
        try { const n = await importPack(await f.text()); setMsg(`Imported ${n} recorded line(s).`); }
        catch (e) { setMsg(e instanceof Error ? e.message : 'Import failed'); }
    }

    const done = PROMPT_CATALOG.filter((i) => hasClip(i.text)).length;
    const btn = (primary = false, danger = false): React.CSSProperties => ({
        padding: '7px 11px', borderRadius: 8, fontWeight: 700, fontSize: '12.5px', cursor: 'pointer',
        border: primary || danger ? 'none' : `1px solid ${p.border}`, backgroundColor: danger ? p.danger : primary ? p.accent : 'transparent', color: danger ? '#fff' : primary ? p.accentText : p.text,
    });

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
                <h2 style={{ fontSize: '18px', margin: 0, color: p.text }}>Voice pack <span style={{ fontWeight: 500, color: p.textMuted }}>· a real human voice for the call</span></h2>
                <p style={{ fontSize: '13px', color: p.textMuted, lineHeight: 1.6, margin: '6px 0 0', maxWidth: 800 }}>
                    Real helplines play recorded prompts, not synthetic speech. Record a clear Hindi speaker saying each line below (quiet room, phone held 15 cm away, natural pace).
                    The call then plays the recording; lines with live data (case number, status) still use the speech engine. <StatusTag kind="BUILT" /> Recordings stay in this browser; export the pack to move it to the demo laptop.
                </p>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: 12, padding: '12px 14px' }}>
                <b style={{ color: p.text, fontSize: '14px' }}>{done} / {PROMPT_CATALOG.length} lines recorded</b>
                <div style={{ flex: '1 1 160px', height: 10, borderRadius: 5, backgroundColor: p.bgSunken, overflow: 'hidden' }} aria-hidden>
                    <div style={{ width: `${(done / PROMPT_CATALOG.length) * 100}%`, height: '100%', backgroundColor: p.success }} />
                </div>
                <button style={btn()} onClick={() => void doExport()} disabled={!clipCount()}>Export pack</button>
                <button style={btn()} onClick={() => fileRef.current?.click()}>Import pack</button>
                <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void doImport(f); e.target.value = ''; }} />
            </div>
            {msg && <div role="status" style={{ fontSize: '13px', color: p.text, backgroundColor: p.infoBg, padding: '8px 10px', borderRadius: 8 }}>{msg}</div>}
            {(['prompt', 'readback', 'system'] as const).map((g) => (
                <div key={g} style={{ backgroundColor: p.cardBg, border: `1px solid ${p.border}`, borderRadius: 12, padding: '12px 14px' }}>
                    <h3 style={{ margin: '0 0 8px', fontSize: '15px', color: p.text }}>{GROUP_LABEL[g]}</h3>
                    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
                        {PROMPT_CATALOG.filter((i) => i.group === g).map((item) => {
                            const has = hasClip(item.text);
                            const live = recId === item.id;
                            return (
                                <li key={item.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderRadius: 10, border: `1px solid ${live ? p.danger : p.border}`, backgroundColor: live ? p.dangerBg : 'transparent' }}>
                                    <span style={{ fontSize: '12px', fontWeight: 700, color: has ? p.successText : p.textFaint, minWidth: 56 }}>{has ? '✓ human' : '○ engine'}</span>
                                    <span style={{ flex: '1 1 260px', fontSize: '13.5px', color: p.text, lineHeight: 1.45 }}>{item.text}</span>
                                    {live ? (
                                        <button style={btn(false, true)} onClick={() => stopRec(true)}>■ Stop &amp; save ({secs}s)</button>
                                    ) : (
                                        <button style={btn(true)} onClick={() => void startRec(item)} disabled={!!recId}>● {has ? 'Re-record' : 'Record'}</button>
                                    )}
                                    <button style={btn()} onClick={() => { stopSpeaking(); void playClip(item.text).then((r) => { if (r === 'missing') void speak(item.text, 'hi'); }); }}>▶ {has ? 'Play' : 'Hear engine'}</button>
                                    {has && <button style={btn()} onClick={() => void deleteClip(item.text)}>Delete</button>}
                                </li>
                            );
                        })}
                    </ol>
                </div>
            ))}
        </div>
    );
}
