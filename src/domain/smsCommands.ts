// SMS-only commands (deck: "Designed: SMS commands ... Only a 2G call and SMS for the farmer"). A farmer with no data and
// no ability to talk can still text the HAQSETU short code. Plain keyword commands, no LLM.
//   HAQ <what> [<when>]  e.g. "HAQ OLE KAL"   -> opens a case (L1, marked UNVERIFIED if the number is not registered)
//   STATUS [HQ-1234]                          -> where the case stands. Registered number only. NEVER amounts, bank or scheme status.
//   STOP                                      -> withdraws consent; outreach and consent-based use stop; non-required data erased
//   HELP                                      -> the command list
// Every reply says "NOT filed" until a person has recorded a ticket.
import { statusReadout } from './statusReadout';
import { parseIntentKeywords } from './keywordIntent';
import { submitEventReport, listAllCases } from './caseStore';
import { withdrawAndErase, withdrawalAuditText } from './withdrawal';
import { RAMESH, resolveCaller } from './helpdesk';
import { queueFarmerSms } from './farmerSms';
import { maskPhone, Peril, phoneKey, istStartOfDayIso } from './types';
import { recordConsent, farmerContactAllowed } from './consentLedger';
import { bookCallback } from './outreach';

export const REGISTERED_DEMO_PHONE = '9876543210';
export const DEMO_FARMER_ID = RAMESH.farmerId;
export const DEMO_POLICY = RAMESH.policyRef;
export const DEMO_SURVEYS = RAMESH.plots.map((p) => p.surveyNumber);

export type SmsCommand =
    | { kind: 'REPORT'; peril: Peril; daysAgo: number | null }
    | { kind: 'STATUS'; caseId: string | null }
    | { kind: 'STOP' }
    | { kind: 'CONSENT' }
    | { kind: 'HELP' }
    | { kind: 'UNKNOWN' };

export function parseSmsCommand(text: string): SmsCommand {
    const t = text.trim().toUpperCase();
    if (!t) return { kind: 'UNKNOWN' };
    const first = t.split(/\s+/)[0];
    if (first === 'STOP' || first === 'ROKO') return { kind: 'STOP' };
    if (first === 'HELP' || first === 'MADAD') return { kind: 'HELP' };
    if (first === 'HAAN' || first === 'HAN' || first === 'YES' || first === 'HA') return { kind: 'CONSENT' };
    if (first === 'STATUS') {
        const m = t.match(/HQ-?\d{3,5}/);
        return { kind: 'STATUS', caseId: m ? m[0].replace(/^HQ-?/, 'HQ-') : null };
    }
    if (first === 'HAQ') {
        const intent = parseIntentKeywords(t.replace(/^HAQ\s*/, ''));
        return { kind: 'REPORT', peril: intent.peril, daysAgo: intent.daysAgo };
    }
    return { kind: 'UNKNOWN' };
}

export interface SmsReply { hi: string; or: string; en: string }

export const HELP_REPLY: SmsReply = {
    hi: 'HAQSETU: Nuksan batane ke liye likhein HAQ OLE KAL (ole/paani/jaanwar/aag/sookha; aaj/kal/parso). Haal jaanne ke liye STATUS. Reminder ki anumati ke liye HAAN. Rokne ke liye STOP. Hum OTP/PIN nahi maangte.',
    or: 'HAQSETU: Khyati janaibaku likhantu HAQ SHILA GATAKALI. Sthiti pain STATUS. Reminder anumati pain HAAN. Bandha karibaku STOP. Ame OTP/PIN magu nahun.',
    en: 'To report damage text: HAQ HAIL KAL (hail/water/animal/fire/drought; today/kal/parso). For status text STATUS. To allow reminders text HAAN. To stop text STOP. We never ask for OTP/PIN.',
};

export interface SmsHandled {
    reply: SmsReply;
    caseId?: string;
    action: string;
    detail: string;
}

/** Runs one incoming SMS end to end against the real case store. `smsFails` mirrors the demo gateway-failure switch. */
export async function handleIncomingSms(from: string, text: string, opts: { smsFails?: boolean; nowMs?: number } = {}): Promise<SmsHandled> {
    const cmd = parseSmsCommand(text);
    const masked = maskPhone(from);
    // Identity on the FULL number: a different number that shares the last 4 digits is a stranger.
    const caller = resolveCaller(from);
    const registered = caller !== null;
    const farmerId = caller ? caller.farmerId : `UNVERIFIED-${phoneKey(from)}`;
    const now = opts.nowMs ?? Date.now();

    if (cmd.kind === 'HELP' || cmd.kind === 'UNKNOWN') {
        return { reply: HELP_REPLY, action: cmd.kind === 'HELP' ? 'HELP' : 'UNKNOWN_COMMAND', detail: 'Command list sent (unknown text never opens a case)' };
    }
    if (cmd.kind === 'STOP') {
        if (!registered) {
            return { reply: { hi: 'HAQSETU: Yeh number registered nahi hai. Registered number se STOP bhejein.', or: 'HAQSETU: Ei number registered nuhen. Registered number re STOP pathantu.', en: 'This number is not registered. Send STOP from the registered number.' }, action: 'STOP_REJECTED', detail: 'STOP from an unregistered number — nothing changed' };
        }
        const w = await withdrawAndErase(farmerId, masked, 'hi', 'sms_stop');
        if (!w.ok) {
            return {
                reply: { hi: 'HAQSETU: Anumati abhi save nahi ho payi. Aapse koi call ya SMS nahi hoga. Insaan se baat: 1800-000-4247.', or: 'HAQSETU: Anumati ebe save hei parila nahin. Apananku kounasi call kimba SMS hebani. Manisha sahita katha: 1800-000-4247.', en: 'Your withdrawal could not be saved yet. You will get no call or SMS. Talk to a person: 1800-000-4247.' },
                action: 'CONSENT_WITHDRAW_FAILED',
                detail: withdrawalAuditText(w),
            };
        }
        return {
            reply: { hi: 'HAQSETU: Anumati wapas li gayi. Ab aapko HAQSETU ke outreach call/SMS nahi aayenge. Kanoon se zaroori record rakhe jaate hain.', or: 'HAQSETU: Anumati phera nei jaichi. Aau outreach call/SMS asibani. Aainata darkari record rakha jae.', en: 'Consent withdrawn. HAQSETU outreach calls/SMS stop. Records that the law requires are kept.' },
            action: 'CONSENT_WITHDRAWN_SMS_STOP',
            detail: withdrawalAuditText(w),
        };
    }
    if (cmd.kind === 'CONSENT') {
        if (!registered) {
            return { reply: { hi: 'HAQSETU: Yeh number registered nahi hai. Anumati registered number se HAAN bhej kar dein, ya CSC par.', or: 'HAQSETU: Ei number registered nuhen. Registered number ru HAAN pathai anumati diantu, kimba CSC re.', en: 'This number is not registered. Give consent by texting HAAN from the registered number, or at a CSC.' }, action: 'CONSENT_REJECTED_UNREGISTERED', detail: 'HAAN from an unregistered number: nothing recorded' };
        }
        await recordConsent(farmerId, 'A', 'granted', 'hi', 'sms HAAN');
        return { reply: { hi: 'HAQSETU: Anumati mili. Ab HAQSETU aapko report ki yaad dilane ke liye SMS/call karega. Rokne ke liye STOP likhein.', or: 'HAQSETU: Anumati milila. Ebe HAQSETU apananku report mane karaibaku SMS/call kariba. Bandha karibaku STOP likhantu.', en: 'Consent received. HAQSETU will now send reminders by SMS/call. Text STOP to end them.' }, action: 'CONSENT_GIVEN_SMS', detail: 'Consent A (lookup and reminders) recorded from the registered number by SMS' };
    }
    if (cmd.kind === 'STATUS') {
        if (!registered) {
            return { reply: { hi: 'HAQSETU: Haal sirf registered number par bataya jata hai. Registered number se try karein ya CSC se milein.', or: 'HAQSETU: Sthiti kebal registered number re kahajae. CSC nku bhetantu.', en: 'Status is only given to the registered number. Try from that number or meet your CSC.' }, action: 'STATUS_REFUSED_UNREGISTERED', detail: 'Status refused: number not registered (L1 may report an event but not hear status)' };
        }
        const all = await listAllCases();
        const mine = all.items.filter((c) => c.farmerId === farmerId && (!cmd.caseId || c.caseId === cmd.caseId));
        const c = mine.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))[0];
        if (!c) return { reply: { hi: 'HAQSETU: Is number par koi case nahi mila. Nuksan batane ke liye HAQ likhein.', or: 'HAQSETU: Ei number re kaunasi case milila nahin. HAQ likhantu.', en: 'No case found for this number. Text HAQ to report damage.' }, action: 'STATUS_NO_CASE', detail: 'No case for this number' };
        const filed = c.ticket.trim() !== '';
        const en = filed
            ? `${c.caseId}: report FILED (ticket ${c.ticket}). ${c.photoDue ? 'Required photo still pending.' : 'Required photo recorded.'} The insurer decides the claim.`
            : `${c.caseId}: case opened. Insurance report is NOT filed yet. Meet your CSC/Saathi or call 14447.`;
        const hi = filed
            ? `HAQSETU: ${c.caseId}: report darj (ticket ${c.ticket}). ${c.photoDue ? 'Zaroori photo baaki hai.' : 'Zaroori photo mil gayi.'} Faisla bima company karti hai.`
            : `HAQSETU: ${c.caseId}: case khula hai. Bima report abhi darj NAHI hui. CSC/Saathi se milein ya 14447 par call karein.`;
        // Citizen-followable trail: the last steps of his own case, in plain words (statusReadout.ts).
        const ro = statusReadout(c);
        const trailHi = ro.lines.length ? ` Aakhri kadam: ${ro.lines.map((l) => l.hi).join('; ')}.` : '';
        const trailOr = ro.lines.length ? ` Shesha kathaa: ${ro.lines.map((l) => l.or).join('; ')}.` : '';
        const orBase = filed
            ? `HAQSETU: ${c.caseId}: report darj hela (ticket ${c.ticket}). ${c.photoDue ? 'Darkari photo baki achhi.' : 'Darkari photo milila.'} Nirnaya bima company nebe.`
            : `HAQSETU: ${c.caseId}: case kholagala. Bima report ebe darj hoini. CSC/Saathi nku bhetantu kimba 14447 ku call karantu.`;
        return { reply: { hi: hi + trailHi, or: orBase + trailOr, en }, caseId: c.caseId, action: 'STATUS_REPLY', detail: `Status given for ${c.caseId} (category only — never amounts, bank or scheme status)` };
    }
    // REPORT
    const daysAgo = cmd.daysAgo;
    const certain = daysAgo !== null;
    const statedMs = certain ? Date.parse(istStartOfDayIso(now, daysAgo as number)) : now - 100 * 3600000;
    const res = await submitEventReport({
        // Caller-ID lookup: a known farmer reports against his own policy; an unregistered number never borrows one.
        farmerId,
        farmerMaskedPhone: masked,
        policyRef: caller?.policyRef ?? '',
        surveyNumber: caller?.plots[0]?.surveyNumber ?? '',
        plotId: caller ? 'Plot 1' : 'unknown',
        enrolledSurveyNumbers: caller ? caller.plots.map((p) => p.surveyNumber) : [],
        peril: cmd.peril,
        statedEventIso: new Date(statedMs).toISOString(),
        dateCertainty: certain ? 'certain' : 'uncertain',
        datePrecision: certain ? 'day' : undefined,
        block: 'Kendrapara Block 4',
        language: 'hi',
        channel: 'sms',
        unverifiedReporter: !registered,
        smsFails: opts.smsFails,
    });
    const id = res.caseRecord.caseId;
    const uncertainNote = certain ? '' : ' Date not given: an officer is told at once and a person will call you.';
    const en = `Your report is noted, ${id}. The insurance report is NOT filed yet. Meet your CSC/Saathi or call 14447. Never share OTP/PIN.${uncertainNote}${registered ? '' : ' (Reported from an unregistered number: marked unverified.)'}`;
    // An SMS-only farmer can allow reminders by SMS (otherwise fail-closed consent means no reminder can reach him).
    const askConsent = registered && !(await farmerContactAllowed(farmerId));
    const hi = `HAQSETU: Baat note hui, ${id}. Bima report abhi darj NAHI hui. CSC/Saathi se milein ya 14447 par call karein. OTP/PIN na batayein.${certain ? '' : ' Tareekh pata nahi: officer ko turant bataya gaya.'}${askConsent ? ' Yaad dilane ke liye HAAN likh kar bhejein.' : ''}`;
    const or = `HAQSETU: Katha note hela, ${id}. Bima report ebe darj hoini. CSC/Saathi nku bhetantu kimba 14447 ku call karantu. OTP/PIN kahibe nahin.${certain ? '' : ' Tarikha jana nahin: officer nku turanta janagala.'}${askConsent ? ' Mane karaibaku HAAN likhi pathantu.' : ''}`;
    if (!certain) await bookCallback({ maskedPhone: masked, farmerId, reason: 'FARMER_ASKED', caseId: id, note: 'SMS report without a date — human callback to establish the event date' });
    return { reply: { hi, or, en: en + (askConsent ? ' Text HAAN to allow reminders.' : '') }, caseId: id, action: res.wasExistingCase ? 'SMS_REPORT_DUPLICATE_REUSED' : 'SMS_REPORT_CASE_OPENED', detail: `Case ${id} ${res.wasExistingCase ? 'reused (same policy+plot+date+peril)' : 'opened'} from SMS · peril ${cmd.peril} · ${registered ? 'registered number' : 'UNREGISTERED number — marked unverified'}` };
}

/** Queues the reply into the SMS outbox too (so the demo handset's inbox shows it when the sender is the demo farmer). */
export async function queueCommandReply(masked: string, reply: SmsReply, caseId: string, smsFails?: boolean) {
    return queueFarmerSms({ kind: 'COMMAND_REPLY', caseId: caseId || 'HELP', farmerMaskedPhone: masked, language: 'hi', custom: { hi: reply.hi, or: reply.or, en: reply.en }, simulateFailure: smsFails });
}
