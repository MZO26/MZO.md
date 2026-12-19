import { handleShutdown } from "@electron/mcp/mcp-handler";
import {
  decideErrorMsg,
  formatFtsRequestOutput,
  formatNoteListRequestOutput,
  formatNoteOutlineRequestOutput,
  formatNoteRequestOutput,
  formatNoteTaskRequestOutput,
} from "@electron/mcp/mcp-helper";
import {
  getById,
  getNoteOutline,
  listAvailableNotes,
  listTasks,
  queryFts,
} from "@electron/mcp/mcp-tools";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { AppErrorCode } from "@shared/errors";
import {
  MCPGetNoteInputSchema,
  MCPListNotesInputSchema,
  MCPNoteOutlineInputSchema,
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
        "Long notes are truncated at 'maxChars' (default 15,000); use 'offset' to read further. " +
        "For a long note, call 'get-note-outline' first: it lists the headings with offset and length, " +
        "which you can pass to 'get-note' as 'offset' and 'maxChars' to read a single section. " +
        "Offsets are only valid while the note is unchanged. " +
        "Use 'list-tasks' to see checkbox tasks across notes, optionally filtered by checked state or text.",
    },
  );
  server.registerTool(
    "list-notes",
    {
      description:
        "List up to 100 notes (ID, title, created_at, updated_at), ordered by most recently updated. Use for browsing or getting an overview; use search for keyword queries and get-note to read full content. " +
        "For long notes, check get-note-outline first",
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
        "Fetch the full Markdown content and metadata of a single note by its ID. Use after finding a relevant note ID via search, list, or task tools " +
        "For long notes, check get-note-outline first",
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
    "get-note-outline",
    {
      description:
        "Lists the headings of one note (level, text, character offset) in document order, " +
        "without loading the note body. Use it to see the structure of a long note before " +
        "reading parts of it with get-note. Identify the note by id (preferred) or exact title.",
      inputSchema: MCPNoteOutlineInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => {
      try {
        const request = getNoteOutline(input);
        if (!request.success) {
          console.error("[MCP]: get-note-outline failed:", request.error);
          return {
            content: [{ type: "text", text: decideErrorMsg(request) }],
            isError: true,
          };
        }
        return {
          content: [{ type: "text", text: formatNoteOutlineRequestOutput(request.data) }],
        };
      } catch (error: unknown) {
        console.error("[MCP]: get-note-outline threw:", error);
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
        "Lists checkbox tasks (- [ ] / - [x]) across notes, grouped by note with id, title, " +
        "last update and note URI. Open tasks come first, then newest notes. " +
        "Optional filters: id (only tasks of this note), task_checked (true = done, false = open), " +
        "query (text match in the task or note title, 2-100 characters), " +
        "updated_before (only notes last updated before this date, YYYY-MM-DD, local time), " +
        "limit (1-100, default 50). " +
        "Use the note id with get-note or get-note-outline to read the note.",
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
        "Searches note titles and content for a text (case-insensitive substring, 2-100 characters) " +
        "and returns up to 10 matching notes with id, title and short snippets around the match. " +
        "Use it to find notes by topic, then read one with get-note using its id. " +
        "To browse notes without a search term, use list-notes.",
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
