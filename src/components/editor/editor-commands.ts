import {
  appEvents,
  type CommandEventMap,
  type EditorEventStrings,
  type ListenerMap,
} from "@/api/event-emitter";
import { type CalloutType } from "@/extensions/callouts";
import { toggleSingleCodeBlock } from "@/extensions/overrides/codeblock/codeblock-handler";
import { promptImageUpload } from "@/extensions/overrides/image/image";
import { openMathDialog } from "@/extensions/overrides/mathematics/mathematics-dialog";
import { keysOf } from "@/state/state";
import { CALLOUT_LABELS } from "@/utils/constants";
import type { Action } from "@/utils/types";
import { EDITOR_EVENTS } from "@shared/shared-constants";
import type { AppEvent, EditorCommands } from "@shared/shared-types";
import { type Editor } from "@tiptap/core";

const editorCommands: Record<EditorEventStrings, EditorCommands> = {
  "editor:undo": {
    run: (editor) => editor.chain().focus().undo().run(),
    isDisabled: (editor) => !editor.can().undo(),
    label: "UNDO",
  },
  "editor:redo": {
    run: (editor) => editor.chain().focus().redo().run(),
    isDisabled: (editor) => !editor.can().redo(),
    label: "REDO",
  },
  "editor:bold": {
    run: (editor) => editor.chain().focus().toggleBold().run(),
    isActive: (editor) => editor.isActive("bold"),
    label: "BOLD",
  },
  "editor:italic": {
    run: (editor) => editor.chain().focus().toggleItalic().run(),
    isActive: (editor) => editor.isActive("italic"),
    label: "ITALIC",
  },
  "editor:strike": {
    run: (editor) => editor.chain().focus().toggleStrike().run(),
    isActive: (editor) => editor.isActive("strike"),
    label: "STRIKE",
  },
  "editor:underline": {
    run: (editor) => editor.chain().focus().toggleUnderline().run(),
    isActive: (editor) => editor.isActive("underline"),
    label: "UNDERLINE",
  },
  "editor:highlight": {
    run: (editor) => editor.chain().focus().toggleHighlight().run(),
    isActive: (editor) => editor.isActive("highlight"),
    label: "HIGHLIGHT",
  },
  "editor:math-inline": {
    run: toggleMathInline,
    isActive: (editor) => editor.isActive("inlineMath"),
    label: "MATH_INLINE",
  },
  "editor:heading1": {
    run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
    isActive: (editor) => editor.isActive("heading", { level: 1 }),
    label: "HEADING1",
  },
  "editor:heading2": {
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    isActive: (editor) => editor.isActive("heading", { level: 2 }),
    label: "HEADING2",
  },
  "editor:heading3": {
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    isActive: (editor) => editor.isActive("heading", { level: 3 }),
    label: "HEADING3",
  },
  "editor:bullet-list": {
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
    isActive: (editor) => editor.isActive("bulletList"),
    label: "BULLET_LIST",
  },
  "editor:ordered-list": {
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    isActive: (editor) => editor.isActive("orderedList"),
    label: "ORDERED_LIST",
  },
  "editor:task-list": {
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
    isActive: (editor) => editor.isActive("taskList"),
    label: "TASK_LIST",
  },
  "editor:block-quote": {
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
    isActive: (editor) => editor.isActive("blockquote"),
    label: "BLOCK_QUOTE",
  },
  "editor:inline-code": {
    run: (editor) => editor.chain().focus().toggleCode().run(),
    isActive: (editor) => editor.isActive("code"),
    label: "INLINE_CODE",
  },
  "editor:code-block": {
    run: (editor) => toggleSingleCodeBlock(editor),
    isActive: (editor) => editor.isActive("codeBlock"),
    label: "CODE_BLOCK",
  },
  "editor:math-block": {
    run: toggleMathBlock,
    isActive: (editor) => editor.isActive("blockMath"),
    label: "MATH_BLOCK",
  },
  "editor:horizontal-rule": {
    run: (editor) => editor.chain().focus().setHorizontalRule().run(),
    isActive: (editor) => editor.isActive("hr"),
    label: "HORIZONTAL_RULE",
  },
  "editor:link": {
    run: toggleLink,
    isActive: (editor) => editor.isActive("link"),
    label: "LINK",
  },
  "editor:image": {
    run: (editor) => setImageUploadPrompt(editor),
    isActive: (editor) => editor.isActive("image"),
    label: "IMAGE",
  },
  "editor:table": {
    run: (editor) =>
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    isActive: (editor) => editor.isActive("table"),
    label: "TABLE",
  },
  "editor:callout-note": setCallout("note"),
  "editor:callout-tip": setCallout("tip"),
  "editor:callout-warning": setCallout("warning"),
  "editor:callout-danger": setCallout("danger"),
  "editor:callout-info": setCallout("info"),
  "editor:mermaid-block": {
    run: (editor: Editor) => {
      return editor.chain().focus().toggleCodeBlock({ language: "mermaid" }).run();
    },
    isActive: (editor: Editor) => editor.isActive("codeBlock", { language: "mermaid" }),
    label: "MERMAID_BlOCK",
  },
};

function registerCommands(editor: Editor, commands: Record<EditorEventStrings, EditorCommands>) {
  const listenerMap: ListenerMap<CommandEventMap> = {};
  for (const key of keysOf(commands)) {
    const cmd = commands[key];
    listenerMap[key] = () => {
      if (cmd.isDisabled?.(editor)) return;
      void cmd.run(editor);
    };
  }
  return appEvents.onMany(listenerMap);
}

function isEditorCommand(action: AppEvent): action is EditorEventStrings {
  return action in editorCommands && !Object.hasOwn(EDITOR_EVENTS, action);
}

function getCommandState(editor: Editor, action: Action["action"]) {
  if (!isEditorCommand(action)) {
    return { isActive: false, isDisabled: false };
  }
  const cmd = editorCommands[action];
  return {
    isActive: cmd.isActive?.(editor) ?? false,
    isDisabled: cmd.isDisabled?.(editor) ?? false,
  };
}

async function toggleMathInline(editor: Editor) {
  const { from, to, empty } = editor.state.selection;
  const selectedText = empty ? "" : editor.state.doc.textBetween(from, to, "");
  await openMathDialog(editor, {
    mode: "insert",
    type: "inline",
    initialValue: selectedText,
  });
  return true;
}

function setCallout(callout: CalloutType) {
  return {
    run: (editor: Editor) => {
      return editor.chain().focus().toggleCallout({ type: callout }).run();
    },
    isActive: (editor: Editor) => editor.isActive("callout", { type: callout }),
    label: CALLOUT_LABELS[callout],
  };
}

async function toggleMathBlock(editor: Editor) {
  await openMathDialog(editor, {
    mode: "insert",
    type: "block",
    initialValue: "",
  });
  return true;
}

function toggleLink(editor: Editor) {
  if (editor.isActive("link")) {
    return editor.chain().focus().extendMarkRange("link").unsetLink().run();
  }
  return editor.chain().focus().setLink({ href: "" }).run();
}

function setImageUploadPrompt(editor: Editor) {
  promptImageUpload(editor);
  return true;
}

export { editorCommands, getCommandState, registerCommands };
