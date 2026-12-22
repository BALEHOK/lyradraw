# LyraDraw development notes

## First example

Once the editor works, use it to draw its own architecture. Keep the local path active and label the browser and hosted path as future work. The desktop editor will eventually support either session.

```text
    Desktop (Electron)            Web (browser, future)
              │                            │
              └──────────────┬─────────────┘
                             ▼
                  Shared React editor
                       React Flow
                             │
                             ▼
                     Document session
              ┌──────────────┴─────────────┐
              ▼                            ▼
        Local session              Hosted session (future)
         Electron IPC                 HTTP / WebSocket
              │                            │
              ▼                            ▼
        Diagram engine                Diagram engine
           Local MCP                    Hosted MCP
           JSON files                 Server storage
```

Make each engine a system. Enter the local system to see the diagram engine, MCP adapter and JSON storage connected through the session. Returning should restore the overview.

## Implementation boundaries

Keep app code and tests under `src/`. The import rules in `.dependency-cruiser.cjs` define allowed dependencies. Contracts describe documents, commands, sessions and storage. The session owns the live document, applies commands through the core and publishes updates. The editor and MCP use the same session interface. Keep selection, viewport and drag previews in the editor.

Electron main supplies file operations. Read the current JSON on open and replace it on save. Leave syncing to iCloud. Defer conflict handling, accounts, the server and the browser app.

## Verification

- Derive acceptance criteria from the original request. Run `pnpm check` for dependency boundaries.
- Prefer integration tests with real commands, serialization and MCP handlers. Inject in-memory file operations, dialogs and transports. Never read or write real diagram files in integration tests.
- Use Playwright in Google Chrome for editor behavior. Check Electron-specific wiring separately. Inspect screenshots for visual tasks.
- Verify each criterion and report any gaps. Reserve unit tests for isolated algorithms.
