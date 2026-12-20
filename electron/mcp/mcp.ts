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
        "Read-only access to personal Markdown notes. Follow this workflow to keep context usage low:\n" +
        "1. Discover: Use 'search-notes' for keyword lookups, 'list-notes' to browse recent notes, or 'list-tasks' to find checkbox tasks.\n" +
        "2. Pick one: Check each note's character length and select only the single most relevant ID—never bulk-fetch multiple notes.\n" +
        "3. Navigate long notes (>10,000 chars): Call 'get-note-outline' first to get headings with 'offset' and 'length'.\n" +
        "4. Read: Call 'get-note' with the note ID. For long notes, pass 'offset' and 'maxChars' from the outline to read only the needed section. " +
        "Offsets are valid only while the note is unchanged.",
    },
  );
  server.registerTool(
    "list-notes",
    {
      description:
        "List up to 100 notes ordered by most recently updated (ID, title, character length, created_at, updated_at). " +
        "Use for browsing or getting an overview without a search term. " +
        "Next step: call 'get-note' for short notes (<=10,000 chars) or 'get-note-outline' first for long notes (>10,000 chars). " +
        "For keyword lookups use 'search-notes'; for checkboxes use 'list-tasks'.",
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
        "Fetch Markdown content and metadata of a single note by ID (capped at 15,000 chars per call; supports offset). " +
        "Rules: (1) Open ONLY the single most relevant note from search/list results—never fetch multiple notes in bulk. " +
        "(2) For notes longer than 15,000 chars, call get-note-outline first and read only the needed offset range. " +
        "(3) Do NOT paginate sequentially through all offsets unless explicitly asked to read the entire document.",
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
        "Return the heading structure of a single note (level, text, character offset, section length) without loading the body. " +
        "Identify the note by ID (preferred) or exact title. " +
        "Always call this BEFORE 'get-note' for notes >10,000 chars, then pass a heading's 'offset' and 'length' as 'offset' and 'maxChars' to 'get-note' to read only that section.",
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
        "List Markdown checkbox tasks (- [ ] / - [x]) across notes, grouped by note (ID, title, updated_at, URI). " +
        "Open tasks appear first, then newest notes. Supports optional filtering by note ID, checked state, keyword, date, and limit (see input schema). " +
        "Next step: pass a returned note ID to 'get-note' or 'get-note-outline' only if surrounding note context is needed.",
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
        "Search note titles and content using full-text keyword matching (FTS5, 2-100 chars). " +
        "Returns up to 5 ranked matches with ID, title, character length, and context snippets. " +
        "Next step: pick the single best match and call 'get-note' (<=10,000 chars) or 'get-note-outline' (>10,000 chars). " +
        "To browse without keywords use 'list-notes'; for checkboxes use 'list-tasks'.",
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
