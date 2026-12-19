export type Chunk = { heading: string; content: string };

/** ~750 tokens. Big enough for a full concept, small enough to retrieve precisely. */
export const MAX_CHARS = 3000;
/** Skip fragments too small to answer anything on their own. */
const MIN_CHARS = 50;

/**
 * Split a markdown/MDX page into chunks along its ## and ### headings.
 * - Each chunk carries its heading path ("Page > Section > Subsection"), which helps retrieval and citations.
 * - Headings inside fenced code blocks are ignored.
 * - Oversized sections are split on blank lines, never inside a code block.
 */
export function chunkMarkdown(md: string, pageTitle: string): Chunk[] {
  const chunks: Chunk[] = [];
  const path: string[] = [pageTitle];
  let buf: string[] = [];
  let inCode = false;

  const flush = () => {
    const text = buf.join('\n').trim();
    if (text.length >= MIN_CHARS) chunks.push(...splitLong(path.join(' > '), text));
    buf = [];
  };

  for (const line of md.split('\n')) {
    if (line.trim().startsWith('```')) inCode = !inCode;
    const h = !inCode ? /^(#{2,3})\s+(.*)/.exec(line) : null;
    if (h) {
      flush();
      const level = h[1].length; // ## = 2, ### = 3
      path.length = level - 1;   // keep the page title (+ the ## parent for ###)
      path.push(h[2].trim());
    } else {
      buf.push(line);
    }
  }
  flush();
  return chunks;
}

function splitLong(heading: string, text: string): Chunk[] {
  if (text.length <= MAX_CHARS) return [{ heading, content: text }];
  const parts: Chunk[] = [];
  let cur = '';
  let inCode = false;
  for (const para of text.split(/\n\n/)) {
    if (!inCode && cur && cur.length + para.length > MAX_CHARS) {
      parts.push({ heading, content: cur.trim() });
      cur = '';
    }
    cur += para + '\n\n';
    const fences = (para.match(/```/g) ?? []).length;
    if (fences % 2 === 1) inCode = !inCode;
  }
  if (cur.trim()) parts.push({ heading, content: cur.trim() });
  return parts;
}

/**
 * Remove MDX noise that hurts embeddings, keeping only what a reader sees:
 * frontmatter, import/export lines, {/* author comments *\/}, and lines that are only a
 * component tag (<PagesOnly>, </AppOnly>, <Image ... />). Inline <PagesOnly>text</PagesOnly>
 * keeps its text. Fenced code blocks are left untouched: JSX in a code sample is real content.
 */
export function cleanMdx(raw: string): string {
  const out: string[] = [];
  let inCode = false;
  let inComment = false;

  for (const line of raw.replace(/^---[\s\S]*?---\s*/, '').split('\n')) {
    if (!inComment && line.trim().startsWith('```')) {
      inCode = !inCode;
      out.push(line);
      continue;
    }
    if (inCode) {
      out.push(line);
      continue;
    }

    let l = line;
    if (inComment) {
      const end = l.indexOf('*/}');
      if (end < 0) continue; // still inside a multi-line comment
      l = l.slice(end + 3);
      inComment = false;
    }
    l = l.replace(/\{\/\*[\s\S]*?\*\/\}/g, ''); // one-line comments
    const open = l.indexOf('{/*');
    if (open >= 0) {
      l = l.slice(0, open); // a comment that continues on later lines
      inComment = true;
    }

    if (/^(import|export)\s/.test(l)) continue;
    if (/^\s*<\/?[A-Z][\w.]*(\s[^>]*)?\/?>\s*$/.test(l)) continue; // tag-only line
    l = l.replace(/<\/?(PagesOnly|AppOnly)>/g, ''); // inline wrappers, keep their text
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim(); // collapse blank lines left behind
}

export function frontmatterTitle(raw: string): string | undefined {
  const fm = /^---([\s\S]*?)---/.exec(raw)?.[1];
  return fm ? /^title:\s*['"]?(.*?)['"]?\s*$/m.exec(fm)?.[1] : undefined;
}
