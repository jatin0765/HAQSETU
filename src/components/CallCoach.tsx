// Guided tour for the phone: one short instruction at a time, with the exact key or button to press
// highlighted on the phone. Reads the call step and the phone's screen; it never presses anything itself.
import { useEffect, useState } from 'react';
import { useDemoState } from './DemoState';
import { getPalette } from './theme';

type Tip = { en: string; hi: string; target: string | null };
const K = (k: string) => `.hq-flip [data-phone-key="${k}"]`;
const GREEN = '.hq-flip [aria-label="Call / answer (green key)"]';
const OK = '.hq-flip [aria-label="OK"]';

const STEP_TIPS: Record<string, Tip> = {
    dialing: { en: 'Ringing HAQSETU — wait for it to answer. (Red now = a free missed call; HAQSETU rings back.)', hi: 'HAQSETU को घंटी जा रही है — जवाब का इंतज़ार करें। (अभी लाल = मुफ़्त मिस्ड कॉल, HAQSETU वापस कॉल करेगा।)', target: null },
    missed_sent: { en: 'Missed call given — HAQSETU will ring back.', hi: 'मिस्ड कॉल दी — HAQSETU वापस कॉल करेगा।', target: null },
    ringing: { en: 'HAQSETU is calling. Press the green key to answer.', hi: 'HAQSETU कॉल कर रहा है। हरी कुंजी दबाकर उठाएँ।', target: GREEN },
    language: { en: 'Press 1 for Hindi.', hi: 'हिंदी के लिए 1 दबाएँ।', target: K('1') },
    consent: { en: 'HAQSETU says its code (47) and that it never asks for OTP. Press 1 to allow the record lookup.', hi: 'HAQSETU अपना कोड (47) बताता है और कहता है कि OTP कभी नहीं माँगता। अनुमति के लिए 1 दबाएँ।', target: K('1') },
    resume_offer: { en: 'The last call dropped. Press 1 to continue where it stopped.', hi: 'पिछली कॉल कट गई थी। वहीं से आगे बढ़ने के लिए 1 दबाएँ।', target: K('1') },
    main_menu: { en: 'Press 1 to report crop loss. (2 = case status, 4 = nearest CSC, 9 = a person.)', hi: 'फसल नुकसान की रिपोर्ट के लिए 1 दबाएँ। (2 = केस का हाल, 4 = CSC, 9 = व्यक्ति।)', target: K('1') },
    incoming: { en: 'Press 1: yes, the crop is damaged.', hi: '1 दबाएँ: हाँ, फसल खराब हुई।', target: K('1') },
    event_what: { en: 'Press 2 for hail — or just say "ole" (the mic is already on).', hi: 'ओले के लिए 2 दबाएँ — या बस "ओले" बोलें (माइक पहले से चालू है)।', target: K('2') },
    event_when: { en: 'Press 2: it happened yesterday.', hi: '2 दबाएँ: कल हुआ।', target: K('2') },
    event_harvest: { en: 'Press 2: cut within 14 days.', hi: '2 दबाएँ: 14 दिन के अंदर कटी।', target: K('2') },
    event_plot: { en: 'Press 1: plot 1.', hi: '1 दबाएँ: खेत 1।', target: K('1') },
    coverage_check: { en: 'The rules engine checked coverage. Press OK to open the case.', hi: 'नियम इंजन ने कवरेज जाँचा। केस खोलने के लिए OK दबाएँ।', target: OK },
    intimation: { en: 'Case opened — the insurance report is NOT filed yet. See it in the officer queue beside the phone. Press OK.', hi: 'केस खुल गया — बीमा रिपोर्ट अभी दर्ज नहीं। बगल में अधिकारी की कतार देखें। OK दबाएँ।', target: OK },
    photo_help: { en: 'Wild-animal case: hear the photo steps (1) or book a Saathi (2). Press 3 to continue.', hi: 'जानवर वाला केस: फोटो का तरीका (1) या साथी (2)। आगे के लिए 3 दबाएँ।', target: K('3') },
    consent_share: { en: 'Press 1 to share the report with the officer and insurer.', hi: 'रिपोर्ट अधिकारी और बीमा कंपनी से साझा करने के लिए 1 दबाएँ।', target: K('1') },
    consent_saathi: { en: 'Press 1: the Saathi may see the case details.', hi: '1 दबाएँ: साथी केस का ब्योरा देख सकता है।', target: K('1') },
    family_sms: { en: 'Press 1: send an SMS copy to his son (consent D).', hi: '1 दबाएँ: बेटे को SMS कॉपी (सहमति D)।', target: K('1') },
    dossier: { en: 'Press OK to hand the dossier to the officer.', hi: 'फ़ाइल अधिकारी को भेजने के लिए OK दबाएँ।', target: OK },
    officer_approval: { en: 'Waiting for the officer. Press OK to hear the summary.', hi: 'अधिकारी की प्रतीक्षा। सारांश के लिए OK दबाएँ।', target: OK },
    final_status: { en: 'Done. Press 2 to hear the case status, then red to hang up. Next: Open officer dashboard (beside the phone).', hi: 'हो गया। केस का हाल सुनने के लिए 2, फिर लाल से कॉल काटें। फिर अधिकारी डैशबोर्ड खोलें।', target: K('2') },
};

function idleTip(): Tip {
    if (document.querySelector('.hq-os .hq-bubble')) return { en: 'This is HAQSETU\'s SMS in Hindi. Press the green key to call the toll-free number.', hi: 'यह HAQSETU का हिंदी SMS है। टोल-फ़्री नंबर पर कॉल के लिए हरी कुंजी दबाएँ।', target: GREEN };
    if (document.querySelector('.hq-os .hq-banner')) return { en: 'A message arrived. Tap the banner to read it.', hi: 'संदेश आया। पढ़ने के लिए बैनर पर टैप करें।', target: '.hq-os .hq-banner' };
    if (document.querySelector('.hq-os .hq-row.sel .dot')) return { en: 'Press OK to open the SMS.', hi: 'SMS खोलने के लिए OK दबाएँ।', target: OK };
    if (document.querySelector('.hq-os .hq-app .badge')) return { en: 'Ramesh got an SMS. Tap Messages to open it.', hi: 'रमेश को SMS आया। Messages खोलें।', target: '.hq-os .hq-app[aria-label="Messages"]' };
    return { en: 'Start: an official rain alert hits Ramesh\'s block. Press "Send area alert SMS".', hi: 'शुरुआत: रमेश के ब्लॉक में बारिश की सरकारी चेतावनी। "Send area alert SMS" दबाएँ।', target: '.hq-demo-controls .hq-dc-alert' };
}

export default function CallCoach({ step, onClose }: { step: string; onClose: () => void }) {
    const { theme, uiLanguage } = useDemoState();
    const p = getPalette(theme);
    const [tip, setTip] = useState<Tip>(() => idleTip());
    useEffect(() => {
        let raf = 0;
        const compute = () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => {
                const t = step === 'idle' ? idleTip() : STEP_TIPS[step] ?? { en: 'Choose an option on the phone (keys or voice).', hi: 'फ़ोन पर विकल्प चुनें (कुंजी या आवाज़)।', target: null };
                setTip((cur) => (cur.en === t.en ? cur : t));
            });
        };
        compute();
        const mo = new MutationObserver(compute);
        mo.observe(document.body, { subtree: true, childList: true });
        return () => { mo.disconnect(); cancelAnimationFrame(raf); };
    }, [step]);
    useEffect(() => {
        if (!tip.target) return;
        const el = document.querySelector(tip.target);
        el?.classList.add('hq-spot');
        return () => el?.classList.remove('hq-spot');
    }, [tip]);
    return (
        <div className="hq-coach" role="status" aria-live="polite" style={{ background: p.cardBg, border: `1px solid ${p.accent}`, color: p.text }}>
            <span className="hq-coach-icon" aria-hidden>🧭</span>
            <span style={{ flex: 1, fontSize: '13px', lineHeight: 1.45 }}>{uiLanguage === 'hi' ? tip.hi : tip.en}</span>
            <button onClick={onClose} aria-label="Hide the guide" style={{ border: 'none', background: 'transparent', color: p.textMuted, cursor: 'pointer', fontSize: 16 }}>×</button>
        </div>
    );
}
