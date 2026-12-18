import { CustomBlockquote } from "@shared/extensions/blockquote";
import { Callout } from "@shared/extensions/callouts";
import { CustomHeading, TitleEnforcer } from "@shared/extensions/headings";
import { Highlight } from "@shared/extensions/highlight";
import { LinkWithTitle } from "@shared/extensions/link";
import { lowlight } from "@shared/extensions/lowlight";
import { Subscript, Superscript } from "@shared/extensions/subscript-superscript";
import { NoteTag } from "@shared/extensions/tag";
import { CustomTaskItem } from "@shared/extensions/task-list";
import { CustomUnderline } from "@shared/extensions/underline";
import { WikiLink } from "@shared/extensions/wikilinks";
import { DateSchema } from "@shared/schemas/note-schema";
import { UNTITLED } from "@shared/shared-constants";
import { getSchema } from "@tiptap/core";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import Image from "@tiptap/extension-image";
import { ListKit } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Markdown, MarkdownManager } from "@tiptap/markdown";
import { type Schema } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import z from "zod";

function truncateAtBoundary(input: string, maxLength: number): string {
  if (input.length <= maxLength) return input;
  const slice = input.slice(0, maxLength);
  const cut = Math.max(
    slice.lastIndexOf(" "),
    slice.lastIndexOf("-"),
    slice.lastIndexOf("_"),
    slice.lastIndexOf("."),
  );
  return (cut > 0 ? slice.slice(0, cut) : slice).trim();
}

function normalizeFileName(val: string): string {
  if (!val) return UNTITLED;
  const sanitized = val
    .normalize("NFC")
    .replace(/[\x00-\x1f\x80-\x9f/\\?%*:|"<>]/g, "")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .replace(/^\.+|[. ]+$/g, "")
    .replace(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\..+)?$/i, "_$1$2");
  const finalName = truncateAtBoundary(sanitized, 100).replace(/[. ]+$/g, "");
  return finalName || UNTITLED;
}

const FileNameSchema = z
  .string()
  .nullish()
  .transform((val) => normalizeFileName(val ?? ""))
  .pipe(z.string().min(1).max(255));

const StringContentSchema = z
  .string()
  .max(3_000_000, "Content exceeds maximum size")
  .optional()
  .transform((val) => {
    if (!val || val.trim() === "") return UNTITLED;
    return val;
  });

const ExportBaseSchema = z.object({
  created_at: DateSchema,
  fileName: FileNameSchema,
  content: StringContentSchema,
});

const MdSchema = ExportBaseSchema.extend({
  extension: z.literal("md"),
});

const TxtSchema = ExportBaseSchema.extend({
  extension: z.literal("txt"),
});

const HtmlSchema = ExportBaseSchema.extend({
  extension: z.literal("html"),
});

const JsonSchema = ExportBaseSchema.extend({
  extension: z.literal("json"),
});

const PdfSchema = ExportBaseSchema.extend({
  extension: z.literal("pdf"),
  landscape: z.boolean().default(false),
});

const ExportRequestSchema = z.discriminatedUnion("extension", [
  HtmlSchema,
  MdSchema,
  TxtSchema,
  JsonSchema,
  PdfSchema,
]);

const ExportManyRequestSchema = z.array(ExportRequestSchema);

const ImportRequestSchema = z.discriminatedUnion("extension", [
  HtmlSchema.omit({ created_at: true }),
  MdSchema.omit({ created_at: true }),
  JsonSchema.omit({ created_at: true }),
  TxtSchema.omit({ created_at: true }),
]);

const FilePathRequestSchema = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("external"),
    filePaths: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    source: z.literal("dialog"),
  }),
]);

interface RequestState {
  editorExtensions: ReturnType<typeof getRequestExtensions> | undefined;
  markdownManager: MarkdownManager | undefined;
  domParser: DOMParser | undefined;
  schema: Schema | null;
}

const EditorRequestState: RequestState = {
  editorExtensions: undefined,
  markdownManager: undefined,
  domParser: undefined,
  schema: null,
};

function getCachedEditorExtensions() {
  return (EditorRequestState.editorExtensions ??= getRequestExtensions());
}

function getCachedSchema() {
  return (EditorRequestState.schema ??= getSchema(getCachedEditorExtensions()));
}

function getMarkdownManager() {
  return (EditorRequestState.markdownManager ??= new MarkdownManager({
    extensions: getCachedEditorExtensions(),
  }));
}

function getRequestExtensions() {
  return [
    Markdown,
    Highlight,
    WikiLink,
    NoteTag,
    Image.configure({
      allowBase64: true,
      resize: {
        enabled: true,
        directions: ["bottom-right"],
        minWidth: 50,
        minHeight: 50,
        alwaysPreserveAspectRatio: true,
      },
      HTMLAttributes: { loading: "lazy" },
    }),
    Table.configure({
      resizable: true,
      allowTableNodeSelection: true,
      lastColumnResizable: true,
      handleWidth: 5,
      HTMLAttributes: { class: "table" },
    }),
    TableRow,
    TableHeader.configure({
      HTMLAttributes: { class: "th" },
    }),
    TableCell.configure({
      HTMLAttributes: { class: "td" },
    }),
    CustomHeading.configure({
      levels: [1, 2, 3, 4, 5, 6],
    }),
    Subscript,
    Superscript,
    StarterKit.configure({
      codeBlock: false,
      heading: false,
      underline: false,
      blockquote: false,
      undoRedo: {
        depth: 20,
      },
      link: false,
      dropcursor: {
        width: 2,
        class: "editor-dropcursor",
      },
    }),
    ListKit.configure({
      bulletList: false,
      orderedList: false,
      listItem: false,
      listKeymap: false,
      taskItem: false,
    }),
    CustomTaskItem.configure({ nested: false }),
    LinkWithTitle.configure({
      openOnClick: false,
      defaultProtocol: "https",
      autolink: true,
      linkOnPaste: true,
      HTMLAttributes: {
        target: "_blank",
        rel: "noopener noreferrer",
      },
      isAllowedUri: (url, ctx) => {
        if (!ctx.defaultValidate(url)) return false;
        return true;
      },
    }),
    CodeBlockLowlight.configure({
      lowlight,
      enableTabIndentation: true,
      tabSize: 2,
      defaultLanguage: "text",
      HTMLAttributes: {
        spellcheck: false,
      },
    }),
    CustomBlockquote,
    TitleEnforcer,
    Callout,
    CustomUnderline,
  ];
}

type ImportContent = z.infer<typeof ImportRequestSchema>;
type FilePathRequest = z.infer<typeof FilePathRequestSchema>;
type ExportManyRequest = z.infer<typeof ExportManyRequestSchema>;
type ImportRequest = z.infer<typeof ImportRequestSchema>;
type ExportRequest = z.infer<typeof ExportRequestSchema>;

export {
  EditorRequestState,
  ExportManyRequestSchema,
  ExportRequestSchema,
  FileNameSchema,
  FilePathRequestSchema,
  getCachedEditorExtensions,
  getCachedSchema,
  getMarkdownManager,
  ImportRequestSchema,
  type ExportManyRequest,
  type ExportRequest,
  type FilePathRequest,
  type ImportContent,
  type ImportRequest,
  type RequestState,
};
