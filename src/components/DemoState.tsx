import { createContext, useContext, useState, ReactNode, useEffect, useRef } from 'react';
import { putPrivateItem, getPrivateItem } from '@root/platform/storage';
import { AuditEntry, appendAuditEntry } from './auditLog';

function readPref(name: string): string | null {
    try { return window.localStorage.getItem('hq-pref-' + name); } catch { return null; }
}

export type ThemeMode = 'light' | 'dark';
export type UiLanguage = 'en' | 'hi';

interface OfficerUser {
    name: string;
    badge: string;
    block: string;
}

const AUDIT_TABLE = 'haqsetu-audit-log';
const AUDIT_KEY = 'chain-v1';

interface DemoStateShape {
    sourceApiDown: boolean;
    setSourceApiDown: (v: boolean) => void;
    noisyAudio: boolean;
    setNoisyAudio: (v: boolean) => void;
    callDropped: boolean;
    setCallDropped: (v: boolean) => void;
    tiersDisagree: boolean;
    setTiersDisagree: (v: boolean) => void;
    smsFails: boolean;
    setSmsFails: (v: boolean) => void;
    officerUnavailable: boolean;
    setOfficerUnavailable: (v: boolean) => void;
    duplicateReport: boolean;
    setDuplicateReport: (v: boolean) => void;
    theme: ThemeMode;
    toggleTheme: () => void;
    uiLanguage: UiLanguage;
    setUiLanguage: (v: UiLanguage) => void;
    officer: OfficerUser | null;
    signInOfficer: (user: OfficerUser) => void;
    signOutOfficer: () => void;
    auditChain: AuditEntry[];
    logAudit: (actor: string, action: string, reasonCode: string, detail: string) => Promise<void>;
    auditLoaded: boolean;
    /** Demo clock: hours added to "now" so a judge can fast-forward and watch the 30/36/48/60/72 h ladder fire. */
    clockOffsetHours: number;
    setClockOffsetHours: (v: number) => void;
    nowMs: () => number;
    /** demo switch: the farmer does not pick up the 48 h call / hangs up */
    farmerUnreachable: boolean;
    setFarmerUnreachable: (v: boolean) => void;
    /** bumped whenever a background process (Deadline Guardian, SMS, sync) changed stored cases, so views refresh */
    casesVersion: number;
    bumpCases: () => void;
    /** Team-only tabs (demo script, voice pack recorder, speech test) are hidden from judges unless switched on. */
    showTeamTools: boolean;
    setShowTeamTools: (v: boolean) => void;
    /** PM-KISAN demo source: what the simulated status adapter returns, and from which tier. */
    pmkStatus: 'ekyc' | 'land' | 'bank' | 'name' | 'pending';
    setPmkStatus: (v: 'ekyc' | 'land' | 'bank' | 'name' | 'pending') => void;
    pmkTier: 1 | 2 | 3;
    setPmkTier: (v: 1 | 2 | 3) => void;
}

const DemoStateContext = createContext<DemoStateShape | undefined>(undefined);

export function DemoStateProvider({ children }: { children: ReactNode }) {
    const [sourceApiDown, setSourceApiDown] = useState(false);
    const [noisyAudio, setNoisyAudio] = useState(false);
    const [callDropped, setCallDropped] = useState(false);
    const [tiersDisagree, setTiersDisagree] = useState(false);
    const [smsFails, setSmsFails] = useState(false);
    const [officerUnavailable, setOfficerUnavailable] = useState(false);
    const [duplicateReport, setDuplicateReport] = useState(false);
    const [clockOffsetHours, setClockOffsetHours] = useState(0);
    const [farmerUnreachable, setFarmerUnreachable] = useState(false);
    const [casesVersion, setCasesVersion] = useState(0);
    const offsetRef = useRef(0);
    offsetRef.current = clockOffsetHours;
    const nowMs = () => Date.now() + offsetRef.current * 3600000;
    const bumpCases = () => setCasesVersion((v) => v + 1);
    const [pmkStatus, setPmkStatus] = useState<'ekyc' | 'land' | 'bank' | 'name' | 'pending'>('bank');
    const [pmkTier, setPmkTier] = useState<1 | 2 | 3>(1);
    const [showTeamTools, setShowTeamToolsState] = useState<boolean>(() => readPref('team') === '1');
    const setShowTeamTools = (v: boolean) => { setShowTeamToolsState(v); try { window.localStorage.setItem('hq-pref-team', v ? '1' : '0'); } catch { /* preference only */ } };
    const [theme, setTheme] = useState<ThemeMode>(() => (readPref('theme') === 'dark' ? 'dark' : 'light'));
    const [uiLanguage, setUiLanguage] = useState<UiLanguage>(() => (readPref('lang') === 'hi' ? 'hi' : 'en'));
    useEffect(() => {
        try { window.localStorage.setItem('hq-pref-theme', theme); window.localStorage.setItem('hq-pref-lang', uiLanguage); } catch { /* preference only */ }
        document.documentElement.lang = uiLanguage;
    }, [theme, uiLanguage]);
    const [officer, setOfficer] = useState<OfficerUser | null>(null);
    const [auditChain, setAuditChain] = useState<AuditEntry[]>([]);
    const [auditLoaded, setAuditLoaded] = useState(false);
    const chainRef = useRef<AuditEntry[]>([]);

    useEffect(() => {
        document.documentElement.style.colorScheme = theme;
    }, [theme]);

    useEffect(() => {
        (async () => {
            try {
                const stored = await getPrivateItem({ tableName: AUDIT_TABLE, key: AUDIT_KEY });
                if (stored) {
                    const parsed: AuditEntry[] = JSON.parse(stored.item.value);
                    chainRef.current = parsed;
                    setAuditChain(parsed);
                }
            } catch {
                // No prior chain, or storage unavailable — start fresh silently.
            } finally {
                setAuditLoaded(true);
            }
        })();
    }, []);

    function toggleTheme() {
        setTheme((t) => (t === 'light' ? 'dark' : 'light'));
    }
    function signInOfficer(user: OfficerUser) {
        setOfficer(user);
    }
    function signOutOfficer() {
        setOfficer(null);
    }

    async function logAudit(actor: string, action: string, reasonCode: string, detail: string) {
        const next = await appendAuditEntry(chainRef.current, actor, action, reasonCode, detail);
        chainRef.current = next;
        setAuditChain(next);
        try {
            await putPrivateItem({ tableName: AUDIT_TABLE, key: AUDIT_KEY, value: JSON.stringify(next) });
        } catch {
            // Persistence is best-effort for the demo; the in-memory chain still works this session.
        }
    }

    return (
        <DemoStateContext.Provider
            value={{
                sourceApiDown,
                setSourceApiDown,
                noisyAudio,
                setNoisyAudio,
                callDropped,
                setCallDropped,
                tiersDisagree,
                setTiersDisagree,
                smsFails,
                setSmsFails,
                officerUnavailable,
                setOfficerUnavailable,
                duplicateReport,
                setDuplicateReport,
                theme,
                toggleTheme,
                uiLanguage,
                setUiLanguage,
                showTeamTools,
                setShowTeamTools,
                pmkStatus, setPmkStatus, pmkTier, setPmkTier,
                officer,
                signInOfficer,
                signOutOfficer,
                auditChain,
                logAudit,
                auditLoaded,
                clockOffsetHours,
                setClockOffsetHours,
                nowMs,
                farmerUnreachable,
                setFarmerUnreachable,
                casesVersion,
                bumpCases,
            }}
        >
            {children}
        </DemoStateContext.Provider>
    );
}

export function useDemoState(): DemoStateShape {
    const ctx = useContext(DemoStateContext);
    if (!ctx) {
        throw new Error('useDemoState must be used within DemoStateProvider');
    }
    return ctx;
}
