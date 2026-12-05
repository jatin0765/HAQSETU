// Citizen-followable audit trail: the farmer can HEAR where his case stands (call key 2, SMS "STATUS").
// Built only from the case's own timeline, newest first, in plain Hindi / Odia. Never amounts, bank details,
// scheme status, officer names or anything the insurer has not decided. Pure and tested.
import type { CaseRecord } from './types';

const STEP_TEXT: Record<string, { hi: string; or: string }> = {
    CASE_CREATED: { hi: 'case khula', or: 'case khola gala' },
    DUPLICATE_REPORT_MATCHED: { hi: 'dobara aayi report purane case se jodi gayi', or: 'puna asithiba report purana case sahita joda gala' },
    CONSENT_B_GRANTED: { hi: 'aapne jaankari share karne ki anumati di', or: 'apana tathya share karibaku anumati dele' },
    DOSSIER_HANDED_TO_OFFICER: { hi: 'dossier officer ko bheja gaya', or: 'dossier officer nku pathaa gala' },
    TICKET_RECORDED: { hi: 'bima report darj hui', or: 'bima report darj hela' },
    CSC_IDENTITY_CHECKED: { hi: 'CSC ne pehchaan jaanchi', or: 'CSC parichaya jancha kale' },
    MARK_REVIEWED: { hi: 'officer ne case dekha', or: 'officer case dekhile' },
    PHOTO_CONFIRMED: { hi: 'zaroori photo mil gayi', or: 'darkari photo milila' },
    PHOTO_NOT_ACCEPTED: { hi: 'photo app se leni hogi', or: 'photo app re nebaku padiba' },
    CSC_VISIT_REQUESTED: { hi: 'CSC visit ka anurodh hua', or: 'CSC visit anurodha hela' },
    ESCALATE: { hi: 'case senior officer ko bheja gaya', or: 'case senior officer nku gala' },
    GUARDIAN_SMS_30H: { hi: 'yaad dilane ka SMS bheja gaya', or: 'mane pakaiba SMS pathaa gala' },
    GUARDIAN_VOICE_REMINDER_30H: { hi: 'yaad dilane ki chhoti call ki gayi', or: 'mane pakaiba chhota call kara gala' },
    GUARDIAN_CALL_48H: { hi: 'aapko yaad dilane ki call ki gayi', or: 'apananku mane pakaiba call kara gala' },
    GUARDIAN_UNCERTAIN_FLAG: { hi: 'tareekh pakki nahi, officer ko turant bataya gaya', or: 'tarikha thik nahin, officer nku turant jana gala' },
    GUARDIAN_DROUGHT_REVIEW: { hi: 'sookhe ka case officer dekhega', or: 'sukha case officer dekhibe' },
    GUARDIAN_STOPPED: { hi: 'report aur photo poore, reminder band', or: 'report o photo puro, reminder bandha' },
    CASE_CLOSED: { hi: 'officer ne case band kiya', or: 'officer case bandha kale' },
};

export interface Readout { lines: { hi: string; or: string }[]; nextStep: { hi: string; or: string } }

export function statusReadout(c: Pick<CaseRecord, 'timeline' | 'ticket' | 'photoDue' | 'status'>, max = 3): Readout {
    const lines = [...c.timeline].reverse().map((t) => STEP_TEXT[t.action]).filter((x): x is { hi: string; or: string } => !!x);
    const dedup = lines.filter((l, i) => lines.findIndex((m) => m.hi === l.hi) === i).slice(0, max);
    const filed = c.ticket.trim() !== '';
    const nextStep = c.status === 'CLOSED'
        ? { hi: 'Claim par faisla bima company karti hai.', or: 'Claim upare nirnaya bima company kare.' }
        : !filed
            ? { hi: 'Bima report abhi darj NAHI hui. CSC ya Saathi se milein, ya 14447 par call karein.', or: 'Bima report ebe darj HAIN nahin. CSC kimba Saathi nku bhetantu, kimba 14447 re call kara.' }
            : c.photoDue
                ? { hi: 'Zaroori photo abhi baaki hai. CSC ya Saathi se milein.', or: 'Darkari photo ebe baki. CSC kimba Saathi nku bhetantu.' }
                : { hi: 'Report poori hai. Faisla bima company karegi.', or: 'Report puro. Nirnaya bima company nebe.' };
    return { lines: dedup, nextStep };
}

export function readoutText(r: Readout, caseId: string, lang: 'hi' | 'or'): string {
    const steps = r.lines.map((l) => l[lang]);
    const head = lang === 'or' ? `Case ${caseId} ra sthiti.` : `Case ${caseId} ka haal.`;
    const body = steps.length ? (lang === 'or' ? ` Shesha kathaa: ${steps.join('; ')}.` : ` Aakhri kadam: ${steps.join('; ')}.`) : '';
    return `${head}${body} ${r.nextStep[lang]}`;
}
