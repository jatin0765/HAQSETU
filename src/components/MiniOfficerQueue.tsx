// The officer's queue, live, right beside the farmer's phone: the moment a call opens a case, it appears here.
import { useEffect, useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { listAllCases } from '../domain/caseStore';
import { sortQueue, effectiveStatus, hoursSince } from '../domain/guardian';
import type { CaseRecord } from '../domain/types';

const STATUS: Record<string, { en: string; hi: string; tone: 'red' | 'amber' | 'green' | 'grey' }> = {
    AT_RISK: { en: 'At risk', hi: 'जोखिम', tone: 'red' }, UNCERTAIN: { en: 'Uncertain', hi: 'अनिश्चित', tone: 'amber' }, PHOTO_DUE: { en: 'Photo due', hi: 'फोटो बाकी', tone: 'amber' },
    COMPLETE: { en: 'Complete', hi: 'पूरा', tone: 'green' }, WINDOW_PASSED: { en: '72 h passed', hi: '72 घंटे पार', tone: 'red' }, CLOSED: { en: 'Closed', hi: 'बंद', tone: 'grey' },
};

export default function MiniOfficerQueue() {
    const { theme, uiLanguage, casesVersion, nowMs } = useDemoState();
    const p = getPalette(theme);
    const x = (en: string, hi: string) => (uiLanguage === 'hi' ? hi : en);
    const [cases, setCases] = useState<CaseRecord[]>([]);
    useEffect(() => {
        let alive = true;
        const load = () => void listAllCases().then((r) => { if (alive) setCases(r.items); });
        load();
        const t = window.setInterval(load, 2500);
        return () => { alive = false; window.clearInterval(t); };
    }, [casesVersion]);
    const now = nowMs();
    const isFresh = (c: CaseRecord) => now - new Date(c.createdAtIso).getTime() < 3 * 60000 && c.channel !== 'seed';
    // A case the farmer just opened is pinned on top so the hand-off is visible at once; the rest keep the officer's order.
    const ordered = sortQueue(cases, now);
    const top = [...ordered.filter(isFresh), ...ordered.filter((c) => !isFresh(c))].slice(0, 4);
    const tone = (t: string) => (t === 'red' ? [p.dangerBg, p.dangerText] : t === 'amber' ? [p.infoBg, p.infoText] : t === 'green' ? [p.successBg, p.successText] : [p.bgSunken, p.textMuted]);
    return (
        <section aria-label="Officer queue" style={{ background: p.cardBg, border: `1px solid ${p.border}`, borderRadius: 14, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', background: p.headerBg, color: p.headerText }}>
                <b style={{ fontSize: 13 }}>🗂 {x('Officer queue · live', 'अधिकारी की कतार · लाइव')}</b>
                <button onClick={() => window.dispatchEvent(new CustomEvent('haqsetu:goto-tab', { detail: 'dashboard' }))}
                    style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, border: `1px solid ${p.headerTextMuted}`, background: 'transparent', color: p.headerText, borderRadius: 8, padding: '4px 8px', cursor: 'pointer' }}>
                    {x('Open dashboard →', 'डैशबोर्ड खोलें →')}
                </button>
            </div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 6 }}>
                {top.map((c) => {
                    const st = STATUS[effectiveStatus(c, now)] ?? STATUS.AT_RISK;
                    const [bg, fg] = tone(st.tone);
                    const fresh = isFresh(c);
                    const left = Math.round(72 - hoursSince(c.statedEventIso, now));
                    return (
                        <li key={c.caseId} className={fresh ? 'hq-q-new' : ''} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 8px', borderRadius: 10, fontSize: 12.5, color: p.text, background: fresh ? p.infoBg : 'transparent' }}>
                            <b style={{ minWidth: 62 }}>{c.caseId}</b>
                            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: p.textMuted }}>{c.peril.replace(/_/g, ' ')} · {c.ticket ? x('ticket ✓', 'टिकट ✓') : x('no ticket', 'टिकट नहीं')}{c.dateCertainty === 'certain' && st.tone !== 'green' ? ` · ${left > 0 ? `${left} h` : '—'}` : ''}</span>
                            {fresh && <span style={{ fontSize: 12, fontWeight: 800, color: p.accent }}>NEW</span>}
                            <span style={{ fontSize: 12, fontWeight: 800, padding: '2px 7px', borderRadius: 999, background: bg, color: fg }}>{x(st.en, st.hi)}</span>
                        </li>
                    );
                })}
                {top.length === 0 && <li style={{ padding: 8, fontSize: 12.5, color: p.textMuted }}>{x('No cases yet.', 'अभी कोई केस नहीं।')}</li>}
            </ul>
        </section>
    );
}
