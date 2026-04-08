# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

UIGen is an AI-powered React component generator with live preview. Users describe components in a chat interface, Claude generates code, and a live preview renders it instantly in an iframe. Built with Next.js 15 App Router, React 19, Tailwind CSS v4, Prisma/SQLite, and the Vercel AI SDK.

## Commands

```bash
npm run setup       # First-time setup: install + prisma generate + prisma migrate dev
npm run dev         # Dev server with Turbopack (uses node-compat.cjs for browser API polyfills)
npm run build       # Production build
npm run lint        # ESLint
npm run test        # Vitest
npm run db:reset    # Reset SQLite database
```

To run a single test file:
```bash
npx vitest run src/lib/__tests__/file-system.test.ts
```

## Environment

`.env` requires:
```
ANTHROPIC_API_KEY=...   # If missing, falls back to MockLanguageModel with static templates
JWT_SECRET=...          # Auto-generated if missing
```

## Architecture

### Data Flow

User sends a message → `/api/chat` streams Claude's response → Claude calls tools (`str_replace_editor`, `file_manager`) → tool calls mutate the **Virtual File System** (in-memory, no disk writes) → `FileSystemContext` broadcasts changes → `PreviewFrame` re-renders the iframe (Babel transforms JSX, import maps resolve modules via esm.sh CDN).

### Core Systems

**Virtual File System** (`src/lib/file-system.ts`) — Central state. All generated/edited files live here. Serializes to JSON for database persistence. The VFS root is `/`; every project must have `/App.jsx` as the entry point.

**AI Integration** (`src/app/api/chat/route.ts`, `src/lib/provider.ts`) — Selects Claude or MockLanguageModel based on `ANTHROPIC_API_KEY`. Uses Vercel AI SDK `streamText` with two tools: `str_replace_editor` (patch file content) and `file_manager` (create/delete/move files). On stream finish, saves messages + VFS snapshot to the database.

**Live Preview** (`src/components/preview/PreviewFrame.tsx`, `src/lib/transform/jsx-transformer.ts`) — Renders an iframe with a dynamically built import map. Babel Standalone compiles JSX at runtime. Dependencies (React, React-DOM, Tailwind, Lucide, etc.) are loaded from esm.sh.

**Context Providers** (`src/lib/contexts/`) — Two providers wrap the app:
- `FileSystemContext`: holds VFS state, exposes file CRUD
- `ChatContext`: holds chat messages, handles tool-call execution and routes AI tool results back to the VFS

**Authentication** (`src/lib/auth.ts`, `src/actions/index.ts`) — JWT sessions in an httpOnly cookie (`auth-token`, 7-day expiry). Bcrypt password hashing. Anonymous users work without saving; authenticated users persist projects to SQLite.

### Key Files

| File | Role |
|------|------|
| `src/app/api/chat/route.ts` | Chat API — streams Claude, executes tools |
| `src/lib/file-system.ts` | VirtualFileSystem class |
| `src/lib/provider.ts` | Claude vs. Mock model selection |
| `src/lib/contexts/chat-context.tsx` | Chat state + tool call dispatch |
| `src/lib/contexts/file-system-context.tsx` | VFS state management |
| `src/app/main-content.tsx` | Root layout (resizable panels) |
| `src/components/preview/PreviewFrame.tsx` | iframe live preview |
| `src/lib/transform/jsx-transformer.ts` | Babel + import map generation |
| `src/lib/prompts/generation.tsx` | System prompt for component generation |
| `src/actions/index.ts` | Server actions: signUp, signIn, getUser |
| `prisma/schema.prisma` | User + Project models |

### Component Generation Rules (from system prompt)

- Every project entry point must be `/App.jsx`
- Create `App.jsx` before other files
- Use Tailwind for styling (no inline or hardcoded styles)
- Use `@/` alias for imports between local files
- VFS root is `/` — all paths are absolute from there
