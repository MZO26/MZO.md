import { EditorDocSchema } from "@shared/schemas/editor-schema";
import { DbImageSchema, ImageHashSchema } from "@shared/schemas/image-schema";
import { MAX_SEARCH_LENGTH, UNTITLED } from "@shared/shared-constants";
import { z } from "zod";

const IdSchema = z.uuid().brand<"NoteID">();

const IdsSchema = z.array(IdSchema);

const TitleSchema = z.string().min(1).max(50).default(UNTITLED);

const SnippetSchema = z.string().max(100).default("");

const QuerySchema = z.string().min(1).max(MAX_SEARCH_LENGTH);

const BoolSchema = z.boolean();

const BoolDbSchema = z.union([z.literal(0), z.literal(1)]);

const DbBoolCodec = z.codec(BoolDbSchema, BoolSchema, {
  decode: (val) => val === 1,
  encode: (val) => (val ? 1 : 0),
});

const ImageRowSchema = z.object({
  note_id: IdSchema,
  image_hash: ImageHashSchema,
});

const PlainTextSchema = z.string().default("");

const DateSchema = z.iso.datetime();

const TagSchema = z.string().trim().min(1).max(100).toLowerCase();

const TagsSchema = z.array(TagSchema).default([]);

const TagRowSchema = z.object({
  note_id: IdSchema,
  tag_name: TagSchema,
});

const LinkRowSchema = z.object({
  source_id: IdSchema,
  target_id: IdSchema,
});

const LinkPayloadSchema = z.array(IdSchema).default([]);

const LinkSchema = z.object({
  id: IdSchema,
  dir: z.enum(["in", "out"]),
});

const LinksSchema = z.array(LinkSchema).default([]);

const TaskItemSchema = z.object({
  task_id: z.string().refine((v) => v.length === 36),
  task_checked: BoolSchema,
  task_text: PlainTextSchema,
});

const TaskWithNoteSchema = TaskItemSchema.extend({
  note_id: IdSchema,
  note_title: TitleSchema,
});

const DbTaskItemSchema = TaskItemSchema.extend({
  task_checked: BoolDbSchema,
});

const TaskWithNoteRowSchema = DbTaskItemSchema.extend({
  note_id: IdSchema,
  note_title: TitleSchema,
});

const RelatedNotesSchema = z.object({ id: IdSchema, title: TitleSchema });

// Full Note Table
const NoteTableSchema = z.object({
  id: IdSchema,
  title: TitleSchema,
  snippet: SnippetSchema,
  content: z.string(),
  plain_text: PlainTextSchema,
  pinned: BoolDbSchema,
  created_at: DateSchema,
  updated_at: DateSchema,
});

// Full Note Object
const NoteSchema = NoteTableSchema.extend({
  content: EditorDocSchema,
  tags: TagsSchema,
  images: DbImageSchema,
  links: LinksSchema,
  pinned: BoolSchema,
  tasks: z.array(TaskItemSchema),
});

const NoteListItemFromDB = NoteSchema.omit({
  content: true,
  plain_text: true,
}).readonly();

const NoteToDBSchema = NoteTableSchema.extend({
  images: DbImageSchema,
  links: LinkPayloadSchema,
  tags: TagsSchema,
  tasks: z.array(DbTaskItemSchema),
});

const CreateNotePayloadSchema = NoteSchema.omit({
  id: true,
  created_at: true,
  updated_at: true,
}).extend({ links: LinkPayloadSchema });

const CreateNotesPayloadsSchema = z.array(CreateNotePayloadSchema);

// Update payload does not send updated_at. Timestamp for it gets generated in DB. Pinned does not need to be sent over because it gets toggled individually.
const UpdateNotePayloadSchema = NoteSchema.omit({
  pinned: true,
  created_at: true,
  updated_at: true,
}).extend({ links: LinkPayloadSchema });

// Everything gets written to DB.
const CreateTransactionSchema = NoteToDBSchema;

const UpdateTransactionSchema = NoteToDBSchema.omit({
  pinned: true,
  created_at: true,
});

const DbUpdateSchema = UpdateNotePayloadSchema.omit({
  content: true,
  tasks: true,
}).extend({ content: z.string(), tasks: z.array(DbTaskItemSchema) });

const DbCreateSchema = CreateNotePayloadSchema.omit({
  content: true,
  pinned: true,
}).extend({
  content: z.string(),
  pinned: BoolDbSchema,
  tasks: z.array(DbTaskItemSchema),
});

const TitleAndIdSchema = NoteSchema.pick({
  id: true,
  title: true,
});

const SearchResultSchema = TitleAndIdSchema.extend({
  search_match: z.string(),
  rank: z.number(),
});

const NoteMenuPayloadSchema = z.object({
  selectedIds: IdsSchema,
  selectionMode: BoolSchema.default(false),
  pinned: BoolSchema.optional(),
});

function isNoteID(id: unknown): id is Id {
  return typeof id === "string" && id.length === 36;
}

function isFlush(options: unknown): boolean {
  return (
    typeof options === "object" && options !== null && "flush" in options && options.flush === true
  );
}

type BoolDb = z.infer<typeof BoolDbSchema>;
type DbUpdateArgs = z.infer<typeof DbUpdateSchema>;
type DbCreateArgs = z.infer<typeof DbCreateSchema>;
type SearchQuery = z.infer<typeof QuerySchema>;
type SearchResult = z.infer<typeof SearchResultSchema>;
type NoteMenuPayload = z.infer<typeof NoteMenuPayloadSchema>;
type NoteListItem = z.infer<typeof NoteListItemFromDB>;
type NoteRow = z.infer<typeof NoteTableSchema>;
type TagRow = z.infer<typeof TagRowSchema>;
type LinkRow = z.infer<typeof LinkRowSchema>;
type TaskWithNote = z.infer<typeof TaskWithNoteSchema>;
type TaskRow = z.infer<typeof DbTaskItemSchema>;
type Task = z.infer<typeof TaskItemSchema>;
type Tag = z.infer<typeof TagSchema>;
type Link = z.infer<typeof LinkSchema>;
type CreateTransaction = z.infer<typeof CreateTransactionSchema>;
type UpdateTransaction = z.infer<typeof UpdateTransactionSchema>;
type UpdateNotePayload = z.infer<typeof UpdateNotePayloadSchema>;
type CreateNotePayload = z.infer<typeof CreateNotePayloadSchema>;
type Note = z.infer<typeof NoteSchema>;
type Id = z.infer<typeof IdSchema>;
type RelatedNotes = z.infer<typeof RelatedNotesSchema>;
type ImageRow = z.infer<typeof ImageRowSchema>;
type TitleAndId = z.infer<typeof TitleAndIdSchema>;
type TaskWithNoteRow = z.infer<typeof TaskWithNoteRowSchema>;

export {
  BoolDbSchema,
  BoolSchema,
  CreateNotePayloadSchema,
  CreateNotesPayloadsSchema,
  CreateTransactionSchema,
  DateSchema,
  DbBoolCodec,
  IdSchema,
  IdsSchema,
  ImageRowSchema,
  isFlush,
  isNoteID,
  LinksSchema,
  NoteListItemFromDB,
  NoteMenuPayloadSchema,
  NoteSchema,
  NoteTableSchema,
  PlainTextSchema,
  QuerySchema,
  RelatedNotesSchema,
  SearchResultSchema,
  TagSchema,
  TagsSchema,
  TaskWithNoteRowSchema,
  TitleAndIdSchema,
  TitleSchema,
  UpdateNotePayloadSchema,
  type BoolDb,
  type CreateNotePayload,
  type CreateTransaction,
  type DbCreateArgs,
  type DbUpdateArgs,
  type Id,
  type ImageRow,
  type Link,
  type LinkRow,
  type Note,
  type NoteListItem,
  type NoteMenuPayload,
  type NoteRow,
  type RelatedNotes,
  type SearchQuery,
  type SearchResult,
  type Tag,
  type TagRow,
  type Task,
  type TaskRow,
  type TaskWithNote,
  type TaskWithNoteRow,
  type TitleAndId,
  type UpdateNotePayload,
  type UpdateTransaction,
};
