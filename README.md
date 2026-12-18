<div align="center">
  <img src="media/syncode-logo.svg" alt="Syncode Logo" width="84" height="84" />
  <h1>Syncode</h1>
  <p><strong>Real-Time Collaborative Coding for VS Code</strong></p>
</div>

Syncode is a VS Code extension for collaborative coding inspired by VS Code Live Share.

> **Current Status — Phase 1 (Extension Foundation & UI):**
> This repository currently implements the extension foundation, Activity Bar sidebar UI, commands, local state persistence, and test suite. Room creation, room joining, and remote participants use **local mock preview state** (`workspaceState` / `globalState`). Real authentication, backend APIs, WebSockets, and live CRDT/Yjs document synchronization are intentionally deferred to Phase 2.

---

## Features (Phase 1)

- **Activity Bar & Branded Sidebar (`WebviewView`)**: Custom Syncode Activity Bar icon and dark-themed sidebar with a nonce-restricted Content Security Policy and no external CDNs.
- **Home & Recent Rooms**: Welcome dashboard with **Create Room** and **Join Room** actions, plus a persisted **Recent Rooms** list with empty-state handling.
- **Active Room View**: Displays room name, copyable mock Room ID (`SYNC-XXXX-XXXX`), connection preview banner, role badge, and **Leave Room** action.
- **Participants Panel**: Distinguishes the local developer (`You`) from static mock preview collaborators (`Mock`) with initials avatars, presence indicators, and roles.
- **Shared Workspace Preview**: Lists the currently open `vscode.workspace.workspaceFolders` in the active room view.
- **Status Bar & Logging**: Live status bar item (`Syncode: Idle` / `Syncode: <Room> (Mock)`) and structured `Syncode` `OutputChannel` logging.

---

## Commands

All commands are available from the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`):

| Command ID | Title | Description |
| --- | --- | --- |
| `syncode.openSidebar` | `Syncode: Open Sidebar` | Focuses the Syncode view in the Activity Bar. |
| `syncode.createRoom` | `Syncode: Create Room` | Prompts for room name & optional description and creates a local mock room. |
| `syncode.joinRoom` | `Syncode: Join Room` | Validates a room ID / invitation code and opens a local mock room preview. |
| `syncode.leaveRoom` | `Syncode: Leave Room` | Exits the active mock room (with confirmation if enabled). |
| `syncode.showRoomInfo` | `Syncode: Show Room Information` | Displays room name, ID, owner, status, role, and participant counts. |
| `syncode.openSettings` | `Syncode: Open Settings` | Opens VS Code settings filtered to `syncode.*`. |
| `syncode.helloWorld` | `Hello World` | Starter template command preserved from initialization. |

---

## Extension Settings

This extension contributes the following settings under `syncode`:

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `syncode.displayName` | `string` | `""` | Display name for the local developer (falls back to OS username if empty). |
| `syncode.defaultRoomVisibility` | `"private" \| "invite-only"` | `"invite-only"` | Default visibility preference for newly created rooms. |
| `syncode.confirmOnLeave` | `boolean` | `true` | Prompt for confirmation before leaving a room with local preview state. |
| `syncode.showStatusBarItem` | `boolean` | `true` | Show the Syncode status indicator in the VS Code status bar. |
| `syncode.autoOpenSidebar` | `boolean` | `true` | Automatically open the Syncode sidebar after creating or joining a room. |

---

## Project Structure

```text
media/
  syncode-activitybar.svg       # Activity Bar monochrome icon
  syncode-logo.svg              # Sidebar header logo
src/
  extension.ts                  # Extension activation, lifecycle, command & view registration
  commands/                     # Command Palette & sidebar action handlers
  models/                       # TypeScript interfaces for MockRoom and Participant
  providers/                    # SyncodeViewProvider (WebviewView + message validation)
  services/                     # RoomStateService, SettingsService, StatusBarService
  ui/webview/                   # HTML shell, CSS styles, and client-side webview script
  utils/                        # OutputChannel logger and room/input validators
  test/                         # Mocha + @vscode/test-electron integration & unit tests
```

---

## Requirements

- **VS Code**: `^1.150.0`
- **Node.js** & **npm**

---

## Development & Testing

```bash
# Install dependencies
npm install

# Compile TypeScript to out/
npm run compile

# Run ESLint
npm run lint

# Run VS Code extension test suite (Mocha + @vscode/test-electron)
npm test

# Watch mode for active development
npm run watch
```

To debug interactively, open the project in VS Code and press **`F5`** to launch the **Extension Development Host** (`.vscode/launch.json`).
