// ==words== → <mark>words</mark>: a phrase run over with a highlighter.
// Works on already-rendered HTML (paragraphs on project pages) and on plain text from front matter.

export const highlight = (html: string) => html.replace(/==([^=\n<>][^=\n]*?)==/g, '<mark>$1</mark>');

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** plain text (like a lede in front matter) → safe HTML with its highlights */
export const highlightText = (text: string) => highlight(escape(text));
