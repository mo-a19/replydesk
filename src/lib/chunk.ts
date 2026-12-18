const MAX = 900;
const HEADING = 60;

/** Splits a document into passages small enough to search and to quote. */
export function chunkText(text: string): string[] {
  const chunks: string[] = [];
  let heading = "";
  for (const raw of text.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const paragraph = raw.trim();
    if (!paragraph) continue;
    // A short line without a full stop is a heading. Keep it with the text below it.
    if (paragraph.length <= HEADING && !/[.!?]$/.test(paragraph)) {
      heading = heading ? `${heading}\n${paragraph}` : paragraph;
      continue;
    }
    chunks.push(...splitLong(heading ? `${heading}\n${paragraph}` : paragraph));
    heading = "";
  }
  if (heading) chunks.push(...splitLong(heading));
  return chunks;
}

function splitLong(text: string): string[] {
  if (text.length <= MAX) return [text];
  const out: string[] = [];
  let current = "";
  for (const sentence of text.split(/(?<=[.!?])\s+|\n/)) {
    for (let i = 0; i < sentence.length; i += MAX) {
      const part = sentence.slice(i, i + MAX);
      if (current && current.length + part.length + 1 > MAX) {
        out.push(current);
        current = "";
      }
      current = current ? `${current} ${part}` : part;
    }
  }
  if (current) out.push(current);
  return out;
}
