// Lean Prompt: page wiring. Speech comes from the browser's built-in
// speech recognition; compression runs locally in engine.js. No text leaves the page.
import {compress, tokens, diff} from './engine.js';
import {track} from './analytics.js';

const $ = id => document.getElementById(id);
const raw = $('raw'), lean = $('lean'), diffEl = $('diff'), mic = $('mic'), micLabel = $('micLabel'),
      micNote = $('micNote'), src = $('src'), lenSel = $('len'), copyBtn = $('copy'), seg = $('seg'),
      meter = $('meter'), stats = $('stats'), editedBar = $('edited'), next = $('next'), exampleNote = $('exampleNote');
const NAMES = {1: 'Light', 2: 'Balanced', 3: 'Max'};

// Built-in examples. A guide page can open the tool with one of them via #try=<name>;
// only these fixed texts can be loaded this way, never text from the URL itself.
const EXAMPLES = {
  default: "Um, hey, so basically I was wondering if you could, like, help me write a Python script that, you know, reads a CSV file and, uh, removes duplicate rows. Actually, I mean, it should keep the first occurrence of each row. And, um, can you make sure it works for files that are, like, really really big, maybe five hundred megabytes or so? Oh and please add comments, thank you so much. Use pandas, no wait, use the standard csv module so there are no dependencies.",
  coding: "Hey, so, um, can you review this function for me? It's like super slow when the list has, like, ten thousand items. I think maybe the nested loop is the problem. Please don't change the function signature, and, uh, keep it compatible with Python 3.9.",
  email: "Hi, could you please help me write a polite email to my landlord asking him to fix the heater? It's been broken for, like, five days. Um, I'd like it fixed by Friday if possible. Thank you so much!",
  research: "Okay so basically I need you to read the following article and summarize the main ideas, um, in like three hundred words or less. Make sure nothing important is left out, and I think maybe add a short list of open questions at the end.",
  dictation: "So, um, the meeting is moved to Tuesday, no wait, Wednesday at 3:30 pm. Uh, can you write a short reminder for the team? Mention that they should, you know, bring the Q3 numbers. Scratch that. Mention that they should bring the Q4 numbers.",
  tokens: "I was wondering if you could explain, in a really simple way, what tokens are in AI models and, um, why longer prompts basically cost more?"
};
const EXAMPLE = EXAMPLES.default;

// Browser storage is a convenience only: it can be blocked or empty.
const store = {
  get(k) { try { return localStorage.getItem('lp.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('lp.' + k, v); } catch { /* ignore */ } }
};

let level = Number(store.get('level')) || 2;
let partial = '';
let generated = '';   // what the rules produced last; differs from lean.value once the user edits
let edited = false;
lenSel.value = store.get('len') || '';

const fromHash = (location.hash.match(/^#try=([a-z]+)$/) || [])[1];
raw.value = fromHash && EXAMPLES[fromHash] ? EXAMPLES[fromHash] : (store.get('raw') ?? EXAMPLE);

const esc = s => s.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// Auto-grow so long text is never clipped inside a box.
function autosize(el) {
  el.style.height = 'auto';
  el.style.height = (el.scrollHeight + 4) + 'px';
}

let statsTimer = 0, lastStats = '';
function announce(text) {
  clearTimeout(statsTimer);
  statsTimer = setTimeout(() => { if (text !== lastStats) { stats.textContent = text; lastStats = text; } }, 900);
}

function render() {
  const r = raw.value, l = lean.value;
  const empty = !r.trim() && !partial;
  meter.classList.toggle('empty', empty);
  exampleNote.hidden = r !== EXAMPLE;
  copyBtn.disabled = !l.trim();
  if (empty) {
    $('tRaw').textContent = '–';
    $('tLean').textContent = '–';
    $('tSave').textContent = '–';
    $('barLean').style.width = '0%';
    $('barCut').style.width = '0%';
    diffEl.innerHTML = '<span class="p">Speak or type a request. The words that get cut will be marked here.</span>';
    announce('');
    return;
  }
  const tr = tokens(r), tl = tokens(l);
  const kept = tr ? Math.min(100, tl / tr * 100) : 0;
  const saved = tr ? Math.max(0, Math.round(100 - kept)) : 0;
  $('tRaw').textContent = tr;
  $('tLean').textContent = tl;
  $('tSave').textContent = saved + '%';
  $('barLean').style.width = kept + '%';
  $('barCut').style.width = (100 - kept) + '%';
  announce(`${tl} of ${tr} tokens kept, ${saved}% saved.`);
  const d = diff(r, l);
  let html = d ? d.map(([t, w]) => t === 'k' ? esc(w) : `<span class="${t}">${esc(w)}</span>`).join(' ') : esc(r);
  if (partial) html += ' <span class="p">' + esc(partial) + '</span>';
  diffEl.innerHTML = html;
  if (partial) diffEl.scrollTop = diffEl.scrollHeight;
}

// Regenerate the lean prompt. Manual edits are never overwritten unless the user asks (force).
function run(force = false) {
  generated = raw.value.trim() ? compress(raw.value, level) + lenSel.value : '';
  if (!edited || force) {
    lean.value = generated;
    edited = false;
  }
  editedBar.hidden = !edited || lean.value === generated;
  src.textContent = NAMES[level] + ' cleanup';
  next.hidden = true;
  autosize(raw);
  autosize(lean);
  render();
}

function setLevel(l, user = false) {
  level = l;
  store.set('level', l);
  for (const b of seg.children) {
    const on = Number(b.dataset.l) === l;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  if (user) track('level-' + NAMES[l].toLowerCase());
  run();
}

seg.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setLevel(Number(b.dataset.l), true); });
seg.addEventListener('keydown', e => {
  const keys = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1};
  let n = null;
  if (e.key in keys) n = ((level - 1 + keys[e.key] + 3) % 3) + 1;
  else if (e.key === 'Home') n = 1;
  else if (e.key === 'End') n = 3;
  if (n === null) return;
  e.preventDefault();
  setLevel(n, true);
  seg.children[n - 1].focus();
});

raw.addEventListener('input', () => { store.set('raw', raw.value); run(); });
lean.addEventListener('input', () => {
  edited = lean.value !== generated;
  editedBar.hidden = !edited;
  next.hidden = true;
  autosize(lean);
  render();
});
lenSel.addEventListener('change', () => { store.set('len', lenSel.value); run(); });
$('regen').addEventListener('click', () => { run(true); lean.focus(); });
$('clear').addEventListener('click', () => {
  raw.value = ''; store.set('raw', ''); partial = ''; edited = false;
  run(true);
  raw.focus();
});
window.addEventListener('resize', () => { autosize(raw); autosize(lean); });

// ---- Copy, then next steps ----
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

copyBtn.addEventListener('click', async () => {
  if (copyBtn.disabled) return;
  let ok = true;
  try { await navigator.clipboard.writeText(lean.value); }
  catch { ok = false; lean.focus(); lean.select(); }
  copyBtn.textContent = ok ? 'Copied' : 'Selected: press copy';
  setTimeout(() => { copyBtn.textContent = 'Copy prompt'; }, 1600);
  if (!ok) return;
  track('copy-' + NAMES[level].toLowerCase());
  $('install').hidden = !installEvent || standalone();
  $('iosHint').hidden = !isIOS || standalone() || Number(store.get('hints') || 0) >= 3;
  if (!$('iosHint').hidden) store.set('hints', Number(store.get('hints') || 0) + 1);
  next.hidden = false;
});
$('install').addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  try { await installEvent.userChoice; } catch { /* ignore */ }
  installEvent = null;
  $('install').hidden = true;
});

// ---- Speech recognition (Web Speech API) ----
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false;

function warn(msg) { micNote.textContent = msg; micNote.className = 'note' + (msg ? ' warn' : ''); }

function setListening(on) {
  listening = on;
  mic.classList.toggle('on', on);
  mic.setAttribute('aria-pressed', String(on));
  micLabel.textContent = on ? 'Listening… tap to stop' : 'Tap to speak';
  if (!on) { partial = ''; render(); }
}

function appendFinal(t) {
  if (!t) return;
  raw.value = raw.value.trim() ? raw.value.replace(/\s+$/, '') + ' ' + t.trim() : t.trim();
  store.set('raw', raw.value);
  run();
}

function start() {
  rec = new SR();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = navigator.language || 'en-US';
  rec.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) appendFinal(r[0].transcript); else interim += r[0].transcript;
    }
    partial = interim;
    render();
  };
  rec.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
      warn("Microphone blocked. Allow it in your browser's site settings, or type in the box.");
    else if (e.error === 'no-speech') warn("Didn't hear anything. Try again closer to the mic.");
    else if (e.error !== 'aborted') warn('Speech recognition stopped (' + e.error + '). Try again.');
  };
  rec.onend = () => setListening(false);
  try { rec.start(); setListening(true); warn(''); }
  catch { warn('Could not start the microphone. Try again.'); }
}

mic.addEventListener('click', () => {
  if (listening && rec) { rec.stop(); return; }
  if (!SR) {
    warn("This browser has no built-in speech recognition. Type in the box, or use your keyboard's mic key.");
    raw.focus();
    return;
  }
  if (!window.isSecureContext) { warn('The microphone needs a secure (https) page.'); return; }
  if (raw.value === EXAMPLE) { raw.value = ''; run(true); }
  start();
});

setLevel(level);
if (fromHash) history.replaceState(null, '', location.pathname);
