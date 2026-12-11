import { app } from "electron";
import path from "node:path";

function getMcpScriptPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "mcp", "mcp.js");
  }
  return path.join(app.getAppPath(), "dist-electron", "main", "mcp.js");
}

function buildMcpConfig(dbPath: string): string {
  const config = {
    mcpServers: {
      "mzo-notes": {
        command: process.execPath,
        args: [getMcpScriptPath()],
        env: {
          ELECTRON_RUN_AS_NODE: "1",
          NOTES_DB_PATH: dbPath,
          APP_VERSION: app.getVersion(),
        },
      },
    },
  };
  return JSON.stringify(config, null, 2);
}

export { buildMcpConfig };
