// The farmer's phone when no call is on: home screen, call log, messages, contacts and dialer.
// Driven by the physical keys (D-pad, OK, soft keys, green/red, digits) through handleKey(), and by touch/click.
// Generic icons only (no third-party app logos). Messages are the real farmer SMS store (the same messages the
// SMS panel beside the phone shows).
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { PhoneKey } from './FlipPhone';
import { listFarmerSms, markSmsRead, SMS_CHANGED_EVENT, type FarmerSms } from '../domain/farmerSms';
import { HAQSETU_TOLLFREE, RAMESH } from '../domain/helpdesk';
import { playSmsChime } from '../input/ringtone';
import { useDemoState } from './DemoState';

export interface CallLogEntry { id: string; name: string; number: string; dir: 'in' | 'out' | 'missed'; atIso: string; secs?: number }
export interface PhoneHomeHandle { handleKey: (k: PhoneKey) => void }
type View = 'home' | 'calllog' | 'messages' | 'thread' | 'dialer' | 'contacts' | 'app';

const CONTACTS = [
    { name: 'HAQSETU Krishi Sahayata', number: HAQSETU_TOLLFREE.display },
    { name: `Beta (${RAMESH.family?.city ?? ''})`, number: RAMESH.family?.maskedPhone ?? '' },
    { name: 'CSC Raghunathpur', number: '****4410' },
    { name: 'Krishi Rakshak 14447', number: '14447' },
];

const ico = (bg: string, path: string) => (
    <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden>
        <rect x="1" y="1" width="38" height="38" rx="10" fill={bg} />
        <g fill="#fff" stroke="none">{path === 'phone' && <path d="M14 11c1-.6 2.3-.3 2.9.7l2 3.3c.5.9.3 2-.5 2.6l-1.5 1.1c1 2.1 2.7 3.8 4.8 4.8l1.1-1.5c.6-.8 1.7-1 2.6-.5l3.3 2c1 .6 1.3 1.9.7 2.9l-1.2 2c-.7 1.1-2 1.6-3.2 1.3C18.6 28.3 11.7 21.4 10.3 15.1c-.3-1.2.2-2.5 1.3-3.2z" />}
            {path === 'msg' && <path d="M9 12h22a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H17l-6 5v-5H9a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2z" />}
            {path === 'person' && <><circle cx="20" cy="15" r="5.5" /><path d="M9 31c1-6 5.5-9 11-9s10 3 11 9z" /></>}
            {path === 'cam' && <><path d="M10 14h5l2-3h6l2 3h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V16a2 2 0 0 1 2-2z" /><circle cx="20" cy="22" r="5" fill={bg} /></>}
            {path === 'radio' && <><rect x="8" y="15" width="24" height="15" rx="3" /><path d="M12 15l14-6" stroke="#fff" strokeWidth="2" /><circle cx="25" cy="22.5" r="4" fill={bg} /></>}
            {path === 'cal' && <><rect x="9" y="11" width="22" height="20" rx="3" /><rect x="9" y="11" width="22" height="6" fill="#ffffffaa" /><text x="20" y="28" fontSize="10" textAnchor="middle" fill={bg} fontWeight="700">{new Date().getDate()}</text></>}
            {path === 'clock' && <><circle cx="20" cy="20" r="11" /><path d="M20 13v8l5 3" stroke={bg} strokeWidth="2.4" fill="none" strokeLinecap="round" /></>}
            {path === 'torch' && <path d="M15 9h10l-2 8v13a3 3 0 0 1-6 0V17z" />}
            {path === 'gear' && <><circle cx="20" cy="20" r="9" /><circle cx="20" cy="20" r="3.5" fill={bg} /></>}</g>
    </svg>
);
const APPS: { id: string; label: string; icon: JSX.Element }[] = [
    { id: 'calllog', label: 'Call log', icon: ico('#1f9d55', 'phone') },
    { id: 'contacts', label: 'Contacts', icon: ico('#2f6fd6', 'person') },
    { id: 'messages', label: 'Messages', icon: ico('#f29d1d', 'msg') },
    { id: 'camera', label: 'Camera', icon: ico('#5b5f6e', 'cam') },
    { id: 'radio', label: 'FM Radio', icon: ico('#8a4fd1', 'radio') },
    { id: 'calendar', label: 'Calendar', icon: ico('#e2504a', 'cal') },
    { id: 'clock', label: 'Clock', icon: ico('#1a8f9a', 'clock') },
    { id: 'torch', label: 'Torch', icon: ico('#c5a312', 'torch') },
    { id: 'settings', label: 'Settings', icon: ico('#6b7385', 'gear') },
];

const HI: Record<string, string> = {
    'Call log': 'कॉल लॉग', Contacts: 'संपर्क', Messages: 'संदेश', Camera: 'कैमरा', 'FM Radio': 'एफ़एम रेडियो', Calendar: 'कैलेंडर', Clock: 'घड़ी', Torch: 'टॉर्च', Settings: 'सेटिंग्स',
    SELECT: 'चुनें', Options: 'विकल्प', Call: 'कॉल', CALL: 'कॉल', Back: 'वापस', Open: 'खोलें', OPEN: 'खोलें', Clear: 'मिटाएँ', Dial: 'डायल',
    Missed: 'मिस्ड', Incoming: 'आने वाली', Outgoing: 'जाने वाली', Today: 'आज',
};

const CSS = `
.hq-os-head { padding: 6px 10px 4px; font-size: 17px; font-weight: 700; color: #fff; }
.hq-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 6px; padding: 8px 10px; flex: 1 1 auto; align-content: center; }
.hq-app { appearance: none; background: transparent; border: none; padding: 6px 0; border-radius: 14px; cursor: pointer; display: flex; justify-content: center; transition: transform .3s cubic-bezier(.34,1.56,.64,1), box-shadow .2s, background .2s; }
.hq-app.sel { background: rgba(255,255,255,.08); box-shadow: 0 0 0 2px #3ddc84; transform: scale(1.1); }
.hq-app .badge { position: absolute; transform: translate(16px,-6px); background: #ff4d4d; color: #fff; font-size: 12px; font-weight: 800; border-radius: 9px; padding: 1px 5px; animation: hqBadge 1.2s ease-in-out infinite; }
@keyframes hqBadge { 0%,100% { transform: translate(16px,-6px) scale(1); } 50% { transform: translate(16px,-6px) scale(1.18); } }
.hq-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; flex: 1 1 auto; scroll-behavior: smooth; }
.hq-row { display: flex; gap: 8px; align-items: center; padding: 8px 10px; border-bottom: 1px solid rgba(255,255,255,.06); cursor: pointer; transition: background .2s, padding-left .3s cubic-bezier(.34,1.56,.64,1); font-size: 13px; }
.hq-row.sel { background: linear-gradient(90deg, rgba(61,220,132,.22), rgba(61,220,132,.06)); padding-left: 14px; }
.hq-row .sub { font-size: 12px; color: #a7adc2; }
.hq-row .dot { width: 8px; height: 8px; border-radius: 50%; background: #f29d1d; flex: 0 0 auto; }
.hq-bubble { margin: 8px 10px; padding: 9px 11px; border-radius: 14px 14px 14px 4px; background: #1c2336; font-size: 13px; line-height: 1.45; color: #eef0f7; animation: hqPop .4s cubic-bezier(.34,1.56,.64,1) both; }
.hq-bubble.sel { box-shadow: 0 0 0 2px #3ddc84; }
.hq-bubble .t { font-size: 12px; color: #8f96ad; margin-top: 4px; }
.hq-num { font-size: 26px; font-weight: 300; letter-spacing: 1px; text-align: right; padding: 18px 12px 6px; color: #fff; word-break: break-all; min-height: 40px; }
.hq-banner { position: absolute; left: 6px; right: 6px; top: 4px; z-index: 5; background: #f3f4f8; color: #151824; border-radius: 12px; padding: 8px 10px; font-size: 12px; box-shadow: 0 8px 20px rgba(0,0,0,.4); cursor: pointer; animation: hqDrop .55s cubic-bezier(.34,1.56,.64,1) both; }
@keyframes hqDrop { from { transform: translateY(-120%); } to { transform: none; } }
.hq-toast { position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); background: rgba(255,255,255,.92); color: #151824; font-size: 12.5px; font-weight: 700; padding: 7px 12px; border-radius: 18px; z-index: 6; animation: hqPop .4s cubic-bezier(.34,1.56,.64,1) both; white-space: nowrap; }
.hq-wall { position: absolute; inset: 0; background: radial-gradient(ellipse at 30% 0%, #1f3a5c 0%, #0b0f1c 60%), linear-gradient(180deg, #0b0f1c, #081018); z-index: -1; }
`;

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
const fmtDay = (iso: string) => { const d = new Date(iso); const t = new Date(); return d.toDateString() === t.toDateString() ? 'Today' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };

const PhoneHome = forwardRef<PhoneHomeHandle, { callLog: CallLogEntry[]; onDial: (number: string, name: string) => void; toast: string | null }>(function PhoneHome({ callLog, onDial, toast }, ref) {
    const { uiLanguage } = useDemoState();
    const H = uiLanguage === 'hi';
    const tr = (en: string) => (H ? HI[en] ?? en : en);
    const [view, setView] = useState<View>('home');
    const [sel, setSel] = useState(0);
    const [digits, setDigits] = useState('');
    const [sms, setSms] = useState<FarmerSms[]>([]);
    const [banner, setBanner] = useState<FarmerSms | null>(null);
    const [appMsg, setAppMsg] = useState('');
    const seen = useRef<Set<string> | null>(null);
    const listRef = useRef<HTMLUListElement | null>(null);

    useEffect(() => {
        const load = async () => {
            const r = await listFarmerSms(RAMESH.maskedPhone);
            const items = r.items.filter((m) => m.delivery === 'DELIVERED');
            setSms(items);
            if (seen.current) {
                const fresh = items.find((m) => !seen.current!.has(m.smsId) && !m.read);
                if (fresh) { setBanner(fresh); playSmsChime(); window.setTimeout(() => setBanner((b) => (b?.smsId === fresh.smsId ? null : b)), 5000); }
            }
            seen.current = new Set(items.map((m) => m.smsId));
        };
        void load();
        window.addEventListener(SMS_CHANGED_EVENT, load);
        return () => window.removeEventListener(SMS_CHANGED_EVENT, load);
    }, []);

    const unread = sms.filter((m) => !m.read).length;
    const thread = useMemo(() => [...sms].sort((a, b) => a.atIso.localeCompare(b.atIso)), [sms]);
    const logSorted = useMemo(() => [...callLog].sort((a, b) => b.atIso.localeCompare(a.atIso)), [callLog]);

    useEffect(() => { listRef.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }, [sel, view]);

    function open(v: View) { setView(v); setSel(v === 'thread' ? Math.max(0, thread.length - 1) : 0); }
    function openApp(id: string) {
        if (id === 'calllog' || id === 'messages' || id === 'contacts') return open(id as View);
        setAppMsg(APPS.find((a) => a.id === id)?.label ?? ''); setView('app');
    }
    async function openThread() {
        open('thread');
        for (const m of sms) if (!m.read) await markSmsRead(m);
    }
    const len = view === 'home' ? APPS.length : view === 'calllog' ? logSorted.length : view === 'contacts' ? CONTACTS.length : view === 'thread' ? thread.length : view === 'messages' ? 1 : 0;
    const move = (d: number) => setSel((s) => (len ? (s + d + len) % len : 0));

    function selectCurrent() {
        if (view === 'home') return openApp(APPS[sel].id);
        if (view === 'calllog' && logSorted[sel]) return onDial(logSorted[sel].number, logSorted[sel].name);
        if (view === 'contacts') return onDial(CONTACTS[sel].number, CONTACTS[sel].name);
        if (view === 'messages') return void openThread();
        if (view === 'thread') return onDial(HAQSETU_TOLLFREE.display, 'HAQSETU Krishi Sahayata');
        if (view === 'dialer' && digits) return onDial(digits, digits);
    }

    useImperativeHandle(ref, () => ({
        handleKey(k: PhoneKey) {
            if (banner && (k === 'ok' || k === 'softL')) { setBanner(null); void openThread(); return; }
            if (/^[0-9*#]$/.test(k)) {
                if (view !== 'dialer') { setView('dialer'); setDigits(k); } else setDigits((d) => (d + k).slice(0, 15));
                return;
            }
            if (k === 'end') { setView('home'); setSel(0); setDigits(''); return; }
            if (k === 'call') {
                if (view === 'home') return open('calllog');
                if (view === 'dialer') return digits ? onDial(digits, digits) : undefined;
                return selectCurrent();
            }
            if (k === 'up') return move(view === 'home' ? -3 : -1);
            if (k === 'down') return move(view === 'home' ? 3 : 1);
            if (k === 'left') return move(-1);
            if (k === 'right') return move(1);
            if (k === 'ok' || k === 'softL') return selectCurrent();
            if (k === 'softR') {
                if (view === 'dialer') { setDigits((d) => d.slice(0, -1)); if (digits.length <= 1) setView('home'); return; }
                if (view === 'thread') return open('messages');
                if (view !== 'home') { setView('home'); setSel(0); }
            }
        },
    }), [view, sel, digits, banner, logSorted, thread, sms, len]);

    const soft = (l: string, c: string, r: string) => <div className="hq-softbar" aria-hidden><span>{l}</span><span>{c}</span><span>{r}</span></div>;

    return (
        <div className="hq-os" style={{ position: 'relative', flex: '1 1 auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <style>{CSS}</style>
            <div className="hq-wall" />
            {banner && (
                <div className="hq-banner" role="status" onClick={() => { setBanner(null); void openThread(); }}>
                    <b>✉ HAQSETU</b> · now<br />{banner.textHi.replace(/^HAQSETU[^:]*:\s*/, '').slice(0, 90)}…
                </div>
            )}
            {toast && <div className="hq-toast" role="status">{toast}</div>}

            {view === 'home' && (
                <div className="hq-view" key="home">
                    <div className="hq-os-head">{tr(APPS[sel].label)}</div>
                    <div className="hq-grid">
                        {APPS.map((a, i) => (
                            <button key={a.id} className={`hq-app${i === sel ? ' sel' : ''}`} aria-label={a.label} onClick={() => { setSel(i); openApp(a.id); }}>
                                <span style={{ position: 'relative', display: 'inline-flex' }}>{a.icon}{a.id === 'messages' && unread > 0 && <span className="badge">{unread}</span>}</span>
                            </button>
                        ))}
                    </div>
                    {soft('', tr('SELECT'), tr('Options'))}
                </div>
            )}

            {view === 'calllog' && (
                <div className="hq-view" key="calllog">
                    <div className="hq-os-head">{tr('Call log')}</div>
                    <ul className="hq-list" ref={listRef}>
                        {logSorted.length === 0 && <li className="hq-row"><span className="sub">No calls yet. Open Messages, or type a number.</span></li>}
                        {logSorted.map((c, i) => (
                            <li key={c.id} className={`hq-row${i === sel ? ' sel' : ''}`} onClick={() => { setSel(i); onDial(c.number, c.name); }}>
                                <span style={{ color: c.dir === 'missed' ? '#ff6b6b' : c.dir === 'in' ? '#3ddc84' : '#6aa8ff', fontWeight: 800, width: 14 }}>{c.dir === 'missed' ? '↙' : c.dir === 'in' ? '↙' : '↗'}</span>
                                <span style={{ flex: 1, minWidth: 0 }}>
                                    <span style={{ color: c.dir === 'missed' ? '#ff8a8a' : '#fff' }}>{c.name}</span>
                                    <div className="sub">{tr(c.dir === 'missed' ? 'Missed' : c.dir === 'in' ? 'Incoming' : 'Outgoing')} · {c.number}{c.secs ? ` · ${Math.floor(c.secs / 60)}:${String(c.secs % 60).padStart(2, '0')}` : ''}</div>
                                </span>
                                <span className="sub">{fmtDay(c.atIso)} {fmtTime(c.atIso)}</span>
                            </li>
                        ))}
                    </ul>
                    {soft(tr('Call'), tr('CALL'), tr('Back'))}
                </div>
            )}

            {view === 'contacts' && (
                <div className="hq-view" key="contacts">
                    <div className="hq-os-head">{tr('Contacts')}</div>
                    <ul className="hq-list" ref={listRef}>
                        {CONTACTS.map((c, i) => (
                            <li key={c.name} className={`hq-row${i === sel ? ' sel' : ''}`} onClick={() => { setSel(i); onDial(c.number, c.name); }}>
                                <span style={{ width: 26, height: 26, borderRadius: 13, background: '#2f6fd6', display: 'grid', placeItems: 'center', fontWeight: 800 }}>{c.name[0]}</span>
                                <span style={{ flex: 1 }}>{c.name}<div className="sub">{c.number}</div></span>
                            </li>
                        ))}
                    </ul>
                    {soft(tr('Call'), tr('CALL'), tr('Back'))}
                </div>
            )}

            {view === 'messages' && (
                <div className="hq-view" key="messages">
                    <div className="hq-os-head">{tr('Messages')}</div>
                    <ul className="hq-list" ref={listRef}>
                        {sms.length === 0 ? <li className="hq-row"><span className="sub">No messages. (Demo controls: send the area alert SMS.)</span></li> : (
                            <li className="hq-row sel" onClick={() => void openThread()}>
                                {unread > 0 && <span className="dot" />}
                                <span style={{ flex: 1, minWidth: 0 }}>
                                    <span style={{ fontWeight: unread ? 800 : 500 }}>VM-HAQSTU · HAQSETU</span>
                                    <div className="sub" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{thread[thread.length - 1]?.textHi.replace(/^HAQSETU[^:]*:\s*/, '')}</div>
                                </span>
                                <span className="sub">{thread.length ? fmtTime(thread[thread.length - 1].atIso) : ''}</span>
                            </li>
                        )}
                    </ul>
                    {soft(tr('Open'), tr('OPEN'), tr('Back'))}
                </div>
            )}

            {view === 'thread' && (
                <div className="hq-view" key="thread">
                    <div className="hq-os-head" style={{ fontSize: 14 }}>HAQSETU <span style={{ fontWeight: 400, color: '#a7adc2', fontSize: 12 }}>VM-HAQSTU · registered sender</span></div>
                    <ul className="hq-list" ref={listRef}>
                        {thread.map((m, i) => (
                            <li key={m.smsId} className={`hq-bubble${i === sel ? ' sel' : ''}`} onClick={() => setSel(i)}>
                                {m.language === 'or' ? m.textOr : m.textHi}
                                <div className="t">{fmtDay(m.atIso)} {fmtTime(m.atIso)}</div>
                            </li>
                        ))}
                    </ul>
                    {soft(tr('Call'), `📞 ${HAQSETU_TOLLFREE.display}`, tr('Back'))}
                </div>
            )}

            {view === 'dialer' && (
                <div className="hq-view" key="dialer">
                    <div className="hq-os-head" style={{ fontSize: 13, color: '#a7adc2' }}>Dial</div>
                    <div className="hq-num" aria-live="polite">{digits || ' '}</div>
                    <div style={{ padding: '0 12px', fontSize: 12, color: '#a7adc2', textAlign: 'right' }}>
                        {digits.replace(/\D/g, '') === HAQSETU_TOLLFREE.digits ? 'HAQSETU Krishi Sahayata (toll-free)' : `HAQSETU: ${HAQSETU_TOLLFREE.display}`}
                    </div>
                    <div style={{ flex: 1 }} />
                    {soft('', tr('CALL'), tr('Clear'))}
                </div>
            )}

            {view === 'app' && (
                <div className="hq-view" key="app">
                    <div className="hq-os-head">{appMsg}</div>
                    <p style={{ padding: '10px 12px', fontSize: 13, color: '#a7adc2' }}>Not part of this demo. Press the red key for the home screen.</p>
                    <div style={{ flex: 1 }} />
                    {soft('', '', 'Back')}
                </div>
            )}
        </div>
    );
});

export default PhoneHome;
