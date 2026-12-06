/**
 * The quick add's one field: a name, a pasted Maps link, or both at once.
 *
 * Sharing a place from Maps on a phone usually pastes the name, maybe an
 * address, and the link together, so the first link in the text is taken as the
 * link and the first line of whatever is left as the name.
 */
export type QuickAddInput = { name: string; link: string };

const LINK = /https?:\/\/[^\s<>"]+/i;

export function splitQuickAdd(raw: string): QuickAddInput {
  const text = raw.trim();
  const match = text.match(LINK);
  const link = match ? match[0].replace(/[).,;]+$/, "") : "";
  const rest = match ? text.replace(match[0], " ") : text;
  const name =
    rest
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(/\s+/g, " ")
          .trim()
          .replace(/^[\s,;:\-\u2013\u2014]+|[\s,;:\-\u2013\u2014]+$/g, ""),
      )
      .find((line) => line.length > 0) ?? "";
  return { name: name.slice(0, 200), link: link.slice(0, 2000) };
}
