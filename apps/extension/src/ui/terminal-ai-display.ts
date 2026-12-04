/** The model's run markers belong to the execution protocol, not the visible reply. */
export function visibleAIContent(content: string, streaming = false): string {
  const withoutMarkers = content.replace(/^[ \t]*\[\[RUN\]\][ \t]*(?:\r?\n|$)/gm, "");
  if (!streaming) return withoutMarkers;
  // Hold a marker that is still arriving token by token so it never flashes in the UI.
  return withoutMarkers.replace(/(?:^|\r?\n)[ \t]*\[\[(?:R(?:U(?:N(?:\](?:\])?)?)?)?)?$/, "");
}

export type ReplyPart = { kind: "text" | "command"; content: string; position: number };

/** Split only complete shell fences. Streamdown renders an unfinished fence as Markdown. */
export function splitAIReply(content: string): ReplyPart[] {
  const parts: ReplyPart[] = [];
  const fence = /^```(?:bash|sh|shell)?[ \t]*\r?\n([\s\S]*?)^```[ \t]*(?=\r?\n|$)/gm;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = fence.exec(content)) !== null) {
    if (match.index > cursor) parts.push({ kind: "text", content: content.slice(cursor, match.index), position: cursor });
    parts.push({ kind: "command", content: match[1], position: match.index });
    cursor = fence.lastIndex;
  }
  if (cursor < content.length) parts.push({ kind: "text", content: content.slice(cursor), position: cursor });
  return parts;
}
