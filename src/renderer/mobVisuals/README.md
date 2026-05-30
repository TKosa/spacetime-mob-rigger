# Mob Visuals

## Standard Path For New Mobs

Use `MobAppearanceSheet` for every new 2D mob.

- Register the mob in `appearanceRegistry.ts` with `makeSheetAppearance(...)`.
- Export one `MobAppearanceSheet` created with `defineMobSpriteSheet(...)`.
- Implement both `idle` and `moving` through the shared `render({ ctx, size, facing, action, phase })` contract.
- Support the standard facings: `north`, `east`, and `south`; west is mirrored from east by `spriteSheets.ts`.
- Tune `drawScale`, `footAnchorRatio`, `cycleSeconds`, and `overscan` in the appearance definition.
- Keep frame caching enabled for normal gameplay; use the settings checkbox only when debugging continuous render behavior.

For body-part creatures, prefer the rigged mob framework in `rigged_mobs/`.
For very simple blobs, slimes, or orbs, a direct `defineMobSpriteSheet` render function is fine.
Both approaches should still produce a `MobAppearanceSheet`.

## Layout

- `procedurally_animated_mobs/`
  - Direct `MobAppearanceSheet` definitions rendered from TypeScript.
  - Examples: `dragonMob.ts`, `bearMob.ts`, `yetiMob.ts`.

- `rigged_mobs/`
  - Rig-driven `MobAppearanceSheet` definitions and shared skeleton/gait tooling.
  - Use this for new articulated mobs.

- `procedural_drawers/`
  - Legacy low-level procedural draw functions keyed by entity type.
  - Includes blob/elemental/sphere drawers and the procedural type registry.
  - Do not add new production mobs here unless they are intentionally tiny fallback/marker visuals.

- Root files
  - `appearanceRegistry.ts`: central runtime selection/wiring of mob appearance sources.
  - `spriteSheets.ts`: sprite-sheet rendering helpers/contracts.
  - `BakedMobSpriteRenderer.ts`: legacy baked 3D/SVG-style sprite pathway.
  - `core.ts`, `index.ts`: public mob visual entry points.

Art assets remain under `frontend/public/visual-assets/mobs`.
