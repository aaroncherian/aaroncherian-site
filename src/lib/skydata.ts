// Turns the checked content into the compact data the sky needs (embedded in the page as JSON).

import type { Content } from './content';
import { DESK_H, placeDesktop, placePhone, type PlaceInput } from './sky/place';
import type { SkyData } from './sky/types';
import { scrapsPhone } from './sky/scraps';

/** Desktop and phone positions for every project, in sky units. */
export function skyPositions(content: Content, relaxAll = false) {
  const inputs: PlaceInput[] = content.projects.map((p) => ({
    id: p.id,
    n: p.pieces.length,
    label: p.label,
    at: p.sky ? [p.sky[0], (p.sky[1] / 100) * DESK_H] : undefined,
  }));
  const desk = placeDesktop(inputs, relaxAll);
  const phone = placePhone(inputs);
  return { inputs, desk, phone };
}

export function buildSkyData(content: Content): SkyData {
  const { desk, phone } = skyPositions(content);
  const data: SkyData = {
    pieces: content.pieces.map((p) => {
      const pj = content.project[p.project];
      const href = pj.href ? pj.href + (p.section ? `#${p.section}` : '') : '';
      const setCount = Math.max(1, p.media.length);
      return {
        id: p.id,
        title: p.title,
        project: p.project,
        codes: p.codes,
        region: p.codes.join(''),
        collections: p.collections,
        ratio: +p.ratio.toFixed(4),
        size: p.size,
        setCount,
        setCols: p.setCols ?? (p.ratio >= 1.2 ? 2 : 3),
        setRatios: p.media.map((m) => (m.still?.width && m.still?.height ? +(m.still.width / m.still.height).toFixed(4) : +p.ratio.toFixed(4))),
        setNote: p.setNote ?? '',
        description: p.description ?? '',
        href,
        link: p.link ?? '',
        kind: p.kind,
        video: p.media.some((m) => !!m.video),
      };
    }),
    projects: content.projects.map((p) => ({
      id: p.id,
      name: p.name,
      label: p.label,
      type: p.type,
      href: p.href,
      members: p.pieces,
      sky: desk[p.id],
      phone: phone.at[p.id],
      paper: p.paper,
      mount: p.mount,
      row: p.row,
      scrawl: p.type === 'gallery' ? '' : [p.years, p.note || p.blurb].filter(Boolean).join(' · '),
    })),
    collections: content.collections.filter((c) => c.pieces.length).map((c) => ({ id: c.id, name: c.name, description: c.description, members: c.pieces })),
    phoneHeight: phone.height,
  };
  // the phone page is as tall as its stack of scraps
  data.phoneHeight = scrapsPhone(data).height;
  return data;
}
