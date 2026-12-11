// Makes everything in media-cache/: PDF pages, video stills and loops, and sharp loops for
// zoomed video circles. Run by itself by `npm run dev` and `npm run build` (in a separate process,
// so it works the same everywhere); you never need to run it, but `npm run media` does.

import { loadContent } from '../src/lib/content';
import { makeCircleLoops, makeStills } from './lib/stills';

await makeStills(process.cwd(), console.log);
await makeCircleLoops(loadContent().circleJobs, console.log);
