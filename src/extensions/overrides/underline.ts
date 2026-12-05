import { markInputRule, markPasteRule } from "@tiptap/core";
import Underline from "@tiptap/extension-underline";

const UNDERLINE_INPUT_REGEX = /\+\+((?!\s)[^+\n]+(?<!\s))\+\+$/;
const UNDERLINE_PASTE_REGEX = /\+\+((?!\s)[^+\n]+(?<!\s))\+\+/g;
const UNDERLINE_TOKEN_REGEX = /^\+\+((?!\s)[^+\n]+(?<!\s))\+\+/;

const CustomUnderline = Underline.extend({
  addInputRules() {
    return [
      markInputRule({
        find: UNDERLINE_INPUT_REGEX,
        type: this.type,
      }),
    ];
  },
  addPasteRules() {
    return [
      markPasteRule({
        find: UNDERLINE_PASTE_REGEX,
        type: this.type,
      }),
    ];
  },

  markdownTokenName: "underline",

  markdownTokenizer: {
    name: "underline",
    level: "inline",
    start: (src) => src.indexOf("++"),
    tokenize(src, _tokens, lexer) {
      const match = UNDERLINE_TOKEN_REGEX.exec(src);
      if (!match) return undefined;
      const rawText = typeof match[1] === "string" ? match[1].trim() : "";
      if (!rawText) return undefined;
      return {
        type: "underline",
        raw: match[0],
        text: rawText,
        tokens: lexer.inlineTokens(rawText),
      };
    },
  },

  parseMarkdown(token, helpers) {
    const content = helpers.parseInline(token.tokens || []);
    return helpers.applyMark("underline", content);
  },

  renderMarkdown(node, helpers) {
    const content = helpers.renderChildren(node.content || []);
    return content ? `++${content}++` : "";
  },
});

export { CustomUnderline };
