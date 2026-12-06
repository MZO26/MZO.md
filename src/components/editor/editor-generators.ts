import { getCachedEditorExtensions } from "@/components/editor/editor-actions";
import { isNoteID, type Id } from "@shared/schemas/note-schema";
import { UNTITLED } from "@shared/shared-constants";
import {
  getSchema,
  getText,
  type Extensions,
  type JSONContent,
  type TextSerializer,
} from "@tiptap/core";
import { Node as PMNode } from "@tiptap/pm/model";

const textSerializers: Record<string, TextSerializer> = {
  hardBreak: () => " ",
  wikilink: ({ node }) => ` ${node.attrs["title"] ?? ""} `,
  noteTag: ({ node }) => ` ${node.attrs["label"] ?? node.attrs["id"] ?? ""} `,
  image: ({ node }) => ` ${node.attrs["alt"] ?? ""} `,
};

const textOptions = {
  blockSeparator: " ",
  textSerializers,
};

function createTextExtractor(extensions: Extensions) {
  const schema = getSchema(extensions);
  return function extractText(doc: JSONContent) {
    const node = PMNode.fromJSON(schema, doc);
    return getText(node, textOptions).replace(/\s+/g, " ").trim();
  };
}

const extractText = createTextExtractor(getCachedEditorExtensions());

function walkDoc(doc: PMNode) {
  const links = new Set<Id>();
  const tags = new Set<string>();
  const images = new Set<string>();
  doc.descendants((node) => {
    switch (node.type.name) {
      case "wikilink": {
        const id = node.attrs["id"];
        if (typeof id === "string" && isNoteID(id)) {
          links.add(id);
        }
        break;
      }
      case "noteTag": {
        const name = node.attrs["id"];
        if (typeof name === "string") {
          const normalized = name.trim().toLowerCase();
          if (normalized.length > 0 && normalized.length <= 100) {
            tags.add(normalized);
          }
        }
        break;
      }
      case "image": {
        const src = node.attrs["src"];
        if (typeof src === "string" && src.startsWith("appimg:///")) {
          const hash = src.slice("appimg:///".length).trim();
          if (hash.length > 0) images.add(hash);
        }
        break;
      }
    }
  });
  return {
    links: Array.from(links),
    tags: Array.from(tags),
    images: Array.from(images),
  };
}

function createDocWalker(extensions: Extensions) {
  const schema = getSchema(extensions);
  return (doc: JSONContent) => walkDoc(PMNode.fromJSON(schema, doc));
}

const docWalker = createDocWalker(getCachedEditorExtensions());

function textConverter(plainText: string) {
  const cleanText = plainText.trim();
  if (!cleanText) return undefined;
  return cleanText.split(/\r?\n/).reduce<JSONContent[]>((acc, rawLine) => {
    const line = rawLine.trim();
    if (line !== "") {
      acc.push({
        type: "paragraph",
        content: [{ type: "text", text: line }],
      });
    }
    return acc;
  }, []);
}

function titleGenerator(doc: JSONContent) {
  if (!Array.isArray(doc.content) || doc.content.length === 0) {
    return UNTITLED;
  }
  const topBlocks = doc.content.slice(0, 3);
  const firstHeading = topBlocks.find((block) => block.type === "heading");
  if (firstHeading) {
    const text = extractText(firstHeading).trim();
    if (text) return truncateTitle(text);
  }
  const firstParagraph = topBlocks.find((block) => block.type === "paragraph");
  if (firstParagraph) {
    const text = extractText(firstParagraph).trim();
    if (text) {
      const firstSentence = text.split(/[.?!]/)[0]?.trim();
      if (firstSentence) return truncateTitle(firstSentence);
    }
  }
  return UNTITLED;
}

function truncateTitle(text: string, maxLength: number = 50) {
  if (text.length <= maxLength) return text;
  const targetLength = maxLength - 3;
  const slice = text.slice(0, targetLength);
  const lastSpace = slice.lastIndexOf(" ");
  const safeText = lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
  return safeText.replace(/[.,:;!\-?]+$/, "").trim() + "...";
}

function snippetGenerator(doc: JSONContent) {
  if (!Array.isArray(doc.content) || doc.content.length === 0) {
    return "";
  }
  let snippet = "";
  let skippedTitle = false;
  for (const block of doc.content) {
    if (block.type !== "paragraph" && block.type !== "heading") continue;
    const text = extractText(block).trim();
    if (!text) continue;
    if (!skippedTitle) {
      skippedTitle = true;
      continue;
    }
    snippet += (snippet.length > 0 ? " " : "") + text;
    if (snippet.length >= 100) break;
  }
  const cleaned = snippet.replace(/\s+/g, " ").trim();
  return cleaned.length > 100 ? cleaned.slice(0, 97) + "..." : cleaned;
}

export { docWalker, extractText, snippetGenerator, textConverter, titleGenerator, truncateTitle };
