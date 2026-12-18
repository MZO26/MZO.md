import { AppErrorCode } from "@shared/errors";
import type {
  MCPNoteListRequest,
  MCPNoteRequest,
  MCPTaskRequest,
} from "@shared/schemas/mcp-schema";
import type { SearchResult } from "@shared/schemas/note-schema";
import { getMarkdownManager } from "@shared/schemas/request-schema";
import type { Failure } from "@shared/shared-types";
import type { JSONContent } from "@tiptap/core";
import { ZodError } from "zod";

function serialize(content: JSONContent) {
  return getMarkdownManager().serialize(content);
}

function stripImages(markdown: string): string {
  return markdown.replace(
    /(?:^|\s)(!\[([^\]]*)\]\((\S+?)(?:\s+"[^"]*")?\))/g,
    (match, image: string, alt: string) => {
      const leading = match.slice(0, match.length - image.length);
      const text = alt.trim();
      return leading + (text ? `[image: ${text}]` : "[embedded image]");
    },
  );
}

function decideErrorMsg(request: Failure<AppErrorCode | ZodError>) {
  if (request.error instanceof ZodError) {
    return request.error.issues
      .map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
      .join("; ");
  }
  switch (request.error) {
    case AppErrorCode.NotFound:
      return `No note with this id/title, or it isn't tagged 'mcp': ${AppErrorCode.NotFound}`;
    case AppErrorCode.InvalidArguments:
      return `Invalid arguments. Check the schema definitions: ${AppErrorCode.InvalidArguments}`;
    case AppErrorCode.DBError:
      return `DB error: ${AppErrorCode.DBError}`;
    case AppErrorCode.InvalidData:
      return `Invalid Data Error: ${AppErrorCode.InvalidData}`;
    default:
      return `Unknown Error: ${AppErrorCode.UnknownError}`;
  }
}

function normalize(query: string, operator: "AND" | "OR" = "AND") {
  const words = query.replace(/"/g, "").split(/\s+/);
  if (words.length === 0) return "";
  const result: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w) continue;
    const isLast = i === words.length - 1;
    result.push(isLast && w.length >= 3 ? `"${w}"*` : `"${w}"`);
  }
  return result.join(` ${operator} `);
}

export const DEFAULT_MAX_CHARS = 15_000;

function sliceMarkdown(
  markdown: string,
  offset: number = 0,
  maxChars: number = DEFAULT_MAX_CHARS,
): string {
  const total = markdown.length;
  if (offset >= total) {
    return `[Offset ${offset} is beyond note length (${total} chars).]`;
  }
  let end = Math.min(offset + maxChars, total);
  if (end < total) {
    const lastNewline = markdown.lastIndexOf("\n", end - 1);
    if (lastNewline > offset) {
      end = lastNewline + 1;
    }
  }
  let chunk = markdown.slice(offset, end);
  const nextOffset = end;
  const fenceCount = (chunk.match(/```/g) || []).length;
  if (fenceCount % 2 !== 0) {
    chunk += "\n```";
  }
  if (nextOffset < total) {
    chunk += `\n\n[Truncated: showing chars ${offset}-${nextOffset} of ${total}. Call get-note with offset=${nextOffset} to continue.]`;
  }

  return chunk;
}

function formatNoteListRequestOutput(request: MCPNoteListRequest) {
  if (request.length === 0) return "No notes found.";
  return request
    .map((r) => [`ID: ${r.id}`, `Title: ${r.title}`, `Created: ${r.created_at}`].join("\n"))
    .join("\n---\n");
}

function formatFtsRequestOutput(results: Omit<SearchResult, "rank">[]) {
  if (results.length === 0) return "No matching notes found.";
  return results
    .map((r) => [`ID: ${r.id}`, `Title: ${r.title}`, `Snippet: ${r.search_match}`].join("\n"))
    .join("\n---\n");
}

function formatNoteRequestOutput(request: MCPNoteRequest) {
  const { id, created_at, title, markdown } = request;
  const header = [`ID: ${id}`, `Title: ${title}`, `Created: ${created_at}`].join("\n");
  return `${header}\n\n---\n\n${markdown}`;
}

type TaskFormat = { title: string; updatedAt: string; tasks: string[] };

function formatNoteTaskRequestOutput(results: MCPTaskRequest[]): string {
  if (results.length === 0) return "No matching tasks found.";
  const tasksPerNote = results.reduce<Map<MCPTaskRequest["note_id"], TaskFormat>>((acc, c) => {
    let entry = acc.get(c.note_id);
    if (!entry) {
      entry = { title: c.note_title, updatedAt: c.updated_at, tasks: [] };
      acc.set(c.note_id, entry);
    }
    entry.tasks.push(`- [${c.task_checked ? "x" : " "}] ${c.task_text}`);
    return acc;
  }, new Map<MCPTaskRequest["note_id"], TaskFormat>());
  return Array.from(tasksPerNote, ([id, { title, updatedAt, tasks }]) =>
    [`## ${title}`, `ID: ${id} | Updated: ${updatedAt.slice(0, 10)}`, ...tasks].join("\n"),
  ).join("\n\n");
}

export {
  decideErrorMsg,
  formatFtsRequestOutput,
  formatNoteListRequestOutput,
  formatNoteRequestOutput,
  formatNoteTaskRequestOutput,
  normalize,
  serialize,
  sliceMarkdown,
  stripImages,
};
