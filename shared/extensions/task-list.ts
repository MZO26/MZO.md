import { TaskItem } from "@tiptap/extension-list";
import { type EditorState, Plugin, PluginKey } from "@tiptap/pm/state";

function assignTaskIds(state: EditorState) {
  const taskItemType = state.schema.nodes["taskItem"];
  if (!taskItemType) return undefined;
  const tr = state.tr;
  let modified = false;
  const seen = new Set<string>();
  state.doc.descendants((node, pos) => {
    if (node.type.spec.code) return false;
    if (node.type === taskItemType) {
      const currentId = node.attrs["id"] as string | null;
      if (node.textContent.trim() && taskItemType.validContent(node.content)) {
        if (!currentId || seen.has(currentId)) {
          const nextId = crypto.randomUUID();
          tr.setNodeAttribute(pos, "id", nextId);
          seen.add(nextId);
          modified = true;
        } else {
          seen.add(currentId);
        }
      }
      return false;
    }
    return !node.isTextblock;
  });
  return modified ? tr.setMeta("addToHistory", false) : undefined;
}

const CustomTaskItem = TaskItem.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute("id"),
        renderHTML: (attributes) => {
          if (!attributes["id"]) return {};
          return { id: attributes["id"] };
        },
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("task-id"),
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((tr) => tr.docChanged)) return undefined;
          return assignTaskIds(newState);
        },
      }),
    ];
  },
});

export { CustomTaskItem };
