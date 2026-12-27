// Style measurements for an abstract (or any passage). Shared by the profile builder and the comparison tool.
// Stores numbers and labels only: no text from the source papers is kept.
const HEDGE = /\b(may|might|could|suggests?|appears?|seems?|likely|possibly|potentially|consistent with|is associated with|are associated with|tend(s)? to|indicat(e|es|ing))\b/gi;
const CAUSAL = /\b(causes?|caused|leads? to|led to|drives?|driven by|results? in|determines?|impacts? on|effect of)\b/gi;
const STOCK = /\b(delve|crucial|pivotal|landscape|underscores?|showcases?|tapestry|testament|multifaceted|notably|furthermore|moreover|additionally|comprehensive|leverage|foster|navigate|realm|holistic|seamless|meticulous|vibrant|interplay|nuanced|paramount)\b/gi;
// ---------- the author's voice: "we", "our", and a single author's "I", "my" ----------
// A capital I is also a roman numeral (Table I, Type I error, World War I), an initial (Smith, I.), a variable
// (investment I, Moran's I) or a stray letter, and in interview papers it is somebody else speaking. It counts as
// the author only before a lower-case word that can follow the pronoun, outside quotation marks.
const LABELLED = "tables?|figures?|figs?|panels?|parts?|types?|phases?|stages?|sections?|chapters?|volumes?|vols?|books?|titles?|articles?|appendi(?:x|ces)|studies|study|experiments?|models?|equations?|eqs?|hypothes[ei]s|propositions?|class(?:es)?|tiers?|levels?|grades?|groups?|categor(?:y|ies)|waves?|rounds?|steps?|cases?|schedules?|annex(?:es)?|exhibits?|columns?|regimes?|regions?|zones?|quadrants?|clusters?|scenarios?|pillars?|factors?|variables?|parameters?|indexe?s?|matri(?:x|ces)|vectors?|sets?|companies|company|firms?|investment|income";
const LABEL_BEFORE = new RegExp(`\\b(${LABELLED})\\s*$`, "i");
const NEVER_BEFORE = /(?:\b(?:Basel|Solvency|MiFID|Axis|War|Moran|Elizabeth|Charles|James|Napoleon|Francis|Leopold|Nicholas|Alexander|let|denoted?(?: by| as)?|the|an?)|['\u2019]s|[=+*/<>\u2264\u2265(\u2013-])\s*$/i;
// "the model I estimate", "every region I observe": a relative clause, not Model I or Region I
const AUTHOR_VERB = /^(?:observed?|use|used|study|studied|examined?|estimated?|described?|defined?|call|called|report|reported|showed|show|present|presented|build|built|test|tested|compared?|proposed?|develop|developed|consider|considered|read|find|found|have|had|do|did|am|was|can|could|would|will|cannot|collect|collected|analy[sz]ed?|focus|discuss|discussed|draw|drew|follow|followed|identify|identified|include|included|exclude|excluded|expect|expected|obtain|obtained|run|ran|rely|relied|visit|visited|interviewed|coded?|matched?|constructed?|drop|dropped|keep|kept|track|tracked|regress|regressed|measured?|rank|ranked|sort|sorted|split|restrict|restricted|ask|asked|take|took|add|added|control|controlled|replaced?|plot|plotted|pool|pooled|cover|covered|adopt|adopted)$/;
const AFTER = "(?:therefore|however|too|thus|then|also|instead|finally|in turn|in contrast|for example)";
const NOT_PRONOUN = /^(?:errors?|and|or|of|in|on|for|to|with|by|at|from|as|per|than|versus|vs|between|into|over|under|is|are|be|has|equal|squared|statistics?|trials?|respondents|schools|index|values?|firms?|regions?|countries|patients|respondents|think|guess|mean|feel|like|love|hate|want|wanted|remember|got|said|told|went|knew|thought|felt)$/;
const S_WORDS = /^(?:was|thus|always|perhaps|sometimes|besides|afterwards|focus|discuss|assess|address|stress|express|process|pass|guess|nevertheless|nonetheless|regress|bypass|cross|access|witness|press|canvass)$/;
const MY_OTHERS = /^(?:father|mother|parents?|husband|wife|sons?|daughters?|brothers?|sisters?|family|kids|children|boss|job|life|friends?|colleagues?|team|manager|company|business|shop)$/;
// Speech inside curly or straight double quotation marks is cut out sentence by sentence; an opening mark stays open for
// at most six sentences, so that one missing closing mark cannot hide the rest of a section.
function outsideQuotes(S) {
  let open = 0;
  return S.map(s => {
    let out = s;
    if (open) { const end = out.search(/[\u201d]/); if (end < 0) { open = open >= 6 ? 0 : open + 1; if (open) return ""; } else { out = out.slice(end + 1); open = 0; } }
    out = out.replace(/\u201c[^\u201d]*\u201d/g, " ").replace(/"[^"]*"/g, " ");
    const start = out.indexOf("\u201c"); if (start >= 0) { out = out.slice(0, start); open = 1; }
    return out;
  });
}
const PRONOUN = new RegExp(`(^|[^\\p{L}\\p{N}_.&])I(?=(?:,? ${AFTER},?)? ([a-z][a-z-]*))`, "gu");
const isLabel = (before, next) => { if (NEVER_BEFORE.test(before)) return true; const m = before.match(LABEL_BEFORE); return !!m && !(/^[a-z]/.test(m[1]) && AUTHOR_VERB.test(next)); };
const isPronoun = (before, next) => !isLabel(before, next) && !NOT_PRONOUN.test(next) && (!/s$/.test(next) || S_WORDS.test(next));
// The sentence with the author's "I" and "my" written as "we" and "our", so that one set of patterns reads both.
const asWe = s => s
  .replace(PRONOUN, (m, lead, next, at) => isPronoun(s.slice(0, at + lead.length), next) ? lead + "we" : m)
  .replace(/\b([Mm])y (?=([a-z][a-z-]*))/g, (m, c, next) => MY_OTHERS.test(next) ? m : (c === "M" ? "Our " : "our "));
const speaks = (s, outside) => /\b(we|our)\b/i.test(s) || /\b(we|our)\b/i.test(asWe(outside));

// ---------- rhetorical moves ----------
const REPORTS = "(?:show|suggest|indicate|reveal|confirm|demonstrate|document|establish)(?:s|ed)?|showed|shown|found|finds?";
const MOVES = [
  ["finding", new RegExp(`\\b(we (?:also |then |further |therefore )?(find|found|show|showed|document|documented|demonstrate|demonstrated|observe|observed)|(results?|findings?|evidence|estimates?|analys[ie]s|interviews|data) (?:also |further )?(${REPORTS})|this (paper|study|article|research) (finds|shows|documents|demonstrates|reveals|found|showed)|(is|are|was|were) (positively|negatively|inversely) (associated|related|correlated)|significant(ly)?|we report)\\b`, "i")],
  ["gap", /\b(little|limited|scarce|lack of|remains? (unclear|unknown|open|unexplored)|gap|understudied|overlooked|has (not|rarely) been|few studies|however,? (prior|existing|the literature|research))\b/i],
  ["method", /\b(using|we (use|employ|estimate|compare|match|link|combine|collect|track|follow|draw on|register|registered|pre-?registere?d?|randomi[sz]e|randomi[sz]ed|interviewed|surveyed)|data (come |are |were )?(from|on)|sample of|panel|survey of|difference-in-differences|instrumental|natural experiment|field experiment|regression|interviews?|case stud(y|ies)|meta-analysis|simulation|we model|model)\b/i],
  ["aim", /\b(this (paper|study|article|research)|(aim|purpose|objective) of (this|the|our)|(our|the) (aim|purpose|objective)|we (examine|investigate|study|analy[sz]e|explore|ask|develop|propose|test))\b/i],
  ["implication", /\b(implications?|contribut\w+|policy ?makers?|managers|practitioners|regulators|inform\w*|important for|adds? to (the |our )?(literature|research|debate|understanding))\b/i]
];
const PRIMARY = ["implication", "finding", "gap", "method", "aim"];
// "managers" and "regulators" are often the people studied, so on their own they do not make a sentence an implication.
const SOFT_IMPL = /\b(contribut\w+|informs?|informed|informative|adds? to)\b/i;
const STRICT_IMPL = /\b(implications?|policy ?makers?|practitioners)\b|\b(managers|regulators|boards|lenders|owners)\b[^.;]{0,40}\b(should|can|need to|may wish|benefit)\b|\b(for|to|help|helps|guide|guides|inform|informs|offers?|gives?|advise) (?:\w+ ){0,2}(managers|regulators)\b|\bshould\b/i;
const sentencesOf = t => String(t).replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/).map(s => s.trim()).filter(s => s.split(/\s+/).length > 3);
const wordsOf = t => String(t).match(/[\p{L}\p{N}'’-]+/gu) || [];
const labels = s => MOVES.filter(([, re]) => re.test(s)).map(([k]) => k);
// A result stated plainly, without "we find" or "results show". Two strengths:
// MEASURED carries its own size (percentage points, an odds ratio, a share of a counted sample) and is a finding anywhere.
// CLAIM is a comparison, a change or a past outcome. The same words can open a paper as motivation ("Digital tools reduce
// the cost of reporting. This study investigates whether ..."), so a claim is a finding only when no aim or gap follows
// before the first other result.
const NUM = "(?:\\d[\\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|half|twice)";
const PCT = "(?:percent|per cent|%|percentage points?|points?|pp|basis points)";
const MEASURED = new RegExp([
  `\\b${NUM}[ -]?(?:percentage points?|pp|points|basis points)\\b`,
  `\\b(?:odds|hazard|risk|incidence) ratio`, `\\bconfidence interval`, `\\bp ?[<=] ?0?\\.\\d`,
  `${NUM} ?(?:percent|per cent|%) (?:more|less|fewer|higher|lower|larger|smaller|longer|shorter|faster|slower)\\b`,
  `${NUM} ?(?:percent|per cent|%) of (?:the |all |our )?\\d[\\d,]*\\b`, `\\b(?:only |just )?\\d+ of (?:the )?\\d+\\b`,
  `\\b(?:median|mean|average|share|bound|estimate|effect|difference|coefficient|elasticity)\\b[^.;]{0,60}\\b(?:is|was|are|were|equals?|reach(?:es|ed)) (?:only |about |at least |almost |nearly )?${NUM} ?${PCT}`,
  `\\b(?:${NUM}) times (?:more|less|as|higher|larger)\\b`, `\\btwice as\\b`
].join("|"), "i");
const CHANGE = "(?:increas|rais|reduc|lower|rais|improv|weaken|strengthen|boost|cut|shorten|lengthen|slow|speed|delay|shrink|widen|narrow|amplif|dampen|mitigat|moderat|crowd|depress|worsen|erod|limit|rise|fall|rose|fell|drop|declin|grow|grew|gain|los|lost|spend|spent|earn|earned|disappear|persist|vanish|recover|cluster|bring|brought)";
const CLAIM = new RegExp([
  `\\b(?:more|less|fewer|higher|lower|larger|smaller|longer|shorter|faster|slower|sooner|later|earlier|stronger|weaker|better|worse|greater)\\b[^.;]{0,90}\\b(?:than|where|when|once|if|among|in|for|before|after)\\b`,
  `\\b(?:more|less) likely to\\b`, `\\bassociated with\\b`, `\\b(?:predicts?|predicted)\\b`,
  `\\b(?:had|has|have) no (?:\\w+ )?(?:effect|influence|impact|association)\\b`, `\\b(?:did|do|does) not (?:differ|change|vary|depend|improve|affect|explain|matter)\\b`,
  `\\badd(?:s|ed)? (?:nothing|little|no)\\b`, `\\bneither\\b[^.;]{0,60}\\bnor\\b`, `\\b(?:effects?|delay|advantage|gains?|loss(?:es)?|increase|decrease|decline|difference|gap|relationship|association|link|pattern|result) (?:is|are|was|were|holds?|held|disappears?|disappeared|persists?|comes?|came|cluster(?:s|ed)?)\\b`,
  `\\b${CHANGE}(?:e|es|s|ed|ied|ies|d)?\\b`
].join("|"), "i");
const PAST = /\b(?!(?:need|indeed|speed|exceed|proceed|succeed|embed|unprecedented|based|so-called|related|limited|hundred|sacred|feed|seed|breed)\b)(?:\w{3,}ed|were|was|had|did|rose|fell|grew|lost|kept|spent|made|took|chose|paid|built|left|went|came|gave|sold|won|led)\b/i;
const CONTEXT = /\b(recent(ly)?|recent years|decades?|century|increasingly|growing (attention|interest|body)|continues? to|(has|have) (become|been|received|attracted|focused|responded|grown|emerged|changed)|plays? an? |account for (?:about |around |over |more than |some )?\d+ ?(?:%|percent|per cent) of (?:all|global|total|employment|jobs|firms)|literature|theor(y|ies|ists?)|scholars|researchers|debate[ds]?|previous|prior|existing|earlier (studies|work|research)|studies|traditionally|typically|usually|often|widely|commonly|generally|is important|are important|(is|are) (an? )?(central|key|critical|essential|vital|common|major)|whether|how|why|may|might|can|should|must|would|will|need(s)? to|global(ly)?|worldwide|governments?|pandemic|since (the )?(19|20)\d\d|\((?:[A-Z][^()]*,? )?(19|20)\d\d\))\b/i;
const MOTIVE = /\b(this (paper|study|article|research) (aims?|seeks?|asks?|examines?|investigates?|explores?|analy[sz]es|studies|addresses|reviews?|proposes|develops)|in this (paper|study|article)|(aim|purpose|objective) of|(our|the) (aim|purpose|objective)|we (ask|investigate|explore|aim|seek|test|develop|propose|address)|whether)\b/i;
// "one added table", "the registered test": a participle before a noun is not a past-tense result
const PARTICIPLE = /\b(a|an|the|one|two|three|each|every|no|any|some|our|its|their)\s+\w+ed\b/gi;
// kind of an unlabelled sentence: "measured", "claim" or ""
const plain = s => MEASURED.test(s) && !/\b(recent years|decades?|literature|previous|prior|studies|account for)\b/i.test(s) ? "measured" : !CONTEXT.test(s) && (CLAIM.test(s) || PAST.test(s.replace(PARTICIPLE, "$1"))) ? "claim" : "";
const pick = (s, L) => L.includes("implication") && STRICT_IMPL.test(s) ? "implication" : PRIMARY.slice(1).find(k => L.includes(k)) || (L.includes("implication") && SOFT_IMPL.test(s) ? "implication" : "");
// ---------- the opening sentence ----------
// On its own, "X reduces Y" can be the paper's result or the motivation, so the opening is read together with the sentence
// after it. A result is followed by more of the result, or by "To establish this, we ..."; a motivation is followed by a
// contrast, a question, or the sentence that says what the paper does. When in doubt the opening stays background, because
// most papers open with background. Measured on published abstracts: tests/fixtures/openings-check.json.
const OWN = /\b(we|our|this (paper|study|article|research|work)|the (results?|findings?|estimates?|analys[ie]s|interviews)|(table|figure) \w+)\b/i;
const ASKS = /\b(we (?:\w+ ){0,2}(examine|investigate|study|analy[sz]e|explore|ask|develop|propose|test|assess|evaluate|consider)|this (?:paper|study|article|research) (?:\w+ ){0,2}(aims?|seeks?|asks?|examines?|investigates?|explores?|analy[sz]es|studies|assesses|evaluates|addresses))\b/i;
const TELLS = /\b(finds?|found|shows?|showed|shown|documents?|documented|demonstrates?|demonstrated|reveals?|revealed|observed?|provides? (?:\w+ ){0,3}evidence that|reports? that)\b/i;
const OTHERS = /\b(evidence|research|studies|theor\w+|literature|view|wisdom|models?|scholars|observers|critics|proponents|empirical(?:ly)?|hypothes[ei]s) (?:\w+ ){0,4}(suggests?|documents?|finds?|shows?|shown|predicts?|argues?|believes?|provides?|highlights?|emphasi[sz]es?|holds?|that)\b|^(?:in \d{4}|on \w+ \d|since|during|after \d|there (?:is|are|has|have)|many|most|several|some|in (?:many|most|recent|the (?:past|last|race)))\b|\b(?:said|believed|thought|argued|known|considered|described|expected|intended|designed|attempted|aims?|supposed) (?:to|that|as)\b|\b(?:is|are) (?:an? |the )?(?:\w+ )?(?:question|problem|challenge|threat|puzzle|concern|part|source|determinant|driver|issue|controversial|important|essential|crucial|widespread|difficult|needed)\b|\bhas (?:halved|doubled|tripled)\b|\bincreas(?:ed|ing) (?:from|concern)\b|\b(?:tend|tends) to\b|\b(?:than in the past|ago|ambiguous|inconclusive|mixed|potential|could (?:be|have|also|affect|help|lead|result)|requiring)\b|\btake\w* (?:significant |a long )?time\b|\b(?:tracked|introduced|passed|enacted|adopted|launched|instituted|signed)\b/i;
const TURNS = /^(?:however|yet|but|while|although|though|despite|nevertheless|still|whereas|accordingly|recently|in \d{4}|for (?:example|instance)|motivated by|given this)\b|\?["\u201d)]?$|\b(?:little is known|unclear|unknown|puzzl\w+|limited evidence|understudied|overlooked)\b/i;
const BACKS = /\b(?:test|demonstrate|establish|show|verify|confirm|document|check|identify|isolate) (?:this|that this|these|it)\b|^(?:to (?:establish|demonstrate|verify|confirm) |this (?:result|finding|effect|difference|pattern|relation(?:ship)?|gap|advantage|divergence)\b|these (?:results|findings|effects|differences|patterns)\b|the (?:\w+[- ]?){0,2}(?:effects?|difference|result|mechanism|impact|relation(?:ship)?|pattern|gap|gains?|losses) \b|we also (?:find|show|document)|empirically\b|on average\b|they (?:also|are|do|have)\b)|\b(?:this|the) (?:result|finding)\b/i;
const STARTS = /\b(?:we|this (?:paper|study|article|research)|in this (?:paper|study|article)|the (?:aim|purpose|objective))\b/i;
// verbs and forms in which a general statement of a result is put: "X shapes Y", "X is largest when", "X can reduce Y"
const STATES = /\b(?:influences?|affects?|shapes?|drives?|generates?|determines?|responds? to|modif(?:y|ies)|predicts?|causes?|leads? to|depends? on|varies with|matters? for|would face|is (?:substantially|largely|mostly|entirely|partly) \w+ed|(?:is|are) \w+est (?:when|where|among|for|in))\b/i;
const SOFTENER = /\b(?:can|often)\b/gi; // these words alone do not make an opening background
const settled = s => !CONTEXT.test(s.replace(SOFTENER, " "));
const MORE = /\b\w+ (?:(?:and|or) \w+ )?(?:substantially |significantly |much |far )?(?:more|less|fewer|higher|lower|larger|smaller|longer|shorter|sooner|later|earlier) (?:\w+|than|when|once)\b/i;
const says = s => MEASURED.test(s) || CLAIM.test(s) || MOVES[0][1].test(s) || STATES.test(s) || MORE.test(s);
const readsOn = s => BACKS.test(s) || (!TURNS.test(s) && !STARTS.test(s) && !OTHERS.test(s) && settled(s) && says(s));
// the sentences share a subject: a word of six letters or more, compared by its first six
const stems = s => new Set((s.toLowerCase().match(/[a-z]{6,}/g) || []).map(w => w.slice(0, 6)));
const sameSubject = (a, b) => { const A = stems(a); return [...stems(b)].some(w => A.has(w)); };
// a finished event told in the past tense, with no date and nobody else named as its source
const EVENT = s => PAST.test(s.replace(PARTICIPLE, "$1")) && !/\b(?:19|20)\d\d\b|\b(?:has|have|had)\b/.test(s) && (MEASURED.test(s) || CLAIM.test(s) || /\b\d[\d,]* (?:percent|per cent)\b|\b(?:once|only)\b/i.test(s));
// "finding" when the opening gives the paper's own result, "" when it does not
function opening(S) {
  const [s, next, third = ""] = S;
  if (OWN.test(s)) return (ASKS.test(s) && !TELLS.test(s)) || !(TELLS.test(s) || MOVES[0][1].test(s)) ? "" : "finding";
  if (!next || OTHERS.test(s) || /\?["\u201d)]?$/.test(s)) return "";
  if (BACKS.test(next)) return settled(s) || MEASURED.test(s) ? "finding" : "";
  if (!settled(s) || TURNS.test(next)) return "";
  if (EVENT(s) && !ASKS.test(next)) return "finding";
  if (!says(s)) return "";
  if (STARTS.test(next)) return TELLS.test(next) && sameSubject(s, next) ? "finding" : "";
  return readsOn(next) && (MEASURED.test(next) || !(ASKS.test(third) && !TELLS.test(third) && !BACKS.test(third))) ? "finding" : "";
}
// Labels and the main move of every sentence of a passage, read in order.
function movesOf(sentences) {
  const S = sentences.map(asWe), L = S.map(labels), kind = S.map(plain);
  const main = S.map((s, i) => {
    if (kind[i] === "measured" && !L[i].includes("finding") && !L[i].includes("method") && !(L[i].includes("implication") && STRICT_IMPL.test(s))) L[i] = ["finding", ...L[i].filter(k => k !== "gap")];
    return L[i].length ? pick(s, L[i]) : "";
  });
  if (S.length > 1) {
    const first = opening(S);
    if (first) { main[0] = first; if (!L[0].includes(first)) L[0] = [first, ...L[0]]; }
    else if (main[0] === "finding" || main[0] === "implication") {
      L[0] = L[0].filter(k => k !== "finding" && k !== "implication");
      main[0] = OWN.test(S[0]) || ASKS.test(S[0]) ? pick(S[0], L[0]) || "aim" : L[0].includes("gap") ? "gap" : "background";
    }
    for (let i = 1; i < S.length; i++) {
      const before = main.slice(0, i).filter(x => x && x !== "gap" && x !== "background").length;
      // no result of the paper can come before the paper has spoken: a claim or somebody else's evidence there is background
      if (!before && main[i] === "finding" && !OWN.test(S[i]) && kind[i] !== "measured") { L[i] = L[i].filter(k => k !== "finding"); main[i] = L[i].includes("gap") ? "gap" : ""; continue; }
      if (!before || kind[i] !== "claim" || (main[i] && main[i] !== "gap") || (main[i] === "gap" && !CLAIM.test(S[i]))) continue;
      let later = false;
      for (let j = i + 1; j < S.length; j++) { if (main[j] === "finding") break; if ((main[j] === "gap" && kind[j] !== "claim") || MOTIVE.test(S[j])) { later = true; break; } }
      if (!later || main[0] === "finding") { main[i] = "finding"; L[i] = ["finding", ...L[i]]; }
    }
  }
  return { main: main.map(m => m || "background"), labels: L };
}
function measure(text) {
  const S = sentencesOf(text), W = wordsOf(text), n = Math.max(W.length, 1);
  const lens = S.map(s => wordsOf(s).length), mean = lens.reduce((a, b) => a + b, 0) / Math.max(lens.length, 1);
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(lens.length, 1));
  const cnt = re => (String(text).match(re) || []).length;
  const nums = (String(text).match(/\b\d[\d,.]*%?/g) || []).filter(x => !/^(19|20)\d{2}$/.test(x)).length;
  const read = movesOf(S), moves = read.main, present = [...new Set(read.labels.flat().concat(moves))], outside = outsideQuotes(S);
  return {
    words: W.length, sentences: S.length, meanSentence: +mean.toFixed(1), sdSentence: +sd.toFixed(1),
    longSentenceShare: +(lens.filter(l => l > 35).length / Math.max(lens.length, 1)).toFixed(3),
    weShare: +(S.filter((s, i) => speaks(s, outside[i])).length / Math.max(S.length, 1)).toFixed(3),
    passiveShare: +(S.filter(s => /\b(is|are|was|were|been|be|being)\s+(\w+ly\s+)?\w+(ed|en)\b/i.test(s)).length / Math.max(S.length, 1)).toFixed(3),
    hedgesPer100: +(100 * cnt(HEDGE) / n).toFixed(2), causalPer100: +(100 * cnt(CAUSAL) / n).toFixed(2), stockPer1k: +(1000 * cnt(STOCK) / n).toFixed(2),
    numbers: nums, dataClause: /\b\d[\d,]*\s+(?:[a-z-]+\s+){0,2}(firms|companies|enterprises|establishments|smes|observations|respondents|countries|banks|households|firm-years|employees|managers|cases)\b|\bn\s*=\s*\d/i.test(text) ? 1 : 0,
    firstMove: moves[0] || "none", lastMove: moves[moves.length - 1] || "none", moveSequence: moves.join(">"), moves: present
  };
}
const METRICS = ["words", "sentences", "meanSentence", "sdSentence", "longSentenceShare", "weShare", "passiveShare", "hedgesPer100", "causalPer100", "stockPer1k", "numbers"];
const LABEL = { words: "Abstract length (words)", sentences: "Sentences", meanSentence: "Mean sentence length", sdSentence: "Sentence-length variety", longSentenceShare: "Share of sentences over 35 words", weShare: "Sentences in active 'we' or 'I' voice", passiveShare: "Passive sentences", hedgesPer100: "Hedges per 100 words", causalPer100: "Causal verbs per 100 words", stockPer1k: "AI-style stock words per 1,000", numbers: "Numbers reported" };
const FIX = {
  words: ["Shorten the abstract to the profile range; cut background sentences first.", "Add the missing elements (data, main number, implication) rather than padding."],
  meanSentence: ["Split long sentences; Q1 abstracts average shorter sentences.", "Combine very short sentences that repeat one idea."],
  longSentenceShare: ["Split sentences over 35 words.", ""], weShare: ["Vary the subject; not every sentence needs 'we' or 'I'.", "State what you did and found in active voice ('We find...', or 'I find...' in a single-author paper)."],
  passiveShare: ["Replace passive constructions with active ones where the actor matters.", ""], hedgesPer100: ["Remove hedges the design does not require.", "Hedge claims the design cannot support."],
  causalPer100: ["Check causal verbs: use 'is associated with' unless the design identifies causation.", ""], stockPer1k: ["Remove stock words (crucial, notably, moreover...).", ""],
  numbers: ["Keep only the one or two numbers that carry the finding.", "Report one or two key numbers from the results."], sentences: ["Reduce the number of sentences.", "Develop the abstract to the usual structure."], sdSentence: ["", "Vary sentence length a little more."]
};
function quantile(a, q) { const s = a.slice().sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return +(s[lo] + (s[hi] - s[lo]) * (i - lo)).toFixed(3); }
function summarise(rows) {
  const m = {}; METRICS.forEach(k => { const v = rows.map(r => r[k]).filter(x => typeof x === "number"); m[k] = { p25: quantile(v, 0.25), median: quantile(v, 0.5), p75: quantile(v, 0.75) }; });
  const share = f => +(rows.filter(f).length / Math.max(rows.length, 1)).toFixed(3);
  const dist = key => { const c = {}; rows.forEach(r => c[r[key]] = (c[r[key]] || 0) + 1); return Object.fromEntries(Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / rows.length).toFixed(3)])); };
  const movePresence = {}; ["background", "gap", "aim", "method", "finding", "implication"].forEach(mv => movePresence[mv] = share(r => r.moves.includes(mv)));
  return { n: rows.length, metrics: m, dataClauseShare: share(r => r.dataClause), firstMove: dist("firstMove"), lastMove: dist("lastMove"), movePresence };
}
function compare(text, profile) {
  const x = measure(text), gaps = [];
  METRICS.forEach(k => { const p = profile.metrics[k]; if (!p || p.p25 === null) return; const v = x[k]; if (v < p.p25) gaps.push({ metric: k, label: LABEL[k], value: v, p25: p.p25, median: p.median, p75: p.p75, side: "below", fix: FIX[k] ? FIX[k][1] || FIX[k][0] : "" }); else if (v > p.p75) gaps.push({ metric: k, label: LABEL[k], value: v, p25: p.p25, median: p.median, p75: p.p75, side: "above", fix: FIX[k] ? FIX[k][0] : "" }); });
  const iqr = k => Math.max((profile.metrics[k].p75 - profile.metrics[k].p25) || 1e-9, 1e-9);
  gaps.forEach(g => g.size = +(Math.abs(g.value - g.median) / iqr(g.metric)).toFixed(2));
  gaps.sort((a, b) => b.size - a.size);
  const moveNotes = [];
  if (profile.movePresence.finding > 0.6 && !x.moves.includes("finding")) moveNotes.push(`${Math.round(profile.movePresence.finding * 100)}% of profile abstracts state a finding; this one does not.`);
  if (profile.movePresence.method > 0.6 && !x.moves.includes("method")) moveNotes.push(`${Math.round(profile.movePresence.method * 100)}% of profile abstracts name the data or method; this one does not.`);
  if (profile.dataClauseShare > 0.4 && !x.dataClause) moveNotes.push(`${Math.round(profile.dataClauseShare * 100)}% of profile abstracts give the sample size in one clause; this one does not.`);
  const topFirst = Object.keys(profile.firstMove)[0]; if (topFirst && x.firstMove === "background" && topFirst !== "background") moveNotes.push(`This abstract opens with background; the most common opening in the profile is "${topFirst}" (${Math.round(profile.firstMove[topFirst] * 100)}%).`);
  const outside = gaps.length / METRICS.length;
  return { measured: x, distance: +(100 * outside).toFixed(0), withinProfile: METRICS.length - gaps.length, metricsChecked: METRICS.length, largestGaps: gaps.slice(0, 3), allGaps: gaps, moveNotes, profileN: profile.n,
    note: "Distance = share of measures outside the middle 50% of the Q1 profile. It describes style, not quality, and cannot fix a weak contribution." };
}
// Raise this when a measure is counted differently: saved measurements of corpus papers are then taken again.
const VERSION = 3;
export { measure, summarise, compare, METRICS, LABEL, VERSION };
export default { measure, summarise, compare, METRICS, LABEL, VERSION };
