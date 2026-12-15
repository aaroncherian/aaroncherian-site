// On project and long-form pages: a picture further down the page opens like an iris the first time it scrolls
// into view. Pictures already on screen when the page loads are left alone, and so is everything for people who
// ask for less motion. The look is .ap-wait / .ap-open in src/styles/site.css.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduce && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        io.unobserve(el);
        el.classList.replace('ap-wait', 'ap-open');
        el.addEventListener('animationend', () => el.classList.remove('ap-open'), { once: true });
      }
    },
    { rootMargin: '0px 0px -18% 0px' },
  );
  for (const el of document.querySelectorAll<HTMLElement>('.frm .fr, .wplate .paper, .col-p')) {
    if (el.getBoundingClientRect().top > innerHeight) {
      el.classList.add('ap-wait');
      io.observe(el);
    }
  }
}
