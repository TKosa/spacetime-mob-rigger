# Rigged Mobs

This folder contains the shared rig framework and rig-driven mob implementations.

Use this path for new articulated mobs. Rigged mobs still export a normal
`MobAppearanceSheet`, so runtime rendering, frame caching, icon rendering,
facing selection, culling, and foot anchoring stay identical to direct
sprite-sheet mobs.

## Layout

- `mobs/` — rigged mob appearances (for example `goblinMob.ts`, `totemGolemMob.ts`)
- `rigs/` — shared rig runtime/helpers (`biped.ts`, `gaits.ts`) and debug sheet script (`_debugSheet.ts`)
- `mob-rig-debug.html` — standalone page for frame-by-frame rig inspection

## Debug Page

Open:

- `/src/renderer/mobVisuals/rigged_mobs/mob-rig-debug.html`

Legacy path `/mob-rig-debug.html` redirects to this location.

## Shared Facing Tuning

Common facing-specific pose tuning lives in:

- `rigs/gaits.ts` (`tuneBipedPoseForFacing`)

Use mob-specific depth overrides only for intentional silhouette/layering decisions.

## Authoring Rules

- Keep part geometry in mob-local files under `mobs/`.
- Reuse `computeBipedActionPose` and facing tuning when the creature is bipedal.
- Add custom gaits only when the default idle/moving pose is structurally wrong for the body.
- Keep `footAnchorRatio` accurate; labels, culling, and tile alignment depend on it.
- Prefer changes in rig data and part renderers over post-render canvas transforms.
