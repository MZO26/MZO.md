import { handleShutdown } from "@electron/mcp/mcp-handler";
import {
  decideErrorMsg,
  DEFAULT_MAX_CHARS,
  formatFtsRequestOutput,
  formatNoteListRequestOutput,
  formatNoteRequestOutput,
} from "@electron/mcp/mcp-helper";
import { getById, listAvailableNotes, queryFts } from "@electron/mcp/mcp-tools";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { AppErrorCode } from "@shared/errors";
import { IdSchema } from "@shared/schemas/note-schema";
import { MAX_SEARCH_LENGTH, MIN_SEARCH_LENGTH } from "@shared/shared-constants";
import z from "zod";

const APP_VERSION = process.env["APP_VERSION"]?.trim() || "0.0.0";

function createServer() {
  const server = new McpServer(
    { name: "mzo-notes-mcp", version: APP_VERSION },
    {
      maxToolInputElements: 10_000,
      instructions:
        "Read-only access to personal Markdown notes tagged with 'mcp'. " +
        "Use 'search-notes' for keyword lookups or 'list-notes' to browse available notes, " +
        "then call 'get-note' with the returned ID to read the content. " +
        "Long notes are truncated at 'maxChars' (default 15,000); use 'offset' to read further.",
    },
  );
  server.registerTool(
    "list-notes",
    {
      description:
        "List top 100 notes with their id, title and created_at timestamp. Only returns notes tagged with 'mcp'",
      inputSchema: z.object({
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(20)
          .describe("Maximum number of notes to return (1-100)."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ limit }) => {
      try {
        const request = listAvailableNotes({ limit });
        if (!request.success) {
          console.error("[MCP]: list-notes failed:", request.error);
          return {
            content: [{ type: "text", text: decideErrorMsg(request) }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: formatNoteListRequestOutput(request.data) }],
        };
      } catch (error: unknown) {
        console.error("[MCP]: list-notes threw:", error);
        return {
          content: [
            {
              type: "text",
              text: decideErrorMsg({ success: false, error: AppErrorCode.DBError }),
            },
          ],
          isError: true,
        };
      }
    },
  );
  server.registerTool(
    "get-note",
    {
      description: "Get a specific note as markdown. Only returns notes tagged with 'mcp'",
      inputSchema: z
        .object({
          id: IdSchema.optional().describe(
            "Note ID (preferred, e.g. from list-notes or search-notes)",
          ),
          title: z
            .string()
            .min(1)
            .max(50)
            .optional()
            .describe("Exact title of the note (fallback if ID is unknown)"),
          offset: z
            .number()
            .int()
            .min(0)
            .default(0)
            .describe("Character offset to start reading from (default: 0)."),
          maxChars: z
            .number()
            .int()
            .min(1000)
            .max(50_000)
            .default(DEFAULT_MAX_CHARS)
            .describe("Maximum characters to return (1000-50000, default: 15000)."),
        })
        .refine((v) => v.id !== undefined || v.title !== undefined, {
          message: "Provide either 'id' or 'title'.",
        }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ id, title, offset, maxChars }) => {
      try {
        const request = getById({ id, title, offset, maxChars });
        if (!request.success) {
          console.error("[MCP]: get-note failed:", request.error);
          return {
            content: [{ type: "text", text: decideErrorMsg(request) }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: formatNoteRequestOutput(request.data) }],
        };
      } catch (error: unknown) {
        console.error("[MCP]: get-note threw:", error);
        return {
          content: [
            {
              type: "text",
              text: decideErrorMsg({ success: false, error: AppErrorCode.DBError }),
            },
          ],
          isError: true,
        };
      }
    },
  );
  server.registerTool(
    "search-notes",
    {
      description:
        "Search notes and get contextual snippets (Limited to 5 results). Query should be greater than 2 characters and smaller than 100. Only returns notes tagged with 'mcp'",
      inputSchema: z.object({
        query: z
          .string()
          .trim()
          .min(MIN_SEARCH_LENGTH)
          .max(MAX_SEARCH_LENGTH)
          .describe("Search in content of notes"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ query }) => {
      try {
        const request = queryFts(query);
        if (!request.success) {
          console.error("[MCP]: search-notes failed:", request.error);
          return {
            content: [{ type: "text", text: decideErrorMsg(request) }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: formatFtsRequestOutput(request.data) }],
        };
      } catch (error: unknown) {
        console.error("[MCP]: search-notes threw:", error);
        return {
          content: [
            {
              type: "text",
              text: decideErrorMsg({ success: false, error: AppErrorCode.DBError }),
            },
          ],
          isError: true,
        };
      }
    },
  );
  return server;
}

export const handle = serveStdio(() => createServer());
console.error("[MCP]: MCP Server running on stdio");

process.once("SIGINT", handleShutdown);
process.once("SIGTERM", handleShutdown);
process.stdin.once("close", handleShutdown);
