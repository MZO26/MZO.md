import { Mark, markInputRule, markPasteRule, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    subscript: {
      setSubscript: () => ReturnType;
      toggleSubscript: () => ReturnType;
      unsetSubscript: () => ReturnType;
    };
    superscript: {
      setSuperscript: () => ReturnType;
      toggleSuperscript: () => ReturnType;
      unsetSuperscript: () => ReturnType;
    };
  }
}

const SUBSCRIPT_INPUT_REGEX = /(?<!~)~([^~\s]+)~$/;
const SUBSCRIPT_PASTE_REGEX = /(?<!~)~([^~\s]+)~(?!~)/g;
const SUBSCRIPT_TOKEN_REGEX = /^~([^~\s]+)~(?!~)/;
const SUPERSCRIPT_INPUT_REGEX = /(?<![\^\[])\^([^\^\s]+)\^$/;
const SUPERSCRIPT_PASTE_REGEX = /(?<![\^\[])\^([^\^\s]+)\^(?!\^)/g;
const SUPERSCRIPT_TOKEN_REGEX = /^\^([^\^\s]+)\^(?!\^)/;
const SUBSCRIPT_START_REGEX = /(?<!~)~(?!~)/;
const SUPERSCRIPT_START_REGEX = /(?<![\^\[])\^(?!\^)/;

export const Subscript = Mark.create({
  name: "subscript",
  priority: 150,
  excludes: "superscript",
  inclusive: false,
  exitable: true,

  parseHTML() {
    return [
      { tag: "sub" },
      {
        style: "vertical-align",
        getAttrs: (value) => (value === "sub" ? null : false),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["sub", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setSubscript:
        () =>
        ({ commands }) =>
          commands.setMark(this.name),
      toggleSubscript:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
      unsetSubscript:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-,": () => this.editor.commands.toggleSubscript(),
      "Mod-Shift-;": () => this.editor.commands.toggleSubscript(),
    };
  },

  addInputRules() {
    return [
      markInputRule({
        find: SUBSCRIPT_INPUT_REGEX,
        type: this.type,
      }),
    ];
  },

  addPasteRules() {
    return [
      markPasteRule({
        find: SUBSCRIPT_PASTE_REGEX,
        type: this.type,
      }),
    ];
  },

  markdownTokenizer: {
    name: "subscript",
    level: "inline",
    start: (src) => src.search(SUBSCRIPT_START_REGEX),
    tokenize(src, _tokens, lexer) {
      const match = SUBSCRIPT_TOKEN_REGEX.exec(src);
      if (!match) return undefined;
      const text = match[1];
      if (typeof text !== "string") return undefined;
      return {
        type: "subscript",
        raw: match[0],
        text,
        tokens: lexer.inlineTokens(text),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const content = helpers.parseInline(token.tokens || []);
    return helpers.applyMark("subscript", content);
  },

  renderMarkdown(node, helpers) {
    const content = helpers.renderChildren(node.content || []);
    if (!content) return "";
    return /\s/.test(content) ? content : `~${content}~`;
  },
});

export const Superscript = Mark.create({
  name: "superscript",
  priority: 150,
  excludes: "subscript",
  inclusive: false,
  exitable: true,

  parseHTML() {
    return [
      { tag: "sup" },
      {
        style: "vertical-align",
        getAttrs: (value) => (value === "super" ? null : false),
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ["sup", mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setSuperscript:
        () =>
        ({ commands }) =>
          commands.setMark(this.name),
      toggleSuperscript:
        () =>
        ({ commands }) =>
          commands.toggleMark(this.name),
      unsetSuperscript:
        () =>
        ({ commands }) =>
          commands.unsetMark(this.name),
    };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-Shift-.": () => this.editor.commands.toggleSuperscript(),
      "Mod-Shift-:": () => this.editor.commands.toggleSuperscript(),
    };
  },

  addInputRules() {
    return [
      markInputRule({
        find: SUPERSCRIPT_INPUT_REGEX,
        type: this.type,
      }),
    ];
  },

  addPasteRules() {
    return [
      markPasteRule({
        find: SUPERSCRIPT_PASTE_REGEX,
        type: this.type,
      }),
    ];
  },

  markdownTokenizer: {
    name: "superscript",
    level: "inline",
    start: (src) => src.search(SUPERSCRIPT_START_REGEX),
    tokenize(src, _tokens, lexer) {
      const match = SUPERSCRIPT_TOKEN_REGEX.exec(src);
      if (!match) return undefined;
      const text = match[1];
      if (typeof text !== "string") return undefined;
      return {
        type: "superscript",
        raw: match[0],
        text,
        tokens: lexer.inlineTokens(text),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const content = helpers.parseInline(token.tokens || []);
    return helpers.applyMark("superscript", content);
  },

  renderMarkdown(node, helpers) {
    const content = helpers.renderChildren(node.content || []);
    if (!content) return "";
    return /\s/.test(content) ? content : `^${content}^`;
  },
});
