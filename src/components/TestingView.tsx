import IntentEvalPanel from './IntentEvalPanel';
import { useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';
import { runRulesEngineTests, TestResult } from '../domain/rulesEngine.test';

export default function TestingView() {
    const { theme } = useDemoState();
    const p = getPalette(theme);
    const [results, setResults] = useState<TestResult[] | null>(null);
    const [running, setRunning] = useState(false);

    const styles: Record<string, React.CSSProperties> = {
        wrap: { display: 'flex', flexDirection: 'column', gap: '16px' },
        h2: { fontSize: '18px', fontWeight: 700, margin: 0, color: p.text },
        intro: { fontSize: '13px', color: p.textMuted, lineHeight: 1.6, margin: 0, maxWidth: '760px' },
        runBtn: {
            alignSelf: 'flex-start', padding: '10px 18px', borderRadius: '8px', border: 'none',
            backgroundColor: p.accent, color: p.accentText, fontSize: '13.5px', fontWeight: 700, cursor: 'pointer',
        },
        resultName: { fontSize: '12.5px', fontWeight: 700, color: p.text, flex: 1 },
        resultDetail: { fontSize: '12px', color: p.textFaint, fontFamily: 'monospace' },
        footerNote: { fontSize: '12px', color: p.textFaint, lineHeight: 1.5 },
    };

    function summaryStyle(allPassed: boolean): React.CSSProperties {
        return {
            fontSize: '14px', fontWeight: 700, padding: '10px 14px', borderRadius: '8px',
            backgroundColor: allPassed ? p.successBg : p.dangerBg, color: allPassed ? p.successText : p.dangerText,
        };
    }

    function resultRowStyle(passed: boolean): React.CSSProperties {
        return {
            display: 'flex', gap: '10px', padding: '9px 12px', borderRadius: '8px',
            backgroundColor: passed ? p.cardBg : p.dangerBg, border: `1px solid ${passed ? p.border : p.danger}`,
        };
    }

    function resultIconStyle(passed: boolean): React.CSSProperties {
        return { color: passed ? p.success : p.danger, fontWeight: 700, minWidth: '20px' };
    }

    async function handleRun() {
        setRunning(true);
        // The tests write real rows, so put this browser's demo data back exactly as it was afterwards.
        const keys = () => Object.keys(window.localStorage).filter((key) => key.startsWith('haqsetu:'));
        const before = new Map(keys().map((key) => [key, window.localStorage.getItem(key)!]));
        let r: TestResult[] = [];
        try {
            r = await runRulesEngineTests();
        } finally {
            keys().filter((key) => !before.has(key)).forEach((key) => window.localStorage.removeItem(key));
            before.forEach((value, key) => window.localStorage.setItem(key, value));
        }
        setResults(r);
        setRunning(false);
    }

    const allPassed = results ? results.every((r) => r.passed) : null;
    const passCount = results ? results.filter((r) => r.passed).length : 0;

    return (
        <div style={styles.wrap}>
            <div>
                <h2 style={styles.h2}>Rules engine &amp; dedup tests</h2>
                <p style={styles.intro}>
                    These assertions run for real, against the actual <code>evaluateCoverage</code>, case-ID and
                    dedup-key functions this build uses — not narrated text. Press Run to execute them live and see
                    exactly which pass.
                </p>
            </div>

            <button style={styles.runBtn} onClick={handleRun} disabled={running}>
                {running ? 'Running…' : results ? '↻ Run again' : '▸ Run test suite'}
            </button>

            {results && (
                <>
                    <div style={summaryStyle(!!allPassed)}>
                        {allPassed ? '✓' : '✗'} {passCount} / {results.length} assertions passed
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {results.map((r) => (
                            <div key={r.name} style={resultRowStyle(r.passed)}>
                                <span style={resultIconStyle(r.passed)}>{r.passed ? '✓' : '✗'}</span>
                                <span style={styles.resultName}>{r.name}</span>
                                <span style={styles.resultDetail}>{r.detail}</span>
                            </div>
                        ))}
                    </div>
                </>
            )}

            <IntentEvalPanel />

            <p style={styles.footerNote}>
                Covers: coverage verdicts (covered/area-based/pending/conflicting), the Q3 harvest-status rule, plot-matching,
                source-down handling, tier-conflict detection, paddy inundation, lightning fire and landslide/cloudburst as localised perils, true determinism (same input AND a fixed clock twice → a
                byte-for-byte identical result object, not just the verdict), the case dedup key, Case ID
                formatting, phone masking, real consent-ledger enforcement — all 4 scopes (A lookup, B sharing, C Saathi view, D family SMS) are checked
                and tested independently, so granting one never grants another, and the Farmer call flow
                genuinely blocks dossier sharing and gates the Saathi's view on them — the store-read result
                shape carrying an explicit empty-vs-failure distinction instead of collapsing both to the same
                array, and the AI free-text extraction's date-mapping helper. What this does <em>not</em> cover:
                the actual live AI model call (<code>extractFromFreeText</code>) is a genuine network call, not
                exercised here on every test run — see it run for real on the Farmer call tab's "describe it in
                your own words" step. Also not covered in this sandbox: load testing against 20,000 synthetic
                farmers, real speech recognition accuracy, and live telephony API latency — those need real
                network access this environment does not provide. See "System &amp; measures" for exactly what
                is and isn't real here.
            </p>
        </div>
    );
}
