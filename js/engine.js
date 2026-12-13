// Lean Prompt compression engine. Runs entirely in the browser: no server, no AI model.
// Exports: compress(text, level), tokens(text), diff(raw, lean), toDigits(text).
//
// Levels
//   1 Light     filler words, stutters and self-corrections only
//   2 Balanced  + greetings, politeness, request openers, hedges, wordy phrases, number words
//   3 Max       + articles and telegraphic restatements of common tasks
//
// Guiding rule: meaning safety beats token savings. When unsure, keep the word.
// Protected spans (quotes, code, URLs, emails, file paths, identifiers, dates and times)
// are swapped out before any rule runs and restored afterwards, so no rule can touch them.

// ---------- number words ----------
const UNITS = {zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const SCALE = {hundred:100,thousand:1e3,million:1e6,billion:1e9};
const NW = '(?:' + Object.keys(UNITS).concat(Object.keys(SCALE)).join('|') + ')';
const NUMRE = new RegExp('\\b' + NW + '(?:[\\s-]+' + NW + ')*\\b', 'gi');

function toDigits(s) {
  s = s.replace(new RegExp('\\b(hundred|thousand|million)\\s+and\\s+(?=' + NW + ')', 'gi'), '$1 ');
  return s.replace(NUMRE, m => {
    const ws = m.toLowerCase().split(/[\s-]+/);
    if (ws.length === 1 && /^(one|zero)$/.test(ws[0])) return m;   // "no one", "one of": keep
    if (ws[0] in SCALE) return m;                                   // "hundred" alone: keep
    let total = 0, cur = 0, last = '';
    for (const w of ws) {
      const v = UNITS[w];
      const t = w in SCALE ? 's' : v < 10 ? 'u' : v < 20 ? 't' : 'd';
      // only well-formed sequences ("twenty five", "three thousand four hundred")
      if (last && !(last === 's' || (last === 'd' && (t === 'u' || t === 's')) || ((last === 'u' || last === 't') && t === 's'))) return m;
      if (t === 's') { if (w === 'hundred') cur = (cur || 1) * 100; else { total += (cur || 1) * SCALE[w]; cur = 0; } }
      else cur += v;
      last = t;
    }
    return String(total + cur);
  });
}

// ---------- protected spans ----------
const PROTECT = [
  /[-]/g,                                       // private-use chars already in the input
  /```[\s\S]*?```/g,                                        // code blocks
  /`[^`\n]+`/g,                                             // inline code
  /"[^"\n]*"/g, /“[^”\n]*”/g,                               // double quotes
  /\b(?:https?:\/\/|www\.)[^\s<>"]*[^\s<>".,;:!?)]/gi,      // URLs
  /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,                        // emails
  /(?:~|\.{1,2})\/[\w./-]*[\w-]|\/(?:[\w.-]+\/)+[\w.-]*\w/g, // unix paths
  /\b[A-Za-z]:\\[^\s,;]+/g,                                 // windows paths
  /\b[\w-]+\.(?:py|js|mjs|ts|tsx|jsx|json|csv|tsv|md|txt|html|css|java|rb|go|rs|cpp|c|h|cs|php|swift|kt|sql|yaml|yml|xml|pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|svg|sh|env|toml|ini|log|ipynb|lock)\b/gi, // file names
  /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?\b/g,  // ISO dates
  /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g,                    // 3/4, 3/4/2027
  /\b\d{1,2}:\d{2}(?:\s?(?:[ap]m\b|[ap]\.m\.(?=\s*[a-z,])))?/gi,                   // times
  /\b(?:e\.g|i\.e|etc|vs|approx|incl)\./gi,                 // abbreviations (keep the dots)
  /\b[a-z]+[A-Z]\w*\b|\b[A-Za-z]\w*_\w+\b/g                 // camelCase and snake_case identifiers
];
const SINGLE_QUOTED = /(^|[\s(])('[^'\n]+')(?=[\s.,;:!?)]|$)/g;
const DECIMAL = /\b\d+(?:\.\d+)+\b/g;                    // 3.12, 1.2.3 (kept as numbers)
// Placeholders: U+E000.. for protected text, U+F000.. for protected numbers.
const PH_TEXT = 0xE000, PH_NUM = 0xF000;

function protect(s) {
  const spans = [];
  const keep = base => m => { spans.push(m); return String.fromCharCode(base + spans.length - 1); };
  for (const re of PROTECT) s = s.replace(re, keep(PH_TEXT));
  s = s.replace(SINGLE_QUOTED, (m, pre, q) => pre + keep(PH_TEXT)(q));
  s = s.replace(DECIMAL, keep(PH_NUM));
  return {s, spans};
}
const restore = (s, spans) => s.replace(/[-]/g, c => {
  const code = c.charCodeAt(0);
  return spans[code - (code >= PH_NUM ? PH_NUM : PH_TEXT)] ?? c;
});

// ---------- shared word lists ----------
// Task verbs: a request opener is only dropped when a task verb follows it,
// so "Can you see images?" stays a question.
const VERB = '(?:write|summari[sz]e|explain|help|make|create|generate|give|list|draft|translate|fix|review|check|find|tell|show|rewrite|edit|add|remove|delete|update|convert|compare|suggest|recommend|build|design|plan|analy[sz]e|debug|refactor|format|outline|describe|calculate|sort|organi[sz]e|proofread|shorten|expand|brainstorm|prepare|turn|change|clean|correct|improve|optimi[sz]e|answer|teach|walk|read|reply|respond|test|document|simplify|break|split|merge|extract|identify|name|come|put|use|keep|send|schedule|book|create|set|look|go|run|implement|install|search|research|draw|plot|compose|polish|paraphrase|tighten|cut|rename|count|estimate|predict|classify|label|tag|grade|score|rank|evaluate|assess|export|import|save|print|download|upload|share|automate|deploy|migrate|scrape|parse|validate|visuali[sz]e|chart|map|transcribe|cite|annotate|highlight|act|pretend|imagine|play|be|assume|consider|focus|start|stop|continue|avoid|treat|ask|email|text|call|remind|order|pick|choose|decide)';
const TASKVERB_RE = new RegExp('^' + VERB + '$', 'i');
const INTENSIFIER = /^(?:super|so|really|very|totally|completely|pretty|crazy|insanely|way|too|kinda|sorta|broken|slow|fast|bad|terrible|huge|tiny|big|small|weird|impossible|useless|awful|amazing|perfect|wrong|stuck|done|finished|ready|confusing|messy|ugly)$/i;
// Request openers. "you can / you'd" only count after a lead-in ("I was wondering if you can"),
// so a statement like "You can use tabs." is never turned into an instruction.
const OPENER = '(?:(?:(?:i was wondering|i\'m wondering|i wonder|i wanted to ask|i wanted to know|i was going to ask) if |(?:i was hoping|i\'m hoping)(?: that)? |do you think |is there any way )(?:you could|you can|you would|you\'d|could you|can you)|(?:could|can|would|will) you)(?: possibly)?(?: be able to)?';
const OPEN_FILL = '(?:\\s+(?:please|maybe|perhaps|possibly|kindly))*';
// Adverbs that carry an instruction: never dropped, and "really/very" in front of them stays.
const INSTRUCTION_ADV = /^\s*(?:simply|briefly|exactly|only|never|always|clearly|concisely|carefully|thoroughly|precisely|step by step|in detail)\b/i;
// "proofreading" -> "proofread", "writing" -> "write", "debugging" -> "debug"
function baseVerb(g) {
  const stem = g.toLowerCase().slice(0, -3);
  for (const c of [stem, stem + 'e', stem.slice(0, -1)]) if (c.length > 1 && TASKVERB_RE.test(c)) return c;
  return '';
}
const NEG_BEFORE = /\b(?:not|never|no|don't|doesn't|didn't|isn't|aren't|wasn't|won't|can't|cannot|shouldn't|wouldn't|couldn't)\s*$/i;
const LENGTH_UNIT = '(?:words?|sentences?|paragraphs?|characters?|lines?|bullet points?|bullets|pages?|tokens)';
const BOUND_AFTER = new RegExp('^\\s*(?:' + NW + '|\\d)[\\w\\s,.-]{0,40}?\\b(?:or (?:less|fewer|under|more|so)|at most|max(?:imum)?|tops)\\b', 'i');
const NUM_AHEAD = new RegExp('^\\s+(?:about |around )?(?:[\\d\\uF000-\\uF8FF]|' + NW + '\\b)', 'i');
const IS_NUM = new RegExp('^(?:\\d[\\d,.]*\\w*|[\\uF000-\\uF8FF]|' + NW + ')$', 'i');
const before = (args) => args[args.length - 1].slice(0, args[args.length - 2]);   // text before a match
const after = (args, m) => args[args.length - 1].slice(args[args.length - 2] + m.length);

// "like" in front of a number means "about", unless a bound follows ("like 500 words or less").
const likeNumber = (rest) => BOUND_AFTER.test(rest) ? '' : 'about';

// ---------- markers ----------
// Removed fillers leave a marker (M) so the commas around them can be resolved together.
const M = '\u0001';
const FW = /^(?:that|and|or|but|to|the|a|an|is|are|was|were|for|with|of|in|on|at|so|if|be|been|being|my|your|could|would|can|will|should|must|might|may|do|does|did|has|have|had|get|got|need|needs|take|takes|than|under|over|around|about|by|from|into|as|i|you|please)$/i;
// A comma next to a removed filler is usually a speech artifact ("the button, um, bigger").
// It is kept when it still separates something: before a number, a name, a new clause,
// after "first/then/finally", or inside a comma list ("eggs, um, milk, and bread").
const SEQ = /^(?:first|second|third|fourth|fifth|next|then|finally|lastly|also|however|otherwise|firstly|secondly)$/i;
const CLAUSE_AFTER = new RegExp('^\\s*(?:[\\d\\uE000-\\uF8FF]|(?:and|but|or|so|then|which|because|if|when|while|though|although|' + NW + ')\\b)', 'i');
function clean(s) {
  return s.replace(/(\w*)(\s*,)?\s*((?:\u0001\s*,?\s*)+)/g, (m, prev, commaBefore, run, off, str) => {
    const commaAfter = run.includes(',');
    let keep = false;
    if (prev && !FW.test(prev) && !TASKVERB_RE.test(prev) && (commaBefore || commaAfter)) {
      const rest = str.slice(off + m.length);
      keep = SEQ.test(prev) || CLAUSE_AFTER.test(rest) || /^\s*[A-Z]/.test(rest) ||
        (!!commaBefore && commaAfter && /^[^.!?]*,\s*(?:and|or)\s/.test(rest));
    }
    return prev + (keep ? ',' : '') + ' ';
  });
}

// ---------- sentence openers (Light) ----------
const LEAD = /(^\s*|[.!?]\s+)(?:(?:oh|okay|ok|well|alright|all right|anyway|yeah|right|so)\s*,\s*|(?:oh|okay|ok|well|alright|anyway|yeah)\s+(?=(?:so|and|oh|okay|ok|well|alright|anyway|yeah|um|uh|\u0001)\b)|(?:and so|so|and)\s+(?!on\b|forth\b|that\b))/gi;
function stripLeads(s) {
  for (let i = 0; i < 4; i++) { const n = s.replace(LEAD, '$1'); if (n === s) break; s = n; }
  return s;
}

// ---------- self-corrections (Light) ----------
// "X, no wait, Y": the repair replaces as many words at the end of X as Y has (capped at X).
// "Schedule it for Monday, no wait, Tuesday" -> "Schedule it for Tuesday".
const CORR = /([^.!?,;\n]*?)(\s*[,;]?\s*)\b(no,?\s+wait|wait,?\s+no|no,?\s+sorry|sorry,?\s+i\s+meant?|actually,?\s+no|or\s+rather|i\s+mean(?!\s*,)|scratch\s+that)\b[,.]?\s*([^,.;!?\n]*)/gi;
// How much of X the repair Y replaces:
//   Y starts with a task verb or X's first word -> all of X   ("add a footer, actually no, add a sidebar")
//   Y starts with a number                      -> X's last number ("500 words, or rather 300")
//   Y starts with a word that is in X           -> X from that word ("to Spanish, wait no, to Portuguese")
//   otherwise                                   -> X's last word ("blue, no wait, dark green")
const low = w => w.toLowerCase().replace(/[^\w'-]/g, '');
const lastIndex = (arr, f) => { for (let i = arr.length - 1; i >= 0; i--) if (f(arr[i])) return i; return -1; };
function corrections(s) {
  // a correction that opens a new sentence corrects the sentence before it
  s = s.replace(/([^.!?\s])([.!?])\s+(actually,?\s+no|no,?\s+wait|wait,?\s+no|no,?\s+sorry|or\s+rather)\b[,.]?\s*/gi, '$1, $3, ');
  return s.replace(CORR, (m, head, sep, trigger, repair) => {
    // "I mean" corrects only right after a comma ("Monday, I mean Tuesday"); elsewhere it is filler.
    if (/^i\s+mean$/i.test(trigger) && !sep.includes(',')) return m;
    const hw = head.trim().split(/\s+/).filter(Boolean);
    const rw = repair.trim().split(/\s+/).filter(Boolean);
    const lead = head.match(/^\s*/)[0];
    if (!rw.length) return head;
    if (!hw.length) return lead + rw.join(' ');
    let out, j;
    if (TASKVERB_RE.test(low(rw[0])) || low(rw[0]) === low(hw[0])) out = rw;
    else if (IS_NUM.test(rw[0]) && (j = lastIndex(hw, w => IS_NUM.test(w))) >= 0)
      out = rw.length === 1 ? [...hw.slice(0, j), rw[0], ...hw.slice(j + 1)] : [...hw.slice(0, j), ...rw];
    else if ((j = lastIndex(hw, w => low(w) === low(rw[0]))) >= 0) out = [...hw.slice(0, j), ...rw];
    else out = [...hw.slice(0, -1), ...rw];
    return lead + out.join(' ');
  });
}

// ---------- rules ----------
// {re, to, lv, mark?}  mark: true = leave markers for the next rule (clean later)
const R = (re, to, lv, mark) => ({re, to, lv, mark});
const RULES = [
  // ---- Light: self-corrections, fillers, stutters
  R(/[^.!?]*[.!?]\s+(?:scratch|delete|strike|forget|ignore) that[.,!]\s*|[^.!?]*[.!?]\s+never ?mind[.,!]\s*/gi, ' ', 1),
  R('CORRECTIONS', null, 1),
  R(/\b(?:um+|uh+|uhm+|erm+|er|ah+|hmm+|mm+|mhm)\b/gi, M, 1, true),
  R(/\byou know what i mean\b|\b(?:you know|i mean|you see)\b(?=\s*[,.!?])|\b(?:you know|i mean)\b(?!\s+(?:how|what|why|where|when|who|that|it|the|this|him|her|them))/gi,
    (m, ...a) => /\b(let|did|do|does|if|whether|don't|didn't|you'll|to|as|what|y'all|we|they)\s+$/i.test(before(a)) ? m : M, 1, true),
  R(/\b(?:basically|literally|honestly|essentially|actually)\b/gi, M, 1, true),
  R(/\b(?:kind|sort) of\b|\b(?:kinda|sorta)\b/gi,
    (m, ...a) => /\b(what|which|this|that|the|a|an|any|some|every|one|same|right|wrong|those|these|my|your|our|their|its|his|her|no)\s+$/i.test(before(a)) ? m : M, 1, true),
  // filler "like": before a comma, right after another filler, after "it's / was / just..." etc.
  R(/\blike(?=\s*,)/gi, M, 1, true),
  R(/(\u0001[\s,]*)like\b/gi, (m, pre, ...a) => {
    const rest = after(a, m);
    if (NUM_AHEAD.test(rest)) { const w = likeNumber(rest); return pre + (w ? w : ''); }
    if (/^\s+[A-Z]/.test(rest)) return m;          // "um, like Notion": an example, keep
    return pre + M;
  }, 1, true),
  R(/\b(was|were|is|are|it's|that's|he's|she's|they're|we're|i'm|you're|just|and|so|but|then|or)\s+like\b/gi, (m, w, ...a) => {
    const rest = after(a, m);
    if (NUM_AHEAD.test(rest)) { const x = likeNumber(rest); return w + (x ? ' ' + x : ''); }
    // only when what follows is clearly not the thing being compared to:
    // an adverb ("super slow", "totally broken") or a task verb ("and like add tests")
    const next = (rest.match(/^\s+([a-z']+)/) || [])[1] || '';
    if (/ly$/.test(next) || INTENSIFIER.test(next) || TASKVERB_RE.test(next)) return w;
    return m;
  }, 1, true),
  R(new RegExp('\\b(get|gets|got|have|has|had|need|needs|take|takes|took|cost|costs|weigh|weighs|spend|spent|make|makes|made|for|of|with|at|by|in|within|into|to|about|around|over|under|than)\\s+like(?=\\s+(?:about |around )?(?:[\\d\\uF000-\\uF8FF]|' + NW + '\\b))', 'gi'),
    (m, w, ...a) => { const x = likeNumber(after(a, m)); return w + (x ? ' ' + x : ''); }, 1, true),
  R(/(^\s*|[.!?]\s+|,\s+)like\s+(?=(?:about |around )?(?:\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred)\b))/gi,
    (m, pre, ...a) => pre + (likeNumber(after(a, m)) ? 'about ' : ''), 1, true),
  R(/\b(?:or something(?: like that)?|or whatever|and stuff(?: like that)?|and all that|and everything(?!\s+(?:in|else|that|from|on|under|inside|below|above)))\b/gi, M, 1),
  R('CLEAN', null, 1),
  R('LEADS', null, 1),
  R(/,\s*(?:oh|okay|ok|well|yeah|anyway)\s*,/gi, ',', 1),
  R(/\b(i|the|a|we|it|to|and)-\1\b/gi, '$1', 1),
  R(/\b([a-z']+)(?:,?\s+\1\b)+/gi, (m, w) => /^(that|had|is|do|bye|so|no)$/i.test(w) ? m : w, 1),

  // ---- Balanced: greetings, politeness, request openers, hedges
  R(/(^\s*|[.!?]\s+)(?:hey|hi|hello|good (?:morning|afternoon|evening))(?:\s+there)?(?:,?\s*(?:claude|chatgpt|gpt|gemini|copilot|assistant))?\s*(?:[,!.]|(?=\s+(?:can|could|would|will|so|um|i|please|quick)\b))/gi, '$1' + M, 2),
  R('LEADS', null, 2),
  // request openers -> direct instruction, only when a task verb follows
  R(new RegExp('(^\\s*|[.!?]\\s+|,\\s+)' + OPENER + OPEN_FILL + '\\s+((?:also |just |quickly |now )?' + VERB + '\\b[^.?!]*)\\?', 'gi'), '$1$2.', 2),
  R(new RegExp('(^\\s*|[.!?]\\s+)(?:is|would) (?:it|there any way) (?:be )?possible (?:for you )?to\\s+(' + VERB + '\\b[^.?!]*)\\?', 'gi'), '$1$2.', 2),
  R(new RegExp('\\b(?:' + OPENER + '|is there any way you could|i(?:\'d| would) like you to|i want you to|i need you to)' + OPEN_FILL + '\\s+(?=(?:also |just |quickly |now )?' + VERB + '\\b)', 'gi'), M + '\u0004', 2),
  // "would you mind proofreading" -> "proofread"
  R(/\b(?:would|do) you mind\s+(?:(?:maybe|please|just)\s+)?([a-z]+ing)\b/gi, (m, g) => { const b = baseVerb(g); return b ? M + '\u0004' + b : m; }, 2),
  R('REQUEST_END', null, 2),
  R(/\bplease\b/gi, M, 2),
  R(/\b(?:thank you|thanks)(?: so much| very much| a lot| in advance| for (?:your|the) help| for helping)?\b(?!\s+(?:to|for)\b)(?:\s*[!.])?|\b(?:i (?:really )?appreciate (?:it|that|your help)|much appreciated)\b(?:\s*[!.])?/gi,
    (m, ...a) => /\b(?:say|says|saying|said|send|sends|sending|express|expressing|give|giving|a|the|my|our|with|of|to|and|big|special|many)\s+$/i.test(before(a)) ? m : /[!.]$/.test(m) ? M + '.' : M, 2),
  R(/\b(?:i think|i guess|i feel like|i believe|i suppose)(?:\s+that)?\b/gi, M, 2),
  R(/\b(?:if that makes sense|does that make sense|if possible|if you can(?!['’]t|not)(?=\s*(?:[,.!?;]|$))|if you don't mind|to be honest|in my opinion)\b/gi, M, 2),
  R(new RegExp('\\b(?:maybe|perhaps|possibly)\\b(?!\\s+(?:not|no|never|\\d|' + NW + '\\b|a few|a couple|around|about|more|less|fewer))', 'gi'), M, 2),
  R(/\b(?:really|very|pretty much|totally|definitely)\s+/gi, (m, ...a) => NEG_BEFORE.test(before(a)) || INSTRUCTION_ADV.test(after(a, m)) ? m : '', 2),
  R(new RegExp('\\bhelp me\\s+(?=' + VERB + '\\b)', 'gi'), '', 2),
  R(/,?\s*(?:in order\s+)?(?:to help me|so (?:that )?i can|so i could)\s+(?:understand|learn|grasp|follow|get|see|remember|digest|process)(?:\s+(?:it|this|that|them))?(?:\s+better|\s+more easily|\s+quickly)?(?=\s*[,.;!?\u0001]|\s+and\b|\s*$)/gi, M, 2),
  R(/\s+for me(?=\s*[,.?!;]|\s+(?:in|to|so|by|as|now|quickly)\b|\s*$)/gi, '', 2),
  R('PHRASES', null, 2),
  R('NUMBERS', null, 2),
  // task restatements that keep the full meaning
  R(/\b(summari[sz]e)\s+(?:the\s+)?(?:main|key|important|most important)\s+(?:ideas|points|takeaways|themes)(?:\s+of\s+(?:it|this))?/gi, '$1', 2),
  R(/\b(?:read|go through|look over|look at|review)\s+(this|these)\s+([^.,;!?]*?)\s+and\s+(summari[sz]e|translate|explain|rewrite|edit|proofread|analy[sz]e)\b(?:\s+(?:it|them))?/gi, (m, d, n, v) => v + ' ' + d + ' ' + n, 2),
  R(/\s+(?:into|in|as)\s+(?:the\s+form\s+of\s+)?(?:concise\s+|short\s+|clear\s+)?bullet[\s-]?points?(?:\s+form)?/gi, ' as bullet points', 2),
  R(/,?\s*(?:while\s+)?(?:making sure|ensuring|ensure)\s+(?:that\s+)?(?:nothing|no)\s+(?:important|key)?\s*(?:information|points?|ideas?|details?)?\s*(?:is|are)\s+(?:left out|missed|lost|omitted)/gi, '; keep all key points', 2),
  R(/,?\s*without\s+(?:leaving out|missing|losing)\s+(?:anything|any)\s+important(?:\s+\w+)?/gi, '; keep all key points', 2),
  R(/\b(?:identify|find|spot|point out)\s+any\b/gi, 'find', 2),
  R(/\bexplain\s+(?:what\s+is|what's|what\s+went)\s+(?:going\s+)?wrong\b/gi, 'explain the issues', 2),
  R(/\b(?:provide|give me|write|return)\s+(?:a|the)\s+(?:corrected|fixed|revised|updated)\s+version\b/gi, 'return a fixed version', 2),
  // ", 500 words or less" -> " in 500 words or less" (only for length units)
  R(new RegExp(',\\s+((?:about |around |roughly |at most |under |no more than |less than )?\\d[\\d,.]*\\s+' + LENGTH_UNIT + '(?:\\s+or\\s+(?:less|fewer|under|more))?)(?=\\s*[,.;!?]|\\s+and\\b|\\s*$)', 'gi'), ' in $1', 2),
  R(new RegExp(',\\s+and\\s+(?=' + VERB + '\\b)', 'gi'), ' and ', 2),

  // ---- Max: telegraphic
  R(/\b(?:write|draft|compose)\s+(?:me\s+)?(?:an?\s+|the\s+)?((?:[a-z-]+,?\s+(?:and\s+)?){0,4}?)(email|message|letter|note|text|reply|post)\s+to\s+(?:my\s+|our\s+|the\s+|a\s+)?((?:[a-z-]+\s+){0,3}?)(asking\s+(?:for|about)|requesting|to\s+ask\s+(?:for|about)|about|regarding|telling\s+(?:him|her|them)|saying)\s+/gi, (m, adj, type, to, verb) => {
    const tone = adj.split(/,|\s+and\s+|\s+/).map(w => w.trim()).filter(Boolean).join(', ');
    const v = /for|request/i.test(verb) ? 'request' : /about|regarding/i.test(verb) ? 'about' : 'say';
    const t = tone ? tone[0].toUpperCase() + tone.slice(1) + ' ' + type : type[0].toUpperCase() + type.slice(1);
    return t + ' to ' + to.trim() + ': ' + v + ' ';
  }, 3),
  R(/\s*,?\s*\b(?:because|since|as)\s+(?:i|we)\s*(?:have been|'ve been|am|'m|are|'re|was|were|have|'ve)\s+/gi, '; reason: ', 3),
  R(/(reason: )(?:dealing with|struggling with|going through|having)\s+/gi, '$1', 3),
  R(new RegExp('(^\\s*|[.!?]\\s+)(' + VERB + ')\\s+this\\s+(?=[a-z])', 'gi'), '$1$2 ', 3),
  R(new RegExp('\\s+in\\s+((?:about |at most |under |no more than )?\\d[\\d,.]*\\s+' + LENGTH_UNIT + '\\s+or\\s+(?:less|fewer))', 'gi'), ': $1', 3),
  R(/,?\s+and\s+add\s+(bullet points|headings|a table|a summary|a title|examples|sources|citations|comments|tests)\b/gi, ', $1', 3),
  R(new RegExp(',\\s+and\\s+(?=' + VERB + '\\b)', 'gi'), ', ', 3),
  R(/\s+and\s+(?:determine|decide|tell me|figure out|assess|check|say)\s+(?:whether|if)\s+(it|they|this|these)\s+([^.!?]+)[.!?]?/gi, (m, pr, rest) => ': ' + (/^(?:\w+s|is|has)\b/i.test(rest) ? '' : pr + ' ') + rest + '?', 3),
  R(/\b(?:my|our)\s+/gi, '', 3),
  R(/\b(?:a|an|the)\s+(?!(?:few|little|bit|couple|lot)\b)/gi, (m, ...a) => {
    // keep a capitalized "The" inside a sentence (names like "The Hague")
    if (/^The/.test(m) && !/(^\s*|[.!?:]\s+)$/.test(before(a))) return m;
    // keep "a" meaning "per": "3 days a week", "twice a day"
    if (/^an?\s/i.test(m) && /^(?:day|week|month|year|hour|minute|second|night)\b/i.test(after(a, m))) return m;
    return '';
  }, 3),
  R(/\balso,?\s+/gi, '', 3),
  R(/(^\s*|[.!?]\s+)(?:there is|there are)\s+/gi, '$1', 3)
];

// wordy phrase -> short phrase (Balanced)
const PH = [
  ['in order to','to'],['due to the fact that','because'],['because of the fact that','because'],['the reason why is that','because'],
  ['at this point in time','now'],['at the moment','now'],['right now','now'],
  ['make sure that','ensure'],['make sure','ensure'],['is able to','can'],['are able to','can'],
  ['for example','e.g.'],['for instance','e.g.'],['as well as','and'],['in the event that','if'],
  ['the majority of','most'],['a number of','several'],['prior to','before'],['with regard to','about'],['with regards to','about'],
  ['and also','and'],['as soon as possible','ASAP'],['in other words','i.e.'],['so that','so'],
  ['each and every','every'],['first and foremost','first'],['whether or not','whether'],['at the end of the day','ultimately'],
  ['provide a summary of','summarize'],['give me a summary of','summarize'],['write a summary of','summarize'],['write me a summary of','summarize'],
  ['give me a list of','list'],['make a list of','list'],['provide a list of','list'],['come up with a list of','list'],
  ['provide an explanation of','explain'],['give me an explanation of','explain'],
  ['take a look at','review'],['have a look at','review'],['come up with','suggest'],
  ['is going to','will'],['are going to','will'],['it is important that',''],['it would be great if you could',''],
  ['i would like to know',''],['can you tell me',''],['in a concise manner','concisely'],['in a clear way','clearly'],
  ['in a detailed way','in detail'],['carry out','do'],['a little bit','a bit'],['a little more','more'],['a bit more','more']
];
const PHR = PH.map(([f, t]) => [new RegExp('\\b' + f.replace(/ /g, '\\s+') + '\\b', 'gi'), t]);
// "the following" -> "this" only before a singular noun we know
const FOLLOWING = /\bthe following\s+(?=(?:[\w-]+\s+){0,2}(?:text|article|code|email|passage|paragraph|post|document|message|essay|script|function|snippet|data|table|query|error|log|report|story|poem|question|sentence|transcript|file|page|section|chapter|thread|conversation|letter|note|list|json|csv|output|stack trace|description|review|abstract|paper)\b)/gi;

// ---------- tidy ----------
function tidy(s) {
  return s.replace(/\s+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/[,;:]+(?=[.!?,;:])/g, '')
    .replace(/([.!?])(?:\s*[.!?,;:])+/g, '$1')
    .replace(/(^|[.!?])[\s,;:]+/g, '$1 ')
    .replace(/,(?=[A-Za-z])/g, ', ')
    .replace(/([.!?])(?=[A-Z])/g, '$1 ')
    .replace(/\s+/g, ' ').trim()
    .replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/(^|\s)i(?=\s|'|’)/g, '$1I')
    .replace(/^[,.;:\s]+/, '');
}

function compress(text, level) {
  if (!text || !text.trim()) return '';
  const {s: start, spans} = protect(text.replace(/\s+/g, ' '));
  let s = ' ' + start + ' ';
  for (const r of RULES) {
    if (r.lv > level) continue;
    if (r.re === 'PHRASES') { for (const [re, t] of PHR) s = s.replace(re, t); s = s.replace(FOLLOWING, 'this '); continue; }
    if (r.re === 'NUMBERS') { s = toDigits(s); continue; }
    if (r.re === 'CORRECTIONS') { s = corrections(s); continue; }
    if (r.re === 'LEADS') { s = stripLeads(s); continue; }
    if (r.re === 'CLEAN') { s = clean(s); continue; }
    if (r.re === 'REQUEST_END') { s = stripLeads(s.replace(/\u0004([^.!?]*)\?/g, '$1.').replace(/\u0004/g, '')); continue; }
    s = s.replace(r.re, r.to);
    if (!r.mark) s = clean(s);
  }
  s = stripLeads(clean(s));
  return restore(tidy(s), spans);
}

// ---------- token estimate and diff ----------
function tokens(s) {
  let n = 0;
  for (const w of s.match(/[A-Za-zÀ-ɏ]+|\d+|[^\s\w]|_/g) || []) {
    if (/^\d+$/.test(w)) n += Math.ceil(w.length / 3);
    else if (/^[A-Za-zÀ-ɏ]+$/.test(w)) n += w.length <= 7 ? 1 : Math.ceil(w.length / 5);
    else n += 1;
  }
  return n + (s.match(/[^\x00-ɏ\s]/g) || []).length;
}

const norm = w => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function diff(a, b) {
  const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean);
  if (A.length * B.length > 2.5e6) return null;
  const n = A.length, m = B.length, na = A.map(norm), nb = B.map(norm);
  const dp = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = na[i] && na[i] === nb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && na[i] && na[i] === nb[j]) { out.push(['k', B[j]]); i++; j++; }
    else if (j >= m || (i < n && dp[i + 1][j] >= dp[i][j + 1])) out.push(['c', A[i++]]);
    else out.push(['a', B[j++]]);
  }
  return out;
}

export {compress, tokens, diff, toDigits};
