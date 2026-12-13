// Pure helpers shared by the page (app.js) and the build step (scripts/prerender.mjs).
import {tokens, diff} from './engine.js';

export const esc = s => s.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

export function stats(raw, lean) {
  const tr = tokens(raw), tl = tokens(lean);
  const kept = tr ? Math.min(100, tl / tr * 100) : 0;
  return {tr, tl, kept, saved: tr ? Math.max(0, Math.round(100 - kept)) : 0};
}

export function diffHTML(raw, lean) {
  const d = diff(raw, lean);
  return d ? d.map(([t, w]) => t === 'k' ? esc(w) : `<span class="${t}">${esc(w)}</span>`).join(' ') : esc(raw);
}
