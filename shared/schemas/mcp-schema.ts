import { EditorDocSchema } from "@shared/schemas/editor-schema";
import {
  DateSchema,
  IdSchema,
  NoteTableSchema,
  PlainTextSchema,
  TitleSchema,
} from "@shared/schemas/note-schema";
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

type MCPNoteRow = z.infer<typeof MCPNoteRowSchema>;
type MCPNoteListRequest = z.infer<typeof MCPNoteListRequestSchema>;
type MCPNoteRequest = z.infer<typeof MCPNoteRequestSchema>;

export {
  MCPNoteListRequestSchema,
  MCPNotePreSerializedSchema,
  MCPNoteRequestSchema,
  type MCPNoteListRequest,
  type MCPNoteRequest,
  type MCPNoteRow,
};
