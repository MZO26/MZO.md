import { withTimeout } from "@electron/helpers";
import { handle } from "@electron/mcp/mcp";
import { db } from "@electron/mcp/mcp-db";
import type { StdioServerHandle } from "@modelcontextprotocol/server/stdio";

const shutdown = { started: false };

async function close(handle: StdioServerHandle, timeoutMs: number) {
  if (shutdown.started) return;
  shutdown.started = true;
  let exitCode = 0;
  try {
    await withTimeout(handle.close(), timeoutMs);
  } catch (error: unknown) {
    console.error("[MCP]: handle.close() failed or timed out:", error);
    exitCode = 1;
  }
  try {
    db.close();
  } catch (error: unknown) {
    console.error("[MCP]: db.close() failed:", error);
    exitCode = 1;
  }
  process.exit(exitCode);
}

const handleShutdown = () => {
  void close(handle, 5000);
};

export { handleShutdown };
