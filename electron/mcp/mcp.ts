import { handleShutdown } from "@electron/mcp/mcp-handler";
import {
  decideErrorMsg,
  formatFtsRequestOutput,
  formatNoteListRequestOutput,
  formatNoteRequestOutput,
  formatNoteTaskRequestOutput,
} from "@electron/mcp/mcp-helper";
import { getById, listAvailableNotes, listTasks, queryFts } from "@electron/mcp/mcp-tools";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { AppErrorCode } from "@shared/errors";
import {
  MCPGetNoteInputSchema,
  MCPListNotesInputSchema,
  MCPSearchNotesInputSchema,
  MCPTasksInputSchema,
} from "@shared/schemas/mcp-schema";

const APP_VERSION = process.env["APP_VERSION"]?.trim() || "0.0.0";

function createServer() {
  const server = new McpServer(
    { name: "mzo-notes-mcp", version: APP_VERSION },
    {
      maxToolInputElements: 10_000,
      instructions:
        "Read-only access to personal Markdown notes. " +
        "Use 'search-notes' for keyword lookups or 'list-notes' to browse available notes, " +
        "then call 'get-note' with the returned ID to read the content. " +
        "Long notes are truncated at 'maxChars' (default 15,000); use 'offset' to read further.",
    },
  );
  server.registerTool(
    "list-notes",
    {
      description:
        "List up to 100 notes (ID, title, created_at), ordered by most recently updated. Use for browsing or getting an overview; use search for keyword queries and get-note to read full content.",
      inputSchema: MCPListNotesInputSchema,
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
      description:
        "Fetch the full Markdown content and metadata of a single note by its ID. Use after finding a relevant note ID via search, list, or task tools.",
      inputSchema: MCPGetNoteInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => {
      try {
        const request = getById(input);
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
    "list-tasks",
    {
      description:
        "List tasks filtered by checked status, text match (between 2 and 100 characters), and updated_before date.",
      inputSchema: MCPTasksInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => {
      try {
        const request = listTasks(input);
        if (!request.success) {
          console.error("[MCP]: list-tasks failed:", request.error);
          return {
            content: [{ type: "text", text: decideErrorMsg(request) }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: formatNoteTaskRequestOutput(request.data) }],
        };
      } catch (error: unknown) {
        console.error("[MCP]: list-tasks threw:", error);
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
        "Search notes and get contextual snippets (Limited to 10 results). Query should be greater than 2 characters and smaller than 100.",
      inputSchema: MCPSearchNotesInputSchema,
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
