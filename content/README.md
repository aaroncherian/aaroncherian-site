# content/

Everything the site shows comes from here and from `media/`. The full guide is in the main README; the short version:

* **pieces.csv**: one row per piece. Required: `id`, `title`, `project`, `practices` (science, engineering, art), `media` (file names in `media/<project>/`, `|` between the images of a set). Row order is ring order.
* **projects.csv**: one row per project. `type` is `story`, `gallery` or `plain`. `sky_x`/`sky_y` come from `npm run layout`. Row order is the order down the phone sky.
* **collections.csv**: `id`, `name`, `description`. Pieces join by listing the id in their `collections` column.
* **site.json**: name, tagline, email, links, bio.
* **pages/**: one `.mdx` page per story project.
* **writing/**: one `.mdx` file per long-form page (an explainer, an essay), shown at `/writing/<file name>/`.

After any change, `npm run check` tells you whether it all fits and what's still missing.
