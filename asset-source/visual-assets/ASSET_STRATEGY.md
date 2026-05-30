# Visual Asset Strategy

This folder is the source of truth for browser-delivered game visuals. The goal is a practical solo-dev pipeline: consistent style, predictable runtime cost, and asset rules that are simple enough to keep using.

## House Rules

1. Terrain is PNG atlas-first.
2. In-world objects should become PNG sprites or PNG atlases unless they are very simple symbolic SVGs.
3. Characters should use one primary runtime format: PNG sprite sheets or layered PNG parts.
4. SVG is mainly for UI icons, item symbols, and simple flat glyphs.
5. Procedural drawing is for systems: shadows, rings, highlights, particles, hit flashes, cooldown arcs, debug overlays.
6. Every runtime asset should have a manifest entry. Avoid ad hoc public paths in renderer code.
7. Load assets by current map, biome, mob set, and UI context. Do not front-load the whole art library.
8. Missing assets should be obvious in development: render a magenta checker placeholder with the missing asset id.
9. Prefer category-level format rules over per-asset exceptions. Exceptions are what cause style drift.

Recommended default:

```text
Terrain:    PNG atlases
Objects:    PNG atlases for in-world props, SVG only for simple symbolic props
Characters: PNG sprite sheets or layered PNG sprites
VFX:        procedural motion plus small PNG particles
UI icons:   SVG
Item icons: PNG for painted art, SVG for flat symbols
```

## Runtime Dimensions

Use a small size ladder. It keeps scale consistent and makes atlas packing easier.

| Asset | Runtime size | Notes |
| --- | ---: | --- |
| Terrain tile | 64x64 | Main default for world tiles. Use 32x32 only for intentionally simple/retro art. |
| Terrain atlas | 1024x1024 or 2048x2048 | Default max is 2048. Use 4096 only with a measured need. |
| Small object | 64x64 | Rocks, flowers, crates, small shrubs. |
| Medium object | 128x128 | Trees, signs, furniture, wells, medium props. |
| Large object | 256x256 | Large trees, cave mouths, small buildings, ruins. Split huge objects when practical. |
| Character frame | 64x96 or 96x96 | Pick one base grid and enforce it. Suggested default: 64x96. |
| Item icon | 64x64 | Inventory art. |
| UI icon | 24x24 or 32x32 | SVG preferred. |
| VFX particle | 32x32 or 64x64 | Sparks, puffs, slashes, impacts. |

Suggested base standard:

```text
Tile size:          64x64
Character frame:    64x96
Object grid sizes:  64, 128, 256
UI icons:           24/32 SVG
Item icons:         64x64
Atlas target:       2048x2048 max by default
```

Authoring at 2x is fine if it helps polish, but runtime exports should match the game scale. For example, paint terrain at 128x128 and export to 64x64.

## Anchors

Use consistent anchors so assets sort and collide predictably.

| Asset | Anchor |
| --- | --- |
| Terrain | Grid aligned, no explicit anchor |
| Objects | Bottom center |
| Characters | Bottom center at feet |
| Ground VFX | Center or bottom center, depending on effect |
| Screen/UI VFX | Center |
| UI | Layout-driven |

Manifest entries for in-world assets should include width, height, draw scale, and any y-offset or anchor metadata the renderer needs.

## Decision Matrix

| Asset type | Default | Use PNG when | Use SVG when | Use procedural when |
| --- | --- | --- | --- | --- |
| Terrain | PNG atlas | Repeated tiles, organic texture, baked lighting, biome transitions | Almost never for in-world terrain | Animated water shimmer, grid/debug overlays |
| Static objects | PNG atlas | Trees, rocks, buildings, props, baked shadows | Simple signs, flat symbols, geometric props | Selection rings, highlights, simple shadows |
| Characters | PNG sheets/layers | Silhouettes, animation frames, equipment, hit states | Rarely: badges/nameplate symbols | Tints, outlines, flashes, simple attachments |
| VFX | Procedural plus PNG particles | Smoke puffs, impact sprites, slash shapes | Spell glyphs and simple symbols | Particles, trails, cooldown arcs, screen-space effects |
| UI icons | SVG | Painted item icons | Buttons, ability glyphs, status symbols | Bars, counters, timers, arcs |

Format tradeoffs:

| Format | Strengths | Costs | Best use |
| --- | --- | --- | --- |
| PNG | Predictable style, cheap to draw after upload, atlas-friendly | Decode/upload cost, larger files, fixed resolution | Terrain, props, characters |
| SVG | Small for simple shapes, scalable, easy color edits | Variable rasterization cost, easy style drift, filters/path complexity hurt performance | UI icons, item symbols, simple glyphs |
| Procedural | Tiny bandwidth, dynamic, easy to recolor | Can cost CPU/GPU every frame, harder to art-direct | Overlays, particles, interaction feedback |

Rule of thumb: if an asset appears many times in the world, rasterize it and atlas it.

## Budgets And Thresholds

These are starting budgets for a browser MMO, not permanent law. Tighten or loosen them only after measuring.

| Area | Target | Warning | Hard stop |
| --- | ---: | ---: | ---: |
| Initial visual assets | <= 3 MB compressed | 5 MB | 8 MB |
| Per-map/biome visual assets | <= 6 MB compressed | 10 MB | 15 MB |
| Single PNG | <= 512 KB | 1 MB | 2 MB |
| Single SVG icon | <= 10 KB | 25 KB | 50 KB |
| Single world SVG | <= 25 KB | 75 KB | 150 KB |
| Initial asset requests | <= 40 | 75 | 100 |
| Atlas size | 1024 or 2048 | 4096 | larger without a measured reason |
| Mobile decoded texture memory | <= 96 MB | 128 MB | 192 MB |
| Visible world draw calls | <= 2000/frame | 4000 | 6000 |

Decoded texture memory:

```text
width * height * 4 bytes
```

A 2048x2048 atlas is about 16 MB decoded in memory, regardless of PNG file size.

## Audit Checklist

Style cohesion:

- Do terrain, objects, characters, VFX, and UI share the same camera angle?
- Is line weight consistent at runtime scale?
- Does shadow direction match everywhere?
- Are SVG assets visibly sharper or flatter than PNG assets?
- Is terrain lower contrast than characters and interactable objects?
- Do assets share a similar saturation range?
- Are proportions consistent relative to a 64x64 tile and a 64x96 character?

Readability:

- Can the player character be read at 1x, 0.75x, and mobile zoom?
- Are interactable objects distinguishable from decoration?
- Are hostile, neutral, friendly, and selected states clear without relying only on color?
- Do characters remain readable over grass, dirt, stone, snow, and water?
- Are important silhouettes clear before texture/detail is noticed?

Technical fit:

- Are repeated world assets atlased?
- Are complex SVG world assets converted to PNG?
- Are any PNGs much larger than their display size?
- Are any sprites mostly transparent padding?
- Are runtime-generated visuals limited to things that need to be dynamic?
- Are missing assets loud in development?

Memory and bandwidth:

- First-load visual asset MB.
- Per-map or per-biome visual asset MB.
- Largest individual file.
- Number of initial asset requests.
- Number of visible draw calls per frame.
- Decoded texture memory for loaded atlases.
- Image decode/upload spikes while walking between areas.

Pipeline complexity:

- Can a new object be added in under 10 minutes?
- Can atlases/manifests be regenerated with one command?
- Is there one source of truth per asset?
- Can an asset be deleted and the broken manifest reference found quickly?
- Are generated files separate from hand-authored source files?

## Target Folder Model

Keep the current folder simple, but move toward a clearer separation between source art, exported runtime art, and manifests.

```text
frontend/public/visual-assets/
  ASSET_STRATEGY.md
  sync-object-asset-manifest.mjs

  manifests/
    terrain.grassland.v1.json
    objects.grassland.v1.json
    characters.base.v1.json
    ui.icons.v1.json

  atlases/
    terrain.grassland.v1.png
    terrain.grassland.v1.json
    objects.grassland.v1.png
    objects.grassland.v1.json
    characters.base.v1.png
    characters.base.v1.json

  source/
    terrain/
    objects/
    characters/
    ui/

  terrain/
  objects/
  mobs/
  items/
  paths/
```

The existing `objects/object-assets.json` and `sync-object-asset-manifest.mjs` are a good start. The next regularization step is to expand the manifest habit to terrain, mobs, items, and atlas metadata instead of relying on scattered path conventions.

## Naming And Versioning

Use lowercase semantic names. Avoid spaces, export numbers, and temporary names.

Asset id convention:

```text
terrain.grass
terrain.dirt_path_ns
object.oak_small
object.rock_moss_01
character.human.walk_s
vfx.hit_spark_01
ui.inventory
item.gold_coin
```

File convention:

```text
category.set.variant.vN.ext
```

Examples:

```text
terrain.grassland.base.v1.png
objects.forest.props.v1.png
characters.human.base.v1.png
ui.icons.core.v1.svg
item.gold_coin.v1.svg
```

Use version bumps when runtime dimensions, atlas rects, anchors, or visual meaning change. Do not version every tiny color tweak unless browser caching needs a new URL.

## Manifest Shape

Prefer explicit metadata over inferred renderer behavior.

```json
{
  "schema": "mmo-visual-assets-v1",
  "assets": [
    {
      "id": "object.oak_small",
      "publicPath": "/visual-assets/atlases/objects.forest.props.v1.png",
      "atlas": "objects.forest.props.v1",
      "x": 128,
      "y": 64,
      "width": 64,
      "height": 96,
      "anchorX": 32,
      "anchorY": 88,
      "drawScale": 1,
      "tags": ["tree", "blocking"]
    }
  ]
}
```

For non-atlased transitional assets, keep the same id and metadata fields, but point `publicPath` at the standalone file. The renderer should not need to know whether an asset is standalone or packed after lookup.

## Atlas Strategy

Use multiple small atlases instead of one giant atlas.

- Terrain: one atlas per biome or tileset.
- Objects: one atlas per biome or zone family.
- Characters: one atlas per species/base rig or shared mob family.
- VFX: one small shared atlas.
- UI: separate from world art.

Default atlas size is 2048x2048. Start with 1024x1024 for small sets. Use 4096x4096 only if it reduces requests without pushing mobile texture memory too high.

Avoid packing unrelated categories together. Terrain and UI have different load lifetimes, so they should not share an atlas.

## Loading And Caching

Initial load should include only:

- Core UI icons.
- Current player character base assets.
- Current map terrain atlas and manifest.
- Current map object atlas and manifest.
- Shared fallback/placeholder image.

On map transition:

- Preload the next map's terrain/object manifests.
- Preload needed atlases before revealing the new area.
- Keep the previous map's atlases briefly in case the player walks back.
- Evict least-recently-used large atlases if memory pressure becomes visible.

Fallback behavior:

- Missing required manifest: fail loudly in development.
- Missing manifest entry: render magenta checker with asset id in development.
- Missing optional variant: fall back to base variant.
- Failed network load: retry once, then placeholder.
- Never silently skip world assets while developing.

## Style Regularization

Use one visual language across PNG, SVG, and procedural art.

Palette:

- Define 8-12 core colors.
- Define 4-6 terrain neutrals.
- Define 3-5 accent/faction colors.
- Use fixed shadow and highlight colors instead of arbitrary black/white.
- Keep terrain saturation lower than characters and interactables.

Edge treatment:

- Terrain: soft or texture-defined edges.
- Objects: selective dark rim or consistent painted edge.
- Characters: strongest silhouette treatment.
- UI: crisp SVG edges, but color-compatible with game art.

Scale:

- One tile is 64x64.
- Default character is 64x96.
- Small objects fit mostly inside 64x64.
- Medium props fit mostly inside 128x128.
- Large props fit mostly inside 256x256.
- Bottom-center anchors should line up with world contact points.

Lighting:

- Pick one light direction, preferably upper-left.
- Shadows fall down-right.
- Terrain uses lower contrast.
- Characters use stronger value grouping.
- Object shadows should share opacity and softness.

Detail density:

- Terrain: lowest detail, supports readability.
- Objects: medium detail, clear silhouettes.
- Characters: high readability, not high noise.
- UI/icons: crisp and simple.

## Lightweight Art Bible

Keep this short enough to use.

```md
# MMO Art Bible

## Camera
- View:
- Tile size:
- Character frame:
- Object anchor:

## Palette
- Terrain base:
- Terrain shadow:
- Terrain highlight:
- Character shadow:
- Character highlight:
- Accent colors:

## Edges
- Terrain:
- Objects:
- Characters:
- UI:

## Lighting
- Light direction:
- Shadow direction:
- Shadow opacity:
- Highlight rule:

## Scale
- Character height in tiles:
- Small object max:
- Medium object max:
- Large object max:
- Door/path width:

## Detail Density
- Terrain:
- Objects:
- Characters:
- UI:

## Format Rules
- Terrain:
- Objects:
- Characters:
- VFX:
- UI:

## Good Examples
- Terrain:
- Object:
- Character:
- UI:

## Bad/Mismatched Examples
- Too sharp:
- Too detailed:
- Wrong perspective:
- Wrong shadow:

## Export Rules
- Native scale:
- Max PNG size:
- Max SVG size:
- Atlas target:
- Naming:
```

## Migration Roadmap

### Quick wins: 1-2 days

1. Inventory all visual assets by format, dimensions, and file size.
2. Identify the largest 20 files and the most-used 20 world assets.
3. Pick the house style: palette, edge treatment, shadow direction, and tile scale.
4. Stop adding new unmanifested runtime assets.
5. Add or confirm visible missing-asset placeholder rendering.
6. Freeze new complex world SVGs unless they are simple symbols.
7. Convert the highest-frequency mismatched SVG world assets to PNG.
8. Remove OS metadata files such as `Zone.Identifier` entries from asset folders after confirming they are not referenced.

### Short term: 1-2 weeks

1. Build terrain atlases by biome or tileset.
2. Build object atlases for the most-used map/biome.
3. Normalize object scale to 64/128/256 and bottom-center anchors.
4. Pick one character runtime format and convert the worst mismatches.
5. Add manifest validation for ids, public paths, dimensions, and duplicate ids.
6. Add file budget checks for PNG/SVG size.
7. Create a small golden set of reference assets for terrain, objects, characters, VFX, and UI.

### Longer term

1. Move all world rendering to manifest-driven lookup.
2. Add lazy loading by map/biome/mob family.
3. Add dev-only texture memory and request count reporting.
4. Replace remaining complex world SVGs with rasterized sprites.
5. Add a local asset preview page for scale, anchors, style, and placeholder checks.
6. Add one atlas regeneration command once the source layout is stable.

## What Not To Do

- Do not build a custom art pipeline before the visual language is stable.
- Do not manually maintain SVG and PNG versions of the same world asset.
- Do not create a skeletal animation system unless character scope truly requires it.
- Do not make every item unique art early.
- Do not chase perfect atlas packing before the final asset set is clearer.
- Do not add a new frontend framework, CSS framework, or asset build framework just for asset hygiene.
- Do not support old asset contracts unless explicit migration compatibility is needed.

## Minimal Automation

Add boring checks that fail loudly and are easy to maintain.

Manifest coverage:

- Every runtime world asset is referenced by a manifest.
- Every manifest public path exists.
- Every manifest id is unique.
- Every atlas rect stays inside atlas bounds.
- Every in-world object and character has anchor metadata.

Format checks:

- Terrain runtime files are PNG.
- UI icons are SVG unless they are painted item art.
- World SVG files stay below the world SVG budget.
- No `Zone.Identifier` or other OS metadata files in committed asset folders.

Size checks:

- Fail any PNG above 2 MB.
- Warn any PNG above 1 MB.
- Fail any SVG above 150 KB.
- Warn any SVG above 75 KB for world art or 25 KB for UI.
- Warn any standalone runtime image larger than 2048x2048.
- Fail any image larger than 4096x4096 unless explicitly allowlisted.

Duplicate checks:

- Hash exact duplicate files.
- Warn on same basename with different extensions.
- Warn on repeated temporary export names.

Naming checks:

- Lowercase names for runtime files.
- No spaces in new file names.
- No `Untitled`, `copy`, `final`, or `final2`.
- Stable ids use category prefixes: `terrain.`, `object.`, `character.`, `vfx.`, `ui.`, `item.`.

## Review Routine For New Assets

Use this checklist before accepting new world art:

1. Does it fit the 64/128/256 size ladder?
2. Is the anchor correct?
3. Does it match the light direction?
4. Does it use the shared palette or a deliberate approved extension?
5. Does it remain readable at runtime scale?
6. Is the file format correct for its category?
7. Is it in the manifest?
8. Is the file below budget?
9. Does it avoid large transparent padding?
10. Does it look consistent next to one terrain tile, one object, and one character from the golden set?

