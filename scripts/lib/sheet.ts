// Read and write the CSV spreadsheets, keeping their columns in the same order.
import fs from 'node:fs';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';

export type Row = Record<string, string>;

export function readSheet(file: string): { header: string[]; rows: Row[] } {
  const text = fs.readFileSync(file, 'utf8');
  const table = parse(text, { bom: true, skip_empty_lines: true, relax_column_count: true }) as string[][];
  const header = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const rows = table.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
  return { header, rows };
}

export function writeSheet(file: string, header: string[], rows: Row[]) {
  const out = stringify([header, ...rows.map((r) => header.map((h) => r[h] ?? ''))]);
  fs.writeFileSync(file, out);
}
