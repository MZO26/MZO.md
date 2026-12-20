import { allowAll } from "@electron/mcp/mcp-db";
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

const scopeHint = allowAll
  ? "Read-only access to non-private personal Markdown notes."
  : "Read-only access to personal Markdown notes tagged 'mcp' (notes tagged 'private' are excluded).";

function createServer() {
  const server = new McpServer(
    { name: "mzo-notes-mcp", version: APP_VERSION },
    {
      maxToolInputElements: 10_000,
      instructions:
        `${scopeHint} Follow this strict workflow to keep context usage low:\n` +
        "1. Find ONE note: Use 'search-notes' (FTS5 keyword search, up to 5 hits), 'list-notes' (newest by creation date), or 'list-tasks' (checkbox tasks, substring filter) to pick a single relevant note ID.\n" +
        "2. Outline first: ALWAYS call 'get-note-outline' for that note before calling 'get-note'.\n" +
        "3. Read selectively with 'get-note' (capped at 10,000 chars per call):\n" +
        "   - If the outline has matching headings, pass that heading's 'offset' and 'length' as 'offset' and 'maxChars' (up to 10,000) to read ONLY that section.\n" +
        "   - If the outline has no headings or headings do not reveal the location, call 'get-note' ONCE at offset 0.\n" +
        "   - Never bulk-fetch multiple notes, and never paginate through all offsets unless explicitly asked to read the entire note.\n" +
        "Offsets are valid only while the note is unchanged.",
    },
  );
  server.registerTool(
    "list-notes",
    {
      description:
        "List up to 100 accessible notes (ID, title, created_at, updated_at), ordered newest first by creation date (created_at). " +
        "Use for browsing or getting an overview without a search term. " +
        "Next step: pick the single most relevant note ID and call 'get-note-outline' first—never bulk-fetch notes with 'get-note'. " +
        "For keyword search use 'search-notes'; for checkbox tasks use 'list-tasks'.",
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
        "Fetch Markdown content and metadata (ID, title, created_at, updated_at) of a single accessible note by ID (default and max 10,000 chars per call; supports 'offset' and 'maxChars'). " +
        "Rules: (1) ALWAYS call 'get-note-outline' first and pass a specific heading's 'offset' and 'maxChars' to read only the needed section. " +
        "(2) Only call 'get-note' at offset 0 without a section range if 'get-note-outline' returns no headings or headings do not indicate where the answer is. " +
        "(3) Fetch ONLY one note at a time—never bulk-fetch multiple IDs, and never paginate sequentially through all offsets unless explicitly asked to read the full note.",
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
        "Return the heading structure of a single accessible note (level, text, character offset, section length) without loading the body. " +
        "Identify the note by ID (preferred) or title (case-insensitive exact match; returns the newest note by created_at on duplicate titles). " +
        "ALWAYS call this BEFORE 'get-note', then pass a heading's 'offset' and 'length' as 'offset' and 'maxChars' (max 10,000) to 'get-note' to read only that section.",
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
        "List Markdown checkbox tasks (- [ ] / - [x]) across accessible notes, grouped by note (ID, title, updated_at, URI). " +
        "Ordered with open tasks first, then most recently updated notes; 'limit' caps the number of returned tasks. " +
        "Supports optional filters by note ID, checked state, substring match in task text or note title, and updated_before date (strictly before YYYY-MM-DD); see input schema. " +
        "Next step: only if surrounding note context is needed, call 'get-note-outline' first for one note ID, then read the relevant section with 'get-note'.",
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
        "Search accessible note titles and content using SQLite FTS5 full-text keyword matching (2-100 chars). " +
        "Returns up to 5 relevance-ranked matches with ID, title, and a ~32-token snippet (matches highlighted in **bold**). " +
        "Next step: pick the single best match and call 'get-note-outline' first before reading a section with 'get-note'. " +
        "To browse without keywords use 'list-notes'; for checkbox tasks use 'list-tasks'.",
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
