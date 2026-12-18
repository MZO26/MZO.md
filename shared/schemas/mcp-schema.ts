import { DEFAULT_MAX_CHARS } from "@electron/mcp/mcp-helper";
import { EditorDocSchema } from "@shared/schemas/editor-schema";
import {
  BoolSchema,
  DateSchema,
  IdSchema,
  NoteTableSchema,
  PlainTextSchema,
  TitleSchema,
} from "@shared/schemas/note-schema";
import { MAX_SEARCH_LENGTH, MIN_SEARCH_LENGTH } from "@shared/shared-constants";
import z from "zod";

const MCPNotePreSerializedSchema = NoteTableSchema.omit({
  snippet: true,
  plain_text: true,
  pinned: true,
  updated_at: true,
}).extend({ content: EditorDocSchema });

const MCPNoteRequestSchema = z
  .object({
    id: IdSchema,
    title: TitleSchema,
    markdown: PlainTextSchema,
    created_at: DateSchema,
  })
  .describe("Match note schema with Markdown content");

const MCPNoteListRequestSchema = z.array(MCPNoteRequestSchema.omit({ markdown: true }));

const MCPNoteRowSchema = NoteTableSchema.omit({
  snippet: true,
  plain_text: true,
  pinned: true,
  updated_at: true,
});

const MCPTaskRequestSchema = z.object({
  note_id: IdSchema,
  note_title: TitleSchema,
  task_text: PlainTextSchema,
  task_checked: BoolSchema,
  updated_at: DateSchema,
});

const MCPSearchNotesInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(MIN_SEARCH_LENGTH)
    .max(MAX_SEARCH_LENGTH)
    .describe("Substring to match against note content."),
});

const MCPGetNoteInputSchema = z
  .object({
    id: IdSchema.optional().describe("Note ID (preferred, e.g. from list-notes or search-notes)"),
    title: z
      .string()
      .min(1)
      .max(50)
      .optional()
      .describe("Exact title of the note (fallback if ID is unknown)"),
    offset: z
      .number()
      .int()
      .min(0)
      .default(0)
      .describe("Character offset to start reading from (default: 0)."),
    maxChars: z
      .number()
      .int()
      .min(1000)
      .max(50_000)
      .default(DEFAULT_MAX_CHARS)
      .describe("Maximum characters to return (1000-50000, default: 15000)."),
  })
  .refine((v) => v.id !== undefined || v.title !== undefined, {
    message: "Provide either 'id' or 'title'.",
  });

const MCPListNotesInputSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(50)
    .describe("Maximum number of notes to return (1-100)."),
});

const MCPTasksInputSchema = z.object({
  task_checked: BoolSchema.describe(
    "Filter by status: false for open tasks, true for completed, omit for all.",
  ).optional(),
  query: z
    .string()
    .trim()
    .min(MIN_SEARCH_LENGTH)
    .max(MAX_SEARCH_LENGTH)
    .describe("Substring to match against task text or note title.")
    .optional(),
  updated_before: DateSchema.describe(
    "ISO date (e.g. 2026-11-01). Only return tasks from notes not updated since this date.",
  ).optional(),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(50)
    .describe("Maximum number of tasks to return (1-100)."),
});

type MCPNoteRow = z.infer<typeof MCPNoteRowSchema>;
type MCPNoteListRequest = z.infer<typeof MCPNoteListRequestSchema>;
type MCPNoteRequest = z.infer<typeof MCPNoteRequestSchema>;
type MCPTaskRequest = z.infer<typeof MCPTaskRequestSchema>;
type MCPTasksInput = z.infer<typeof MCPTasksInputSchema>;

export {
  MCPGetNoteInputSchema,
  MCPListNotesInputSchema,
  MCPNoteListRequestSchema,
  MCPNotePreSerializedSchema,
  MCPNoteRequestSchema,
  MCPSearchNotesInputSchema,
  MCPTaskRequestSchema,
  MCPTasksInputSchema,
  type MCPNoteListRequest,
  type MCPNoteRequest,
  type MCPNoteRow,
  type MCPTaskRequest,
  type MCPTasksInput,
};
