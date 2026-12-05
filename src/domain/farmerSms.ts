// Farmer-facing SMS outbox. When an officer acts on a case (review, photo confirmed, CSC visit,
// closure) the farmer must hear about it on their own phone — not only see it in the officer's
// timeline. Messages are persisted through the same store as cases, so they survive a refresh and
// show up on the Farmer-call tab's SMS inbox.
//
// Honesty rules kept from the rest of HAQSETU:
//  - HAQSETU never approves or rejects a claim and never promises payment. A closure SMS says the
//    CASE was closed and quotes the officer's documented outcome; the insurer decides the claim.
//  - No real SMS gateway exists in this build: delivery is SIMULATED (the demo "SMS delivery
//    failure" switch makes it FAIL, and that failure is recorded, never hidden).
//  - Odia lines are romanised drafts for native-speaker review before any real deployment.
import { putPrivateItem, listPrivateItems } from '@root/platform/storage';

const SMS_TABLE = 'haqsetu-farmer-sms-v1';
export const SMS_CHANGED_EVENT = 'haqsetu:sms-changed';

export type SmsKind =
    | 'DOSSIER_REVIEWED' | 'PHOTO_CONFIRMED' | 'CSC_VISIT_REQUESTED' | 'CASE_CLOSED'
    // deck "SMS HE GETS": before filing, and the 30 h reminder (two variants)
    | 'CASE_OPENED_NOT_FILED' | 'REMINDER_30H_NOT_FILED' | 'REMINDER_30H_PHOTO_DUE'
    | 'REPORT_COMPLETE' | 'DISTRUST_FOLLOWUP' | 'CALLBACK_BOOKED' | 'COMMAND_REPLY'
    // helpline features: end-of-call summary, family copy (consent D), CSC / Saathi visit booked, person to call back
    | 'CALL_SUMMARY' | 'FAMILY_COPY' | 'VISIT_BOOKED' | 'HUMAN_CALLBACK'
    // the first thing a farmer gets when an official alert hits his block
    | 'ALERT_INFO'
    | 'PEST_ALERT';
export type SmsDelivery = 'DELIVERED' | 'FAILED';

export interface FarmerSms {
    smsId: string;
    caseId: string;
    farmerMaskedPhone: string;
    /** Whose data this SMS is (a family copy goes to another phone but belongs to the farmer). */
    farmerId?: string;
    kind: SmsKind;
    atIso: string;
    delivery: SmsDelivery;
    language: 'hi' | 'or'; // language the farmer chose on the call
    read: boolean;
    textHi: string;
    textOr: string;
    textEn: string; // plain-English gloss shown under the farmer's-language text
}

export interface SmsTemplateInput {
    kind: SmsKind;
    caseId: string;
    closureOutcome?: string;
    /** VISIT_BOOKED / HUMAN_CALLBACK: the slot in words; FAMILY_COPY: farmer's name. */
    detail?: string;
    /** COMMAND_REPLY only: the reply text built by the SMS-command handler. */
    custom?: { hi: string; or: string; en: string };
}

/** Words that must NEVER appear in a HAQSETU SMS (deck: "SMS never carries amounts, bank details or scheme status"). */
export const SMS_FORBIDDEN = [/₹|rs\.?\s?\d|rupee/i, /\b(account|a\/c|ifsc|upi|otp is|pin is)\b\s*(no|number)?\s*[:\-]?\s*\d/i, /instal?lment (paid|released|credited)/i];
export function smsIsSafe(text: string): boolean {
    return !SMS_FORBIDDEN.some((r) => r.test(text));
}

/** Pure function — builds the three renderings of a status SMS. Unit-testable, no storage. */
export function buildStatusSms(input: SmsTemplateInput): { textHi: string; textOr: string; textEn: string } {
    const { caseId } = input;
    switch (input.kind) {
        case 'COMMAND_REPLY':
            return input.custom
                ? { textHi: input.custom.hi, textOr: input.custom.or, textEn: input.custom.en }
                : { textHi: 'HAQSETU', textOr: 'HAQSETU', textEn: 'HAQSETU' };
        case 'CASE_OPENED_NOT_FILED':
            return {
                textHi: `HAQSETU: Baat note hui, ${caseId}. Bima report abhi darj NAHI hui. CSC/Saathi se milein ya 14447 par call karein. OTP/PIN na batayein.`,
                textOr: `HAQSETU: Katha note hela, ${caseId}. Bima report ebe darj HAIN nahin. CSC/Saathi nku bhetantu kimba 14447 re call kara. OTP/PIN kahant nahin.`,
                textEn: `Your report is noted, ${caseId}. The insurance report is NOT filed yet. Meet your CSC/Saathi or call 14447. Never share OTP/PIN.`,
            };
        case 'REMINDER_30H_PHOTO_DUE':
            return {
                textHi: `HAQSETU: ${caseId} ki bima report ADHOORI hai. Zaroori photo baaki hai. Aaj hi CSC/Saathi se milein.`,
                textOr: `HAQSETU: ${caseId} ra bima report ADHURA achhi. Darkari photo baki achhi. Aji CSC/Saathi nku bhetantu.`,
                textEn: `${caseId}: your insurance report is INCOMPLETE. The required photo is still pending. Meet your CSC/Saathi today.`,
            };
        case 'REMINDER_30H_NOT_FILED':
            return {
                textHi: `HAQSETU: ${caseId} ki bima report abhi darj NAHI hui. 72 ghante ki seema paas aa rahi hai. Aaj hi CSC/Saathi se milein ya 14447 par call karein.`,
                textOr: `HAQSETU: ${caseId} ra bima report ebe darj HAIN nahin. 72 ghanta seema nikate. Aji CSC/Saathi nku bhetantu kimba 14447 re call kara.`,
                textEn: `${caseId}: the insurance report is still NOT filed. The 72-hour limit is near. Meet your CSC/Saathi today or call 14447.`,
            };
        case 'REPORT_COMPLETE':
            return {
                textHi: `HAQSETU: ${caseId} ki report aur zaroori photo darj ho gayi hai. Bima company jaanch karke faisla karegi.`,
                textOr: `HAQSETU: ${caseId} ra report o darkari photo darj heigala. Bima company jancha kari nirnaya nebe.`,
                textEn: `${caseId}: your report and the required photo are recorded. The insurer will assess and decide.`,
            };
        case 'DISTRUST_FOLLOWUP':
            return {
                textHi: `HAQSETU (registered sender): Humne aapko call kiya tha. Hum kabhi OTP, PIN ya bank details nahi maangte. Chahein to call kaat kar seedha 14447 par call karein. CSC se milne ka anurodh darj hai. Case ${caseId}.`,
                textOr: `HAQSETU (registered sender): Ame apananku call karithile. Ame kebe OTP, PIN kimba bank bibaran magu nahun. Chahile call kati 14447 re call kara. CSC bhet pain anurodha darj achhi. Case ${caseId}.`,
                textEn: `We called you. We never ask for OTP, PIN or bank details. You may hang up and call 14447 yourself. A CSC visit has been requested. Case ${caseId}.`,
            };
        case 'ALERT_INFO':
            return {
                textHi: `HAQSETU (Krishi Sahayata): Aapke block ${input.detail ?? ''} mein bemausam baarish ki sarkari chetavani hai. Fasal ko nuksan ho to 72 ghante ke andar bima report zaroori hai. HAQSETU par muft call karein: 1800-000-4247, ya missed call dein, hum wapas call karenge. Hum report karwane aur yaad dilane mein madad karte hain. Hum kabhi OTP, PIN ya bank details nahi maangte.`,
                textOr: `HAQSETU (Krushi Sahayata): Apananka block ${input.detail ?? ''} re asamaya barsa sarakari chetavani achhi. Fasal kshati hele 72 ghanta bhitare bima report darkar. HAQSETU ku mukta call karantu: 1800-000-4247, kimba missed call diantu, ame phera call karibu. Ame kebe OTP, PIN kimba bank bibaran magu nahun.`,
                textEn: `Official unseasonal-rain alert for your block ${input.detail ?? ''}. If your crop is damaged, the insurance report is needed within 72 hours. Call HAQSETU free on 1800-000-4247 (demo number) or give a missed call and we will call back. We help you report and remind you. We never ask for OTP, PIN or bank details.`,
            };
        case 'PEST_ALERT':
            // Pest/disease risk notice: points to advice (Kisan Call Centre / block agriculture officer); no pesticide
            // names or doses; opens no case and starts no clock.
            return {
                textHi: `HAQSETU (Krishi Sahayata): Aapke block ${input.detail ?? ''} mein keet ya rog ka khatra bataya gaya hai. Salah ke liye Kisan Call Centre 1800-180-1551 ya block krishi adhikari se baat karein. Fasal kharab ho to HAQSETU par muft call karein: 1800-000-4247. Hum kabhi OTP, PIN ya bank details nahi maangte.`,
                textOr: `HAQSETU (Krushi Sahayata): Apananka block ${input.detail ?? ''} re poka kimba roga bipada janagala. Paramarsa pain Kisan Call Centre 1800-180-1551 kimba block krushi adhikari nku jogajog karantu. Fasal kshati hele HAQSETU ku mukta call karantu: 1800-000-4247. Ame kebe OTP, PIN kimba bank bibaran magu nahun.`,
                textEn: `Pest or disease risk reported for your block ${input.detail ?? ''}. For advice call the Kisan Call Centre 1800-180-1551 or your block agriculture officer. If your crop is damaged, call HAQSETU free on 1800-000-4247 (demo number). We never ask for OTP, PIN or bank details.`,
            };
        case 'CALL_SUMMARY':
            return {
                textHi: `HAQSETU: Case ${caseId}. Bima report abhi darj NAHI hui. Nazdeeki CSC: Raghunathpur, Panchayat Bhawan (10-5, Som-Shani). Zameen aur policy record se jaanch li gayi; sirf Aadhaar card layein. Ya 14447 par call karein. OTP/PIN kisi ko na batayein.`,
                textOr: `HAQSETU: Case ${caseId}. Bima report ebe darj HAIN nahin. Nikata CSC: Raghunathpur, Panchayat Bhawan (10-5). Jami o policy record ru jancha hela; kebala Aadhaar card nebe. Kimba 14447 re call kara. OTP/PIN kahaku kahantu nahin.`,
                textEn: `Case ${caseId}. The insurance report is NOT filed yet. Nearest CSC: Raghunathpur, Panchayat Bhawan (10-5, Mon-Sat). Land and policy were verified from the records; carry only your Aadhaar card. Or call 14447. Never share OTP/PIN.`,
            };
        case 'FAMILY_COPY':
            return {
                textHi: `HAQSETU: ${input.detail ?? 'Aapke parivaar'} ji ne fasal nuksan ka case ${caseId} khola hai. Bima report abhi darj NAHI hui. Unhe CSC ya 14447 tak pahunchne mein madad karein. HAQSETU kabhi OTP/PIN nahi maangta.`,
                textOr: `HAQSETU: ${input.detail ?? 'Apananka paribara'} ji fasal kshati case ${caseId} kholichhanti. Bima report ebe darj HAIN nahin. Tanku CSC kimba 14447 jae sahayata karantu. HAQSETU kebe OTP/PIN magena.`,
                textEn: `${input.detail ?? 'Your family member'} opened crop-loss case ${caseId}. The insurance report is NOT filed yet. Please help them reach the CSC or 14447. HAQSETU never asks for OTP/PIN.`,
            };
        case 'VISIT_BOOKED':
            return {
                textHi: `HAQSETU: Visit book hua: ${input.detail ?? ''}. Raghunathpur CSC, Panchayat Bhawan. Sirf Aadhaar card layein; zameen aur policy record se jaanch li gayi. Case ${caseId}.`,
                textOr: `HAQSETU: Bhet book hela: ${input.detail ?? ''}. Raghunathpur CSC, Panchayat Bhawan. Kebala Aadhaar card nebe; jami o policy record ru jancha hela. Case ${caseId}.`,
                textEn: `Visit booked: ${input.detail ?? ''}. Raghunathpur CSC, Panchayat Bhawan. Carry only your Aadhaar card; land and policy were verified from the records. Case ${caseId}.`,
            };
        case 'HUMAN_CALLBACK':
            return {
                textHi: `HAQSETU: Ek vyakti aapko ${input.detail ?? 'jaldi'} call karega. Hum kabhi OTP/PIN nahi maangte. Case ${caseId}.`,
                textOr: `HAQSETU: Jane byakti apananku ${input.detail ?? 'shighra'} call karibe. Ame kebe OTP/PIN magu nahun. Case ${caseId}.`,
                textEn: `A person will call you back (${input.detail ?? 'soon'}). We never ask for OTP/PIN. Case ${caseId}.`,
            };
        case 'CALLBACK_BOOKED':
            return {
                textHi: `HAQSETU: Aapki baat poori nahi ho payi. Hum aapko dobara call karenge. Case ${caseId}. OTP/PIN kisi ko na batayein.`,
                textOr: `HAQSETU: Apananka katha sarila nahin. Ame phera call karibu. Case ${caseId}. OTP/PIN kahaku kahantu nahin.`,
                textEn: `Our conversation was not completed. We will call you back. Case ${caseId}. Never share OTP/PIN.`,
            };
        case 'CASE_CLOSED': {
            const outcome = (input.closureOutcome ?? '').trim() || 'No outcome documented';
            return {
                textHi: `HAQSETU: Aapka Case ${caseId} officer ne band kar diya hai. Officer ka note: ${outcome}. Bima claim par faisla bima company karti hai, HAQSETU nahi. Sawal ho to CSC ya 14447 par sampark karein.`,
                textOr: `HAQSETU: Apananka Case ${caseId} officer bandha kari dele. Officer nka note: ${outcome}. Bima claim upare nirnaya bima company kare, HAQSETU nuhen. Prashna thile CSC kimba 14447 re jogajog kara.`,
                textEn: `Your Case ${caseId} has been closed by the officer. Officer's note: ${outcome}. The insurer, not HAQSETU, decides the insurance claim. For questions contact your CSC or 14447.`,
            };
        }
        case 'DOSSIER_REVIEWED':
            return {
                textHi: `HAQSETU: Case ${caseId} ka dossier officer ne dekh liya hai. Agar bima report abhi tak darj nahi ki hai, to 14447 ya app se jaldi karein.`,
                textOr: `HAQSETU: Case ${caseId} ra dossier officer dekhi sarila. Jadi bima report ebe jaen darj hoi nahin, 14447 kimba app re shighra kara.`,
                textEn: `Case ${caseId}: the officer has reviewed your dossier. If you have not yet lodged the insurance report, please do so soon via 14447 or the app.`,
            };
        case 'PHOTO_CONFIRMED':
            return {
                textHi: `HAQSETU: Case ${caseId} ki photo officer ko mil gayi hai. Dhanyavaad.`,
                textOr: `HAQSETU: Case ${caseId} ra photo officer nka tharu milila. Dhanyabad.`,
                textEn: `Case ${caseId}: the officer has confirmed your photo was received. Thank you.`,
            };
        case 'CSC_VISIT_REQUESTED':
            return {
                textHi: `HAQSETU: Case ${caseId} ke liye CSC visit ka anurodh darj kiya gaya hai. CSC kendra aapse sampark kar sakta hai.`,
                textOr: `HAQSETU: Case ${caseId} pain CSC visit ra anurodha darj hela. CSC kendra apananka sahita jogajog kari paribe.`,
                textEn: `Case ${caseId}: a CSC visit has been requested. The CSC centre may contact you.`,
            };
    }
}

function notifyChanged() {
    try {
        window.dispatchEvent(new Event(SMS_CHANGED_EVENT));
    } catch {
        // non-browser context (tests) — nothing to notify
    }
}

export interface QueueSmsInput extends SmsTemplateInput {
    farmerMaskedPhone: string;
    farmerId?: string;
    language?: 'hi' | 'or';
    /** The demo's "SMS delivery failure" switch. A failed SMS is stored as FAILED, not dropped. */
    simulateFailure?: boolean;
}

/** Persists one SMS to the outbox. Throws if the store write itself fails — callers decide. */
export async function queueFarmerSms(input: QueueSmsInput): Promise<FarmerSms> {
    const atIso = new Date().toISOString();
    const text = buildStatusSms(input);
    const sms: FarmerSms = {
        smsId: `SMS-${input.caseId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        caseId: input.caseId,
        farmerMaskedPhone: input.farmerMaskedPhone,
        ...(input.farmerId ? { farmerId: input.farmerId } : {}),
        kind: input.kind,
        atIso,
        delivery: input.simulateFailure ? 'FAILED' : 'DELIVERED',
        language: input.language ?? 'hi',
        read: false,
        ...text,
    };
    await putPrivateItem({ tableName: SMS_TABLE, key: sms.smsId, value: JSON.stringify(sms) });
    notifyChanged();
    return sms;
}

export interface SmsListResult {
    items: FarmerSms[];
    failed: boolean;
}

/** Newest first. `failed: true` means the read itself threw (not "no messages"). */
export async function listFarmerSms(maskedPhone?: string): Promise<SmsListResult> {
    try {
        const res = await listPrivateItems({ tableName: SMS_TABLE, sortOrder: 'DESC' });
        const all: FarmerSms[] = res.items.map((i) => JSON.parse(i.value));
        return { items: maskedPhone ? all.filter((s) => s.farmerMaskedPhone === maskedPhone) : all, failed: false };
    } catch {
        return { items: [], failed: true };
    }
}

export async function markSmsRead(sms: FarmerSms): Promise<void> {
    if (sms.read) return;
    await putPrivateItem({ tableName: SMS_TABLE, key: sms.smsId, value: JSON.stringify({ ...sms, read: true }) });
    notifyChanged();
}
