/* Fly-in: a 10-second film that plays by itself, once, when most of the
   section is on screen, and holds on its last frame with the call to action.
   It pauses when the section leaves the screen and carries on when it comes
   back; once it has ended, coming back starts it again from the beginning.
   The words fade in and out by the film's own time. */
(() => {
  const sec = document.getElementById('fly-in');
  if (!sec) return;
  const v = sec.querySelector('.flyin__film');
  const beats = [...sec.querySelectorAll('[data-beat]')].map((el) => ({
    el, b: el.dataset.beat.split(',').map(Number),
  }));

  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const arrive = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const walk = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

  const show = (p) => {
    for (const { el, b } of beats) {
      const enter = b[0] < 0.001 ? 1 : arrive((p - b[0]) / (b[1] - b[0]));
      const exit = walk((p - b[2]) / (b[3] - b[2]));
      const vis = enter * (1 - exit);
      el.style.opacity = vis.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - enter) * 18 - exit * 8).toFixed(1)}px, 0)`;
      el.style.visibility = vis < 0.002 ? 'hidden' : 'visible';
    }
  };

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    v.poster = 'assets/img/fly-in-end.jpg';
    show(1);
    return;
  }
  show(0);

  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (v.duration) show(v.currentTime / v.duration);
  };
  v.addEventListener('play', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); });
  v.addEventListener('pause', () => cancelAnimationFrame(raf));
  v.addEventListener('ended', () => { cancelAnimationFrame(raf); show(1); });

  let loaded = false;
  const start = () => {
    if (!loaded) { loaded = true; v.preload = 'auto'; v.muted = true; v.load(); }
    if (v.ended) v.currentTime = 0;
    const run = v.play();
    if (run && run.catch) run.catch(() => {});
  };

  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) start();
    else if (!v.paused) v.pause();
  }, { threshold: 0.55 }).observe(sec);
})();
