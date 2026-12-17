// Runs in the browser: keeps track of what's selected and moves everything into place.
// The layout maths lives in src/lib/sky/*.ts and is shared with the build.

import { computeDesktop } from '../lib/sky/desktop';
import { computePhone } from '../lib/sky/phone';
import type { SkyData, SkyState, View } from '../lib/sky/types';
import { drawRatio } from '../lib/sky/scraps';

export function startSky() {
  // people who ask for less motion get the still images instead of the moving loops
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll<HTMLVideoElement>('video.lp, video.lpc').forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
  } else {
    // a zoomed circle's whole-frame loop waits until it's first hovered
    document.querySelectorAll<HTMLVideoElement>('video.lp[data-src]').forEach((v) => {
      v.closest('.pc')?.addEventListener('pointerenter', () => {
        if (!v.src && v.dataset.src) { v.src = v.dataset.src; v.play().catch(() => {}); }
      }, { once: true });
    });
  }
  const dataEl = document.getElementById('sky-data');
  const stageEl = document.getElementById('sky');
  const barEl = document.getElementById('bar');
  if (!dataEl || !stageEl || !barEl) return;
  const stage: HTMLElement = stageEl;
  const bar: HTMLElement = barEl;
  const data: SkyData = JSON.parse(dataEl.textContent || '{}');
  const phone = window.matchMedia('(max-width: 720px)');
  let state: SkyState = { sel: null, plate: null };

  const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = stage) => root.querySelector(sel) as T | null;
  const pieces = new Map<string, HTMLElement>();
  stage.querySelectorAll<HTMLElement>('.pc').forEach((el) => pieces.set(el.dataset.id!, el));
  const extras = new Map<string, HTMLElement>();
  stage.querySelectorAll<HTMLElement>('.xs').forEach((el) => extras.set(el.dataset.x!, el));
  const orbs = new Map<string, HTMLElement>();
  stage.querySelectorAll<HTMLElement>('.orb').forEach((el) => orbs.set(el.dataset.project!, el));
  const labels = new Map<string, HTMLElement>();
  stage.querySelectorAll<HTMLElement>('.pl').forEach((el) => labels.set(el.dataset.project!, el));
  const scraps = new Map<string, HTMLElement>();
  stage.querySelectorAll<HTMLElement>('.scrap').forEach((el) => scraps.set(el.dataset.project!, el));
  const notes = new Map<string, HTMLElement>();
  stage.querySelectorAll<HTMLElement>('.sn').forEach((el) => notes.set(el.dataset.project!, el));
  const here = $('.here')!, sheet = $('.sheet')!, scrim = $('.scrim')!, pxs = $('.pxs')!, plate = $('.plate')!;
  const lines: HTMLElement[] = [];
  const f = (name: string) => plate.querySelector<HTMLElement>(`[data-f="${name}"]`)!;

  // a thread: a red string pinned through every piece on it, across the scraps
  const SVGNS = 'http://www.w3.org/2000/svg';
  const string = document.createElementNS(SVGNS, 'svg');
  string.setAttribute('class', 'string');
  string.setAttribute('viewBox', '0 0 100 100');
  string.setAttribute('aria-hidden', 'true');
  const cord = document.createElementNS(SVGNS, 'path');
  cord.setAttribute('pathLength', '1');
  string.appendChild(cord);
  stage.appendChild(string);
  let pins: HTMLElement[] = [];
  let strung = '';
  const ratioOf = Object.fromEntries(data.pieces.map((p) => [p.id, drawRatio(p.ratio)]));
  let lastView: View | null = null;
  function stringUp(v: View) {
    lastView = v;
    const sel = state.sel;
    const key = sel && sel.k === 'collection' && v.mode === 'const' ? sel.id : '';
    if (!key) {
      string.classList.remove('on');
      pins.forEach((el) => el.classList.remove('on'));
      strung = '';
      return;
    }
    // drawn in the stage's own pixels, so the string keeps an even width and draws along cleanly
    const W = stage.clientWidth, H = stage.clientHeight;
    string.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const members = new Set(data.collections.find((c) => c.id === key)?.members ?? []);
    // the string runs along the rows like reading, turning back at the end of each row, so it never jumps far
    const rows = [...new Set(data.projects.map((p) => p.row))].sort((a, b) => a - b);
    const path: { x: number; y: number }[] = [];
    rows.forEach((row, ri) => {
      const dir = ri % 2 ? -1 : 1;
      const projects = data.projects.filter((p) => p.row === row && v.scraps[p.id]).sort((a, b) => (v.scraps[a.id].x - v.scraps[b.id].x) * dir);
      for (const pj of projects) {
        const all = pj.members.filter((id) => v.pieces[id]);
        const sc = v.scraps[pj.id];
        if (all.length > 1 && all.every((id) => members.has(id)) && sc) {
          path.push({ x: (sc.x / 100) * W, y: ((sc.y - sc.h / 2) / 100) * H + 7 });
          continue;
        }
        const here = pj.members.filter((id) => members.has(id) && v.pieces[id] && v.pieces[id].o > 0.5).map((id) => {
          const b = v.pieces[id];
          const h = b.w / (ratioOf[id] * v.aspect); // the piece's height, as % of the page's height
          return { x: (b.x / 100) * W, y: ((b.y - h / 2) / 100) * H + Math.min(12, (h / 100) * H * 0.16) };
        });
        // within a scrap, row by row too (top to bottom), each row in the direction the string is travelling
        here.sort((a, b) => a.y - b.y);
        const bands: { x: number; y: number }[][] = [];
        for (const pt of here) {
          const last = bands[bands.length - 1];
          if (last && Math.abs(pt.y - last[0].y) < 28) last.push(pt);
          else bands.push([pt]);
        }
        let d2 = dir;
        for (const band of bands) {
          band.sort((a, b) => (a.x - b.x) * d2);
          path.push(...band);
          d2 = -d2;
        }
      }
    });
    // it sags a little between pins, more over longer stretches
    let d = path.length ? `M ${path[0].x.toFixed(1)} ${path[0].y.toFixed(1)}` : '';
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const sag = Math.min(46, Math.hypot(b.x - a.x, b.y - a.y) * 0.09);
      d += ` Q ${((a.x + b.x) / 2).toFixed(1)} ${((a.y + b.y) / 2 + sag).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
    }
    cord.setAttribute('d', d);
    while (pins.length < path.length) {
      const el = document.createElement('span');
      el.className = 'pin';
      el.setAttribute('aria-hidden', 'true');
      stage.appendChild(el);
      pins.push(el);
    }
    pins.forEach((el, i) => {
      const p = path[i];
      if (!p) { el.classList.remove('on'); return; }
      el.style.left = `${((p.x / W) * 100).toFixed(3)}%`;
      el.style.top = `${((p.y / H) * 100).toFixed(3)}%`;
      el.style.transitionDelay = key !== strung ? `${(0.1 + (i / Math.max(1, path.length - 1)) * 0.95).toFixed(2)}s` : '0s';
      el.classList.add('on');
    });
    // a new thread is drawn along from its first pin; the same one just follows the pieces
    if (key !== strung) {
      string.classList.remove('on');
      void string.getBoundingClientRect();
      string.classList.add('on');
      strung = key;
    }
  }
  new ResizeObserver(() => { if (strung && lastView) stringUp(lastView); }).observe(stage);

  const place = (el: HTMLElement, b: { x: number; y: number; w?: number; o: number }, interactive = true) => {
    el.style.left = b.x.toFixed(3) + '%';
    el.style.top = b.y.toFixed(3) + '%';
    if (b.w !== undefined) el.style.width = b.w.toFixed(3) + '%';
    el.style.opacity = String(b.o);
    if (interactive) el.style.pointerEvents = b.o ? 'auto' : 'none';
  };

  // swap in the full-size picture only once it has loaded and decoded in the background, so opening a piece
  // doesn't freeze the page while a big image is decoded mid-animation
  const sharpen = (root: HTMLElement) => {
    root.querySelectorAll<HTMLImageElement>('img[data-full]').forEach((img) => {
      const full = img.dataset.full;
      if (!full || img.dataset.sharp || img.src === new URL(full, location.href).href) return;
      img.dataset.sharp = '1';
      const pre = new Image();
      pre.decoding = 'async';
      pre.src = full;
      pre.decode().catch(() => {}).then(() => { img.src = full; });
    });
  };

  const view = (): View => (phone.matches ? computePhone(data, state) : computeDesktop(data, state));

  function render() {
    const v = view();
    requestAnimationFrame(() => stringUp(v));
    stage.dataset.mode = v.mode;
    stage.dataset.shape = v.shape;
    stage.dataset.dense = String(v.dense);
    stage.style.aspectRatio = `100 / ${(v.aspect * 100).toFixed(2)}`;

    for (const [id, el] of pieces) {
      const p = v.pieces[id];
      if (!p) continue;
      place(el, p);
      el.dataset.on = p.on ? '1' : '0';
      el.dataset.in = p.o > 0.5 ? '1' : '0';
      const cap = el.querySelector<HTMLElement>('.cap');
      if (cap) cap.style.opacity = String(p.cap);
      const video = el.querySelector<HTMLVideoElement>('video.full');
      if (p.on) {
        sharpen(el);
        if (video) {
          if (!video.src && video.dataset.src) video.src = video.dataset.src;
          video.play().catch(() => {});
        }
      } else if (video && !video.paused) video.pause();
    }
    for (const [key, el] of extras) {
      const b = v.extras[key];
      if (!b) continue;
      place(el, b);
      if (b.o) sharpen(el);
    }
    for (const [id, el] of orbs) {
      const o = v.orbs[id];
      if (o) place(el, { x: o.x, y: o.y, w: o.d, o: o.o }, false);
    }
    for (const [id, el] of labels) {
      const l = v.labels[id];
      if (!l) continue;
      place(el, l);
      el.style.setProperty('--tilt', `${(l.r ?? 0).toFixed(2)}deg`);
      el.style.maxWidth = l.mw !== undefined ? `${l.mw.toFixed(2)}%` : '';
    }
    for (const [id, el] of notes) {
      const nt = v.notes[id];
      if (!nt) continue;
      place(el, nt, false);
      el.style.setProperty('--tilt', `${nt.r.toFixed(2)}deg`);
      el.style.maxWidth = `${nt.mw.toFixed(2)}%`;
    }
    for (const [id, el] of scraps) {
      const sc = v.scraps[id];
      if (!sc) continue;
      place(el, sc, false);
      el.style.height = `${sc.h.toFixed(3)}%`;
      el.style.setProperty('--tilt', `${sc.r.toFixed(2)}deg`);
    }
    while (lines.length < v.lines.length) {
      const el = document.createElement('div');
      el.className = 'ln';
      el.style.opacity = '0';
      stage.insertBefore(el, stage.querySelector('.pc'));
      lines.push(el);
    }
    lines.forEach((el, i) => {
      const l = v.lines[i];
      if (!l) { el.style.opacity = '0'; return; }
      el.style.left = l.x.toFixed(3) + '%';
      el.style.top = l.y.toFixed(3) + '%';
      el.style.width = l.w.toFixed(3) + '%';
      el.style.transform = `rotate(${l.a.toFixed(4)}rad)`;
      el.style.opacity = String(l.o);
    });
    place(here, v.here, false);
    sheet.style.top = v.sheet.top.toFixed(3) + '%';
    sheet.style.height = v.sheet.h.toFixed(3) + '%';
    sheet.style.opacity = String(v.sheet.o);

    // the plate card
    const pt = v.plate;
    plate.hidden = !pt;
    scrim.hidden = !pt;
    pxs.hidden = !pt;
    if (pt) {
      plate.style.top = pt.top.toFixed(3) + '%';
      pxs.style.top = pt.ctop.toFixed(3) + '%';
      f('kicker').textContent = pt.kicker;
      f('kicker').hidden = pt.kicker.trim().toLowerCase() === pt.title.trim().toLowerCase();
      f('title').textContent = pt.title;
      f('note').textContent = pt.setNote;
      f('note').hidden = !pt.setNote;
      const text = f('text');
      // no placeholder: a piece without a description just shows its title
      text.textContent = pt.description || '';
      text.hidden = !pt.description;
      text.classList.toggle('empty', !pt.description);
      const page = f('page') as HTMLAnchorElement;
      page.hidden = !pt.href;
      page.href = pt.href || '#';
      page.textContent = pt.go;
      const link = f('link') as HTMLAnchorElement;
      link.hidden = !pt.link;
      link.href = pt.link || '#';
      // an outside link opens in a new tab; a page on this site (like /writing/…) opens in place
      const outside = /^https?:/.test(pt.link || '');
      link.target = outside ? '_blank' : '';
      link.textContent = outside ? 'Open it ↗' : 'Read it →';
      const set = f('set');
      set.hidden = !pt.openSet;
      set.textContent = pt.setLabel;
      f('soon').hidden = !pt.soon;
      f('nav').hidden = !pt.multi;
      f('pos').textContent = pt.pos;
    }

    // title bar and filters
    // a project shows its title line; a thread just swaps the hint for its description, so the bar stays one row
    const zoomed = !!state.sel && state.sel.k !== 'collection';
    const hint = bar.querySelector<HTMLElement>('.hint')!;
    hint.hidden = zoomed;
    bar.querySelector<HTMLElement>('.ttl')!.hidden = !zoomed;
    const desc = hint.querySelector<HTMLElement>('.hd-thr')!;
    const threadDesc = state.sel?.k === 'collection' ? v.sub : '';
    desc.textContent = threadDesc;
    desc.hidden = !threadDesc;
    hint.querySelectorAll<HTMLElement>('.on-desk, .on-phone').forEach((el) => { el.hidden = !!threadDesc; });
    bar.querySelector<HTMLElement>('.tt')!.textContent = v.title;
    bar.dataset.sel = state.sel?.k ?? '';
    bar.querySelector<HTMLElement>('.ttl .ts2')!.textContent = v.sub;
    bar.querySelectorAll<HTMLElement>('.pf').forEach((b) => {
      const [k, id] = (b.dataset.sel || '').split(':');
      b.setAttribute('aria-pressed', String(!!state.sel && state.sel.k === k && state.sel.id === id));
    });
  }

  const set = (next: Partial<SkyState>, hash = true) => {
    state = { ...state, ...next };
    render();
    if (hash) {
      const h = state.plate ? `#${state.plate}` : ' ';
      history.replaceState(null, '', h === ' ' ? location.pathname + location.search : h);
    }
  };
  const openPlate = (id: string, fromStrip = false) => {
    if (!pieces.has(id)) return;
    set({ plate: id, fromStrip });
  };

  // clicks inside the sky
  stage.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const act = t.closest<HTMLElement>('[data-act]');
    if (act) {
      e.preventDefault();
      const a = act.dataset.act;
      const pt = view().plate;
      if (a === 'close') set({ plate: null, fromStrip: false });
      else if (a === 'prev' && pt) openPlate(pt.prev);
      else if (a === 'next' && pt) openPlate(pt.next);
      else if (a === 'set' && pt?.openSet) set({ sel: { k: 'project', id: pt.openSet }, plate: null });
      return;
    }
    const pc = t.closest<HTMLElement>('.pc');
    if (pc) {
      if (pc.dataset.on === '1' && t.closest('video')) return; // let the video controls work
      e.preventDefault();
      if (pc.dataset.on !== '1') openPlate(pc.dataset.id!);
      return;
    }
    const lab = t.closest<HTMLElement>('button.pl');
    if (lab) set({ sel: { k: 'project', id: lab.dataset.project! }, plate: null });
  });

  // the title bar: back and filters
  bar.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-act="back"]')) return set({ sel: null, plate: null });
    const pf = t.closest<HTMLElement>('.pf');
    if (pf) {
      const [k, id] = (pf.dataset.sel || '').split(':') as ['collection' | 'practice', string];
      const on = !!state.sel && state.sel.k === k && state.sel.id === id;
      set({ sel: on ? null : { k, id }, plate: null });
    }
  });

  // a click on empty paper (between the scraps, on a scrap's blank paper, or out in the page's margins) puts a
  // thread's string away; clicks on pieces, names, links, text and the bar are left alone, as is selecting text
  document.addEventListener('click', (e) => {
    if (!state.sel || state.sel.k !== 'collection' || state.plate) return;
    if (e.button !== 0 || String(window.getSelection() ?? '').length) return;
    const t = e.target as HTMLElement;
    if (t.closest('a, button, input, video, audio, .pc, .pl, .plate, .bar, .strip, .intro, .ft, .hd')) return;
    set({ sel: null, plate: null });
  });

  // the first-look strip opens a piece's plate (and the link scrolls down to the sky)
  document.querySelectorAll<HTMLElement>('.si[data-open]').forEach((el) =>
    el.addEventListener('click', () => openPlate(el.dataset.open!, true)),
  );

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (state.plate) set({ plate: null });
    else if (state.sel) set({ sel: null });
  });

  phone.addEventListener('change', () => render());

  // open a plate straight from a link like /#koi-pond
  const fromHash = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && pieces.has(id)) {
      state = { ...state, plate: id, fromStrip: true };
      render();
      stage.scrollIntoView({ block: 'start' });
    }
  };
  render();
  fromHash();
  window.addEventListener('hashchange', fromHash);
}
