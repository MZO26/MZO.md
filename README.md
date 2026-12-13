# MZO.md (Note-App)

A local-first knowledge-base note app for desktop with a focus on Markdown.

Built with Electron, TypeScript, SQLite, and TipTap / ProseMirror.

## Features

- Local-first storage with SQLite
- Search notes with FTS5 (Full-text-search)
- Markdown-focused editing with TipTap / ProseMirror
- Connect and organize notes with links and tags
- Export notes to Markdown, Plain Text, HTML, JSON and PDF
- Import notes from Markdown, Plain Text, HTML and JSON
- Optional read-only MCP server for AI access to 'mcp'-tagged notes

## Stack

- Electron
- TypeScript
- TipTap / ProseMirror
- Vite
- Zod

## Install

Requirements:

- Node.js 20+
- npm 10+

```bash
git clone https://github.com/MZO26/MZO.md.git
cd MZO.md
npm install
```

## Scripts

| Command              | Description               |
| -------------------- | ------------------------- |
| `npm run dev`        | Start development mode    |
| `npm run pack:mac`   | Build macOS app           |
| `npm run pack:win`   | Build Windows app         |
| `npm run pack:linux` | Build Linux app           |
| `npm run typecheck`  | Run TypeScript type check |

## Architecture

### Directory Structure

```text
.
├── electron/       # Main process
├── shared/         # Shared types, constants, schemas
└── src/            # UI, components, settings, styles, state
```

### Data Flow

```mermaid
flowchart TD
    A[Renderer] -- "IPC (invoke / handle)" <--> B[Main Process]
    B --> C[(SQLite Database)]
```

## Bug reports

I'm always looking to improve this project. If you find a bug or have a feature suggestion, please let me know.

## License

MIT
