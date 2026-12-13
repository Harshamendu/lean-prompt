// Lean Prompt: page wiring. Speech comes from the browser's built-in
// speech recognition; compression runs locally in engine.js. No text leaves the page.
import {compress} from './engine.js';
import {track} from './analytics.js';
import {EXAMPLES, EXAMPLE} from './examples.js';
import {stats as count, diffHTML, esc} from './view.js';

const $ = id => document.getElementById(id);
const raw = $('raw'), lean = $('lean'), diffEl = $('diff'), mic = $('mic'), micLabel = $('micLabel'),
      micNote = $('micNote'), src = $('src'), lenSel = $('len'), copyBtn = $('copy'), seg = $('seg'),
      meter = $('meter'), stats = $('stats'), editedBar = $('edited'), next = $('next'), exampleNote = $('exampleNote');
const NAMES = {1: 'Light', 2: 'Balanced', 3: 'Max'};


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


// Auto-grow so long text is never clipped inside a box (CSS field-sizing does it natively where supported).
const nativeSizing = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content');
function autosize(el) {
  if (nativeSizing) return;
  el.style.height = 'auto';
  el.style.height = (el.scrollHeight + 4) + 'px';
}

// Live region for the token stats. It always announces the latest state: immediately after a
// discrete action (level, reply length, regenerate, clear, dictation), and after a short pause
// while the user is typing so each keystroke isn't read out.
let statsTimer = 0, statsText = '', typing = false;
function announce(text, now = !typing) {
  statsText = text;
  clearTimeout(statsTimer);
  const write = () => { if (stats.textContent !== statsText) stats.textContent = statsText; };
  if (now) write(); else statsTimer = setTimeout(write, 700);
}

// The edited-state banner and its description exist only while a manual edit exists.
function setEdited(on) {
  edited = on;
  const show = on && lean.value !== generated;
  editedBar.hidden = !show;
  if (show) lean.setAttribute('aria-describedby', 'editNote'); else lean.removeAttribute('aria-describedby');
  meter.classList.toggle('manual', show);
  $('lblLean').textContent = show ? 'tokens in your edit' : 'tokens sent';
  $('lblSave').textContent = show ? 'saved, with your edit' : 'saved';
  $('h-diff').textContent = show ? 'What changed, including your edits' : 'What changed';
  $('editStats').hidden = !show;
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
    announce('No text yet. Token counts cleared.');
    return;
  }
  const {tr, tl, kept, saved} = count(r, l);
  $('tRaw').textContent = tr;
  $('tLean').textContent = tl;
  $('tSave').textContent = saved + '%';
  $('barLean').style.width = kept + '%';
  $('barCut').style.width = (100 - kept) + '%';
  announce(edited && l !== generated
    ? `Your edited prompt: ${tl} of ${tr} tokens, ${saved}% fewer than what you said.`
    : `${tl} of ${tr} tokens kept, ${saved}% saved.`);
  let html = diffHTML(r, l);
  if (partial) html += ' <span class="p">' + esc(partial) + '</span>';
  diffEl.innerHTML = html;
  if (partial) diffEl.scrollTop = diffEl.scrollHeight;
}

// Regenerate the lean prompt. Manual edits are never overwritten unless the user asks (force).
function run(force = false) {
  generated = raw.value.trim() ? compress(raw.value, level) + lenSel.value : '';
  if (!edited || force) lean.value = generated;
  setEdited(edited && !force && lean.value !== generated);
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

raw.addEventListener('input', () => { typing = true; store.set('raw', raw.value); run(); typing = false; });
lean.addEventListener('input', () => {
  typing = true;
  setEdited(lean.value !== generated);
  next.hidden = true;
  autosize(lean);
  render();
  typing = false;
});
lenSel.addEventListener('change', () => { store.set('len', lenSel.value); run(); });
$('regen').addEventListener('click', () => { run(true); lean.focus(); });
$('clear').addEventListener('click', () => {
  raw.value = ''; store.set('raw', ''); partial = '';
  run(true);
  announce('Cleared. Type or speak a new request.', true);
  raw.focus();
});
window.addEventListener('resize', () => { autosize(raw); autosize(lean); });

// ---- Copy, then next steps ----
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);

// Copy with the Clipboard API, falling back to a selection copy; the visible label shows the result.
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back */ }
  try {
    lean.focus(); lean.select();
    return document.execCommand('copy');
  } catch { return false; }
}
let labelTimer = 0;
function setCopyLabel(text) {
  copyBtn.textContent = text;
  clearTimeout(labelTimer);
  labelTimer = setTimeout(() => { copyBtn.textContent = 'Copy prompt'; }, 2000);
}
copyBtn.addEventListener('click', async () => {
  if (copyBtn.disabled) return;
  const ok = await copyText(lean.value);
  if (!ok) { lean.focus(); lean.select(); setCopyLabel('Selected: press Ctrl+C'); return; }
  setCopyLabel('Copied');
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
