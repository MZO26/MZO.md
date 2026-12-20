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
}).extend({ content: EditorDocSchema });

const MCPNoteRequestSchema = z
  .object({
    id: IdSchema,
    title: TitleSchema,
    markdown: PlainTextSchema,
    created_at: DateSchema,
    updated_at: DateSchema,
  })
  .describe("Match note schema with Markdown content");

const MCPNoteListRequestSchema = z.array(MCPNoteRequestSchema.omit({ markdown: true }));

const MCPNoteRowSchema = NoteTableSchema.omit({
  snippet: true,
  plain_text: true,
  pinned: true,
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
      .int()
      .min(0)
      .default(0)
      .describe("Character offset to start reading from (default: 0)."),
    maxChars: z
      .int()
      .min(1000)
      .max(10_000)
      .default(DEFAULT_MAX_CHARS)
      .describe("Maximum characters to return (1000-10000, default: 10000)."),
  })
  .refine((v) => v.id !== undefined || v.title !== undefined, {
    message: "Provide either 'id' or 'title'.",
  });

const MCPListNotesInputSchema = z.object({
  limit: z.int().min(1).max(100).default(50).describe("Maximum number of notes to return (1-100)."),
});

const MCPTasksInputSchema = z.object({
  id: IdSchema.optional().describe(
    "Only return tasks from this note (id from list-notes or search-notes)",
  ),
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
  updated_before: z.iso
    .date()
    .transform((d) => new Date(`${d}T00:00:00`).toISOString())
    .optional()
    .describe(
      "Only return tasks from notes last updated before this date (YYYY-MM-DD, local time).",
    ),
  limit: z.int().min(1).max(100).default(50).describe("Maximum number of tasks to return (1-100)."),
});

const MCPNoteOutlineRequestSchema = z.object({
  level: z.int().min(1).max(6),
  text: z.string().min(1).max(500),
  offset: z.int().min(0),
  length: z.int().min(1),
});

const MCPNoteOutlineInputSchema = z
  .object({
    id: IdSchema.optional().describe("Note ID (preferred, e.g. from list-notes or search-notes)"),
    title: z
      .string()
      .min(1)
      .max(50)
      .optional()
      .describe("Exact title of the note (fallback if ID is unknown)"),
  })
  .refine((v) => v.id !== undefined || v.title !== undefined, {
    message: "Provide either 'id' or 'title'.",
  });

type MCPNoteRow = z.infer<typeof MCPNoteRowSchema>;
type MCPNoteListRequest = z.infer<typeof MCPNoteListRequestSchema>;
type MCPNoteRequest = z.infer<typeof MCPNoteRequestSchema>;
type MCPTaskRequest = z.infer<typeof MCPTaskRequestSchema>;
type MCPTasksInput = z.infer<typeof MCPTasksInputSchema>;
type MCPOutline = z.infer<typeof MCPNoteOutlineRequestSchema>;

export {
  MCPGetNoteInputSchema,
  MCPListNotesInputSchema,
  MCPNoteListRequestSchema,
  MCPNoteOutlineInputSchema,
  MCPNoteOutlineRequestSchema,
  MCPNotePreSerializedSchema,
  MCPNoteRequestSchema,
  MCPSearchNotesInputSchema,
  MCPTaskRequestSchema,
  MCPTasksInputSchema,
  type MCPNoteListRequest,
  type MCPNoteRequest,
  type MCPNoteRow,
  type MCPOutline,
  type MCPTaskRequest,
  type MCPTasksInput,
};
