// Privacy-preserving analytics (GoatCounter): page views plus a few named events,
// "copy-<level>" and "level-<level>". Never sends prompt text, never sets cookies.
// Off until GOATCOUNTER is set to your GoatCounter endpoint; see README.
const GOATCOUNTER = ''; // e.g. 'https://leanprompt.goatcounter.com/count'

let ready = null;
function load() {
  if (!GOATCOUNTER) return null;
  if (!ready) {
    ready = new Promise(resolve => {
      const s = document.createElement('script');
      s.async = true;
      s.src = 'https://gc.zgo.at/count.js';
      s.dataset.goatcounter = GOATCOUNTER;
      s.onload = resolve;
      s.onerror = resolve;
      document.head.append(s);
    });
  }
  return ready;
}

// Event names only: they are fixed strings in our code, never user input.
export function track(name) {
  const p = load();
  if (!p || !/^[a-z0-9-]{1,40}$/.test(name)) return;
  p.then(() => {
    try { window.goatcounter?.count?.({path: name, title: name, event: true}); } catch { /* ignore */ }
  });
}

load(); // counts the page view when enabled
