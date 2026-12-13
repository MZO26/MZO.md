import { isSystemTag } from "@/extensions/tag/tag-handler";
import { clearAllMemoizedCaches, rendererLogger } from "@/utils/helpers";
import { assignHeadingIds } from "@shared/extensions/headings";
import type { Id } from "@shared/schemas/note-schema";
import { EditorRequestState, getMarkdownManager } from "@shared/schemas/request-schema";
import { ALLOWED_PROTOCOLS } from "@shared/shared-constants";
import { isRecord, localStore } from "@shared/state";
import { getHTMLFromFragment, type Editor, type JSONContent } from "@tiptap/core";
import { Mark, type Node as PMNode, type Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";

function recreateEditorState(editor: Editor, doc: JSONContent) {
  const { schema } = editor;
  let pmDoc = tryParse(doc, schema);
  if (!pmDoc) {
    pmDoc = tryParse(sanitizeContent(doc, schema), schema);
    rendererLogger.appError(
      `[recreateEditorState]: Invalid content, ${pmDoc ? "loaded sanitized" : "could not load"}.`,
    );
  }
  if (!pmDoc) {
    throw new Error("Note content does not match the editor schema");
  }
  let newState = EditorState.create({
    schema,
    doc: pmDoc,
    plugins: editor.state.plugins,
  });
  const tr = assignHeadingIds(newState);
  if (tr) newState = newState.apply(tr.setMeta("addToHistory", false));
  editor.view.updateState(newState);
  editor.commands.focus("end");
  clearAllMemoizedCaches();
}

const getDomParser = (): DOMParser => (EditorRequestState.domParser ??= new DOMParser());

interface InitialDocOptions {
  title?: string | undefined;
  activeTag?: string | null | undefined;
}

function createInitialDoc({ title, activeTag }: InitialDocOptions = {}): JSONContent {
  const trimmedTitle = title?.trim();
  const heading: JSONContent = trimmedTitle
    ? {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: trimmedTitle }],
      }
    : { type: "heading", attrs: { level: 1 } };
  const content: JSONContent[] = [heading];
  if (activeTag && !isSystemTag(activeTag)) {
    const normalizedTag = activeTag.trim().toLowerCase();
    if (normalizedTag) {
      content.push({
        type: "paragraph",
        content: [
          { type: "noteTag", attrs: { id: normalizedTag } },
          { type: "text", text: " " },
        ],
      });
    }
  }
  content.push({ type: "paragraph" });
  return { type: "doc", content };
}

function getHTMLContentBetween(editor: Editor, from: number, to: number) {
  const { doc } = editor.state;
  const safeFrom = Math.max(0, Math.min(from, doc.content.size));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.content.size));
  try {
    const slice = doc.slice(safeFrom, safeTo);
    return getHTMLFromFragment(slice.content, editor.schema);
  } catch (error) {
    rendererLogger.appError(
      "[getHTMLContentBetween]: Failed to get HTML from json fragment:",
      error,
    );
    return "";
  }
}

function getMarkdownContentBetween(editor: Editor, from: number, to: number) {
  const { doc } = editor.state;
  const safeFrom = Math.max(0, Math.min(from, doc.content.size));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.content.size));
  try {
    const slice = doc.slice(safeFrom, safeTo);
    const json = {
      type: "doc",
      content: slice.content.toJSON() ?? [],
    };
    return getMarkdownManager().serialize(json);
  } catch (error) {
    rendererLogger.appError("[getMarkdownContentBetween]: Failed to serialize json:", error);
    return "";
  }
}

function getEditorPos(editor: Editor, container: HTMLDivElement) {
  const { from } = editor.state.selection;
  const docSize = editor.state.doc.content.size;
  const safePos = Math.max(1, Math.min(from, docSize));
  const scrollPos = container.scrollTop ?? 0;
  return { cursorPos: safePos, scrollPos: scrollPos };
}

function setSelection(editor: Editor, editorWrapper: HTMLDivElement, id: Id) {
  const { cursorPos, scrollTop } = localStore.getState();
  try {
    editor.commands.setTextSelection(cursorPos[id] ?? 0);
    editorWrapper.scrollTo({
      top: scrollTop[id] ?? 0,
      behavior: "auto",
    });
  } catch (error) {
    rendererLogger.appError(
      `[setSelection]: Failed to setSelection on cursor pos: ${cursorPos[id]}`,
      error,
    );
  }
}

function isSafeExternalUrl(url: string) {
  const parsed = URL.parse(url);
  if (!parsed) return false;
  return ALLOWED_PROTOCOLS.has(parsed.protocol);
}

function sanitizeDoc(raw: unknown, schema: Schema): JSONContent | undefined {
  const doc = ensureEditorDoc(raw);
  if (!doc) return undefined;
  return sanitizeContent(doc, schema) ?? undefined;
}

function ensureEditorDoc(input: unknown): JSONContent | undefined {
  if (!isRecord(input)) return undefined;
  if ("type" in input && input["type"] === "doc") {
    return { ...input, type: "doc" };
  }
  return { type: "doc", content: [{ ...input }] };
}

function tryParse(doc: JSONContent | null, schema: Schema): PMNode | null {
  if (!doc) return null;
  try {
    const node = schema.nodeFromJSON(doc);
    node.check();
    return node;
  } catch (error) {
    rendererLogger.appError("[tryParse]: Schema validation failed:", error);
    return null;
  }
}

function sanitizeContent(node: JSONContent, schema: Schema): JSONContent | null {
  if (node.type === "text" && !node.text) return null;
  if (node.type && !Object.hasOwn(schema.nodes, node.type)) return null;
  const result: JSONContent = { ...node };
  if (node.marks) {
    let markSet: readonly Mark[] = Mark.none;
    for (const m of node.marks) {
      if (!Object.hasOwn(schema.marks, m.type)) continue;
      try {
        markSet = schema.markFromJSON(m).addToSet(markSet);
      } catch {}
    }
    result.marks = markSet.map((m) => m.toJSON());
  }
  if (node.content) {
    result.content = node.content.flatMap((child) => {
      const res = sanitizeContent(child, schema);
      return res ? [res] : [];
    });
  }
  return result;
}

function looksLikeMarkdown(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (strongSignals.some((pattern) => pattern.test(trimmed))) return true;
  let matchCount = 0;
  for (const pattern of inlinePatterns) {
    const matches = trimmed.match(pattern);
    if (matches) matchCount += matches.length;
    if (matchCount >= 2) return true;
  }
  const lines = trimmed.split(/\r?\n/);
  for (const line of lines) {
    for (const pattern of blockPatterns) {
      if (pattern.test(line)) {
        matchCount++;
        if (matchCount >= 2) return true;
        break;
      }
    }
  }
  return false;
}

const strongSignals = [
  /^#{1,6}\s+\S/m,
  /^```|~~~/m,
  /!\[[^\]\n]*\]\([^)\n]+\)/,
  /\[[^\]\n]+\]\([^)\n]+\)/,
  /^\S[^\r\n]*\r?\n(?:={3,}|-{3,})$/m,
  /^---\r?\n(?:\w[\w-]*:\s?.*\r?\n)+---$/m,
  /^\s*(?:[-*+]|\d{1,3}[.)])\s+\[[ xX]\]\s+\S/m,
  /\$\$.+?\$\$/s,
  /\[\[[^\]\n]+\]\]/,
  /^>[ \t]*\[!(?:note|tip|warning|danger|info)\]/im,
];

const inlinePatterns = [
  /\*\*[^*\n]+\*\*/g,
  /__[^_\n]+__/g,
  /(?:^|[^\w*])\*[^*\n]+\*(?!\w)/g,
  /(?:^|[^\w_])_[^_\n]+_(?!\w)/g,
  /~~[^~\n]+~~/g,
  /`[^`\n]+`/g,
  /(?<!\$)\$(?!\s)[^$\n]+(?<!\s)\$(?!\$)/g,
  /==(?!\s)[^=\n]+(?<!\s)==/g,
  /\+\+(?!\s)[^+\n]+(?<!\s)\+\+/g,
];

const blockPatterns = [
  /^>\s?\S/,
  /^\s*[-*+]\s+\S/,
  /^\s*\d{1,3}[.)]\s+\S/,
  /^\|.+\|$/,
  /^(?:-{3,}|\*{3,}|_{3,})$/,
];

export {
  createInitialDoc,
  ensureEditorDoc,
  getDomParser,
  getEditorPos,
  getHTMLContentBetween,
  getMarkdownContentBetween,
  isSafeExternalUrl,
  looksLikeMarkdown,
  recreateEditorState,
  sanitizeDoc,
  setSelection,
};
