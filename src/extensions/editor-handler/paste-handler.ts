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
            if (plainText.length > MAX_CHARACTERS || html.length > MAX_CHARACTERS * 5) {
              event.preventDefault();
              return true;
            }
            const isCodeEditorHtml = clipboardData.types.includes("vscode-editor-data");
            if ((!html || isCodeEditorHtml) && looksLikeMarkdown(plainText)) {
              const loading = createGlobalSpinner(200);
              void loading.wrap(() => {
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
              });
            }
            return false;
          },
        },
      }),
    ];
  },
});

export const GoogleDocsCleanup = Extension.create({
  name: "googleDocsCleanup",
  transformPastedHTML(html) {
    return (
      html
        // Remove Google Docs spans with inline styles
        .replace(/<span[^>]*style="[^"]*"[^>]*>(.*?)<\/span>/gi, "$1")
        // Remove Google Docs IDs
        .replace(/\s+id="docs-internal-[^"]*"/gi, "")
        // Remove empty spans
        .replace(/<span>(.*?)<\/span>/gi, "$1")
    );
  },
});

export const WordCleanup = Extension.create({
  name: "wordCleanup",
  transformPastedHTML(html) {
    return (
      html
        // Remove Word-specific classes
        .replace(/\s+class="Mso[^"]*"/gi, "")
        // Remove Word-specific tags
        .replace(/<o:p>.*?<\/o:p>/gi, "")
        // Remove conditional comments
        .replace(/<!--\[if.*?<!\[endif\]-->/gs, "")
    );
  },
});

export const SecurityCleanup = Extension.create({
  name: "securityCleanup",
  priority: 1000,
  transformPastedHTML(html) {
    return DOMPurify.sanitize(html, DOMPURIFY_CONFIG);
  },
});
