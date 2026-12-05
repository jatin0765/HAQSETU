// A generic flip feature phone (no brand, no third-party app logos): status bar + screen on the top half,
// a hinge, and a real keypad on the bottom half — soft keys, a D-pad with OK, green call / red end keys and
// 0-9 * #. Every physical key reports through onKey; the phone's "software" decides what it means.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export type PhoneKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '*' | '#' | 'call' | 'end' | 'softL' | 'softR' | 'ok' | 'up' | 'down' | 'left' | 'right';

const KEYS: { k: PhoneKey; sub: string }[] = [
    { k: '1', sub: 'ꝏ' }, { k: '2', sub: 'ABC' }, { k: '3', sub: 'DEF' },
    { k: '4', sub: 'GHI' }, { k: '5', sub: 'JKL' }, { k: '6', sub: 'MNO' },
    { k: '7', sub: 'PQRS' }, { k: '8', sub: 'TUV' }, { k: '9', sub: 'WXYZ' },
    { k: '*', sub: '+' }, { k: '0', sub: '␣' }, { k: '#', sub: '⇧' },
];

const CSS = `
.hq-flip { --b1: #2b3f6b; --b2: #16233f; --b3: #0c1529; --edge: #4d6aa6; --key1: #2a2f3d; --key2: #171a23; --keytxt: #eef1fa; --keysub: #8f9ab8; --glow: #6fb3ff;
  width: 300px; max-width: 100%; margin: 0 auto; user-select: none; -webkit-tap-highlight-color: transparent; position: relative; }
.hq-flip[data-color="graphite"] { --b1: #4a4d55; --b2: #2a2c32; --b3: #16171b; --edge: #7a7e88; --glow: #9fd1ff; }
.hq-flip[data-color="crimson"] { --b1: #9b2234; --b2: #5e1220; --b3: #330810; --edge: #d65a6c; --glow: #ffb36b; }
.hq-flip[data-color="pearl"] { --b1: #f4f5f7; --b2: #d9dce2; --b3: #b9bec8; --edge: #ffffff; --key1: #f7f8fa; --key2: #dde0e6; --keytxt: #2b2f3a; --keysub: #6b7080; --glow: #3ddc84; }
@keyframes hqFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
.hq-flip.ringing { animation: hqBuzz .5s cubic-bezier(.36,.07,.19,.97) infinite; }
@keyframes hqBuzz { 0%, 100% { transform: translateX(0) rotate(0); } 15% { transform: translateX(-3px) rotate(-1.2deg); } 30% { transform: translateX(3px) rotate(1.2deg); } 45% { transform: translateX(-2px) rotate(-.6deg); } 60% { transform: translateX(2px) rotate(.6deg); } 75% { transform: translateX(-1px); } }
.hq-flip::after { content: ''; position: absolute; left: 12%; right: 12%; bottom: -18px; height: 22px; border-radius: 50%; background: radial-gradient(ellipse, rgba(10,14,30,.45), transparent 70%); filter: blur(4px); z-index: -1; }
@keyframes hqShadow { 0%, 100% { transform: scaleX(1); opacity: .9; } 50% { transform: scaleX(.92); opacity: .7; } }
.hq-flip-top { position: relative; background: linear-gradient(155deg, var(--b1) 0%, var(--b2) 55%, var(--b3) 100%); border-radius: 34px 34px 12px 12px; padding: 24px 13px 12px;
  box-shadow: inset 0 1.5px 0 rgba(255,255,255,.35), inset 0 0 0 1px rgba(255,255,255,.08), inset 0 -3px 6px rgba(0,0,0,.35), 0 18px 30px rgba(8,12,28,.35);
  transform-origin: bottom center; animation: hqFlipOpen 1s cubic-bezier(.34,1.56,.64,1) both; overflow: hidden; }
.hq-flip-top::before { content: ''; position: absolute; inset: 0; background: linear-gradient(115deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,.04) 28%, transparent 40%, transparent 70%, rgba(255,255,255,.06) 85%, transparent 100%); pointer-events: none; }
@keyframes hqFlipOpen { 0% { transform: perspective(900px) rotateX(-55deg); opacity: .3; } 70% { transform: perspective(900px) rotateX(6deg); } 100% { transform: perspective(900px) rotateX(0); opacity: 1; } }
.hq-flip-ear { position: absolute; top: 12px; left: 50%; width: 56px; height: 5px; margin-left: -28px; border-radius: 3px; background: repeating-linear-gradient(90deg, rgba(0,0,0,.65) 0 2px, rgba(255,255,255,.18) 2px 4px); box-shadow: 0 1px 0 rgba(255,255,255,.15); }
.hq-flip-led { position: absolute; top: 11px; right: 30px; width: 7px; height: 7px; border-radius: 50%; background: #2a3550; box-shadow: inset 0 1px 1px rgba(0,0,0,.6); transition: background .3s; }
.hq-flip-led.on { background: #3ddc84; box-shadow: 0 0 8px #3ddc84, 0 0 2px #fff inset; animation: hqLed 1.4s ease-in-out infinite; }
.hq-flip-led.ring { background: var(--glow); box-shadow: 0 0 10px var(--glow); animation: hqLed .5s ease-in-out infinite; }
@keyframes hqLed { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }
.hq-flip-glass { position: relative; background: #03050a; border-radius: 13px; padding: 7px; box-shadow: inset 0 0 0 1.5px #000, inset 0 0 0 3px rgba(255,255,255,.06), 0 1px 0 rgba(255,255,255,.18); }
.hq-flip-glass::after { content: ''; position: absolute; inset: 7px; border-radius: 6px; background: linear-gradient(125deg, rgba(255,255,255,.10) 0%, rgba(255,255,255,0) 35%); pointer-events: none; z-index: 3; }
.hq-flip-screen { position: relative; height: 350px; border-radius: 6px; overflow: hidden; background: #0b0f1c; color: #eef0f7; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; display: flex; flex-direction: column; }
.hq-flip-status { display: flex; justify-content: space-between; align-items: center; padding: 4px 8px 3px; font-size: 11px; color: #cfd3e1; background: rgba(255,255,255,.04); flex: 0 0 auto; }
.hq-flip-body { position: relative; flex: 1 1 auto; overflow: hidden; display: flex; flex-direction: column; }
.hq-flip-brand { text-align: center; margin-top: 6px; font-size: 9px; letter-spacing: 3px; color: rgba(255,255,255,.35); font-weight: 700; }
.hq-flip[data-color="pearl"] .hq-flip-brand { color: rgba(0,0,0,.3); }
.hq-flip-hinge { height: 22px; margin: -3px 22px; border-radius: 11px; position: relative; z-index: 2;
  background: linear-gradient(180deg, #5d6370 0%, #d9dde4 22%, #ffffff 34%, #a3a9b5 58%, #6b717d 82%, #3e434d 100%); box-shadow: 0 3px 5px rgba(0,0,0,.35), inset 0 0 0 1px rgba(0,0,0,.2); }
.hq-flip-hinge::before, .hq-flip-hinge::after { content: ''; position: absolute; top: 3px; bottom: 3px; width: 22px; border-radius: 8px; background: linear-gradient(180deg, var(--b2), var(--b3)); }
.hq-flip-hinge::before { left: -6px; } .hq-flip-hinge::after { right: -6px; }
.hq-flip-bottom { position: relative; background: linear-gradient(170deg, var(--b1) 0%, var(--b2) 50%, var(--b3) 100%); border-radius: 12px 12px 32px 32px; padding: 13px 15px 16px;
  box-shadow: inset 0 1.5px 0 rgba(255,255,255,.28), inset 0 0 0 1px rgba(255,255,255,.07), inset 0 -4px 8px rgba(0,0,0,.35), 0 18px 30px rgba(8,12,28,.35); overflow: hidden; }
.hq-flip-bottom::before { content: ''; position: absolute; inset: 0; background: linear-gradient(105deg, rgba(255,255,255,.14) 0%, transparent 30%, transparent 75%, rgba(255,255,255,.05) 100%); pointer-events: none; }
.hq-flip-nav { position: relative; background: linear-gradient(180deg, #14171f, #0b0d12); border-radius: 18px; padding: 10px 10px 8px; display: grid; grid-template-columns: 1fr 98px 1fr; grid-template-rows: auto auto; gap: 7px 8px; align-items: center; box-shadow: inset 0 1px 0 rgba(255,255,255,.07), inset 0 -2px 4px rgba(0,0,0,.6), 0 1px 0 rgba(255,255,255,.12); }
.hq-pk { appearance: none; border: none; cursor: pointer; transition: transform .38s cubic-bezier(.2,1.8,.4,1), box-shadow .2s, background .2s, filter .2s; will-change: transform; }
.hq-pk:active, .hq-pk.hq-down { transform: scale(.86); transition-duration: .08s; }
.hq-pk:focus-visible { outline: 2px solid var(--glow); outline-offset: 2px; }
.hq-soft { height: 22px; border-radius: 9px; background: linear-gradient(180deg, #343a4a, #232836); box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 2px 0 #06070a; }
.hq-soft::after { content: ''; display: block; width: 26px; height: 2px; margin: 0 auto; background: var(--glow); opacity: .7; border-radius: 1px; box-shadow: 0 0 4px var(--glow); }
.hq-dpad { grid-row: 1 / span 2; grid-column: 2; position: relative; width: 98px; height: 78px; border-radius: 39px; background: radial-gradient(ellipse at 50% 25%, #484e5e, #1f232d 65%, #15181f); box-shadow: inset 0 1px 0 rgba(255,255,255,.15), inset 0 -3px 5px rgba(0,0,0,.6), 0 3px 6px rgba(0,0,0,.6); }
.hq-dpad .hq-pk { position: absolute; background: transparent; color: #9aa3bd; font-size: 12px; }
.hq-dpad .d-up { top: 2px; left: 31px; width: 36px; height: 20px; } .hq-dpad .d-down { bottom: 2px; left: 31px; width: 36px; height: 20px; }
.hq-dpad .d-left { left: 4px; top: 23px; width: 22px; height: 32px; } .hq-dpad .d-right { right: 4px; top: 23px; width: 22px; height: 32px; }
.hq-dpad .d-ok { left: 31px; top: 21px; width: 36px; height: 36px; border-radius: 50%; background: radial-gradient(circle at 38% 32%, #6a7184, #2c313d 70%); box-shadow: inset 0 0 0 1px rgba(255,255,255,.12), 0 2px 3px rgba(0,0,0,.6); color: #e6e9f3; font-size: 12px; font-weight: 800; }
.hq-call, .hq-end { height: 26px; border-radius: 11px; display: flex; align-items: center; justify-content: center; background: linear-gradient(180deg, #343a4a, #232836); box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 2px 0 #06070a; }
.hq-call svg { fill: #3ddc84; filter: drop-shadow(0 0 3px rgba(61,220,132,.7)); } .hq-end svg { fill: #ff5a5a; filter: drop-shadow(0 0 3px rgba(255,90,90,.7)); }
.hq-call:active { background: #1e4d33; } .hq-end:active { background: #5a1e1e; }
.hq-flip.ringing .hq-call { animation: hqCallPulse .9s ease-in-out infinite; }
@keyframes hqCallPulse { 0%, 100% { box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 0 0 0 rgba(61,220,132,.6); } 50% { box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 0 0 6px rgba(61,220,132,0); } }
.hq-keys { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px 7px; margin-top: 11px; }
.hq-key { height: 40px; border-radius: 11px 11px 16px 16px; background: linear-gradient(180deg, var(--key1), var(--key2)); color: var(--keytxt); display: flex; align-items: baseline; justify-content: center; gap: 5px; font-family: system-ui, sans-serif;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.14), 0 3px 0 rgba(0,0,0,.55), 0 4px 6px rgba(0,0,0,.25); }
.hq-key b { font-size: 21px; font-weight: 500; text-shadow: 0 0 6px rgba(111,179,255,.25); } .hq-key small { font-size: 9px; letter-spacing: .5px; color: var(--keysub); }
.hq-flip[data-color="pearl"] .hq-key { box-shadow: inset 0 1px 0 #fff, 0 3px 0 #aeb3bd, 0 4px 6px rgba(0,0,0,.12); } .hq-flip[data-color="pearl"] .hq-key b { text-shadow: none; }
.hq-key:active, .hq-key.hq-down { transform: translateY(3px) scale(.93); box-shadow: inset 0 2px 4px rgba(0,0,0,.4), 0 0 0 rgba(0,0,0,0), 0 0 12px var(--glow); }
.hq-flip-mic { width: 6px; height: 6px; border-radius: 50%; background: rgba(0,0,0,.55); box-shadow: 0 1px 0 rgba(255,255,255,.15); margin: 10px auto 0; }
.hq-colors { display: flex; justify-content: center; gap: 10px; margin-top: 18px; }
.hq-colors button { width: 22px; height: 22px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; box-shadow: 0 2px 5px rgba(0,0,0,.25), inset 0 1px 1px rgba(255,255,255,.4); transition: transform .35s cubic-bezier(.2,1.8,.4,1); }
.hq-colors button:hover { transform: scale(1.15); } .hq-colors button[aria-pressed="true"] { border-color: #f0a53a; transform: scale(1.2); }
@media (prefers-reduced-motion: reduce) { .hq-flip, .hq-flip::after, .hq-flip-top, .hq-flip.ringing, .hq-flip-led.on, .hq-flip-led.ring { animation: none !important; } .hq-pk { transition: none; } }
/* screens inside the phone */
.hq-view { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; animation: hqPop .42s cubic-bezier(.2,1.6,.4,1) both; }
@keyframes hqPop { from { opacity: 0; transform: scale(.92) translateY(8px); } to { opacity: 1; transform: none; } }
.hq-softbar { display: flex; justify-content: space-between; align-items: center; padding: 5px 9px; font-size: 12px; font-weight: 700; color: #f4f5fa; background: linear-gradient(180deg, rgba(255,255,255,.02), rgba(255,255,255,.08)); border-top: 1px solid rgba(255,255,255,.08); flex: 0 0 auto; }
.hq-softbar span { min-width: 60px; } .hq-softbar span:nth-child(2) { text-align: center; } .hq-softbar span:last-child { text-align: right; }
@media (prefers-reduced-motion: reduce) { .hq-view { animation: none; } }
`;

const Handset = () => (<svg width="20" height="12" viewBox="0 0 24 14" aria-hidden><path d="M2 9c5-6 15-6 20 0l-2.6 3.2c-.4.5-1.1.6-1.6.2l-2-1.6c-.4-.3-.6-.8-.5-1.3l.3-1.6c-2.3-.8-4.9-.8-7.2 0l.3 1.6c.1.5-.1 1-.5 1.3l-2 1.6c-.5.4-1.2.3-1.6-.2z" /></svg>);

const COLORS = [
    { id: 'midnight', label: 'Midnight blue', swatch: 'linear-gradient(135deg, #3a5288, #121c33)' },
    { id: 'graphite', label: 'Graphite', swatch: 'linear-gradient(135deg, #5c6068, #1c1d22)' },
    { id: 'crimson', label: 'Crimson', swatch: 'linear-gradient(135deg, #c03248, #4a0d18)' },
    { id: 'pearl', label: 'Pearl white', swatch: 'linear-gradient(135deg, #ffffff, #c4c8d0)' },
] as const;
const COLOR_KEY = 'haqsetu-phone-color';

export default function FlipPhone({ children, onKey, network = '2G', ringing = false, notify = false }: { children: React.ReactNode; onKey: (k: PhoneKey) => void; network?: string; ringing?: boolean; notify?: boolean }) {
    const [color, setColor] = useState<string>(() => { try { return window.localStorage.getItem(COLOR_KEY) ?? 'midnight'; } catch { return 'midnight'; } });
    // Desktop: scale the whole phone so it fits the first screen without scrolling (never below 72%).
    const ref = useRef<HTMLDivElement | null>(null);
    const [zoom, setZoom] = useState(1);
    useLayoutEffect(() => {
        const fit = () => {
            const el = ref.current;
            if (!el) return;
            if (window.innerWidth < 761) { setZoom(1); return; }
            el.style.zoom = '1';
            const top = el.getBoundingClientRect().top + window.scrollY;
            const h = el.offsetHeight;
            const avail = window.innerHeight - top - 14;
            const z = Math.max(0.72, Math.min(1, avail / h));
            el.style.zoom = String(z);
            setZoom(z);
        };
        fit();
        window.addEventListener('resize', fit);
        // Publish the phone column's height so the SMS panel beside it can match it exactly.
        const col = ref.current?.closest('.hq-phone-col') as HTMLElement | null;
        const publish = () => { if (col) document.documentElement.style.setProperty('--hq-phone-h', `${Math.round(col.getBoundingClientRect().height)}px`); };
        const ro = typeof ResizeObserver !== 'undefined' && col ? new ResizeObserver(publish) : null;
        if (col) ro?.observe(col);
        publish();
        return () => { window.removeEventListener('resize', fit); ro?.disconnect(); };
    }, []);
    const pickColor = (c: string) => { setColor(c); try { window.localStorage.setItem(COLOR_KEY, c); } catch { /* preference only */ } };
    const [time, setTime] = useState(() => new Date());
    useEffect(() => { const t = window.setInterval(() => setTime(new Date()), 15000); return () => window.clearInterval(t); }, []);
    const press = (k: PhoneKey) => () => onKey(k);
    const hhmm = time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    return (
        <div ref={ref} style={{ zoom }} className={`hq-flip${ringing ? ' ringing' : ''}`} data-color={color} role="group" aria-label="Farmer's keypad phone">
            <style>{CSS}</style>
            <div className="hq-flip-top">
                <div className="hq-flip-ear" aria-hidden />
                <div className={`hq-flip-led${ringing ? ' ring' : notify ? ' on' : ''}`} aria-hidden title={ringing ? 'Incoming call' : notify ? 'Unread message' : ''} />
                <div className="hq-flip-glass">
                    <div className="hq-flip-screen">
                        <div className="hq-flip-status" aria-hidden>
                            <span>▂▄▆ {network}</span>
                            <span style={{ fontWeight: 700 }}>{hhmm}</span>
                            <span>▮▮▮▯</span>
                        </div>
                        <div className="hq-flip-body">{children}</div>
                    </div>
                </div>
                <div className="hq-flip-brand" aria-hidden>KISAN · 2G</div>
            </div>
            <div className="hq-flip-hinge" aria-hidden />
            <div className="hq-flip-bottom">
                <div className="hq-flip-nav">
                    <button className="hq-pk hq-soft" aria-label="Left soft key" onClick={press('softL')} />
                    <div className="hq-dpad">
                        <button className="hq-pk d-up" aria-label="Up" onClick={press('up')}>▲</button>
                        <button className="hq-pk d-left" aria-label="Left" onClick={press('left')}>◀</button>
                        <button className="hq-pk d-ok" aria-label="OK" onClick={press('ok')}>OK</button>
                        <button className="hq-pk d-right" aria-label="Right" onClick={press('right')}>▶</button>
                        <button className="hq-pk d-down" aria-label="Down" onClick={press('down')}>▼</button>
                    </div>
                    <button className="hq-pk hq-soft" aria-label="Right soft key" onClick={press('softR')} />
                    <button className="hq-pk hq-call" aria-label="Call / answer (green key)" onClick={press('call')}><Handset /></button>
                    <button className="hq-pk hq-end" aria-label="End call (red key)" onClick={press('end')}><Handset /></button>
                </div>
                <div className="hq-keys">
                    {KEYS.map(({ k, sub }) => (
                        <button key={k} className="hq-pk hq-key" aria-label={`Key ${k}`} data-phone-key={k} onClick={press(k)}>
                            <b>{k}</b><small>{sub}</small>
                        </button>
                    ))}
                </div>
                <div className="hq-flip-mic" aria-hidden />
            </div>
            <div className="hq-colors" role="group" aria-label="Phone colour">
                {COLORS.map((c) => <button key={c.id} aria-label={c.label} title={c.label} aria-pressed={color === c.id} style={{ background: c.swatch }} onClick={() => pickColor(c.id)} />)}
            </div>
        </div>
    );
}
