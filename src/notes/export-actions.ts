import { getNoteById } from "@/api/api";
import {
  getCachedEditorExtensions,
  getDomParser,
  getMarkdownManager,
} from "@/components/editor/editor-actions";
import {
  getMermaid,
  getTheme,
  readMermaidThemeVariables,
} from "@/extensions/overrides/codeblock/mermaid";
import {
  BASE_MERMAID_CONFIG,
  DOMPURIFY_CONFIG,
  LIGHT_PRINT_VARIABLES,
  MERMAID_DOMPURIFY_CONFIG,
  NODE_BASELINE,
} from "@/utils/constants";
import { rendererLogger } from "@/utils/helpers";
import { showToast } from "@/utils/toast";
import { AppErrorCode } from "@shared/errors";
import type { Id, Note } from "@shared/schemas/note-schema";
import type { ExportRequest } from "@shared/schemas/request-schema";
import type { Result } from "@shared/shared-types";
import { generateHTML } from "@tiptap/core";
import DOMPurify from "dompurify";

type BaseOpts = { fileName?: string };

type PdfOpts = BaseOpts & { landscape?: boolean };

type BuildRequestArgs =
  | [note: Note, extension: "pdf", content: string, opts?: PdfOpts]
  | [
      note: Note,
      extension: Exclude<ExportRequest["extension"], "pdf">,
      content: string,
      opts?: BaseOpts,
    ];

function buildRequest(...args: BuildRequestArgs): ExportRequest {
  const [note, extension, content, opts] = args;
  if (extension === "pdf") {
    return {
      created_at: note.created_at,
      fileName: opts?.fileName ?? note.title,
      extension,
      content,
      landscape: opts?.landscape ?? false,
    };
  }
  return {
    created_at: note.created_at,
    fileName: opts?.fileName ?? note.title,
    extension,
    content,
  };
}

function shouldUseLandscape(note: Readonly<Note>, html: string): boolean {
  const noteSize = note.content.content?.length ?? 0;
  return noteSize > NODE_BASELINE ? false : needsLandscape(html);
}

function createNoteExporter(
  extension: ExportRequest["extension"],
): (note: Readonly<Note>) => Promise<ExportRequest> {
  switch (extension) {
    case "json":
      return (note) =>
        Promise.try(() => buildRequest(note, "json", JSON.stringify(note.content, null, 2)));
    case "txt":
      return (note) => Promise.try(() => buildRequest(note, "txt", note.plain_text));
    case "html": {
      const exts = getCachedEditorExtensions();
      return async (note) => {
        const html = DOMPurify.sanitize(generateHTML(note.content, exts), DOMPURIFY_CONFIG);
        const rendered = await renderMermaidSafely(html);
        return buildRequest(note, "html", rendered);
      };
    }
    case "pdf": {
      const exts = getCachedEditorExtensions();
      return async (note) => {
        const rawHtml = generateHTML(note.content, exts);
        const landscape = shouldUseLandscape(note, rawHtml);
        const html = DOMPurify.sanitize(rawHtml, DOMPURIFY_CONFIG);
        const rendered = await renderMermaidSafely(html);
        return buildRequest(note, "pdf", rendered, { landscape });
      };
    }
    case "md": {
      return (note) =>
        Promise.try(() =>
          buildRequest(note, "md", getMarkdownManager().serialize(note.content) ?? ""),
        );
    }
    default:
      extension satisfies never;
      throw new Error(`Unsupported export format: ${String(extension)}`);
  }
}

async function getBatchExportContent(
  notes: readonly Note[],
  extension: ExportRequest["extension"],
): Promise<Result<ExportRequest[]>> {
  try {
    const toRequest = createNoteExporter(extension);
    const data: ExportRequest[] = [];
    for (const note of notes) {
      data.push(await toRequest(note));
    }
    return { success: true, data };
  } catch (error) {
    rendererLogger.appError(
      `[getBatchExportContent]: Failed batch export for ${extension.toUpperCase()}:`,
      error,
    );
    showToast("Failed to export notes. Please try again.", { type: "error" });
    return { success: false, error: AppErrorCode.InvalidData };
  }
}

async function getExportContent(
  id: Id,
  extension: ExportRequest["extension"],
): Promise<Result<ExportRequest>> {
  const result = await getNoteById(id);
  if (!result.success) {
    return { success: false, error: result.error };
  }
  try {
    const toRequest = createNoteExporter(extension);
    return { success: true, data: await toRequest(result.data) };
  } catch (error) {
    rendererLogger.appError(
      `[getExportContent]: Failed export for ${extension.toUpperCase()}:`,
      error,
    );
    showToast("Failed to export note. Please try again.", { type: "error" });
    return { success: false, error: AppErrorCode.InvalidData };
  }
}

async function renderMermaidSafely(content: string) {
  try {
    return await renderMermaidInHtml(content);
  } catch (error) {
    rendererLogger.appError("[renderMermaidSafely]: Fallback to raw HTML", error);
    return content;
  }
}

async function renderMermaidInHtml(content: string) {
  const doc = getDomParser().parseFromString(content, "text/html");
  const blocks = doc.querySelectorAll("pre > code.language-mermaid");
  if (blocks.length === 0) return content;
  const mermaid = await getMermaid();
  const resolved = getTheme();
  mermaid.initialize({
    ...BASE_MERMAID_CONFIG,
    themeVariables: LIGHT_PRINT_VARIABLES,
    htmlLabels: false,
  });
  try {
    for (const code of blocks) {
      const pre = code.parentElement;
      const source = code.textContent?.trim();
      if (!pre || !source) continue;
      const id = `mermaid-export-${crypto.randomUUID()}`;
      try {
        const { svg } = await mermaid.render(id, source);
        const wrapper = doc.createElement("div");
        wrapper.className = "mermaid-export";
        wrapper.innerHTML = DOMPurify.sanitize(svg, MERMAID_DOMPURIFY_CONFIG);
        pre.replaceWith(wrapper);
      } catch (error) {
        document.getElementById(id)?.remove();
        document.getElementById(`d${id}`)?.remove();
        rendererLogger.appError("[renderMermaidInHtml]: Failed to render block", error);
      }
    }
    return doc.body.innerHTML;
  } finally {
    if (resolved) {
      mermaid.initialize({
        ...BASE_MERMAID_CONFIG,
        themeVariables: readMermaidThemeVariables(resolved),
        htmlLabels: true,
      });
    }
  }
}

function needsLandscape(content: string): boolean {
  const dom = getDomParser().parseFromString(content, "text/html");
  for (const table of dom.querySelectorAll<HTMLTableElement>("table")) {
    const firstRow = table.querySelector<HTMLTableRowElement>("tr");
    if (!firstRow) continue;
    let columnCount = 0;
    for (const cell of firstRow.querySelectorAll<HTMLTableCellElement>("th, td")) {
      columnCount += Number(cell.getAttribute("colspan")) || 1;
    }
    if (columnCount >= 5) return true;
  }
  return false;
}

export { getBatchExportContent, getExportContent };
