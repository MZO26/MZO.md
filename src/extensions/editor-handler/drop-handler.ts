import { isValidExtension } from "@/components/sidebar/sidebar-file-drop";
import { processAndInsertImages } from "@/extensions/overrides/image/image";
import { normalizeFileContent } from "@/notes/import-actions";
import { ALLOWED_TYPES, MAX_DROP_LENGTH } from "@/utils/constants";
import { getExtension, rendererLogger } from "@/utils/helpers";
import { useCore } from "@/utils/registry";
import { createGlobalSpinner } from "@/utils/ui";
import { MAX_BYTES_FILE } from "@shared/shared-constants";
import { type Editor, Extension, type JSONContent } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

async function processSingleFile(file: File): Promise<JSONContent[]> {
  const { editor } = useCore("editor");
  const extension = getExtension(file.name);
  if (!isValidExtension(extension) || file.size > MAX_BYTES_FILE) {
    rendererLogger.devLog(
      `[processDroppedFiles]: Rejected invalid extension or file with size ${file.size}`,
    );
    return [];
  }
  try {
    const content = await file.text();
    const doc = await normalizeFileContent(
      { fileName: file.name, content, extension },
      editor.state.schema,
    );
    return doc?.content ?? [];
  } catch (error) {
    rendererLogger.appError(`[processDroppedFiles]: Failed to process ${file.name}:`, error);
    return [];
  }
}

async function processDroppedFiles(editor: Editor, files: File[], pos: number) {
  const nodesToInsert: JSONContent[] = [];
  for (const file of files) {
    const nodes = await processSingleFile(file);
    nodesToInsert.push(...nodes);
  }
  if (nodesToInsert.length > 0) {
    const safePos = Math.min(Math.max(0, pos), editor.state.doc.content.size);
    editor.commands.insertContentAt(safePos, nodesToInsert);
  }
}

export const DropHandler = Extension.create({
  name: "drop-handler",

  addProseMirrorPlugins() {
    const editor = this.editor;

    return [
      new Plugin({
        key: new PluginKey("drop-handler"),
        props: {
          handleDrop(view, event, _slice, moved) {
            if (moved) return false;
            const files = event.dataTransfer?.files;
            if (!files || files.length === 0) return false;
            const coords = view.posAtCoords({
              left: event.clientX,
              top: event.clientY,
            });
            const dropCandidates = Iterator.from(files)
              .filter(
                (f) => ALLOWED_TYPES.includes(f.type) || isValidExtension(getExtension(f.name)),
              )
              .take(MAX_DROP_LENGTH)
              .toArray();
            if (dropCandidates.length === 0) return false;
            event.preventDefault();
            const dropPos = coords?.pos ?? editor.state.selection.from;
            const { images = [], content = [] } = Object.groupBy(dropCandidates, (f) =>
              ALLOWED_TYPES.includes(f.type) ? "images" : "content",
            );
            const loading = createGlobalSpinner(200);
            void loading.wrap(async () => {
              try {
                if (images.length > 0) {
                  await processAndInsertImages(images, editor, dropPos);
                }
                if (content.length > 0) {
                  await processDroppedFiles(editor, content, dropPos);
                }
              } catch (error) {
                rendererLogger.appError("[DropHandler]: Failed to process dropped file:", error);
              }
            });
            return true;
          },
        },
      }),
    ];
  },
});

export { processDroppedFiles };
