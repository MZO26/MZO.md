import { looksLikeMarkdown, sanitizeDoc } from "@/components/editor/editor-actions";
import { isValidExtension } from "@/components/sidebar/sidebar-file-drop";
import { processDroppedFiles } from "@/extensions/editor-handler/drop-handler";
import { processAndInsertImages } from "@/extensions/overrides/image/image";
import { ALLOWED_TYPES, DOMPURIFY_CONFIG, MAX_DROP_LENGTH } from "@/utils/constants";
import { getExtension, rendererLogger } from "@/utils/helpers";
import { createGlobalSpinner } from "@/utils/ui";
import { getMarkdownManager } from "@shared/schemas/request-schema";
import { MAX_CHARACTERS } from "@shared/shared-constants";
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import DOMPurify from "dompurify";

const RICH_HTML_RE =
  /<(?:h[1-6]|strong|em|i|u|s|del|sub|sup|mark|ul|ol|li|table|blockquote|a|img|hr)\b|<b>|data-type=["']task/i;

export function sanitizePastedHTML(html: string): string {
  const body = DOMPurify.sanitize(html, {
    ...DOMPURIFY_CONFIG,
    RETURN_DOM: true,
  });
  for (const img of body.querySelectorAll("img")) {
    if (/^https?:\/\//i.test(img.getAttribute("src") ?? "")) {
      img.remove();
    }
  }
  for (const tr of body.querySelectorAll("tr")) {
    if (!tr.querySelector("td, th")) tr.remove();
  }
  for (const cell of body.querySelectorAll("td, th")) {
    for (const attr of ["colspan", "rowspan"] as const) {
      if (!cell.hasAttribute(attr)) continue;
      const val = Number.parseInt(cell.getAttribute(attr) ?? "", 10);
      if (Number.isNaN(val) || val < 1 || val > 50) {
        cell.removeAttribute(attr);
      }
    }
  }
  return body.innerHTML;
}

export const PasteHandler = Extension.create({
  name: "paste-handler",

  addProseMirrorPlugins() {
    const editor = this.editor;

    return [
      new Plugin({
        key: new PluginKey("paste-handler"),
        props: {
          handlePaste(view, event) {
            if (view.state.selection.$from.parent.type.spec.code) return false;
            const clipboardData = event.clipboardData;
            if (!clipboardData) return false;
            if (clipboardData.files.length > 0) {
              const pasteCandidates = Iterator.from(clipboardData.files)
                .filter(
                  (f) => ALLOWED_TYPES.includes(f.type) || isValidExtension(getExtension(f.name)),
                )
                .take(MAX_DROP_LENGTH)
                .toArray();
              if (pasteCandidates.length > 0) {
                event.preventDefault();
                if (!editor.state.selection.empty) {
                  editor.commands.deleteSelection();
                }
                const { images = [], content = [] } = Object.groupBy(pasteCandidates, (f) =>
                  ALLOWED_TYPES.includes(f.type) ? "images" : "content",
                );
                const loading = createGlobalSpinner(200);
                void loading.wrap(async () => {
                  try {
                    if (images.length > 0) {
                      await processAndInsertImages(images, editor, editor.state.selection.from);
                    }
                    if (content.length > 0) {
                      await processDroppedFiles(editor, content, editor.state.selection.from);
                    }
                  } catch (error) {
                    rendererLogger.appError("[PasteHandler]: File paste processing failed:", error);
                  }
                });
                return true;
              }
            }
            const html = clipboardData.getData("text/html");
            const plainText = clipboardData.getData("text/plain");
            if (plainText.length > MAX_CHARACTERS || html.length > MAX_CHARACTERS) {
              event.preventDefault();
              return true;
            }
            const isCodeEditorHtml = clipboardData.types.includes("vscode-editor-data");
            const hasRichHtml = !!html && RICH_HTML_RE.test(html);
            if ((!hasRichHtml || isCodeEditorHtml) && looksLikeMarkdown(plainText)) {
              try {
                const json = getMarkdownManager().parse(plainText);
                const sanitized = sanitizeDoc(json, editor.state.schema);
                if (!sanitized?.content?.length) return false;
                event.preventDefault();
                editor.commands.insertContent(sanitized.content);
                return true;
              } catch (error) {
                rendererLogger.appError(
                  "[PasteHandler]: Failed to insert clipboard content",
                  error,
                );
                return false;
              }
            }
            return false;
          },
        },
      }),
    ];
  },
});
