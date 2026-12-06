import { Extension, type JSONContent } from "@tiptap/core";
import Heading from "@tiptap/extension-heading";
import { type EditorState, Plugin, PluginKey } from "@tiptap/pm/state";

function assignHeadingIds(state: EditorState) {
  const headingType = state.schema.nodes["heading"];
  if (!headingType) return undefined;
  const tr = state.tr;
  let modified = false as boolean;
  state.doc.descendants((node, pos) => {
    if (node.type === headingType) {
      if (node.textContent.trim() && !node.attrs["id"] && headingType.validContent(node.content)) {
        tr.setNodeAttribute(pos, "id", crypto.randomUUID());
        modified = true;
      }
      return false;
    }
    return !node.isTextblock;
  });
  return modified ? tr : undefined;
}

const CustomHeading = Heading.extend({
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
        key: new PluginKey("heading-id"),
        appendTransaction: (transactions, _oldState, newState) => {
          if (!transactions.some((tr) => tr.docChanged)) return undefined;
          return assignHeadingIds(newState);
        },
      }),
    ];
  },
});

const TitleEnforcer = Extension.create({
  priority: 50,
  name: "title-enforcer",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("title-enforcer"),
        appendTransaction(_, oldState, newState) {
          if (oldState.doc === newState.doc) return null;
          const firstNode = newState.doc.firstChild;
          const headingType = newState.schema.nodes["heading"];
          const paragraphType = newState.schema.nodes["paragraph"];
          if (!firstNode || !headingType) return null;
          if (firstNode.type !== headingType) {
            const tr = newState.tr.setMeta("addToHistory", false);
            const isEmptyParagraph =
              firstNode.type === paragraphType && firstNode.content.size === 0;
            if (isEmptyParagraph) {
              tr.setNodeMarkup(0, headingType, { level: 1 });
            } else {
              tr.insert(0, headingType.create({ level: 1 }));
            }
            return tr;
          }
          return null;
        },
      }),
    ];
  },
});

function addHeadingToDoc(doc: JSONContent, titleText: string): JSONContent {
  if (!titleText) return doc;
  const content = [...(doc.content || [])];
  const headingNode = {
    type: "heading",
    attrs: { level: 1 },
    content: [{ type: "text", text: titleText }],
  };
  if (content[0]?.type === "heading") {
    content[0] = headingNode;
  } else {
    content.unshift(headingNode);
  }
  return { ...doc, content };
}

export { addHeadingToDoc, assignHeadingIds, CustomHeading, TitleEnforcer };
