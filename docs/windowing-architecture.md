# Windowing Architecture

## Purpose
The windowing system centralizes draggable/resizable behavior, persistence, and lifecycle state for all UI windows.

## Ownership Split
- `windowing/WindowRegistry.ts`: runtime behavior and lifecycle.
- `windowing/WindowPersistence.ts`: scoped localStorage load/save.
- Window consumers (`ChatBox`, `PlayerInventory`, etc.): window-specific content and interactions.

## Persisted Model
Each window stores:
- `position`: `{ x, y }`
- `size`: `{ width, height }`
- `extras`: arbitrary per-window payload, plus standardized defaults:
  - `windowState`: `'open' | 'minimized' | 'closed'`
  - `activeTab`: `string`

Persistence key format:
- `ui.windowState.<userScope>.<windowId>`

If no `userScope` is set:
- reads return defaults
- writes are ignored

## User Scope Lifecycle
1. App startup sets scope to `null`.
2. After login, app sets scope to user id/username.
3. Registry `rehydrateAll()` reapplies persisted state/extras for all registered windows.

## Defaults
- `chat-box.*` and `minimap.*` default to `open`.
- all other windows default to `closed`.

## Consumer Guidelines
1. Register once with a stable `windowId`.
2. Keep window geometry/state persistence in registry, not ad-hoc localStorage.
3. Persist per-window metadata in `extras` only.
4. Use `setActiveTab()` whenever tab changes.
5. Use `setWindowState('open'|'minimized'|'closed')` for visibility/minimize flow.

## Debounced State Change
- `onStateChange` is available for consumers.
- default debounce: `500ms`.

