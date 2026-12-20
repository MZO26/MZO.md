import {
  ftsStmt,
  getNoteByIdStmt,
  getNoteByTitleStmt,
  listNotesStmt,
  listTasksStmt,
} from "@electron/mcp/mcp-db";
import {
  DEFAULT_MAX_CHARS,
  extractHeadings,
  normalize,
  serialize,
  sliceMarkdown,
  stripImages,
} from "@electron/mcp/mcp-helper";
import { AppErrorCode } from "@shared/errors";
import { DbContentCodec } from "@shared/schemas/editor-schema";
import {
  type MCPNoteListRequest,
  MCPNoteListRequestSchema,
  MCPNoteOutlineRequestSchema,
  MCPNotePreSerializedSchema,
  type MCPNoteRequest,
  MCPNoteRequestSchema,
  type MCPNoteRow,
  type MCPOutline,
  type MCPTaskRequest,
  MCPTaskRequestSchema,
  type MCPTasksInput,
} from "@shared/schemas/mcp-schema";
import {
  DbBoolCodec,
  type Id,
  type SearchResult,
  SearchResultSchema,
} from "@shared/schemas/note-schema";
import type { Result } from "@shared/shared-types";
import { z, type ZodError } from "zod";

function getNoteOutline({
  id,
  title,
}: { id?: Id | undefined; title?: string | undefined } = {}): Result<
  { id: Id; title: string } & { outline: MCPOutline[] },
  AppErrorCode | ZodError
> {
  if (id === undefined && title === undefined) {
    return { success: false, error: AppErrorCode.InvalidArguments };
  }
  const row = (
    id !== undefined
      ? getNoteByIdStmt.get({ $id: id })
      : title !== undefined
        ? getNoteByTitleStmt.get({ $title: title })
        : undefined
  ) as MCPNoteRow | undefined;
  if (!row) {
    return { success: false, error: AppErrorCode.NotFound };
  }
  const validated = MCPNotePreSerializedSchema.safeParse({
    ...row,
    content: DbContentCodec.decode(row.content),
  });
  if (!validated.success) {
    console.error("[MCP]: get-note-outline validation failed:", validated.error.issues);
    return { success: false, error: AppErrorCode.InvalidData };
  }
  const cleanMarkdown = stripImages(serialize(validated.data.content));
  const headings = extractHeadings(cleanMarkdown);
  const withLength = headings.map((h, i) => {
    const next = headings.slice(i + 1).find((n) => n.level <= h.level);
    return { ...h, length: (next?.offset ?? cleanMarkdown.length) - h.offset };
  });
  const validatedHeadings = z.array(MCPNoteOutlineRequestSchema).safeParse(withLength);
  if (!validatedHeadings.success) {
    console.error("[MCP]: extracted headings validation failed:", validatedHeadings.error.issues);
    return { success: false, error: AppErrorCode.InvalidData };
  }
  return {
    success: true,
    data: {
      id: validated.data.id,
      title: validated.data.title,
      outline: validatedHeadings.data,
    },
  };
}

function listTasks({
  id,
  task_checked,
  query,
  updated_before,
  limit,
}: MCPTasksInput): Result<MCPTaskRequest[], AppErrorCode | ZodError> {
  const rows = listTasksStmt.all({
    $id: id ?? null,
    $checked: task_checked === undefined ? null : DbBoolCodec.encode(task_checked),
    $query: query ? query.replace(/[\\%_]/g, "\\$&") : null,
    $updated_before: updated_before ?? null,
    $limit: limit,
  }) as (Omit<MCPTaskRequest, "task_checked"> & { task_checked: 0 | 1 })[];
  const validated = z
    .array(MCPTaskRequestSchema)
    .safeParse(rows.map((r) => ({ ...r, task_checked: DbBoolCodec.decode(r.task_checked) })));
  if (!validated.success) {
    console.error("[MCP]: list-tasks validation failed:", validated.error.issues);
    return { success: false, error: AppErrorCode.InvalidData };
  }
  return { success: true, data: validated.data };
}

function queryFts(query: string): Result<Omit<SearchResult, "rank">[], AppErrorCode | ZodError> {
  const strictQuery = normalize(query, "AND");
  if (!strictQuery) return { success: false, error: AppErrorCode.InvalidArguments };
  let rows = ftsStmt.all({ $ftsQuery: strictQuery });
  if (rows.length === 0 && strictQuery.includes(" AND ")) {
    const looseQuery = normalize(query, "OR");
    rows = ftsStmt.all({ $ftsQuery: looseQuery });
  }
  const validated = z.array(SearchResultSchema.omit({ rank: true })).safeParse(rows);
  if (!validated.success) {
    console.error("[MCP]: search-notes validation failed:", validated.error.issues);
    return { success: false, error: AppErrorCode.InvalidData };
  }
  return { success: true, data: validated.data };
}

function listAvailableNotes({
  limit,
}: {
  limit: number;
}): Result<MCPNoteListRequest, AppErrorCode | ZodError> {
  const rows = listNotesStmt.all({ $limit: limit });
  const validated = MCPNoteListRequestSchema.safeParse(rows);
  if (!validated.success) {
    console.error("[MCP]: list-notes validation failed:", validated.error.issues);
    return { success: false, error: AppErrorCode.InvalidData };
  }
  return { success: true, data: validated.data };
}

function getById({
  id,
  title,
  offset = 0,
  maxChars = DEFAULT_MAX_CHARS,
}: {
  id?: Id | undefined;
  title?: string | undefined;
  offset?: number;
  maxChars?: number;
} = {}): Result<MCPNoteRequest, AppErrorCode | ZodError> {
  if (id === undefined && title === undefined) {
    return { success: false, error: AppErrorCode.InvalidArguments };
  }
  const row = (
    id !== undefined
      ? getNoteByIdStmt.get({ $id: id })
      : title !== undefined
        ? getNoteByTitleStmt.get({ $title: title })
        : undefined
  ) as MCPNoteRow | undefined;
  if (!row) {
    return { success: false, error: AppErrorCode.NotFound };
  }
  const validated = MCPNotePreSerializedSchema.safeParse({
    ...row,
    content: DbContentCodec.decode(row.content),
  });
  if (!validated.success) {
    console.error("[MCP]: get-note validation failed:", validated.error.issues);
    return { success: false, error: AppErrorCode.InvalidData };
  }
  const cleanMarkdown = stripImages(serialize(validated.data.content));
  const request = MCPNoteRequestSchema.safeParse({
    id: validated.data.id,
    title: validated.data.title,
    created_at: validated.data.created_at,
    updated_at: validated.data.updated_at,
    markdown: sliceMarkdown(cleanMarkdown, offset, Math.min(maxChars, DEFAULT_MAX_CHARS)),
  });
  if (request.data) {
    return { success: true, data: request.data };
  } else {
    console.error("[MCP]: get-note validation failed:", request.error.issues);
    return { success: false, error: request.error };
  }
}

export { getById, getNoteOutline, listAvailableNotes, listTasks, queryFts };
