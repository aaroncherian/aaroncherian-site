// Click a picture marked data-zoom to see it full screen. Then click (or tap) the picture to zoom in on that spot,
// and click again to zoom back out; drag to move around while zoomed in. Click outside the picture, press Esc or
// use ✕ to close. Scrolling, pinching, + / − / 0 and the arrow keys zoom and move too.
// The trigger carries the large file's URL and size: data-zoom="url" data-zoom-w="2550" data-zoom-h="3300".
// Triggers that share a data-zoom-group (the images of a set) open as a gallery: ‹ › buttons, the left and right
// arrow keys, or a swipe go to the previous and next ones.

// How big a picture opens on screens wider than a phone: it fits inside this share of the screen's width and
// height (but is never squeezed below atLeast pixels wide on a small laptop). Click the picture to zoom in from there.
const OPEN_SIZE = { width: 0.3, height: 0.6, atLeast: 600 };

const triggers = [...document.querySelectorAll<HTMLElement>('[data-zoom]')];

if (triggers.length) {
  const dlg = document.createElement('dialog');
  dlg.className = 'zoomer';
  dlg.innerHTML = `
    <div class="zm-stage"><img class="zm-img" alt="" draggable="false"></div>
    <button type="button" class="zm-nav zm-prev" data-z="prev" aria-label="Previous">‹</button>
    <button type="button" class="zm-nav zm-next" data-z="next" aria-label="Next">›</button>
    <div class="zm-bar">
      <span class="zm-cap"></span>
      <span class="zm-count" aria-live="polite"></span>
      <span class="zm-hint"></span>
      <button type="button" data-z="out" aria-label="Zoom out">−</button>
      <button type="button" data-z="fit">Reset</button>
      <button type="button" data-z="in" aria-label="Zoom in">+</button>
      <button type="button" data-z="close">Close ✕</button>
    </div>`;
  document.body.append(dlg);

  const stage = dlg.querySelector<HTMLElement>('.zm-stage')!;
  const pic = dlg.querySelector<HTMLImageElement>('.zm-img')!;
  const cap = dlg.querySelector<HTMLElement>('.zm-cap')!;
  const count = dlg.querySelector<HTMLElement>('.zm-count')!;
  const hint = dlg.querySelector<HTMLElement>('.zm-hint')!;

  // s is the scale of the image file (1 = its own pixels); x, y is where its top-left corner sits in the stage
  let natW = 1, natH = 1, s = 1, x = 0, y = 0, fitS = 1;
  // the pictures being shown (one, or the images of a set) and which one is up
  let list: HTMLElement[] = [], idx = 0;
  const maxS = () => Math.max(2, fitS * 2);
  const W = () => stage.clientWidth, H = () => stage.clientHeight;

  const prevBtn = dlg.querySelector<HTMLElement>('.zm-prev')!, nextBtn = dlg.querySelector<HTMLElement>('.zm-next')!;
  const apply = () => {
    pic.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    stage.classList.toggle('zoomed', s > fitS * 1.01);
    // ‹ › sit just beside the picture, or at the screen's edges once it's bigger than the screen
    const gap = 12, bw = prevBtn.offsetWidth || 52;
    prevBtn.style.left = `${Math.max(gap, x - bw - gap)}px`;
    nextBtn.style.left = `${Math.min(W() - bw - gap, x + natW * s + gap)}px`;
  };
  // keep the picture on screen: centred along any side where it's smaller than the stage
  const clamp = () => {
    const w = natW * s, h = natH * s;
    x = w <= W() ? (W() - w) / 2 : Math.min(0, Math.max(W() - w, x));
    y = h <= H() ? (H() - h) / 2 : Math.min(0, Math.max(H() - h, y));
  };
  // the scale a picture opens at. On a phone it fills the screen; on anything wider it opens at OPEN_SIZE
  const fitScale = () => {
    if (W() <= 900) return Math.min((W() - 16) / natW, (H() - 16) / natH);
    const room = W() - (list.length > 1 ? 136 : 16);
    const w = Math.min(room, Math.max(W() * OPEN_SIZE.width, OPEN_SIZE.atLeast));
    const h = Math.min(H() - 16, Math.max(H() * OPEN_SIZE.height, OPEN_SIZE.atLeast * 0.6));
    return Math.min(w / natW, h / natH);
  };
  const fit = () => {
    fitS = fitScale();
    s = fitS;
    clamp();
    apply();
  };
  // zoom to scale s2 keeping the point (px, py) of the stage still
  const zoomAt = (s2: number, px = W() / 2, py = H() / 2) => {
    s2 = Math.min(maxS(), Math.max(fitS, s2));
    x = px - ((px - x) * s2) / s;
    y = py - ((py - y) * s2) / s;
    s = s2;
    clamp();
    apply();
  };

  let opener: HTMLElement | null = null;
  const gallery = () => list.length > 1;
  // put list[idx] in the viewer
  const show = () => {
    const t = list[idx];
    opener = t;
    natW = Number(t.dataset.zoomW) || 1000;
    natH = Number(t.dataset.zoomH) || 1000;
    pic.style.width = `${natW}px`;
    pic.style.height = `${natH}px`;
    // show the picture already on the page straight away, then the large file once it has loaded
    const small = t.querySelector('img')?.currentSrc;
    pic.src = small || t.dataset.zoom!;
    const big = new Image();
    big.onload = () => { if (opener === t) pic.src = big.src; };
    big.src = t.dataset.zoom!;
    pic.alt = t.dataset.zoomCaption || '';
    cap.textContent = t.dataset.zoomCaption || '';
    count.textContent = gallery() ? `${idx + 1} / ${list.length}` : '';
    dlg.classList.toggle('gallery', gallery());
    hint.textContent = gallery()
      ? 'Click to zoom in or out · ‹ › or swipe for the next · click outside to close'
      : 'Click to zoom in or out · drag to move · click outside to close';
  };
  const open = (t: HTMLElement) => {
    const g = t.dataset.zoomGroup;
    list = g ? triggers.filter((o) => o.dataset.zoomGroup === g) : [t];
    idx = Math.max(0, list.indexOf(t));
    show();
    document.documentElement.classList.add('zm-open');
    dlg.showModal();
    fit();
    dlg.querySelector<HTMLButtonElement>('[data-z="close"]')!.focus();
  };
  const go = (d: number) => {
    if (!gallery()) return;
    idx = (idx + d + list.length) % list.length;
    show();
    fit();
  };
  const close = () => dlg.open && dlg.close();
  dlg.addEventListener('close', () => {
    document.documentElement.classList.remove('zm-open');
    opener?.focus();
    opener = null;
  });

  for (const t of triggers) t.addEventListener('click', (e) => { e.preventDefault(); open(t); });

  dlg.addEventListener('click', (e) => {
    const z = (e.target as HTMLElement).closest<HTMLElement>('[data-z]')?.dataset.z;
    if (z === 'prev') go(-1);
    else if (z === 'next') go(1);
    else if (z === 'in') zoomAt(s * 1.6);
    else if (z === 'out') zoomAt(s / 1.6);
    else if (z === 'fit') fit();
    else if (z === 'close') close();
  });

  dlg.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === '+' || k === '=') zoomAt(s * 1.6);
    else if (k === '-' || k === '_') zoomAt(s / 1.6);
    else if (k === '0') fit();
    else if (gallery() && s <= fitS * 1.01 && (k === 'ArrowLeft' || k === 'ArrowRight')) go(k === 'ArrowLeft' ? -1 : 1);
    else if (k.startsWith('Arrow')) {
      const d = 80;
      x += k === 'ArrowLeft' ? d : k === 'ArrowRight' ? -d : 0;
      y += k === 'ArrowUp' ? d : k === 'ArrowDown' ? -d : 0;
      clamp();
      apply();
    } else return;
    e.preventDefault();
  });

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    zoomAt(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  // dragging and pinching, for mouse, pen and touch alike; a click or tap that doesn't move zooms in or out
  const pts = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; s: number } | null = null;
  let moved = 0, pinched = false, start = { x: 0, y: 0 };
  const local = (e: PointerEvent) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const spread = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  const onPicture = (p: { x: number; y: number }) => p.x >= x && p.x <= x + natW * s && p.y >= y && p.y <= y + natH * s;
  // how far one click zooms: to the picture's own pixels, or further if it's small, but no further than max
  const closer = () => Math.min(maxS(), Math.max(fitS * 2.5, 1));

  stage.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, local(e));
    if (pts.size === 1) { moved = 0; pinched = false; start = local(e); }
    if (pts.size === 2) { pinch = { d: spread().d, s }; pinched = true; }
    stage.classList.add('dragging');
  });
  stage.addEventListener('pointermove', (e) => {
    const prev = pts.get(e.pointerId);
    if (!prev) return;
    const now = local(e);
    pts.set(e.pointerId, now);
    if (pts.size === 2 && pinch) {
      const { d, mx, my } = spread();
      zoomAt(pinch.s * (d / pinch.d), mx, my);
    } else if (pts.size === 1) {
      moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
      if (s > fitS * 1.01) {
        x += now.x - prev.x;
        y += now.y - prev.y;
        clamp();
        apply();
      }
    }
  });
  const up = (e: PointerEvent) => {
    const at = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 0) stage.classList.remove('dragging');
    if (!at || pts.size > 0 || pinched || e.type === 'pointercancel') return;
    // in a gallery, a sideways swipe (while not zoomed in) goes to the next or previous picture
    const dx = at.x - start.x, dy = at.y - start.y;
    if (gallery() && s <= fitS * 1.01 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { go(dx < 0 ? 1 : -1); return; }
    if (moved > 6) return;
    if (!onPicture(at)) close();
    else if (s > fitS * 1.01) fit();
    else zoomAt(closer(), at.x, at.y);
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);

  window.addEventListener('resize', () => {
    if (!dlg.open) return;
    const atFit = s <= fitS * 1.01;
    fitS = fitScale();
    if (atFit) fit();
    else { s = Math.max(s, fitS); clamp(); apply(); }
  });
}
