// The loading screen. A small separate file, so it shows while the 3D code is still on its way.
(() => {
  const at = (id) => document.getElementById(id),
    phone = matchMedia('(pointer:coarse)').matches;
  const TIPS = [
    phone
      ? 'Tap Run to go faster, but it makes more noise. Stay quiet when danger is near.'
      : 'Hold Shift to run, but it makes more noise. Stay quiet when danger is near.',
    phone ? 'Tap Sneak to walk almost without a sound.' : 'Press C to sneak. It is slow, and almost silent.',
    'It is blind, but it feels the heat of a flame. Put your torch out when it is close.',
    'Turn the pick slowly and listen. The bright click is the one you want.',
    'Throw a stone, and it will go to look for the stone instead of you.',
    'When it sniffs at your cabinet, hold your breath.',
    'Running and a burning torch make you sweat. It can smell that. Cool down in the dark, or in water.',
    'Sneak when you open a door, and it hardly makes a sound.',
    'Water carries every step. Creep through it, or find another way.',
    'A door you left closed is open now. That tells you something.',
    'Read what the others left on the walls. All of it.',
  ];
  let tip = Math.floor(Math.random() * TIPS.length),
    real = 0.05, // how much has truly arrived, 0 to 1
    shown = 0,
    finish = null;
  const say = () => (at('tip').textContent = TIPS[tip++ % TIPS.length]);
  say();
  const tips = setInterval(say, 4500);
  // The bar moves smoothly towards the true number and never runs ahead of it
  const bar = setInterval(() => {
    shown = Math.min(real, shown + 0.013);
    const n = Math.round(shown * 100);
    at('loadbar').style.width = n + '%';
    at('percent').textContent = n + '%';
    at('loadtrack').setAttribute('aria-valuenow', n);
    if (shown >= 1 && finish) {
      clearInterval(bar);
      clearInterval(tips);
      setTimeout(finish, 350);
    }
  }, 33);
  window.loading = {
    progress: (k) => (real = Math.max(real, k)),
    whenFull: (f) => (finish = f),
    fail(text) {
      clearInterval(bar);
      at('loadmsg').textContent = text;
    },
  };
})();
