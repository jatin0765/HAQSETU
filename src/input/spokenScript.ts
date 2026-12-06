// Hand-written spoken scripts for the call — what the voice actually SAYS.
// The screen keeps the short Romanised line; the speech engine gets a natural, polite, fully-scripted
// Devanagari sentence ("हाँ के लिए एक, नहीं के लिए दो दबाइए"), numbers spelled the way people say them
// ("चौदह चार सौ सैंतालीस"), and real Odia script when the browser has an Odia voice.
// Style and the Odia lines marked [src] are taken from the team's AI Studio prototype (i18n.ts PROMPTS),
// adapted so every spoken key matches THIS call's menus exactly (a unit test checks that).
// Odia text is a DRAFT for native-speaker review.

export interface SpokenEntry {
    /** On-screen Romanised lines (Hindi and/or Odia) this entry speaks for. */
    screen: string[];
    hi: string;
    /** Odia script, for an or-IN voice. */
    or?: string;
    /** Odia written in Devanagari, read by a Hindi voice when no Odia voice is installed. */
    orHi?: string;
}

export const SPOKEN: SpokenEntry[] = [
    {
        screen: ['Kuch record abhi mit nahi paaye. Officer ko bataya gaya hai, woh unhe mitayenge.'],
        hi: 'कुछ रिकॉर्ड अभी मिट नहीं पाए। ऑफ़िसर को बताया गया है, वह उन्हें मिटाएँगे।',
    },
    { screen: ['Keet ya rog ka case ek adhikari dekhega. Hum 72 ghante ka koi vaada nahi karte.'], hi: 'कीट या रोग का केस एक अधिकारी देखेगा। हम बहत्तर घंटे का कोई वादा नहीं करते।' },
    { screen: ['Case khul gaya hai. Bima company ko report abhi darj NAHI hui. Ek adhikari aapse sampark karega.'], hi: 'आपका केस खुल गया है। बीमा कंपनी को रिपोर्ट अभी दर्ज नहीं हुई है। एक अधिकारी आपसे संपर्क करेगा।' },
    { screen: ['Anumati ki jaankari abhi padhi nahi ja saki. Insaan se baat: 9'], hi: 'आपकी अनुमति की जानकारी अभी पढ़ी नहीं जा सकी। किसी व्यक्ति से बात करने के लिए नौ दबाइए।' },
    { screen: ['Anumati abhi save nahi ho payi. Aapse koi call ya SMS nahi hoga. Insaan se baat: 9'], hi: 'आपकी अनुमति वापसी अभी सेव नहीं हो पाई। आपको कोई कॉल या एसएमएस नहीं किया जाएगा। किसी व्यक्ति से बात करने के लिए नौ दबाइए।' },
    // Consent prompt, one sentence per entry: the trust code sentence is templated per caller (dynamicSentence).
    { screen: ['HAQSETU se call.', 'HAQSETU ru call.'], hi: 'हक़सेतु से कॉल।', or: 'ହକ୍‌ସେତୁ ରୁ କଲ୍।', orHi: 'हक़सेतु रू कॉल।' },
    { screen: ['Hum kabhi OTP, PIN ya bank details nahi maangte.', 'Ame kebe OTP, PIN kimba bank bibaran magu nahun.'], hi: 'हम कभी ओटीपी, पिन या बैंक विवरण नहीं मांगते।', or: 'ଆମେ କେବେ ଓଟିପି, ପିନ୍ ବା ବ୍ୟାଙ୍କ ତଥ୍ୟ ମାଗୁ ନାହୁଁ।', orHi: 'आमे केबे ओटीपी, पिन बा बैंक तथ्य मागू नाहूं।' },
    { screen: ['Shak ho to call kaatiye aur khud 1800-000-4247 par call kijiye; wahi case milega.', 'Sandeha hele call kati nije 1800-000-4247 re call karantu; sei case miliba.'], hi: 'शक हो, तो कॉल काटिए और खुद एक आठ शून्य शून्य, शून्य शून्य शून्य, चार दो चार सात पर कॉल कीजिए; आपको वही केस मिलेगा।', orHi: 'संदेह हेले कल काटि निजे एक आठ शून्य शून्य, शून्य शून्य शून्य, चार दुइ चार सात रे कल करन्तु; सेइ केस मिलिब।' },
    { screen: ['Record dekhein?', 'Apananka record dekhibaku anumati debe?'], hi: 'क्या हम आपका रिकॉर्ड देखें?', or: 'ଆପଣଙ୍କ ରେକର୍ଡ ଦେଖିବାକୁ ଅନୁମତି ଦେବେ?', orHi: 'आपणंक रिकॉर्ड देखिबाकु अनुमति देबे?' },
    { screen: ['Haan 1, Nahi 2.', 'Han 1, Na 2.'], hi: 'हाँ के लिए एक, नहीं के लिए दो दबाइए।', or: 'ହଁ ୧, ନା ୨।', orHi: 'हँ एक, ना दुइ।' },
    { screen: ['Kabhi bhi 0 dabakar anumati wapas le sakte hain.', 'Jebe bi 0 chapi anumati phera nei paribe.'], hi: 'कभी भी शून्य दबाकर आप अनुमति वापस ले सकते हैं।', or: 'ଯେବେ ବି ୦ ଚାପି ଅନୁମତି ଫେରାଇ ପାରିବେ।', orHi: 'जेबे बि शून्य चापि अनुमति फेरा नेइ पारिबे।' },
    { screen: ['Aapki report darj ho rahi hai. Policy ki jaankari pehchaan ke baad CSC par milegi.'], hi: 'आपकी रिपोर्ट दर्ज हो रही है। पॉलिसी की जानकारी पहचान की जाँच के बाद सीएससी पर मिलेगी।' },
    { screen: ['Anumati wapas le li gayi. HAQSETU ab aapko call ya SMS nahi karega. Aapka case officer ke paas rahega. Madad chahiye to khud 1800-000-4247 par call karein.'], hi: 'आपकी अनुमति वापस ले ली गई है। हक़सेतु अब आपको कॉल या एसएमएस नहीं करेगा। आपका केस अधिकारी के पास रहेगा। मदद चाहिए, तो खुद एक आठ शून्य शून्य, शून्य शून्य शून्य, चार दो चार सात पर कॉल कीजिए।' },
    { screen: ['PM-KISAN ki jaankari sirf registered number par di jaati hai. Kripya registered number se call karein ya CSC se milein.'], hi: 'पीएम किसान की जानकारी सिर्फ़ रजिस्टर्ड नंबर पर दी जाती है। कृपया अपने रजिस्टर्ड नंबर से कॉल कीजिए, या सीएससी से मिलिए।' },
    { screen: ['PM-KISAN kist ki jaankari ke liye, apne scheme reference number ke aakhri 4 ank dabaiye.'], hi: 'पीएम किसान की किस्त की जानकारी के लिए, अपने स्कीम रेफ़रेंस नंबर के आख़िरी चार अंक फ़ोन पर दबाइए।' },
    { screen: ['Yeh number record se mel nahi khata. Kripya aakhri 4 ank dobara dabaiye. Yeh aakhri koshish hai.'], hi: 'यह नंबर रिकॉर्ड से मेल नहीं खाता। कृपया आख़िरी चार अंक दोबारा दबाइए। यह आख़िरी कोशिश है।' },
    { screen: ['Dhanyavaad. Ek pal, aapka record dekh rahe hain.'], hi: 'धन्यवाद। एक पल रुकिए, हम आपका रिकॉर्ड देख रहे हैं।' },
    { screen: ['Aapka eKYC poora nahi hua hai.'], hi: 'आपका ई-केवाईसी पूरा नहीं हुआ है।' },
    { screen: ['Ise CSC par ya PM-KISAN portal par khud poora karein.'], hi: 'इसे सीएससी पर, या पीएम किसान पोर्टल पर, खुद पूरा कीजिए।' },
    { screen: ['HAQSETU kabhi OTP nahi maangta.'], hi: 'हक़सेतु कभी ओटीपी नहीं मांगता।' },
    { screen: ['Aapki zameen ki seeding baaki hai.'], hi: 'आपकी ज़मीन की सीडिंग बाकी है।' },
    { screen: ['Zameen ke kaagaz ke saath krishi ya rajasv daftar jaayein.'], hi: 'ज़मीन के कागज़ के साथ कृषि या राजस्व दफ़्तर जाइए।' },
    { screen: ['Adhikari ki madad ke liye case khol diya gaya hai.'], hi: 'अधिकारी की मदद के लिए केस खोल दिया गया है।' },
    { screen: ['Aapka bank khata Aadhaar se nahi juda hai.'], hi: 'आपका बैंक खाता आधार से नहीं जुड़ा है।' },
    { screen: ['Apni bank shakha jaakar NPCI seeding chalu karwaayein.'], hi: 'अपनी बैंक शाखा जाकर एनपीसीआई सीडिंग चालू करवाइए।' },
    { screen: ['Aapka naam Aadhaar aur PM-KISAN record mein alag hai.'], hi: 'आपका नाम आधार और पीएम किसान रिकॉर्ड में अलग है।' },
    { screen: ['CSC par jaakar naam sudharwaayein.'], hi: 'सीएससी पर जाकर नाम सुधरवाइए।' },
    { screen: ['Aapki kist abhi jaari nahi hui hai.'], hi: 'आपकी किस्त अभी जारी नहीं हुई है।' },
    { screen: ['Case jaanch ke liye darj kar liya gaya hai, abhi aapko kuch nahi karna hai.'], hi: 'केस जाँच के लिए दर्ज कर लिया गया है, अभी आपको कुछ नहीं करना है।' },
    { screen: ['Jaankari abhi pakki nahi ho payi.'], hi: 'जानकारी अभी पक्की नहीं हो पाई।' },
    { screen: ['Case pending darj kiya gaya hai, adhikari dobara jaanch karenge.'], hi: 'केस पेंडिंग दर्ज किया गया है, अधिकारी दोबारा जाँच करेंगे।' },
    { screen: ['Aap PM-KISAN helpline 155261 par bhi call kar sakte hain.'], hi: 'आप पीएम किसान हेल्पलाइन एक पाँच पाँच दो छह एक पर भी कॉल कर सकते हैं।' },
    { screen: ['28 November ki list ke hisaab se.'], hi: 'अट्ठाईस नवंबर की सूची के हिसाब से।' },
    { screen: ['Kuch bhi karne se pehle CSC ya adhikari se pakka karein.'], hi: 'कुछ भी करने से पहले सीएससी या अधिकारी से पक्का कर लीजिए।' },
    { screen: ['Dobara sunne ke liye 1.'], hi: 'दोबारा सुनने के लिए एक।' },
    { screen: ['Case darj karke SMS paane ke liye 2.'], hi: 'केस दर्ज करके एसएमएस पाने के लिए दो दबाइए।' },
    {
        screen: ['Fasal nuksan ki report ke liye 1. Apne case ka haal sunne ke liye 2. PM-KISAN kist ke liye 3. Nazdeeki CSC aur kaagazon ke liye 4. Insaan se baat ke liye 9. Dhyan dein: HAQSETU muavze ki rakam ya manzoori nahi batata, faisla bima company karti hai.'],
        hi: 'फसल के नुकसान की रिपोर्ट के लिए एक दबाइए। अपने केस का हाल सुनने के लिए दो। पीएम किसान की किस्त के लिए तीन। नज़दीकी सीएससी और ज़रूरी कागज़ों के लिए चार। किसी व्यक्ति से बात करने के लिए नौ। ध्यान दीजिए, हक़सेतु मुआवज़े की रकम या मंज़ूरी नहीं बताता, यह फ़ैसला बीमा कंपनी करती है।',
    },
    {
        screen: ['Case ka haal sirf registered number par bataya jaata hai. Registered number se call karein ya CSC se milein. Nuksan ki report ke liye 1.'],
        hi: 'केस का हाल सिर्फ़ रजिस्टर्ड नंबर पर बताया जाता है। कृपया अपने रजिस्टर्ड नंबर से कॉल कीजिए, या सीएससी से मिलिए। नुकसान की रिपोर्ट करने के लिए एक दबाइए।',
    },
    {
        screen: ['Is number par koi case nahi mila. Nuksan ki report ke liye 1.'],
        hi: 'इस नंबर पर कोई केस नहीं मिला। नुकसान की रिपोर्ट करने के लिए एक दबाइए।',
    },
    {
        screen: ['Aapka nazdeeki CSC Raghunathpur mein, Panchayat Bhawan par hai. Yeh Somvaar se Shanivaar, subah 10 se shaam 5 baje tak khula hai. Zameen aur policy ki jaankari record se jaanch li gayi hai, sirf apna Aadhaar card saath le jaayein. Visit book karne ke liye: kal subah 1, kal shaam 2, parson subah 3.'],
        hi: 'आपका नज़दीकी सीएससी रघुनाथपुर में, पंचायत भवन पर है। यह सोमवार से शनिवार, सुबह दस से शाम पाँच बजे तक खुला रहता है। आपकी ज़मीन और पॉलिसी की जानकारी रिकॉर्ड से जाँच ली गई है, इसलिए सिर्फ़ अपना आधार कार्ड साथ ले जाइए। विज़िट बुक करने के लिए: कल सुबह के लिए एक, कल शाम के लिए दो, और परसों सुबह के लिए तीन दबाइए।',
    },
    {
        screen: ['Ek vyakti aapko call karega. Kab? Agle aadhe ghante mein 1, aaj shaam 2, kal subah 3.'],
        hi: 'हमारे एक साथी आपको कॉल करेंगे। कब कॉल करें? अगले आधे घंटे में एक, आज शाम दो, और कल सुबह तीन दबाइए।',
    },
    {
        screen: ['Kya hum is case ki jaankari aapke bete ke number par bhi SMS karein, taaki woh madad kar sakein? Haan 1, Nahi 2.'],
        hi: 'क्या हम इस केस की जानकारी आपके बेटे के नंबर पर भी एसएमएस करें, ताकि वे आपकी मदद कर सकें? हाँ के लिए एक, नहीं के लिए दो दबाइए।',
    },
    {
        screen: ['Jaanwar se nuksan mein Crop Insurance App se, jagah ke saath li gayi photo 72 ghante mein zaroori hai. Photo kaise lein, sunne ke liye 1. Saathi ghar aakar photo le, iske liye 2. Aage badhne ke liye 3.'],
        hi: 'जंगली जानवर से नुकसान में, क्रॉप इंश्योरेंस ऐप से खींची गई फोटो, जिसमें जगह दर्ज हो, बहत्तर घंटे के अंदर ज़रूरी है। फोटो कैसे लें, यह सुनने के लिए एक। साथी घर आकर फोटो लें, इसके लिए दो। आगे बढ़ने के लिए तीन दबाइए।',
    },
    {
        screen: ['Crop Insurance App kholiye. Nuksan ki report chuniye. Khet mein khade hokar, kharab fasal ki photo app ke andar se hi lijiye, taaki jagah aur samay apne aap jud jaaye. Photo 72 ghante ke andar bhejiye. Aage badhne ke liye 3.'],
        hi: 'क्रॉप इंश्योरेंस ऐप खोलिए। नुकसान की रिपोर्ट चुनिए। खेत में खड़े होकर, खराब फसल की फोटो ऐप के अंदर से ही लीजिए, ताकि जगह और समय अपने आप जुड़ जाएँ। फोटो बहत्तर घंटे के अंदर भेजिए। आगे बढ़ने के लिए तीन दबाइए।',
    },
    {
        screen: ['Theek hai. Saathi kal subah aapke ghar aakar app se photo lenge. Aage badhne ke liye 3.'],
        hi: 'ठीक है। साथी कल सुबह आपके घर आकर ऐप से फोटो लेंगे। आगे बढ़ने के लिए तीन दबाइए।',
    },
    {
        screen: ['Namaste, HAQSETU se call. Hindi ke liye 1 dabayein. Odia pain 2 dabantu.'],
        hi: 'नमस्ते, हक़सेतु से कॉल। हिंदी के लिए एक दबाइए या बोलिए। उड़िया पाईं दुइ दबान्तु बा कुहन्तु।',
    },
    {
        screen: [
            'Aapke block mein bemausam baarish ki chetavani hai. Kya fasal kharab hui? Haan 1, Nahi 2.',
            'Apananka block re asamaya barsa chetavani achhi. Fasal nasta hela ki? Han 1, Na 2.',
        ],
        hi: 'आपके ब्लॉक में बेमौसम बारिश की चेतावनी है। क्या आपकी फसल खराब हुई है? हाँ के लिए एक, नहीं के लिए दो दबाइए।',
        or: 'ବ୍ଲକରେ ଅସମୟ ବର୍ଷା ଚେତାବନୀ ଅଛି। ଫସଲ ଖରାପ ହେଲା କି? ହଁ ୧, ନା ୨।', // [src, keys adapted]
        orHi: 'ब्लॉक रे असमय बर्षा चेतावनी अछि। फसल खराब हेला कि? हँ एक, ना दुइ।', // [src, keys adapted]
    },
    {
        screen: [
            'Kya hua? Katai ke baad baarish 1, Ole 2, Khet mein paani 3, Bhooskhalan/badal phatna 4, Jaanwar 5, Sookha 6, Pata nahi 7, Keet ya rog 8.',
            'Kana hela? Kata pare barsa 1, Shila 2, Khetare paani 3, Mati dhasa kimba megha phata 4, Banya jantu 5, Sukha 6, Jana nahin 7, Poka kimba roga 8.',
        ],
        hi: 'फसल को क्या नुकसान हुआ? कटाई के बाद बारिश के लिए एक, ओले के लिए दो, खेत में पानी भरने के लिए तीन, भूस्खलन या बादल फटने के लिए चार, जंगली जानवर के लिए पांच, सूखे के लिए छह, पता नहीं तो सात, और कीट या रोग के लिए आठ दबाइए।', // [src]
        or: 'କଣ ହେଲା? କଟା ପରେ ବର୍ଷା ୧, ପଥର ବୃଷ୍ଟି ୨, କ୍ଷେତରେ ପାଣି ୩, ଭୂସ୍ଖଳନ ୪, ଜନ୍ତୁ ୫, ମରୁଡ଼ି ୬, ଜଣା ନାହିଁ ୭, ପୋକ କିମ୍ବା ରୋଗ ୮।', // [src]
        orHi: 'कण हेला? कटा परे बर्षा एक, पथर बृष्टि दुइ, खेत रे पाणी तीन, भूस्खलन चार, जन्तु पांच, मरुड़ी छह, जणा नाहीं सात, पोक किम्बा रोग आठ।', // [src]
    },
    {
        screen: ['Kab? Aaj 1, Kal 2, Do din pehle 3, Pehle/pata nahi 4.', 'Kebe? Aji 1, Gatakali 2, Dui dina aage 3, Aaru aage/Jana nahin 4.'],
        hi: 'नुकसान कब हुआ? आज के लिए एक, कल के लिए दो, दो दिन पहले के लिए तीन, उससे पहले या पता नहीं तो चार दबाइए।', // [src]
        or: 'କେବେ ହେଲା? ଆଜି ୧, କାଲି ୨, ଦୁଇ ଦିନ ତଳେ ୩, ଆଗରୁ ବା ଜଣା ନାହିଁ ୪।', // [src]
        orHi: 'केबे हेला? आजि एक, कालि दुइ, दुइ दिन तळे तीन, आगरू बा जणा नाहीं चार।', // [src]
    },
    {
        screen: [
            'Fasal ki katai hui hai? Abhi khadi hai 1, 14 din ke andar kati 2, 14 din se pehle kati 3, Pata nahi 4.',
            'Fasal kata heichi ki? Ebe bi ubha achhi 1, 14 dina bhitare kata heichi 2, 14 dina ru aage kata heichi 3, Jana nahin 4.',
        ],
        hi: 'क्या फसल की कटाई हो चुकी है? फसल अभी खड़ी है तो एक, कटाई चौदह दिन के अंदर हुई तो दो, चौदह दिन से पहले हुई तो तीन, और पता नहीं तो चार दबाइए।',
    },
    {
        screen: ['Aapka khet number 1 ya 2? Jo khet kharab hua wahi dabayein.', 'Apananka khet number 1 na 2? Jehi khet nasta heichi sethi chapantu.'],
        hi: 'किस खेत में नुकसान हुआ? खेत एक के लिए एक, खेत दो के लिए दो दबाइए।', // [src]
        or: 'କେଉଁ କ୍ଷେତ? କ୍ଷେତ ୧ ପାଇଁ ୧, କ୍ଷେତ ୨ ପାଇଁ ୨ ଦବାନ୍ତୁ।', // [src]
        orHi: 'केउं खेत? खेत एक पाईं एक, खेत दुइ पाईं दुइ दबान्तु।', // [src]
    },
    {
        screen: ['Report ki jaankari officer aur bima company ko dein? Haan 1, Nahi 2.', 'Report ra tathya officer o bima company ku debe? Han 1, Na 2.'],
        hi: 'क्या इस रिपोर्ट की जानकारी कृषि अधिकारी और बीमा कंपनी को भेजें? हाँ के लिए एक, नहीं के लिए दो दबाइए।', // [src]
        or: 'ରିପୋର୍ଟର ତଥ୍ୟ ଅଫିସର ଓ ବୀମା କମ୍ପାନୀକୁ ଦେବୁ କି? ହଁ ୧, ନା ୨।', // [src]
        orHi: 'रिपोर्ट र तथ्य ऑफिसर ओ बीमा कंपनी कु देबू कि? हँ एक, ना दुइ।', // [src]
    },
    {
        screen: ['Kya Saathi aapke case ka poora byora dekh sakta hai? Haan 1, Nahi 2.'],
        hi: 'क्या आपके साथी आपके केस का पूरा ब्योरा देख सकते हैं? हाँ के लिए एक, नहीं के लिए दो दबाइए।',
    },
    {
        screen: ['Maaf kijiye, samajh nahi aaya. Kripya dobara boliye, ya number dabaiye.', 'Maaf kijiye, samajh nahi aaya. Kripya dobara boliye.', 'Khyama karantu, bujhi paruni. Dayakari puni kuhantu, kimba number dabantu.', 'Khyama kara, bujhi paarilu nahin. Dayakari phera kuhantu.'],
        hi: 'माफ़ कीजिए, आपकी आवाज़ साफ़ नहीं आई। कृपया दोबारा बोलिए या फोन के कीपैड पर नंबर दबाइए।', // [src]
        or: 'କ୍ଷମା କରିବେ, ସ୍ୱର ସ୍ପଷ୍ଟ ଶୁଣାଗଲା ନାହିଁ। ଦୟାକରି ପୁଣି କୁହନ୍ତୁ ବା କିପ୍ୟାଡ୍ ଦବାନ୍ତୁ।', // [src]
        orHi: 'क्षमा करिबे, स्वर स्पष्ट शुणागला नाहीं। दयाकरि पुणि कुहन्तु बा कीपैड दबान्तु।', // [src]
    },
    {
        screen: ['Kripya apne phone ka number dabaiye.', 'Dayakari phone re number dabantu.'],
        hi: 'आवाज़ समझ नहीं आई। कृपया अब अपने फोन के कीपैड पर सही नंबर दबाइए।', // [src]
        or: 'ସ୍ୱର ବୁଝିଗଲା ନାହିଁ। ଦୟାକରି କିପ୍ୟାଡରେ ସଂଖ୍ୟା ଦବାନ୍ତୁ।', // [src]
        orHi: 'स्वर बुझिगला नाहीं। दयाकरि कीपैड रे संख्या दबान्तु।', // [src]
    },
    {
        screen: ['Aapki baat poori nahi ho payi. Hum aapko dobara call karenge.', 'Apananka katha sarila nahin. Ame phera call karibu.'],
        hi: 'आपकी बात पूरी नहीं हो पाई। चिंता मत कीजिए, हम आपको दोबारा कॉल करेंगे।',
    },
    {
        screen: ['Aage badhne ke liye haan boliye, ya hash dabaiye.'],
        hi: 'आगे बढ़ने के लिए हाँ बोलिए, या हैश दबाइए।',
    },
    {
        screen: ['Theek hai, dhanyavaad. Agar baad mein nuksan ho, to is number par dobara call karein ya 14447 par report karein.'],
        hi: 'ठीक है, धन्यवाद। अगर बाद में नुकसान हो, तो इसी नंबर पर दोबारा कॉल कीजिए, या चौदह चार सौ सैंतालीस पर रिपोर्ट कीजिए।',
    },
    {
        screen: ['Case khul gaya hai. Bima company ko report abhi darj NAHI hui. 72 ghante ke andar Saathi ya CSC ke saath 14447 ya app se report karni hogi.'],
        hi: 'आपका केस खुल गया है। ध्यान दीजिए, बीमा कंपनी को रिपोर्ट अभी दर्ज नहीं हुई है। बहत्तर घंटे के अंदर साथी या सीएससी की मदद से, चौदह चार सौ सैंतालीस या ऐप पर रिपोर्ट करनी होगी।',
    },
    {
        screen: ['Yeh report pehle se darj hai. Wahi case istemal kiya ja raha hai.'],
        hi: 'यह रिपोर्ट पहले से दर्ज है। हम उसी केस को आगे बढ़ा रहे हैं।',
    },
    {
        screen: ['Theek hai. Dossier share nahi hoga. Aap seedhe 14447 par ja sakte hain.'],
        hi: 'ठीक है, आपकी जानकारी किसी से साझा नहीं होगी। आप सीधे चौदह चार सौ सैंतालीस पर कॉल कर सकते हैं।',
    },
    {
        screen: ['Record mein aapki policy mili. Is nuksan ki report aap khud karwa sakte hain. Faisla bima company karegi.'],
        hi: 'रिकॉर्ड में आपकी पॉलिसी मिली। इस नुकसान की रिपोर्ट आप खुद करवा सकते हैं। फ़ैसला बीमा कंपनी करेगी।',
    },
    {
        screen: ['Jaankari abhi confirm nahi ho payi — alag-alag source alag jawaab de rahe hain.'],
        hi: 'जानकारी अभी पक्की नहीं हो पाई, क्योंकि अलग-अलग रिकॉर्ड अलग बात बता रहे हैं। एक अधिकारी इसे देखेंगे।',
    },
    {
        screen: ['Jaankari abhi confirm nahi ho payi. Case phir bhi khola ja raha hai.'],
        hi: 'जानकारी अभी पक्की नहीं हो पाई। फिर भी आपका केस खोला जा रहा है।',
    },
    {
        screen: ['Jaankari abhi pakki nahi hui. Ek adhikari dekhega; case phir bhi khola ja raha hai.'],
        hi: 'जानकारी अभी पक्की नहीं हुई है। एक अधिकारी इसे देखेंगे, और आपका केस फिर भी खोला जा रहा है।',
    },
    {
        screen: ['Aapne bataya ki pata nahi kya hua. Isliye ek adhikari dekhega; case phir bhi khulega.'],
        hi: 'आपने बताया कि आपको पता नहीं क्या हुआ। इसलिए एक अधिकारी इसे देखेंगे, और आपका केस फिर भी खुलेगा।',
    },
    {
        screen: ['Katai ki jaankari, katai ke baad baarish wale cover se mel nahi khati. Ek adhikari dekhega; case phir bhi khulega.'],
        hi: 'कटाई की जानकारी, कटाई के बाद बारिश वाले कवर से मेल नहीं खाती। एक अधिकारी इसे देखेंगे, और आपका केस फिर भी खुलेगा।',
    },
    {
        screen: ['Sookhe ka case ek adhikari dekhega. Hum 72 ghante ka koi vaada nahi karte.'],
        hi: 'सूखे का केस एक अधिकारी देखेंगे। इसके लिए हम बहत्तर घंटे का कोई वादा नहीं करते।',
    },
    {
        screen: ['Khet mein paani bharne ka cover ghoshit hua hai, par antim niyam abhi pakke nahi. Report 72 ghante mein zaroor karein. Ek adhikari dekhega; case phir bhi khulega.'],
        hi: 'खेत में पानी भरने वाले नुकसान का कवर घोषित हुआ है, पर अंतिम नियम अभी पक्के नहीं हैं। रिपोर्ट बहत्तर घंटे के अंदर ज़रूर कीजिए। एक अधिकारी इसे देखेंगे, और आपका केस फिर भी खुलेगा।',
    },
    {
        screen: ['Aapki baat do tareeke se padhi gayi aur dono mel nahi khaye. Ek adhikari dekhega; case phir bhi khulega.'],
        hi: 'आपकी बात को दो तरीकों से पढ़ा गया, और दोनों का मतलब एक नहीं निकला। एक अधिकारी इसे देखेंगे, और आपका केस फिर भी खुलेगा।',
    },
    {
        screen: ['Block mein baarish ki chetavani aayi thi, isliye aapko pehle call kiya. Anumati wapas: 0, phir 1.'],
        hi: 'आपके ब्लॉक में बारिश की चेतावनी आई थी, इसलिए हमने आपको पहले कॉल किया। अनुमति वापस लेने के लिए शून्य, फिर एक दबाइए।',
    },
    {
        screen: ['Hum kabhi OTP ya PIN nahi maangte. Record dekhein? Haan 1, Nahi 2.'],
        hi: 'हम कभी ओटीपी या पिन नहीं मांगते। क्या हम आपका रिकॉर्ड देखें? हाँ के लिए एक, नहीं के लिए दो दबाइए।',
    },
    {
        screen: ['Is number par abhi jaankari nahi di ja sakti. Kripya apne CSC ya PM-KISAN helpline 155261 par sampark karein.'],
        hi: 'इस नंबर पर अभी जानकारी नहीं दी जा सकती। कृपया अपने सीएससी से, या पीएम किसान हेल्पलाइन एक पाँच पाँच दो छह एक पर संपर्क कीजिए।',
    },
    {
        screen: ['Jaankari abhi confirm nahi ho payi.'],
        hi: 'जानकारी अभी पक्की नहीं हो पाई।',
    },
];

export function scriptKey(text: string): string {
    return text
        .replace(/\([^)]*\)/g, ' ')
        .normalize('NFC')
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const INDEX = new Map<string, SpokenEntry>();
for (const e of SPOKEN) for (const s of e.screen) INDEX.set(scriptKey(s), e);

const HI_POINT: Record<string, string> = { 'khet chunne tak': 'खेत चुनने तक', 'nuksan ki tareekh tak': 'नुकसान की तारीख़ तक', 'nuksan ka kaaran batane tak': 'नुकसान का कारण बताने तक', 'shuruaat tak': 'शुरुआत तक' };
const HI_SLOT: Record<string, string> = { 'kal subah': 'कल सुबह', 'kal shaam': 'कल शाम', 'parson subah': 'परसों सुबह', 'agle aadhe ghante mein': 'अगले आधे घंटे में', 'aaj shaam': 'आज शाम' };
const HI_DIGIT = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'];
const spellCase = (id: string) => `एच क्यू ${id.replace(/\D/g, '').split('').map((d) => HI_DIGIT[Number(d)]).join(' ')}`;

/** Dynamic lines (case number) get a template; returns null when there is no hand-written script. */
function dynamicHindi(text: string): string | null {
    const t = text.replace(/["“”]/g, '').trim();
    let m = t.match(/^Baat note hui, Case (HQ-\d+)\./);
    if (m) return `आपकी बात नोट हो गई है। आपका केस नंबर है ${spellCase(m[1])}। ध्यान दीजिए, बीमा रिपोर्ट अभी दर्ज नहीं हुई है। आपकी फ़ाइल अधिकारी को भेज दी गई है। अनुमति वापस लेने के लिए शून्य फिर एक, कॉल क्यों आई जानने के लिए आठ, केस का हाल सुनने के लिए दो, नज़दीकी सीएससी और कागज़ों के लिए चार, और किसी व्यक्ति से बात करने के लिए नौ दबाइए।`;
    m = t.match(/^Pichhli baar aapki call (.+?) pahunchkar kat gayi thi\./);
    if (m) return `नमस्ते। पिछली बार आपकी कॉल ${HI_POINT[m[1]] ?? 'बीच में'} पहुँचकर कट गई थी। वहीं से शुरू करने के लिए एक, और नई शुरुआत के लिए दो दबाइए।`;
    m = t.match(/^Theek hai, aapka CSC visit (.+?) ke liye book ho gaya\./);
    if (m) return `ठीक है, आपकी सीएससी विज़िट ${HI_SLOT[m[1]] ?? m[1]} के लिए बुक हो गई है। पता और कागज़ों की सूची आपको एसएमएस में भेज दी गई है।`;
    m = t.match(/^Theek hai\. Ek vyakti aapko (.+?) call karega\./);
    if (m) return `ठीक है। हमारे एक साथी आपको ${HI_SLOT[m[1]] ?? m[1]} कॉल करेंगे। हम कभी ओटीपी या पिन नहीं मांगते।`;
    m = t.match(/^Aapka PM-KISAN case (PK-\d+) darj ho gaya hai/);
    if (m) return `आपका पीएम किसान केस ${m[1].replace(/^PK-(\d+)$/, (_: string, d: string) => `पी के ${d.split('').map((x) => HI_DIGIT[Number(x)]).join(' ')}`)} दर्ज हो गया है, और अगला कदम एसएमएस में भेज दिया गया है। हम कोई रकम या भुगतान का वादा नहीं करते। मुख्य मेन्यू के लिए स्टार दबाइए, या कॉल काटने के लिए लाल बटन।`;
    m = t.match(/^SMS bhejne mein dikkat hui\. Toh Case number abhi bata rahe hain: (HQ-\d+)\./);
    if (m) return `संदेश भेजने में दिक्कत हुई, इसलिए केस नंबर अभी बता रहे हैं: ${spellCase(m[1])}। एक बार फिर: ${spellCase(m[1])}।`;
    return null;
}

/** Numbers the way people say them on a helpline. Applied to Hindi speech only. */
export function speakNumbersHi(s: string): string {
    return s
        .replace(/\b14447\b/g, 'चौदह चार सौ सैंतालीस')
        .replace(/\b155261\b/g, 'एक पाँच पाँच दो छह एक')
        .replace(/\b72\b/g, 'बहत्तर')
        .replace(/\b14\b/g, 'चौदह')
        .replace(/\bHQ-(\d+)\b/g, (_, d: string) => spellCase(d));
}

/**
 * The script to speak for an on-screen line, or null (the caller falls back to the automatic converter).
 * For Odia: Odia script when an or-IN voice exists, else Odia-in-Devanagari for the Hindi voice.
 */
/** A sentence that carries live data (the caller's trust code) is scripted here, never with a literal code. */
function dynamicSentence(x: string, lang: 'hi' | 'or'): string | null {
    const spell = (d: string) => d.split('').map((c) => HI_DIGIT[Number(c)]).join(' ');
    let m = x.match(/^Pehchaan ke liye aapka HAQSETU code hai (\d+)\.$/);
    if (m && lang === 'hi') return `पहचान के लिए आपका हक़सेतु कोड है: ${spell(m[1])}।`;
    m = x.match(/^Parichaya pain apananka HAQSETU code (\d+)\.$/);
    if (m && lang === 'or') return `परिचय पाईं आपणंक हक़सेतु कोड ${spell(m[1])}।`;
    return null;
}

export function spokenFor(text: string, lang: 'hi' | 'or', hasOdiaVoice: boolean): { text: string; voiceLang: 'hi' | 'or' } | null {
    const e = INDEX.get(scriptKey(text));
    const sentences = text.replace(/["“”]/g, '').split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter(Boolean);
    if (lang === 'or') {
        if (e?.or && hasOdiaVoice) return { text: e.or, voiceLang: 'or' };
        if (e?.orHi) return { text: e.orHi, voiceLang: 'hi' };
        // Sentence by sentence (Odia in Devanagari, read by the Hindi voice; DRAFT until a native-speaker check).
        if (sentences.length > 1) {
            const parts = sentences.map((x) => INDEX.get(scriptKey(x))?.orHi ?? dynamicSentence(x, 'or'));
            if (parts.every(Boolean)) return { text: parts.join(' '), voiceLang: 'hi' };
        }
        return null;
    }
    if (e) return { text: e.hi, voiceLang: 'hi' };
    const d = dynamicHindi(text);
    if (d) return { text: d, voiceLang: 'hi' };
    // Sentence by sentence: a line assembled from known sentences (consent, PM-KISAN status) is still hand-scripted.
    if (sentences.length > 1) {
        const parts = sentences.map((x) => INDEX.get(scriptKey(x))?.hi ?? dynamicSentence(x, 'hi'));
        if (parts.every(Boolean)) return { text: parts.join(' '), voiceLang: 'hi' };
    }
    return null;
}
