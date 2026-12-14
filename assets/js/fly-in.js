/* Fly-in: the film's playhead is the scroll position.
   Adapted from the "Arrival palace scroll" component, in plain JS for this
   static site. The scroll share is eased (an eighth of the gap per 60th of a
   second) so a wheel's notches become a move; a seek is asked for only when
   the target lands on a new frame and the previous seek has finished; the
   type is faded by the same eased number, so words and picture move together.
   The drive only runs while the section is near the screen. */
(() => {
  const sec = document.getElementById('fly-in');
  if (!sec) return;
  const track = sec.querySelector('.flyin__track');
  const frameBox = sec.querySelector('.flyin__frame');
  const v = sec.querySelector('.flyin__film');
  const beats = [...sec.querySelectorAll('[data-beat]')].map((el) => ({
    el, b: el.dataset.beat.split(',').map(Number),
  }));

  const FPS = 24, FRAMES = 240, END = (FRAMES - 1.5) / FPS;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const arrive = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const walk = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

  /* Scroll share -> film share. Flat where a line is read, steep where the
     camera travels: outside, a hold under the opening line; then up to the
     glass; slower through it under the note; then on to the wall and a hold
     at the end for the call to action. */
  const PACE = [[0, 0], [0.14, 0.12], [0.32, 0.52], [0.52, 0.7], [0.82, 1], [1, 1]];
  const filmShare = (p) => {
    for (let i = 0; i < PACE.length - 1; i++) {
      const [x0, y0] = PACE[i], [x1, y1] = PACE[i + 1];
      if (p <= x1) return y0 + (y1 - y0) * walk((p - x0) / (x1 - x0));
    }
    return 1;
  };

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    v.poster = 'assets/img/fly-in-end.jpg';
    return;
  }

  /* A muted inline film may be started without a touch; starting and
     pausing it is what makes phones load it and show the frame a seek asks
     for (iOS ignores preload). */
  let loaded = false;
  const load = () => {
    if (loaded) return;
    loaded = true;
    v.preload = 'auto';
    v.muted = true;
    v.load();
    const run = v.play();
    if (run && run.then) run.then(() => v.pause()).catch(() => {});
  };
  window.addEventListener('touchend', () => { if (loaded && v.paused && v.readyState < 2) { const r = v.play(); if (r) r.then(() => v.pause()).catch(() => {}); } }, { passive: true });

  const last = new WeakMap();
  const put = (el, prop, val) => {
    let m = last.get(el); if (!m) last.set(el, (m = {}));
    if (m[prop] === val) return;
    m[prop] = val; el.style.setProperty(prop, val);
  };

  let running = false, raf = 0, actual = -1, prevT = 0;
  const beat = (now) => {
    if (!running) return;
    raf = requestAnimationFrame(beat);
    const dt = prevT ? Math.min(64, now - prevT) : 16.7;
    prevT = now;
    const follow = 1 - Math.pow(1 - 0.12, dt / 16.7);

    const high = frameBox.clientHeight;
    const r = track.getBoundingClientRect();
    const range = Math.max(1, r.height - high);
    const goal = clamp(-r.top / range);
    if (actual < 0) actual = goal;
    actual += (goal - actual) * follow;
    if (Math.abs(goal - actual) < 0.0004) actual = goal;
    const p = actual;

    const t = Math.min((Math.floor(filmShare(p) * (FRAMES - 1)) + 0.5) / FPS, END);
    if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - t) > 0.03) v.currentTime = t;

    for (const { el, b } of beats) {
      const enter = b[0] < 0.001 ? 1 : arrive((p - b[0]) / (b[1] - b[0]));
      const exit = walk((p - b[2]) / (b[3] - b[2]));
      const vis = enter * (1 - exit);
      put(el, 'opacity', vis.toFixed(3));
      put(el, 'transform', `translate3d(0, ${((1 - enter) * 18 - exit * 8).toFixed(1)}px, 0)`);
      put(el, 'visibility', vis < 0.002 ? 'hidden' : 'visible');
    }
  };

  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) {
      load();
      if (!running) { running = true; prevT = 0; raf = requestAnimationFrame(beat); }
    } else {
      running = false; cancelAnimationFrame(raf);
    }
  }, { rootMargin: '60% 0px' }).observe(sec);
})();
