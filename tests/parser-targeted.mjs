// Targeted parser tests written to kill mutants that survived the first mutation run (QA audit 5 Dec 2026).
import { build } from 'esbuild';
const out = await build({ stdin: { contents: "export * from './src/input/numberParser';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const P = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const CAUSE = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ key: String(k), label: `Option ${k}` }));
const DATE = [{ key: '1', label: 'Today' }, { key: '2', label: 'Yesterday' }, { key: '3', label: '2 days ago' }, { key: '4', label: 'Not sure' }]; // the app's real date-menu labels
let pass = 0, fail = 0;
const eq = (name, got, want) => { if (got === want) pass++; else { fail++; console.log('FAIL', name, '-> got', got, 'want', want); } };
// parseBest: pick the best alternative that parses, not the most confident garbage; first wins a tie
eq('parseBest skips a confident non-answer', P.parseBest([{ text: 'bakwas', confidence: 0.99 }, { text: 'do', confidence: 0.6 }], CAUSE).key, '2');
eq('parseBest keeps the first of two equal alternatives', P.parseBest([{ text: 'ek', confidence: 0.9 }, { text: 'do', confidence: 0.9 }], CAUSE).key, '1');
eq('parseBest with no parse returns null', P.parseBest([{ text: 'bakwas', confidence: 0.9 }], CAUSE).key, null);
// label scoring: a tie between labels is refused; a single unmatched option is never chosen
eq('label tie refused', P.parseSpoken('paani', [{ key: '1', label: 'Khet mein paani' }, { key: '2', label: 'Paani bhar gaya' }]).key, null);
eq('label with more matching words wins', P.parseSpoken('khet paani', [{ key: '1', label: 'Khet mein paani' }, { key: '2', label: 'Paani bhar gaya' }]).key, '1');
eq('single option, no word matches -> null', P.parseSpoken('bakwas', [{ key: '1', label: 'Aage badhein' }]).key, null);
// "#" (continue): only an explicit yes / next word, never a random utterance
eq('# not chosen for garbage', P.parseSpoken('bakwas', [{ key: '1', label: 'Option 1' }, { key: '#', label: 'Aage' }]).key, null);
eq('# chosen for haan when no Yes option exists', P.parseSpoken('haan', [{ key: '1', label: 'Option 1' }, { key: '#', label: 'Aage' }]).key, '#');
// an out-of-menu number does not block a clear label answer
eq('out-of-menu number falls through to label', P.parseSpoken('nau baje ole gire', [{ key: '1', label: 'Ole' }, { key: '2', label: 'Sookha' }]).key, '1');
// fuzzy number words (length >= 5, one edit)
eq('fuzzy "paanc" -> 5', P.parseSpoken('paanc', CAUSE).key, '5');
// interim early-accept: a 3-token repeat is still a single number
eq('interim: "ek ek ek" may be acted on', P.interimDigitSafe('ek ek ek', CAUSE)?.key ?? null, '1');
eq('interim: 4+ tokens waits', P.interimDigitSafe('ek ek ek ek', CAUSE), null);
// date phrases are not the number 2
eq('date: "do din pehle" -> 3', P.parseSpoken('do din pehle', DATE).key, '3');
eq('date: "parso" -> 3', P.parseSpoken('parso', DATE).key, '3');
eq('date: "do" alone -> 2', P.parseSpoken('do', DATE).key, '2');
eq('date: "kal" -> 2', P.parseSpoken('kal', DATE).key, '2');
// two numbers where only one is in the menu: still refused (never guess)
eq('one in-menu + one out-of-menu number refused', P.parseSpoken('ek nau', [{ key: '1', label: 'Haan' }, { key: '2', label: 'Nahi' }]).key, null);
// "haan" on a menu with no Yes option does not block a label answer
eq('"haan ole" on a cause menu -> Ole', P.parseSpoken('haan ole', [{ key: '1', label: 'Ole' }, { key: '2', label: 'Sookha' }]).key, '1');
console.log(`Parser targeted tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
