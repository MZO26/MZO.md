import { sanitizeDoc } from "@/components/editor/editor-actions";
import {
  docWalker,
  extractText,
  snippetGenerator,
  taskWalker,
  textConverter,
  titleGenerator,
} from "@/components/editor/editor-generators";
import { DOMPURIFY_CONFIG } from "@/utils/constants";
import { rendererLogger, withPerformanceLog } from "@/utils/helpers";
import { useCore } from "@/utils/registry";
import { showToast } from "@/utils/toast";
import { workOnMarkdownParsing } from "@/utils/workers/worker-init";
import { AppErrorCode } from "@shared/errors";
import type { CreateNotePayload } from "@shared/schemas/note-schema";
import { getCachedEditorExtensions, type ImportContent } from "@shared/schemas/request-schema";
import type { Result } from "@shared/shared-types";
import { generateJSON, type JSONContent } from "@tiptap/core";
import { type Schema } from "@tiptap/pm/model";
import DOMPurify from "dompurify";

async function normalizeFileContent(
  file: ImportContent,
  schema: Schema,
): Promise<JSONContent | undefined> {
  const { content, extension } = file;
  if (typeof content !== "string") return undefined;
  try {
    let raw: unknown;
    switch (extension) {
      case "json":
        raw = JSON.parse(content);
        break;
      case "html": {
        const safe = DOMPurify.sanitize(content, DOMPURIFY_CONFIG);
        raw = generateJSON(safe, getCachedEditorExtensions());
        break;
      }
      case "md": {
        const response = await withPerformanceLog(workOnMarkdownParsing)(content);
        if (!response.success) {
          rendererLogger.appError("[normalizeFileContent]: Worker failed:", response.error);
          showToast("Failed to process markdown content. Please try again.", { type: "error" });
          return undefined;
        }
        raw = JSON.parse(response.data);
        break;
      }
      case "txt":
        raw = textConverter(content);
        break;
      default:
        extension satisfies never;
        return undefined;
    }
    return sanitizeDoc(raw, schema);
  } catch (error) {
    rendererLogger.appError(
      `[normalizeFileContent]: Normalization failed for .${extension}:`,
      error,
    );
    showToast("Failed to import notes. Please try again.", { type: "error" });
    return undefined;
  }
}

async function setImportedContent(files: ImportContent[]): Promise<Result<CreateNotePayload[]>> {
  try {
    const { editor } = useCore("editor");
    const processedPayloads: CreateNotePayload[] = [];
    for (const file of files) {
      const content = file.content;
      const json = await normalizeFileContent({ ...file, content }, editor.state.schema);
      if (!json) {
        rendererLogger.appError(
          `[setImportedContent]: Skipping file (${file.extension}), normalizeFileContent returned undefined.\nContent length: ${content?.length}`,
        );
        continue;
      }
      const payload: CreateNotePayload = {
        title: titleGenerator(json),
        snippet: snippetGenerator(json),
        content: json,
        plain_text: extractText(json),
        ...docWalker(json),
        tasks: taskWalker(json),
        pinned: false,
      };
      processedPayloads.push(payload);
    }
    if (processedPayloads.length === 0 && files.length > 0) {
      return { success: false, error: AppErrorCode.InvalidData };
    }
    return { success: true, data: processedPayloads };
  } catch (error) {
    rendererLogger.appError("[setImportedContent]: Failed to process imported content:", error);
    showToast("Failed to import notes. Please try again.", { type: "error" });
    return { success: false, error: AppErrorCode.InvalidData };
  }
}

export { normalizeFileContent, setImportedContent };
