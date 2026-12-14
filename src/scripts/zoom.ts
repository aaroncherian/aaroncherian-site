// Click a picture marked data-zoom to see it full screen. Scroll or pinch to zoom, drag to move around,
// double-click (or double-tap) to jump in and back out, + / − / 0 and the arrow keys work too, Esc or ✕ closes.
// The trigger carries the large file's URL and size: data-zoom="url" data-zoom-w="2550" data-zoom-h="3300".

const triggers = [...document.querySelectorAll<HTMLElement>('[data-zoom]')];

if (triggers.length) {
  const dlg = document.createElement('dialog');
  dlg.className = 'zoomer';
  dlg.innerHTML = `
    <div class="zm-stage"><img class="zm-img" alt="" draggable="false"></div>
    <div class="zm-bar">
      <span class="zm-cap"></span>
      <span class="zm-hint">Scroll or pinch to zoom · drag to move</span>
      <button type="button" data-z="out" aria-label="Zoom out">−</button>
      <button type="button" data-z="fit">Fit</button>
      <button type="button" data-z="in" aria-label="Zoom in">+</button>
      <button type="button" data-z="close">Close ✕</button>
    </div>`;
  document.body.append(dlg);

  const stage = dlg.querySelector<HTMLElement>('.zm-stage')!;
  const pic = dlg.querySelector<HTMLImageElement>('.zm-img')!;
  const cap = dlg.querySelector<HTMLElement>('.zm-cap')!;

  // s is the scale of the image file (1 = its own pixels); x, y is where its top-left corner sits in the stage
  let natW = 1, natH = 1, s = 1, x = 0, y = 0, fitS = 1;
  const maxS = () => Math.max(2, fitS * 2);
  const W = () => stage.clientWidth, H = () => stage.clientHeight;

  const apply = () => {
    pic.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    stage.classList.toggle('zoomed', s > fitS * 1.01);
  };
  // keep the picture on screen: centred along any side where it's smaller than the stage
  const clamp = () => {
    const w = natW * s, h = natH * s;
    x = w <= W() ? (W() - w) / 2 : Math.min(0, Math.max(W() - w, x));
    y = h <= H() ? (H() - h) / 2 : Math.min(0, Math.max(H() - h, y));
  };
  const fit = () => {
    fitS = Math.min((W() - 16) / natW, (H() - 16) / natH);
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
  const open = (t: HTMLElement) => {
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
    document.documentElement.classList.add('zm-open');
    dlg.showModal();
    fit();
    dlg.querySelector<HTMLButtonElement>('[data-z="close"]')!.focus();
  };
  const close = () => dlg.open && dlg.close();
  dlg.addEventListener('close', () => {
    document.documentElement.classList.remove('zm-open');
    opener?.focus();
    opener = null;
  });

  for (const t of triggers) t.addEventListener('click', (e) => { e.preventDefault(); open(t); });

  dlg.querySelector('.zm-bar')!.addEventListener('click', (e) => {
    const z = (e.target as HTMLElement).closest<HTMLElement>('[data-z]')?.dataset.z;
    if (z === 'in') zoomAt(s * 1.6);
    else if (z === 'out') zoomAt(s / 1.6);
    else if (z === 'fit') fit();
    else if (z === 'close') close();
  });

  dlg.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === '+' || k === '=') zoomAt(s * 1.6);
    else if (k === '-' || k === '_') zoomAt(s / 1.6);
    else if (k === '0') fit();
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

  // dragging, pinching and double-tapping, for mouse, pen and touch alike
  const pts = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; s: number } | null = null;
  let moved = 0, lastTap = 0, lastTapAt = { x: 0, y: 0 };
  const local = (e: PointerEvent) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const spread = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };

  stage.addEventListener('pointerdown', (e) => {
    stage.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, local(e));
    if (pts.size === 1) moved = 0;
    if (pts.size === 2) pinch = { d: spread().d, s };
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
      moved += 10;
    } else if (pts.size === 1) {
      x += now.x - prev.x;
      y += now.y - prev.y;
      moved += Math.abs(now.x - prev.x) + Math.abs(now.y - prev.y);
      clamp();
      apply();
    }
  });
  const up = (e: PointerEvent) => {
    const at = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 0) stage.classList.remove('dragging');
    if (!at || pts.size > 0 || moved > 6 || e.type === 'pointercancel') return;
    // a tap: two in quick succession zoom in on that spot, or back out to fit
    const t = performance.now();
    if (t - lastTap < 320 && Math.hypot(at.x - lastTapAt.x, at.y - lastTapAt.y) < 30) {
      if (s > fitS * 1.01) fit();
      else zoomAt(Math.min(maxS(), fitS * 3), at.x, at.y);
      lastTap = 0;
    } else {
      lastTap = t;
      lastTapAt = at;
    }
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);

  window.addEventListener('resize', () => {
    if (!dlg.open) return;
    const atFit = s <= fitS * 1.01;
    fitS = Math.min((W() - 16) / natW, (H() - 16) / natH);
    if (atFit) fit();
    else { s = Math.max(s, fitS); clamp(); apply(); }
  });
}
