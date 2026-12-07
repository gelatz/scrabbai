/** Extract a short first meaning without changing the dictionary's original text. */
export function summarizeDefinition(definition: string): string {
  const text = definition
    .replace(/<[^>]*>/g, ' ')
    .replace(/^\s*(?:\d+[.)]\s*)/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return 'No definition has been supplied for this word.';

  // Prefer the first complete sentence; long entries use a bounded excerpt.
  const sentence = text.match(/^.{20,}?[.!?](?=\s|$)/u)?.[0] ?? text;
  const words = sentence.split(' ');
  if (sentence.length <= 170 && words.length <= 30) return sentence;
  const excerpt = words.slice(0, 30).join(' ').slice(0, 167);
  const boundary = excerpt.lastIndexOf(' ');
  return `${(boundary > 0 ? excerpt.slice(0, boundary) : excerpt).replace(/[,;:]$/, '')}…`;
}
