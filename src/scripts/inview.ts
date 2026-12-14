// Videos marked data-play (study rows on project pages) play silently while they're on screen and pause when
// scrolled away. Once someone plays, pauses or unmutes one themselves, it's left to them.
// Nothing moves for people who've asked their system to reduce motion.
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const videos = [...document.querySelectorAll<HTMLVideoElement>('video[data-play]')];
if (!still && videos.length && 'IntersectionObserver' in window) {
  const handsOn = new WeakSet<HTMLVideoElement>();
  for (const v of videos) {
    // a click on the controls, or unmuting, means the viewer has taken over
    v.addEventListener('volumechange', () => { if (!v.muted) handsOn.add(v); });
    v.addEventListener('pointerdown', () => handsOn.add(v));
    v.addEventListener('keydown', () => handsOn.add(v));
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target as HTMLVideoElement;
        if (handsOn.has(v)) continue;
        if (e.isIntersecting) v.play().catch(() => {});
        else v.pause();
      }
    },
    { threshold: 0.5 },
  );
  videos.forEach((v) => io.observe(v));
}
