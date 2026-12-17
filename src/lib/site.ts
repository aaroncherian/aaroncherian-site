import fs from 'node:fs';
import path from 'node:path';

export interface SiteLink { label: string; href: string }
export interface Site {
  name: string;
  tagline: string;
  url: string;
  email: string;
  bio: string;
  intro?: string; // the opening paragraph at the top of the homepage (==highlights== work here)
  links: SiteLink[];
  nav: SiteLink[];
  description: string;
}

export function loadSite(): Site {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content', 'site.json'), 'utf8'));
}
