// Shared types and constants for the sky. Safe to use in the browser and in Node.

export type Code = 'S' | 'E' | 'A';
export type PracticeId = 'science' | 'engineering' | 'art';

export const PRACTICES: { id: PracticeId; code: Code; name: string; color: string }[] = [
  { id: 'science', code: 'S', name: 'Science', color: '#86AEDB' },
  { id: 'engineering', code: 'E', name: 'Engineering', color: '#E0B566' },
  { id: 'art', code: 'A', name: 'Art', color: '#E096B0' },
];

export const CODE_OF: Record<PracticeId, Code> = { science: 'S', engineering: 'E', art: 'A' };
export const NAME_OF_CODE: Record<Code, string> = { S: 'Science', E: 'Engineering', A: 'Art' };

/** "SE" -> "Science + Engineering" */
export function regionName(codes: Code[]): string {
  return codes.map((c) => NAME_OF_CODE[c]).join(' + ');
}

export type ProjectType = 'story' | 'gallery' | 'plain';

export interface SkyPiece {
  id: string;
  title: string;
  project: string;
  codes: Code[];
  region: string; // e.g. "SE"
  collections: string[];
  ratio: number; // width / height of the first image
  size: number; // room on the homepage relative to the others (1 = normal)
  setCount: number; // how many images (1 = single piece, more = a set)
  setCols: number;
  setRatios: number[]; // width / height of each image in the set (the grid is sized by the first)
  setNote: string;
  description: string;
  href: string; // project page (+ #section), or ''
  link: string; // outside link, or ''
  kind: string;
  video: boolean;
}

export interface SkyProject {
  id: string;
  name: string;
  label: string; // may contain \n
  type: ProjectType;
  href: string; // '' unless the project has a story page
  members: string[]; // piece ids, in ring order
  sky: [number, number]; // desktop centre, in sky units: x 0–100, y 0–62.5
  phone: [number, number]; // phone centre: x 0–100, y in the same units (the phone sky is as tall as it needs to be)
  paper: string; // what its scrap is: plain, stock, kraft, ruled, legal, graph, card, card-warm, card-grey
  mount: 'tape' | 'corners'; // taped into the notebook, or held by photo corners
  row: number; // which row of the page it sits in (0 = wherever it fits)
  scrawl: string; // the handwritten line at the bottom of its scrap: years · note ('' for galleries)
}

export interface SkyCollection {
  id: string;
  name: string;
  description?: string;
  members: string[];
}

export interface SkyData {
  pieces: SkyPiece[];
  projects: SkyProject[];
  collections: SkyCollection[];
  phoneHeight: number;
}

export type Sel = null | { k: 'project' | 'collection' | 'practice'; id: string };

export interface SkyState {
  sel: Sel;
  plate: string | null;
  fromStrip?: boolean;
}

export interface Box {
  x: number; // % of stage width
  y: number; // % of stage height
  w: number; // % of stage width
  o: number; // 0 or 1
}

export interface PieceView extends Box {
  cap: number;
  on: boolean;
}

export interface PlateView {
  id: string;
  title: string;
  kicker: string;
  codes: Code[];
  practice: string;
  setNote: string;
  description: string;
  href: string;
  go: string;
  link: string;
  openSet: string; // project id to open as a set, or ''
  setLabel: string;
  soon: boolean;
  multi: boolean;
  pos: string;
  prev: string;
  next: string;
  top: number; // % of stage height
  ctop: number; // phone: close button top, % of stage height
}

export interface View {
  device: 'desktop' | 'phone';
  mode: 'sky' | 'const' | 'grid' | 'plate';
  shape: 'sq' | 'c' | 'r'; // squares (a project's grid), circles, or each piece at its real shape (the notebook page)
  dense: boolean;
  aspect: number; // stage height / width
  pieces: Record<string, PieceView>;
  extras: Record<string, Box>; // key "pieceId:1", "pieceId:2" …
  orbs: Record<string, Box & { d: number }>;
  labels: Record<string, { x: number; y: number; o: number; r?: number; mw?: number }>; // r: tilt (deg); mw: widest it may get (% of width)
  scraps: Record<string, { x: number; y: number; w: number; h: number; r: number; o: number }>; // centre and size in %, tilt in deg
  notes: Record<string, { x: number; y: number; o: number; r: number; mw: number }>; // the scrawled line on each scrap
  lines: { x: number; y: number; w: number; a: number; o: number }[];
  here: Box;
  sheet: { top: number; h: number; o: number };
  plate: PlateView | null;
  title: string;
  sub: string;
}
