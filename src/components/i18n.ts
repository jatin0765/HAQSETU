import { TRACK_LINE, TRACK_LINE_HI } from '../config/track';
import { UiLanguage } from './DemoState';

export const UI_STRINGS = {
    en: {
        tagline: TRACK_LINE,
        tabCall: 'Farmer call',
        tabDashboard: 'Officer dashboard',
        tabOutreach: 'Alerts & outreach',
        tabLowBw: 'SMS & CSC offline',
        tabFailures: 'Failure panel',
        tabScale: 'Scale & cost',
        tabSystem: 'System & measures',
        tabScript: 'Demo script',
        tabTesting: 'Testing',
        tabSpeech: 'Speech test',
        tabVoicePack: 'Voice pack',
        harvest: 'Harvest',
        themeLight: 'Light',
        themeDark: 'Dark',
        langToggle: 'हिंदी',
        signOut: 'Sign out',
        incomingCall: 'Incoming call',
        pressAnswer: 'Press Answer to begin the simulation',
        restart: 'Restart demo call',
        caseSoFar: 'Case so far',
        language: 'Language',
        whatHappened: 'What happened',
        when: 'When',
        plot: 'Plot',
        liveNarration: 'LIVE NARRATION',
        builtNote:
            '[BUILT] Event intake, coverage rule table, Deadline Guardian countdown, consent ledger. [SIMULATED] PMFBY/PM-KISAN/land/bank adapters, SMS gateway, phone-line speech recognition (browser speech input only here). [DESIGNED] Deadline Guardian SMS/call reminders, filing with the insurer. The AI never approves or rejects a claim, promises payment, or guesses a date.',
    },
    hi: {
        tagline: TRACK_LINE_HI,
        tabCall: 'किसान कॉल',
        tabDashboard: 'अधिकारी डैशबोर्ड',
        tabOutreach: 'अलर्ट और आउटरीच',
        tabLowBw: 'SMS और CSC ऑफलाइन',
        tabFailures: 'फेलियर पैनल',
        tabScale: 'स्केल और लागत',
        tabSystem: 'सिस्टम और मापदंड',
        tabScript: 'डेमो स्क्रिप्ट',
        tabTesting: 'टेस्टिंग',
        tabSpeech: 'स्पीच टेस्ट',
        tabVoicePack: 'वॉइस पैक',
        harvest: 'कटाई',
        themeLight: 'लाइट',
        themeDark: 'डार्क',
        langToggle: 'English',
        signOut: 'साइन आउट',
        incomingCall: 'इनकमिंग कॉल',
        pressAnswer: 'सिमुलेशन शुरू करने के लिए Answer दबाएं',
        restart: 'डेमो कॉल फिर से शुरू करें',
        caseSoFar: 'अब तक का केस',
        language: 'भाषा',
        whatHappened: 'क्या हुआ',
        when: 'कब',
        plot: 'खेत',
        liveNarration: 'लाइव वर्णन',
        builtNote:
            '[बनाया गया] इवेंट इनटेक, कवरेज रूल टेबल, डेडलाइन गार्डियन काउंटडाउन, कंसेंट लेजर। [सिम्युलेटेड] PMFBY/PM-KISAN/लैंड/बैंक एडेप्टर, SMS गेटवे, फ़ोन-लाइन स्पीच रिकग्निशन (यहाँ केवल ब्राउज़र की आवाज़ पहचान)। [डिज़ाइन किया गया, जुड़ा नहीं] डेडलाइन गार्डियन के SMS/कॉल रिमाइंडर, बीमा कंपनी को रिपोर्ट दर्ज करना। AI कभी भी क्लेम अप्रूव या रिजेक्ट नहीं करता, पेमेंट का वादा नहीं करता, और तारीख का अंदाज़ा नहीं लगाता।',
    },
};

export function t(lang: UiLanguage) {
    return UI_STRINGS[lang];
}
