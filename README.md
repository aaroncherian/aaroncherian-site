# aaroncherian.me

The site: a first look at six pieces, then a sky with every project as a ring of its pieces, plus a page for each story project. It's built with [Astro](https://astro.build) from three spreadsheets, a folder of media and one Markdown file per project page.

**You never edit the site's code to add work.** You add a row to a spreadsheet and drop a file in a folder.

```
content/
  pieces.csv        every piece: title, project, threads, media…
  projects.csv      every project: name, kind, its scrap of paper and its row on the page
  threads.csv       the threads across projects (Research, Explaining science…), each followed by a red string
  site.json         your name, tagline, email, links, bio
  pages/            one .mdx file per story project (freemocap.mdx, orpheus.mdx)
  writing/          one .mdx file per long-form page: explainers and essays (pixel-to-point.mdx, kinect.mdx)
media/
  freemocap/        one folder per project id; the files are named in pieces.csv
  photography/
  …
  misc/             anything that doesn't belong to one project
```

## Getting started

1. Install [Node.js](https://nodejs.org): the current LTS download, or at least 22.23.4 (Astro won't start on older versions). Check with `node -v`.
2. In this folder, run:

   ```sh
   npm install      # once
   npm run dev      # then open http://localhost:4321
   ```

   The page reloads by itself whenever you change a spreadsheet, a page or a file in `media/`.

## The commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the site on your computer at http://localhost:4321 |
| `npm run add` | Asks a few questions and adds a **piece**, **project** or **thread** for you (copies and renames the media too) |
| `npm run check` | Checks everything and lists what's left to do. Add `-- --media` to list every missing file and where it goes, or `-- --all` for every to-do |
| `npm run layout` | Finds a place on the sky for new projects, and nudges apart any that crowd each other |
| `npm run build` | Checks, then builds the finished site into `dist/` |
| `npm run preview` | Shows the built site from `dist/` |

`check` sorts what it finds into **errors** (the build stops: a piece points at a project that doesn't exist, two pieces share an id…), **warnings** (it works, but have a look) and **to-dos** (missing media and descriptions, which show as placeholders until you add them).

## Adding work

The quickest way is `npm run add` and answer the questions. To add a piece by hand instead:

1. Put the file in `media/<project>/`, e.g. `media/photography/lighthouse.jpg`.
2. Add a row to `content/pieces.csv` with at least `id`, `title`, `project`, `practices` and `media` (the file name, with or without its extension).
3. Run `npm run check`.

You can open the CSVs in Excel, Numbers, Google Sheets or any text editor. Save as CSV (UTF-8).

### pieces.csv

The order of the rows matters: a project's pieces go round its ring in the order they appear.

| Column | What to put | Example |
| --- | --- | --- |
| `id` | A short unique name: lowercase, numbers, dashes. Used in links (`aaroncherian.me/#koi-pond`) | `koi-pond` |
| `title` | The name people see | `Koi pond` |
| `project` | The project's `id` from projects.csv | `woodwork` |
| `practices` | One or more of science, engineering, art | `engineering, art` |
| `threads` | Thread ids from threads.csv, separated by commas: the red strings this piece is pinned on (optional) | `explaining-science, art-design` |
| `kind` | What it is; used for the placeholder label | `photo`, `map`, `video`, `gif`, `poster`, `card`… |
| `media` | File name(s) in `media/<project>/`, without the extension. Several separated by `\|` make a **set**, in that order. The first is the cover shown on the homepage, unless you mark another with `*` | `card-1\|card-2\|card-back*` |
| `ratio` | Shape as width x height. Only needed until the image is in; after that the image's own shape is used | `3x4`, `16x9` |
| `strip` | Puts it in the pool for the Polaroids at the top: any whole number from 1 up. The page shows six; with more than six in the pool, each visit picks a different six (one per project where it can). Without JavaScript, the six lowest numbers show (optional) | `2` |
| `section` | The section of its project page to link to (story projects) | `cards` |
| `set_note` | Line shown on a set's plate (optional) | `Six cards and the back they share` |
| `set_cols` | How many columns a set opens in (optional) | `2` |
| `link` | An outside link shown on its plate, like a PDF or the live explainer (optional) | `https://…` |
| `year` | Optional | `2019` |
| `alt` | A description of the image for screen readers (defaults to the title) | |
| `description` | A line or two shown on its plate | |
| `hidden` | `yes` to leave it out of the site without deleting the row | |
| `focus` | The point of the picture that goes in the middle of the circle: % across from the left, then % down from the top. Blank is the middle (`50 50`). Words work too: `left`, `top right`. The circle never shows past the picture's edge (optional) | `84 54` |
| `zoom` | How close in the circle is: `1` (or blank) fits the whole picture, `2` is twice as close (optional) | `1.8` |
| `size` | How much room it gets on its homepage scrap compared with the others: `small`, `big`, `huge`, or a number (blank = normal). The scrap grows to fit (optional) | `big` |

`focus` and `zoom` only change the circle on the sky: hovering or opening a piece always shows the whole picture or video. A zoomed video gets its own small loop cut from the full-size video (into `media-cache/`, automatically, whenever you change its focus or zoom), so it stays sharp; a zoomed picture uses a bigger image. Sharpness is still limited by the original: a 1080p video zoomed 4× has about 270 pixels of detail across the circle. They're the last two columns; if your `pieces.csv` doesn't have them yet, type `focus` and `zoom` into the next two empty cells of the header row.

**Videos:** drop in `gait.mp4` and write `gait` in `media`. The site makes a small, silent loop of it (up to 20 seconds) that moves on the sky and in the strip like a GIF, plus a still frame shown while it loads; the full video, with sound and controls, plays when the piece is opened and on its project page. Both are made into `media-cache/` automatically, like PDF pages. To choose the still yourself, put an image with the same name beside it (`gait.jpg`); to use your own GIF on the sky instead of the made loop, put `gait.gif` beside it. `npm run check` lists any file in `media/` that no row uses yet. **GIFs** and **SVGs** are used as they are; photos are resized and turned into WebP for you, so you can drop in full-size originals.

**PDFs** work too: drop in `card-1.pdf` and write `card-1`, the same as a picture. The site draws each page as an image (into `media-cache/`, which is made again automatically and isn't saved to git) before `npm run dev`, `check` and `build`, and again whenever you add or replace a PDF while `npm run dev` is running. A PDF with several pages becomes a set, one image per page. The PDF file itself isn't put on the site; to offer it as a download, put it in `public/` and link to it in `link`. If a set mixes shapes (five wide cards and one tall one), the first image sets the size and every other image gets the same area, so a card turned on its side comes out the same size as the rest; a row is as tall as its tallest image.

### projects.csv

Projects sit on the homepage in the rows given by `row`, left to right in the order of the sheet; the phone stacks them in the same reading order.

| Column | What to put |
| --- | --- |
| `id` | Lowercase with dashes; also the name of its folder in `media/` |
| `name` | The name people see |
| `label` | The name on the sky, with `\|` for a line break (`Small\|builds`). Defaults to `name` |
| `type` | `story` (has its own page, from `content/pages/<id>.mdx`), `gallery` (opens as a grid on the sky) or `plain` (opens as a grid, "page to come") |
| `years`, `blurb` | Optional; shown on its page |
| `paper` | The scrap it sits on: `plain`, `stock`, `kraft`, `ruled`, `legal`, `graph`, or a card: `card`, `card-warm`, `card-grey`. Defaults to `plain` |
| `mount` | `tape` (taped in, torn along one edge) or `corners` (a clean card held by black photo corners; used for the art). Defaults to `tape` |
| `row` | Which row of the homepage it sits in, from 1. Leave empty and it's added wherever it fits at the end |
| `note` | A short line scrawled at the bottom of its scrap, after its `years` (keep it under about 55 characters). Blank uses `blurb`; galleries don't get one |
| `sky_x`, `sky_y` | Left over from the round sky; no longer used by the homepage |

### threads.csv

`id`, `name`, `description`. A piece joins a thread by listing the thread's id in its `threads` column (`npm run add` → thread does this for you). Picking a thread on the homepage pins a red string through every piece on it, row by row, and fades the rest.

## Project pages

A story project's page is `content/pages/<project id>.mdx`. The top of the file sets the header:

```yaml
---
kicker: Current work
lede: Free, open-source markerless motion capture from a few synchronized webcams.
role: |
  Chief Scientific Officer, FreeMoCap Foundation
  Core maintainer for about six years
intro: A short paragraph.
hero: freemocap/hero          # a piece id, or a file in media/ (extension optional)
heroRatio: "16:10"            # shape of the placeholder until the hero file exists
links:
  - { label: "freemocap.org", href: "https://freemocap.org" }
facts:                        # optional label/value list (course, year, role, tools…)
  - { label: "Year", value: "2019" }
---
```

Below that, write in Markdown and use these blocks. Each `<Section>` appears in the contents list automatically.

```mdx
<Section id="cards" pieces="business-cards">
Your words about it. Its title and pictures come from pieces.csv.
<More href="https://…">Read more →</More>
</Section>

<Section id="validation" title="Validation" pieces="gait-validation, balance-validation, prosthetics-tracking">
Several pieces side by side.
</Section>

<Section id="validation" title="Validation" pieces="gait-validation, balance-validation" layout="stack">
An opening paragraph, then a row per piece, sides alternating:
<Study piece="gait-validation">What this one did and showed.</Study>
<Study piece="balance-validation">What this one did and showed.</Study>
</Section>

<Section id="kinect" pieces="kinect-essay" layout="essay">
Longer writing, with the picture to the side.
<Pull>One line worth pulling out.</Pull>
</Section>

<Section id="why" title="Why it matters" quote="A line set large across the page, before the words below.">
A section with no piece and a big opening quote.
</Section>

<Section id="idea" title="The idea" kicker="01">
A section with no piece: words and figures only.
<Figures cols={2}>
  <Figure src="orpheus/workflow" caption="Laying out the frame." zoom group="build" />
  <Figure src="orpheus/build-real-1" caption="The finished frame." zoom group="build" />
</Figures>
<Note label="Why a flashlight?">A boxed aside.</Note>
</Section>
```

In `layout="essay"`, `also="emg-servos/flex"` puts more pictures beside the piece, side by side at the same height. Leave `hero` out of a page's front matter and its header is words only.

To run a highlighter over a phrase, wrap it in double equals signs: `FreeMoCap replaces them with ==a few consumer webcams==`. It works in any paragraph on a project page, and in the `lede` and `intro` at the top.

`layout` can be `side` (picture + words), `set` (every image of a set), `row` (several pieces), `stack` (a `<Study>` row per piece; videos there play silently while on screen), `essay` or `text`; it's picked for you if you leave it out. Add `flip` to put the words on the left, and `zoom` to let its pictures open full screen when clicked: click the picture to zoom in on a spot, click again to zoom out, click outside it to close (for posters and other dense graphics: `<Section id="guide" pieces="skelly-guide" layout="essay" zoom>`). `<Figure>` is for pictures that belong on the page but aren't pieces in the sky; give it `zoom` to open full screen when clicked, and the same `group` to step through several as a gallery. For a row of titled pictures with words under each (three across, one under another on a phone), put `<Columns>` with a `<Column title="…" src="…">…</Column>` for each in a Section with `layout="stack"`; the pictures sit on white panels of one shape (`panel="3:2"`, or `dark`) and are never blown up past their own size. Give a column `audio="heroic/tom-main-theme"` (an MP3 or other sound file in `media/`) for a small player under its picture; starting one player pauses any other.

## Long-form pages (explainers and essays)

A piece that's really a piece of writing gets its own reading page: `content/writing/<name>.mdx`, shown at `aaroncherian.me/writing/<name>/`. The top of the file:

```yaml
---
title: From pixel to point
kicker: Explainer                  # small line above the title
dek: One sentence under the title.
source: Adapted from Chapter 4 of my PhD dissertation
project: freemocap                 # the way back goes to this project's page…
piece: pixel-to-3d                 # …at this piece's section
---
```

Below that, write in Markdown. `## Headings` become the contents list at the top (once there are three or more). Also:

```mdx
<Plate n="1" src="freemocap/pixel-to-point/frames" caption="What the figure shows." />
<Plate n="2" src="freemocap/pixel-to-point/summary" wide caption="A wide drawing can run past the text." />
<Plate n="4" src="freemocap/pixel-to-point/charuco-detection" narrow caption="A tall picture stays small." />
<Plate n="5" src="freemocap/pixel-to-point/calibration">A caption with math in it: $$x = PX$$.</Plate>

Math goes between double dollar signs: $$X_c = R X_w + t$$ inside a sentence, or on lines of its own:

$$
x = P X \tag{4}
$$

A footnote goes where you cite something,[^zhang] and its text anywhere below:

[^zhang]: Zhang, Z. A flexible new technique for camera calibration (2000).
```

Figures sit on a white plate, so drawings made on white paper read as drawn (add `dark` for a photo), and open full screen to zoom into when clicked. A video works the same way: `src="freemocap/calibration-example"`. A single `$` is always just a dollar sign. To link a piece on the sky to its page, put `/writing/<name>/` in its `link` column; its plate then shows "Read it →".

## The sky

* The homepage is a notebook page: each project's pieces sit together on their own scrap (`paper`, `mount`), shown at their true shapes with every piece given the same area, so tall ones don't shrink. The layout is in `src/lib/sky/scraps.ts`.
* Rows come from the `row` column; scraps in a row are spread across the page, nudged and tilted a little (always the same way, worked out from each project's id), and kept from covering each other.
* The phone stacks the scraps one under another.
* Picking a thread draws a red string through its pieces and fades everything else; clicking a name opens the project as a grid; plates open sets as grids.

## Look and feel

Colours and fonts are variables at the top of `src/styles/site.css` (this branch's theme is the notebook: graph paper, ink, and every picture mounted on a card and taped in). The tape and card shadow are variables there too (`--tape`, `--tape-tear`, `--mount-shadow`); the papers, tape and photo corners of the homepage scraps are in `src/styles/sky.css` (look for "the notebook page"). The sky's styling is in `src/styles/sky.css`, project pages in `src/styles/story.css`.

## Putting it online

`npm run build` makes a plain static site in `dist/`, which any static host can serve. With the code on GitHub, any of these will rebuild it on every push:

* **Netlify** or **Cloudflare Pages**: new site from the GitHub repo; build command `npm run build`, output folder `dist`, Node 22.
* **GitHub Pages**: Settings → Pages → Source: GitHub Actions, then add Astro's Pages workflow (see Astro's "Deploy to GitHub Pages" guide).

Then point `aaroncherian.me` at the host (it's currently on Squarespace, so the DNS records change wherever the domain is registered).

## For developers: how it fits together

| File | Job |
| --- | --- |
| `src/lib/content.ts` | Reads and checks the CSVs, finds and measures each piece's media. Used by the build *and* by every npm script, so `check` checks exactly what the build uses |
| `src/lib/skydata.ts` | Turns the content into the compact JSON the sky needs (embedded in the homepage) |
| `src/lib/sky/place.ts` | Where project systems sit: desktop placement and relaxation, phone packing |
| `src/lib/sky/desktop.ts`, `phone.ts` | The layout for every state (overview, grid, constellation, plate). Pure functions, also run at build time for the first paint |
| `src/scripts/sky.ts` | In the browser: state, clicks, and applying the layout to the page |
| `src/scripts/zoom.ts`, `inview.ts` | On project and long-form pages: the full-screen zoom viewer, and videos that play while on screen |
| `src/lib/media.ts` | Media URLs; photos are resized with Astro's image service |
| `scripts/lib/stills.ts` | Makes images from files the site can't show directly, into `media-cache/`: PDF pages (PNG), and a still and a small loop for each video (using a bundled ffmpeg). Run by `check`, and by `astro.config.mjs` for dev and build |
| `scripts/media.ts` | Runs the above (and the circle loops) in its own process; `npm run dev` and `npm run build` call it, and `npm run media` runs it by hand |
| `src/pages/index.astro` | The homepage |
| `src/pages/projects/[id].astro` | Project pages, from `content/pages/*.mdx` and `src/components/story/*` |
| `src/pages/writing/[id].astro` | Long-form pages, from `content/writing/*.mdx`, `src/components/writing/Plate.astro` and `src/styles/writing.css`. Math is drawn with KaTeX at build time (`astro.config.mjs`) |
| `scripts/` | `check`, `add` and `layout` |
