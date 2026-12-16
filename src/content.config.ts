// Project pages are MDX files in content/pages/, named after the project id (e.g. freemocap.mdx).
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const pages = defineCollection({
  loader: glob({ pattern: '*.{md,mdx}', base: './content/pages' }),
  schema: z.object({
    kicker: z.string().optional(), // small line above the title, e.g. "Current work"
    lede: z.string().optional(), // one-sentence summary under the title
    role: z.string().optional(), // your role; line breaks are kept
    intro: z.string().optional(), // a short paragraph
    hero: z.string().optional(), // a piece id, or a media path like "freemocap/hero"
    heroRatio: z.string().optional(), // shape of the hero placeholder until the file exists, e.g. "16:10"
    links: z.array(z.object({ label: z.string(), href: z.string() })).default([]),
    facts: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
    hand: z.boolean().default(false), // the title and the facts written by hand (the lede and intro stay printed)
  }),
});

// Long-form pages (explainers, essays) are MDX files in content/writing/, shown at /writing/<file name>/.
const writing = defineCollection({
  loader: glob({ pattern: '*.{md,mdx}', base: './content/writing' }),
  schema: z.object({
    title: z.string(),
    kicker: z.string().optional(), // small line above the title, e.g. "Explainer" or "Essay"
    dek: z.string().optional(), // one sentence under the title
    source: z.string().optional(), // where it first appeared, e.g. "Adapted from Chapter 4 of my dissertation"
    project: z.string().optional(), // the project it belongs to: the way back goes to its page
    piece: z.string().optional(), // the piece it's the long form of: the way back goes to that piece's section
    contents: z.boolean().default(true), // list the ## headings under the title (when there are three or more)
  }),
});

export const collections = { pages, writing };
