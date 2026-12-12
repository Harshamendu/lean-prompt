// Lean Prompt: page wiring. Speech comes from the browser's built-in
// speech recognition; compression runs locally in engine.js.
import {compress, tokens, diff} from './engine.js';

const $ = id => document.getElementById(id);
const raw = $('raw'), lean = $('lean'), diffEl = $('diff'), mic = $('mic'), micLabel = $('micLabel'),
      micNote = $('micNote'), src = $('src'), lenSel = $('len'), copyBtn = $('copy');
const NAMES = {1: 'Light', 2: 'Balanced', 3: 'Max'};
const EXAMPLE = "Um, hey, so basically I was wondering if you could, like, help me write a Python script that, you know, reads a CSV file and, uh, removes duplicate rows. Actually, I mean, it should keep the first occurrence of each row. And, um, can you make sure it works for files that are, like, really really big, maybe five hundred megabytes or so? Oh and please add comments, thank you so much. Use pandas, no wait, use the standard csv module so there are no dependencies.";

// Browser storage is a convenience only: it can be blocked or empty.
const store = {
  get(k) { try { return localStorage.getItem('lp.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('lp.' + k, v); } catch { /* ignore */ } }
};

let level = Number(store.get('level')) || 2;
let partial = '';
raw.value = store.get('raw') ?? EXAMPLE;
lenSel.value = store.get('len') || '';

const esc = s => s.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

function render() {
  const r = raw.value, l = lean.value, tr = tokens(r), tl = tokens(l);
  $('tRaw').textContent = tr;
  $('tLean').textContent = tl;
  const kept = tr ? Math.min(100, tl / tr * 100) : 0;
  const saved = tr ? Math.max(0, Math.round(100 - kept)) : 0;
  $('tSave').textContent = saved + '%';
  $('barLean').style.width = kept + '%';
  $('barCut').style.width = (tr ? 100 - kept : 0) + '%';
  $('bar').setAttribute('aria-label', `${tl} of ${tr} tokens kept, ${saved}% saved`);
  let html;
  if (!r.trim() && !partial) {
    html = '<span class="p">Your words will appear here as you speak, with every cut marked.</span>';
  } else {
    const d = diff(r, l);
    html = d ? d.map(([t, w]) => t === 'k' ? esc(w) : `<span class="${t}">${esc(w)}</span>`).join(' ') : esc(r);
    if (partial) html += ' <span class="p">' + esc(partial) + '</span>';
  }
  diffEl.innerHTML = html;
  if (partial) diffEl.scrollTop = diffEl.scrollHeight;
}

function run() {
  lean.value = raw.value.trim() ? compress(raw.value, level) + lenSel.value : '';
  src.textContent = 'Rules · ' + NAMES[level];
  render();
}

function setLevel(l) {
  level = l;
  store.set('level', l);
  for (const b of $('seg').children) b.setAttribute('aria-checked', String(Number(b.dataset.l) === l));
  run();
}

$('seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setLevel(Number(b.dataset.l)); });
$('seg').addEventListener('keydown', e => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  const n = Math.min(3, Math.max(1, level + (e.key === 'ArrowRight' ? 1 : -1)));
  setLevel(n);
  $('seg').children[n - 1].focus();
  e.preventDefault();
});
raw.addEventListener('input', () => { store.set('raw', raw.value); run(); });
lean.addEventListener('input', render);
lenSel.addEventListener('change', () => { store.set('len', lenSel.value); run(); });
$('clear').addEventListener('click', () => { raw.value = ''; store.set('raw', ''); partial = ''; run(); raw.focus(); });

copyBtn.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(lean.value); copyBtn.textContent = 'Copied'; }
  catch { lean.focus(); lean.select(); copyBtn.textContent = 'Selected: press copy'; }
  setTimeout(() => { copyBtn.textContent = 'Copy prompt'; }, 1600);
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
      warn("Microphone blocked. Allow it in your browser's site settings, or use your keyboard's mic key to dictate into the box.");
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
    warn("This browser has no built-in speech recognition. Use your keyboard's mic key to dictate into the box, or open the site in Chrome, Edge or Safari.");
    return;
  }
  if (!window.isSecureContext) { warn('The microphone needs a secure (https) page.'); return; }
  if (raw.value === EXAMPLE) { raw.value = ''; run(); }
  start();
});

setLevel(level);
