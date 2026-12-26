// Installing the game on a phone or computer, and keeping a copy of it so it also starts without internet.
import { $ } from './util.js';

const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone,
  apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  framed = window.top !== window; // inside another page, such as a preview, an app cannot be installed
let offer = null; // the browser's own install window, when it has one

export function setUpInstall(showSteps) {
  if (installed || framed) return;
  if (apple) $('installchoice').hidden = false; // Apple has no install window, so we show the steps
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e;
    $('installchoice').hidden = false;
  });
  addEventListener('appinstalled', () => ($('installchoice').hidden = true));
  $('install').onclick = async () => {
    if (!offer) return showSteps();
    const asked = offer;
    offer = null; // each offer works once. The browser sends a new one if the answer was no
    asked.prompt();
    await asked.userChoice;
    $('installchoice').hidden = !offer && !apple;
  };
}

// Called when everything has loaded. sw.js then answers from this copy when there is no internet
export async function keepForOffline() {
  if (framed || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('sw.js');
    await Promise.all([...document.fonts].map((f) => f.load()));
    const box = await caches.open('dungeon'),
      used = performance.getEntriesByType('resource').map((r) => r.name.split('#')[0]),
      ours = new Set([location.href.split(/[?#]/)[0], ...used.filter((u) => u.startsWith(location.origin))]);
    for (const u of ours) if (!/\/sw\.js$/.test(u) && !(await box.match(u))) await box.add(u).catch(() => {});
  } catch (e) {} // the game itself does not need any of this
}
