// GENERATED from src/domain/speechEval.ts (same parser the call uses). Rebuild: npx esbuild src/domain/speechEval.ts --bundle --format=esm --outfile=tools/speech_eval/speechEval.bundle.mjs

// src/input/numberParser.ts
var NUM_WORDS = {
  // 0
  zero: "0",
  shunya: "0",
  shoonya: "0",
  sifar: "0",
  jiro: "0",
  "\u0936\u0942\u0928\u094D\u092F": "0",
  "\u0B36\u0B42\u0B28\u0B4D\u0B5F": "0",
  // 1
  one: "1",
  ek: "1",
  ik: "1",
  won: "1",
  "\u090F\u0915": "1",
  "\u0B0F\u0B15": "1",
  eka: "1",
  // 2
  two: "2",
  do: "2",
  too: "2",
  dho: "2",
  dui: "2",
  "\u0926\u094B": "2",
  "\u0B26\u0B41\u0B07": "2",
  // 3
  three: "3",
  teen: "3",
  tin: "3",
  tini: "3",
  "\u0924\u0940\u0928": "3",
  "\u0B24\u0B3F\u0B28\u0B3F": "3",
  // 4
  four: "4",
  char: "4",
  chaar: "4",
  chari: "4",
  "\u091A\u093E\u0930": "4",
  "\u0B1A\u0B3E\u0B30\u0B3F": "4",
  // 5
  five: "5",
  paanch: "5",
  panch: "5",
  pancha: "5",
  "\u092A\u093E\u0902\u091A": "5",
  "\u092A\u093E\u0901\u091A": "5",
  "\u0B2A\u0B3E\u0B1E\u0B4D\u0B1A": "5",
  // 6
  six: "6",
  chhe: "6",
  chhah: "6",
  chah: "6",
  chha: "6",
  "\u091B\u0939": "6",
  "\u091B\u0947": "6",
  "\u0B1B\u0B05": "6",
  // 7
  seven: "7",
  saat: "7",
  sat: "7",
  sata: "7",
  "\u0938\u093E\u0924": "7",
  "\u0B38\u0B3E\u0B24": "7",
  // 8
  eight: "8",
  aath: "8",
  aat: "8",
  atha: "8",
  "\u0906\u0920": "8",
  "\u0B06\u0B20": "8",
  // 9
  nine: "9",
  nau: "9",
  nou: "9",
  "\u0928\u094C": "9",
  "\u0B28\u0B05": "9"
};
var YES = /* @__PURE__ */ new Set(["haan", "han", "haa", "ha", "ji", "jee", "yes", "yeah", "yep", "theek", "sahi", "hau", "\u0939\u093E\u0901", "\u0939\u093E\u0902", "\u0939\u093E", "\u091C\u0940", "\u0920\u0940\u0915", "\u0938\u0939\u0940", "\u0B39\u0B01", "\u0B39\u0B09"]);
var NO = /* @__PURE__ */ new Set(["nahi", "nahin", "nai", "na", "no", "nope", "\u0928\u0939\u0940\u0902", "\u0928\u0939\u0940", "\u0928\u093E", "\u0B28\u0B3E\u0B39\u0B3F\u0B01", "\u0B28\u0B3E"]);
var NOT_SURE_PHRASES = ["pata nahi", "pata nahin", "pata na", "maloom nahi", "malum nahi", "not sure", "dont know", "do not know", "jaanta nahi", "\u092A\u0924\u093E \u0928\u0939\u0940\u0902", "\u092A\u0924\u093E \u0928\u0939\u0940", "\u0B1C\u0B23\u0B3E \u0B28\u0B3E\u0B39\u0B3F\u0B01", "jana nahin", "jani nahin"];
var NEXT_WORDS = ["aage", "agla", "next", "continue", "chalo", "hash", "aage badho", "\u0906\u0917\u0947", "\u0905\u0917\u0932\u093E", "\u091A\u0932\u094B", "\u0939\u0948\u0936", "\u0B06\u0B17\u0B15\u0B41"];
var BACK_WORDS = ["galat", "peeche", "piche", "pichhla", "badlo", "badlein", "back", "wrong", "star", "\u0917\u0932\u0924", "\u0917\u093C\u0932\u0924", "\u092A\u0940\u091B\u0947", "\u092C\u0926\u0932\u094B", "\u092C\u0926\u0932\u0947\u0902", "\u0938\u094D\u091F\u093E\u0930", "\u0B2D\u0B41\u0B32"];
var REPEAT_WORDS = ["dobara", "dubara", "repeat", "again", "phir se", "fir se", "phir", "\u0926\u094B\u092C\u093E\u0930\u093E", "\u092B\u093F\u0930 \u0938\u0947", "\u0B2A\u0B41\u0B23\u0B3F"];
var LABEL_SYNONYMS = {
  hindi: ["hindi", "\u0939\u093F\u0902\u0926\u0940", "\u0939\u093F\u0928\u094D\u0926\u0940", "\u0B39\u0B3F\u0B28\u0B4D\u0B26\u0B40"],
  odia: ["odia", "oriya", "odiya", "udia", "\u0913\u0921\u093C\u093F\u092F\u093E", "\u0913\u0921\u093F\u092F\u093E", "\u0B13\u0B21\u0B3C\u0B3F\u0B06"],
  hail: ["ole", "ola", "hail", "\u0913\u0932\u0947", "\u0B36\u0B3F\u0B33\u0B3E", "shila"],
  rain: ["baarish", "barish", "barsa", "rain", "\u092C\u093E\u0930\u093F\u0936", "\u0B2C\u0B30\u0B4D\u0B37\u0B3E"],
  cut: ["katai", "kati", "kata", "katne", "\u0915\u091F\u093E\u0908", "\u0915\u091F\u0940"],
  water: ["paani", "pani", "water", "\u092A\u093E\u0928\u0940", "\u0B2A\u0B3E\u0B23\u0B3F", "jal"],
  landslide: ["bhooskhalan", "bhuskhalan", "landslide", "cloudburst", "badal"],
  animal: ["jaanwar", "janwar", "janwaar", "animal", "hathi", "jungli", "\u091C\u093E\u0928\u0935\u0930", "\u0939\u093E\u0925\u0940", "\u091C\u0902\u0917\u0932\u0940", "\u0B1C\u0B28\u0B4D\u0B24\u0B41", "\u0B39\u0B3E\u0B24\u0B40"],
  drought: ["sookha", "sukha", "drought", "\u0938\u0942\u0916\u093E", "\u0B38\u0B41\u0B16\u0B3E"],
  lightning: ["bijli", "lightning", "aag", "fire", "\u092C\u093F\u091C\u0932\u0940"],
  today: ["aaj", "aj", "today", "\u0906\u091C", "\u0B06\u0B1C\u0B3F"],
  yesterday: ["kal", "kaal", "yesterday", "\u0915\u0932", "\u0B17\u0B24\u0B15\u0B3E\u0B32\u0B3F"],
  days: ["parso", "parson", "din", "days"],
  earlier: ["pehle", "pehla", "earlier", "purane"],
  standing: ["khadi", "khadee", "standing"]
};
var STOP = /* @__PURE__ */ new Set(["the", "a", "an", "of", "in", "on", "to", "for", "and", "or", "not", "sure", "key", "press", "ends", "call", "within", "last", "ago", "not", "detail", "status", "only"]);
function normalize(text) {
  return text.toLowerCase().replace(/["'“”‘’.,!?;:()\[\]{}|/\\*#-]+/g, " ").replace(/\s+/g, " ").trim();
}
function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}
function fuzzyHas(token, words) {
  for (const w of words) {
    if (w === token) return true;
    if (token.length >= 5 && w.length >= 5 && levenshtein(token, w) <= 1) return true;
  }
  return false;
}
function optionLabelWords(label) {
  return normalize(label).split(" ").filter((w) => w && !STOP.has(w));
}
function matchesLabelWord(token, labelWord) {
  if (token === labelWord) return true;
  const syn = LABEL_SYNONYMS[labelWord] ?? Object.entries(LABEL_SYNONYMS).find(([k]) => labelWord.startsWith(k))?.[1];
  return !!syn && fuzzyHas(token, syn);
}
var YES_LABEL = /^(yes|confirm|ok|agree|haan)/i;
var NO_LABEL = /^(no\b|no,|no\s|keep|decline|refus|nahi)/i;
var NOT_SURE_LABEL = /not sure|don't know|pata nahi/i;
function parseSpoken(raw, options) {
  const heard = raw;
  const text = normalize(raw);
  const none = { key: null, confidence: 0, via: "none", heard };
  if (!text || !options.length) return none;
  const valid = new Map(options.map((o) => [o.key, o]));
  const tokens = text.split(" ");
  if (REPEAT_WORDS.some((w) => text === w || text.includes(w + " ") || text.endsWith(" " + w))) {
    return { ...none, command: "repeat", via: "semantic", confidence: 0.9 };
  }
  if (valid.has("*") && tokens.some((t) => BACK_WORDS.includes(t))) return { key: "*", confidence: 0.9, via: "semantic", heard };
  if (valid.has("#")) {
    if (NEXT_WORDS.some((w) => w.includes(" ") ? text.includes(w) : tokens.includes(w))) return { key: "#", confidence: 0.9, via: "semantic", heard };
    const yesOnly = tokens.some((t) => YES.has(t)) && !tokens.some((t) => NO.has(t));
    if (yesOnly && !options.some((o) => YES_LABEL.test(o.label.trim()))) return { key: "#", confidence: 0.88, via: "semantic", heard };
  }
  if (NOT_SURE_PHRASES.some((p) => text.includes(p))) {
    const ns = options.filter((o) => NOT_SURE_LABEL.test(o.label));
    if (ns.length === 1) return { key: ns[0].key, confidence: 0.85, via: "semantic", heard };
  }
  let tokens2 = tokens;
  if (/(^|\s)(do|dui|2|two|दो|ଦୁଇ)\s+(din|dina|days?|दिन|ଦିନ)(\s|$)/.test(text) || tokens.includes("parso") || tokens.includes("parson") || tokens.includes("\u092A\u0930\u0938\u094B\u0902")) {
    tokens2 = tokens.filter((t, i) => !(["do", "dui", "2", "two", "\u0926\u094B", "\u0B26\u0B41\u0B07"].includes(t) && ["din", "dina", "day", "days", "\u0926\u093F\u0928", "\u0B26\u0B3F\u0B28"].includes(tokens[i + 1] ?? "")) && t !== "pehle" && t !== "\u092A\u0939\u0932\u0947");
    if (!tokens2.includes("parso")) tokens2 = [...tokens2, "parso"];
  }
  const nums = [];
  for (const tk of tokens2) {
    const d = /^[0-9]$/.test(tk) ? tk : NUM_WORDS[tk] ?? (tk.length >= 5 ? Object.entries(NUM_WORDS).find(([w]) => w.length >= 5 && levenshtein(tk, w) <= 1)?.[1] : void 0);
    if (d !== void 0) nums.push(d);
  }
  const distinct = [...new Set(nums)];
  if (distinct.length === 1 && valid.has(distinct[0])) {
    const viaDigit = tokens2.some((t) => /^[0-9]$/.test(t));
    return { key: distinct[0], confidence: viaDigit ? 0.98 : 0.92, via: viaDigit ? "digit" : "word", heard };
  }
  if (distinct.length > 1) {
    const inMenu = distinct.filter((d) => valid.has(d));
    if (inMenu.length !== 1) return none;
    return none;
  }
  const sayYes = tokens.some((t) => YES.has(t));
  const sayNo = tokens.some((t) => NO.has(t));
  if (sayYes !== sayNo) {
    const rx = sayYes ? YES_LABEL : NO_LABEL;
    const hits = options.filter((o) => rx.test(o.label.trim()));
    if (hits.length === 1) return { key: hits[0].key, confidence: 0.88, via: "semantic", heard };
    if (hits.length > 1) return none;
  }
  const scored = options.map((o) => {
    const lw = optionLabelWords(o.label);
    const score = lw.filter((w) => tokens2.some((t) => matchesLabelWord(t, w))).length;
    return { o, score };
  }).filter((s) => s.score > 0);
  if (scored.length) {
    scored.sort((a, b) => b.score - a.score);
    if (scored.length === 1 || scored[0].score > scored[1].score) {
      return { key: scored[0].o.key, confidence: 0.8, via: "label", heard };
    }
  }
  return none;
}
function interimDigitSafe(raw, options) {
  const r = parseSpoken(raw, options);
  if (!r.key || r.via !== "digit" && r.via !== "word") return null;
  const toks = normalize(raw).split(" ");
  const dateMenu = options.some((o) => /day|din/i.test(o.label));
  if (dateMenu && toks.some((t) => ["do", "dui", "two", "2", "teen", "tin", "three", "\u0926\u094B", "\u0924\u0940\u0928", "\u0B26\u0B41\u0B07", "\u0B24\u0B3F\u0B28\u0B3F"].includes(t))) return null;
  if (toks.length > 3) return null;
  return r;
}

// src/domain/speechEval.ts
var MENUS = {
  LANG: [{ key: "1", label: "Hindi" }, { key: "2", label: "Odia" }],
  YESNO: [{ key: "1", label: "Yes, consent" }, { key: "2", label: "No (ends call)" }],
  CAUSE: [
    { key: "1", label: "Rain/cut crop" },
    { key: "2", label: "Hail" },
    { key: "3", label: "Water-logging" },
    { key: "4", label: "Landslide / cloudburst" },
    { key: "5", label: "Wild animal" },
    { key: "6", label: "Drought" },
    { key: "7", label: "Not sure" }
  ],
  WHEN: [{ key: "1", label: "Today" }, { key: "2", label: "Yesterday" }, { key: "3", label: "2 days ago" }, { key: "4", label: "Not sure" }],
  PLOT: [{ key: "1", label: "Plot 1" }, { key: "2", label: "Plot 2" }]
};
var EVAL_SET = [
  { id: "hi-lang", lang: "hi", menu: "LANG", ref: "\u0939\u093F\u0902\u0926\u0940", roman: "Hindi", expect: "1" },
  { id: "hi-yes", lang: "hi", menu: "YESNO", ref: "\u0939\u093E\u0901", roman: "Haan", expect: "1" },
  { id: "hi-no", lang: "hi", menu: "YESNO", ref: "\u0928\u0939\u0940\u0902", roman: "Nahi", expect: "2" },
  { id: "hi-cause-rain", lang: "hi", menu: "CAUSE", ref: "\u0915\u091F\u093E\u0908 \u0915\u0947 \u092C\u093E\u0926 \u092C\u093E\u0930\u093F\u0936", roman: "Katai ke baad baarish", expect: "1" },
  { id: "hi-cause-hail", lang: "hi", menu: "CAUSE", ref: "\u0913\u0932\u0947 \u0917\u093F\u0930\u0947", roman: "Ole gire", expect: "2" },
  { id: "hi-cause-water", lang: "hi", menu: "CAUSE", ref: "\u0916\u0947\u0924 \u092E\u0947\u0902 \u092A\u093E\u0928\u0940 \u092D\u0930 \u0917\u092F\u093E", roman: "Khet mein paani bhar gaya", expect: "3" },
  { id: "hi-cause-animal", lang: "hi", menu: "CAUSE", ref: "\u091C\u093E\u0928\u0935\u0930", roman: "Jaanwar", expect: "5" },
  { id: "hi-cause-drought", lang: "hi", menu: "CAUSE", ref: "\u0938\u0942\u0916\u093E", roman: "Sookha", expect: "6" },
  { id: "hi-cause-notsure", lang: "hi", menu: "CAUSE", ref: "\u092A\u0924\u093E \u0928\u0939\u0940\u0902", roman: "Pata nahi", expect: "7" },
  { id: "hi-digit-3", lang: "hi", menu: "CAUSE", ref: "\u0924\u0940\u0928", roman: "Teen", expect: "3" },
  { id: "hi-digit-4", lang: "hi", menu: "CAUSE", ref: "\u091A\u093E\u0930", roman: "Chaar", expect: "4" },
  { id: "hi-digit-5", lang: "hi", menu: "CAUSE", ref: "\u092A\u093E\u0901\u091A", roman: "Paanch", expect: "5" },
  { id: "hi-when-today", lang: "hi", menu: "WHEN", ref: "\u0906\u091C", roman: "Aaj", expect: "1" },
  { id: "hi-when-yday", lang: "hi", menu: "WHEN", ref: "\u0915\u0932", roman: "Kal", expect: "2" },
  { id: "hi-when-2days", lang: "hi", menu: "WHEN", ref: "\u0926\u094B \u0926\u093F\u0928 \u092A\u0939\u0932\u0947", roman: "Do din pehle", expect: "3" },
  { id: "hi-plot-2", lang: "hi", menu: "PLOT", ref: "\u0926\u094B", roman: "Do", expect: "2" },
  { id: "hi-digit-1", lang: "hi", menu: "PLOT", ref: "\u090F\u0915", roman: "Ek", expect: "1" },
  // Odia: experimental. The recogniser actually used (or-IN, or hi-IN fallback) is recorded per sample.
  { id: "or-yes", lang: "or", menu: "YESNO", ref: "\u0B39\u0B01", roman: "Han", expect: "1" },
  { id: "or-digit-1", lang: "or", menu: "PLOT", ref: "\u0B0F\u0B15", roman: "Eka", expect: "1" },
  { id: "or-digit-2", lang: "or", menu: "PLOT", ref: "\u0B26\u0B41\u0B07", roman: "Dui", expect: "2" },
  { id: "or-cause-drought", lang: "or", menu: "CAUSE", ref: "\u0B38\u0B41\u0B16\u0B3E", roman: "Sukha", expect: "6" }
];
function werTokens(s) {
  return s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
}
function wordErrorRate(ref, hyp) {
  const r = werTokens(ref), h = werTokens(hyp);
  if (!r.length) return h.length ? 1 : 0;
  let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
  for (let i = 1; i <= r.length; i++) {
    const cur = [i];
    for (let j = 1; j <= h.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[h.length] / r.length;
}
function scoreSample(item, hyp, condition, timing, recogniser) {
  const got = parseSpoken(hyp, MENUS[item.menu]).key;
  return {
    id: item.id,
    lang: item.lang,
    condition,
    ref: item.ref,
    hyp,
    wer: wordErrorRate(item.ref, hyp),
    keyOk: got === item.expect,
    gotKey: got,
    finalMs: timing.finalMs,
    partialMs: timing.partialMs,
    recogniser,
    at: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function partialUsable(item, partial) {
  const menu = MENUS[item.menu];
  const fast = interimDigitSafe(partial, menu);
  if (fast?.key) return fast.key === item.expect;
  return parseSpoken(partial, menu).key === item.expect;
}
var median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
function summarise(rs) {
  if (!rs.length) return { n: 0, keyRate: 0, meanWer: 0, medianFinalMs: null, medianPartialMs: null };
  return {
    n: rs.length,
    keyRate: rs.filter((r) => r.keyOk).length / rs.length,
    meanWer: rs.reduce((a, r) => a + r.wer, 0) / rs.length,
    medianFinalMs: median(rs.map((r) => r.finalMs).filter((x) => x != null)),
    medianPartialMs: median(rs.map((r) => r.partialMs).filter((x) => x != null))
  };
}
function toCsv(rs) {
  const head = "id,lang,condition,recogniser,reference,heard,wer,key_ok,got_key,final_ms,partial_ms,at";
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [head, ...rs.map((r) => [r.id, r.lang, r.condition, r.recogniser, r.ref, r.hyp, r.wer.toFixed(3), r.keyOk, r.gotKey ?? "", r.finalMs ?? "", r.partialMs ?? "", r.at].map(q).join(","))].join("\n");
}
export {
  EVAL_SET,
  MENUS,
  partialUsable,
  scoreSample,
  summarise,
  toCsv,
  werTokens,
  wordErrorRate
};
