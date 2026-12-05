import { describe, it, expect } from 'vitest';
import { parseSpoken, parseBest, interimDigitSafe, promptLabelFor, type KeyOption } from './numberParser';

const YESNO: KeyOption[] = [{ key: '1', label: 'Yes, damaged' }, { key: '2', label: 'No damage' }];
const LANG: KeyOption[] = [{ key: '1', label: 'Hindi' }, { key: '2', label: 'Odia' }];
const CONSENT: KeyOption[] = [{ key: '1', label: 'Yes, consent' }, { key: '2', label: 'No (ends call)' }];
const CAUSE: KeyOption[] = [
    { key: '1', label: 'Rain/cut crop' }, { key: '2', label: 'Hail' }, { key: '3', label: 'Water-logging' },
    { key: '4', label: 'Landslide / cloudburst' }, { key: '5', label: 'Wild animal' }, { key: '6', label: 'Drought' }, { key: '7', label: 'Not sure' },
];
const WHEN: KeyOption[] = [{ key: '1', label: 'Today' }, { key: '2', label: 'Yesterday' }, { key: '3', label: 'Two days ago' }, { key: '4', label: 'Earlier / not sure' }];
const SHARE: KeyOption[] = [{ key: '1', label: 'Yes, share' }, { key: '2', label: "No, don't share" }, { key: '0', label: 'Withdraw consent' }];
const WITHDRAW: KeyOption[] = [{ key: '1', label: 'Confirm withdrawal' }, { key: '2', label: 'Keep consent' }];

const k = (t: string, o: KeyOption[]) => parseSpoken(t, o).key;

describe('digits and number words', () => {
    it.each([
        ['1', '1'], ['one', '1'], ['ek', '1'], ['एक', '1'], ['ଏକ', '1'], ['option 1', '1'], ['dabao ek', '1'],
        ['2', '2'], ['two', '2'], ['do', '2'], ['दो', '2'], ['ଦୁଇ', '2'], ['dui', '2'],
        ['3', '3'], ['teen', '3'], ['तीन', '3'], ['tini', '3'],
        ['4', '4'], ['char', '4'], ['chaar', '4'], ['चार', '4'], ['chari', '4'],
        ['5', '5'], ['paanch', '5'], ['पांच', '5'], ['pancha', '5'],
        ['6', '6'], ['chhe', '6'], ['छह', '6'], ['six', '6'],
        ['7', '7'], ['saat', '7'], ['सात', '7'], ['seven', '7'],
    ])('"%s" -> %s on the cause menu', (said, key) => expect(k(said, CAUSE)).toBe(key));
    it('zero maps to 0 only when 0 is offered', () => {
        expect(k('zero', SHARE)).toBe('0');
        expect(k('shunya', SHARE)).toBe('0');
        expect(k('zero', YESNO)).toBeNull();
    });
    it('a number outside the menu is never guessed', () => {
        expect(k('nau', YESNO)).toBeNull();
        expect(k('9', CAUSE)).toBeNull();
    });
    it('repeated same number does not double-fire', () => expect(k('ek ek', YESNO)).toBe('1'));
    it('two different numbers are refused', () => {
        expect(k('ek do', YESNO)).toBeNull();
        expect(k('1 2', YESNO)).toBeNull();
    });
    it('slightly noisy number words (5+ letters) still match', () => {
        expect(k('paanchh', CAUSE)).toBe('5');
        expect(k('shoonya', SHARE)).toBe('0');
    });
});

describe('yes / no', () => {
    it.each(['haan', 'han', 'ha', 'ji', 'yes', 'हाँ', 'हां', 'ହଁ', 'haan ji'])('"%s" is yes', (t) => expect(k(t, YESNO)).toBe('1'));
    it.each(['nahi', 'nahin', 'no', 'नहीं', 'ନାହିଁ', 'na'])('"%s" is no', (t) => expect(k(t, YESNO)).toBe('2'));
    it('consent menu', () => { expect(k('haan', CONSENT)).toBe('1'); expect(k('nahi', CONSENT)).toBe('2'); });
    it('withdraw confirmation: haan confirms, nahi keeps', () => { expect(k('haan', WITHDRAW)).toBe('1'); expect(k('nahi', WITHDRAW)).toBe('2'); });
    it('yes and no together is refused', () => expect(k('haan nahi', YESNO)).toBeNull());
    it('ambiguous yes (two yes options) is refused', () => {
        const two: KeyOption[] = [{ key: '1', label: 'Yes, share' }, { key: '2', label: 'Yes, full detail' }];
        expect(k('haan', two)).toBeNull();
    });
    it('yes on a language menu is NOT mapped to Hindi', () => expect(k('haan', LANG)).toBeNull());
});

describe('label words', () => {
    it.each([['hindi', '1'], ['हिंदी', '1'], ['odia', '2'], ['ଓଡ଼ିଆ', '2'], ['oriya', '2'], ['Hindi mein', '1']])('language "%s"', (t, key) => expect(k(t, LANG)).toBe(key));
    it.each([['ole', '2'], ['hail', '2'], ['jaanwar', '5'], ['wild animal', '5'], ['sookha', '6'], ['drought', '6'], ['khet mein paani', '3'], ['water', '3'], ['bhooskhalan', '4']])('cause "%s"', (t, key) => expect(k(t, CAUSE)).toBe(key));
    it('"pata nahi" picks Not sure, not No', () => expect(k('pata nahi', CAUSE)).toBe('7'));
    it('"pata nahi" on the when menu picks the not-sure option', () => expect(k('pata nahi', WHEN)).toBe('4'));
    it.each([['aaj', '1'], ['today', '1'], ['kal', '2'], ['yesterday', '2']])('when "%s"', (t, key) => expect(k(t, WHEN)).toBe(key));
    it('"do din pehle" is two days ago, not the number 2', () => { expect(k('do din pehle', WHEN)).toBe('3'); expect(k('two days ago', WHEN)).toBe('3'); expect(k('pehle', WHEN)).toBe('4'); });
    it('unrelated speech is refused', () => { expect(k('mujhe paise chahiye', CAUSE)).toBeNull(); expect(k('', CAUSE)).toBeNull(); expect(k('hmm', YESNO)).toBeNull(); });
});

describe('commands and alternatives', () => {
    it('repeat', () => { expect(parseSpoken('dobara', YESNO).command).toBe('repeat'); expect(parseSpoken('repeat please', YESNO).command).toBe('repeat'); });
    it('parseBest takes the alternative that parses', () => {
        const r = parseBest([{ text: 'aek', confidence: 0.4 }, { text: 'one', confidence: 0.7 }], YESNO);
        expect(r.key).toBe('1');
    });
    it('ASR confidence lowers the final confidence', () => {
        const hi = parseBest([{ text: 'one', confidence: 0.95 }], YESNO).confidence;
        const lo = parseBest([{ text: 'one', confidence: 0.5 }], YESNO).confidence;
        expect(hi).toBeGreaterThan(lo);
    });
    it('no alternative matches -> null', () => expect(parseBest([{ text: 'blah' }, { text: 'xyz' }], YESNO).key).toBeNull());
    it('digit speech is high confidence', () => expect(parseSpoken('1', YESNO).confidence).toBeGreaterThan(0.95));
});

// ---- Added with the low-latency voice pass (4 Dec 2026) ----
const CONTINUE: KeyOption[] = [{ key: '#', label: 'Open case now' }];
const WHEN_BACK: KeyOption[] = [...WHEN, { key: '*', label: 'Pichhla jawab badlein' }];

describe('Devanagari date phrases are not read as the number 2', () => {
    it('दो दिन पहले -> 3', () => expect(k('दो दिन पहले', WHEN)).toBe('3'));
    it('2 दिन पहले -> 3', () => expect(k('2 दिन पहले', WHEN)).toBe('3'));
    it('कल -> 2', () => expect(k('कल', WHEN)).toBe('2'));
});

describe('interim fast path (act before the sentence ends)', () => {
    it('a lone number word acts at once', () => expect(interimDigitSafe('ek', CAUSE)?.key).toBe('1'));
    it('a lone digit acts at once', () => expect(interimDigitSafe('5', CAUSE)?.key).toBe('5'));
    it('"do" on the date menu waits (could become "do din pehle")', () => expect(interimDigitSafe('do', WHEN)).toBeNull());
    it('"दो" on the date menu waits', () => expect(interimDigitSafe('दो', WHEN)).toBeNull());
    it('"do" on the plot menu acts', () => expect(interimDigitSafe('do', [{ key: '1', label: 'Plot 1' }, { key: '2', label: 'Plot 2' }])?.key).toBe('2'));
    it('a label word never takes the digit fast path', () => expect(interimDigitSafe('ole', CAUSE)).toBeNull());
    it('a number outside the menu never acts', () => expect(interimDigitSafe('nau', CAUSE)).toBeNull());
});

describe('navigation keys', () => {
    it('"aage" continues when # is offered', () => expect(k('aage', CONTINUE)).toBe('#'));
    it('"haan" continues on a continue-only screen', () => expect(k('haan', CONTINUE)).toBe('#'));
    it('"haan" on a consent menu is still key 1', () => expect(k('haan', CONSENT)).toBe('1'));
    it('"galat" goes back when * is offered', () => expect(k('galat', WHEN_BACK)).toBe('*'));
    it('"galat" does nothing when * is not offered', () => expect(k('galat', WHEN)).toBeNull());
});

describe('read-back label comes from the prompt, in the farmer\'s words', () => {
    const P = '"Kya hua? Katai ke baad baarish 1, Ole 2, Khet mein paani 3, Bhooskhalan/badal phatna 4, Jaanwar 5, Sookha 6, Pata nahi 7."';
    it('key 2 -> Ole', () => expect(promptLabelFor(P, '2')).toBe('Ole'));
    it('key 1 -> Katai ke baad baarish', () => expect(promptLabelFor(P, '1')).toBe('Katai ke baad baarish'));
    it('date menu key 3 -> Do din pehle', () => expect(promptLabelFor('"Kab? Aaj 1, Kal 2, Do din pehle 3, Pehle/pata nahi 4."', '3')).toBe('Do din pehle'));
    it('"khet number 1 ya 2" gives no label (falls back to the button)', () => expect(promptLabelFor('"Aapka khet number 1 ya 2? Jo khet kharab hua wahi dabayein."', '2')).toBeNull());
});
