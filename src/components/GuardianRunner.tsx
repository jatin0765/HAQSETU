// Background worker for the Deadline Guardian (deck step 6). Renders nothing. Every few seconds - and immediately when the
// demo clock moves or a case changes - it asks the Guardian to fire whatever ladder steps are due. Steps are idempotent, so
// running often is safe. Everything it does lands on the case timeline AND in the hash-chained audit log.
import { useEffect, useRef } from 'react';
import { useDemoState } from './DemoState';
import { listAllCases } from '../domain/caseStore';
import { ensureSeedCases } from '../domain/seed';
import { runGuardianForCase } from '../domain/guardian';

export default function GuardianRunner() {
    const { nowMs, clockOffsetHours, casesVersion, smsFails, farmerUnreachable, officerUnavailable, logAudit, bumpCases, auditLoaded } = useDemoState();
    const busy = useRef(false);
    const latest = useRef({ nowMs, smsFails, farmerUnreachable, officerUnavailable, logAudit, bumpCases });
    latest.current = { nowMs, smsFails, farmerUnreachable, officerUnavailable, logAudit, bumpCases };

    async function tick() {
        if (busy.current) return;
        busy.current = true;
        try {
            const L = latest.current;
            await ensureSeedCases();
            const all = await listAllCases();
            if (all.failed) return;
            let touched = false;
            for (const c of all.items) {
                const { events } = await runGuardianForCase(c, L.nowMs(), { smsFails: L.smsFails, farmerUnreachable: L.farmerUnreachable, officerUnavailable: L.officerUnavailable });
                for (const e of events) {
                    touched = true;
                    await L.logAudit('deadline-guardian', `GUARDIAN_${e.key}`, e.overdue ? 'OVERDUE_FIRED_AT_ONCE' : 'LADDER_STEP', `Case ${e.caseId}: ${e.detail}`);
                }
            }
            if (touched) L.bumpCases();
        } finally {
            busy.current = false;
        }
    }

    useEffect(() => {
        if (!auditLoaded) return; // audit chain must be loaded first so appended entries extend the stored chain
        tick();
        const id = window.setInterval(tick, 5000);
        return () => window.clearInterval(id);
    }, [auditLoaded]);
    useEffect(() => { if (auditLoaded) tick(); }, [clockOffsetHours, casesVersion, smsFails, farmerUnreachable, officerUnavailable]);
    return null;
}
