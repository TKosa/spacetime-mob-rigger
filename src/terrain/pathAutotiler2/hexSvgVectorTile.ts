import type { PathTileRenderTile } from './pathAutotilerTypes';
import { HEX_PATH_TILE_RECIPES } from './hexPathTileAtlasResolver';
import { getSanitizedDirtHexAtlasSvgText } from './hexPathSvgSource';
import { getPathTileArtStyle, type PathTileAtlasId } from '../pathArtStyles';

type Point = { readonly x: number; readonly y: number };

interface ParsedArchetype {
  readonly commands: readonly VectorCommand[];
}

type VectorCommand =
  | {
    readonly kind: 'line';
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
    readonly stroke: string;
    readonly strokeWidth: number;
    readonly lineCap: CanvasLineCap;
  }
  | {
    readonly kind: 'circle';
    readonly cx: number;
    readonly cy: number;
    readonly r: number;
    readonly fill?: string;
  }
  | {
    readonly kind: 'polygon';
    readonly points: readonly Point[];
    readonly fill?: string;
  }
  | {
    readonly kind: 'path';
    readonly pathData: string;
    readonly stroke: string;
    readonly strokeWidth: number;
    readonly lineCap: CanvasLineCap;
  };

const CELL_SIZE = 120;
const CELL_CENTER = CELL_SIZE / 2;
let archetypes: readonly ParsedArchetype[] | null = null;
const DIRT_FILL_COLOR = '#cb8d54';
const DIRT_BORDER_COLOR = '#a26234';

function getArchetypes(): readonly ParsedArchetype[] {
  if (archetypes) {
    return archetypes;
  }
  if (typeof DOMParser === 'undefined') {
    archetypes = [];
    return archetypes;
  }
  archetypes = parseHexAtlasSvg(getSanitizedDirtHexAtlasSvgText());
  return archetypes;
}

export function resolveHexSvgVectorTile(atlasId: PathTileAtlasId, mask: number): PathTileRenderTile {
  const recipe = HEX_PATH_TILE_RECIPES[mask];
  if (!recipe) {
    throw new Error(`Missing hex path tile recipe for ${atlasId} mask ${mask}`);
  }
  const archetypes = getArchetypes();
  const archetype = archetypes[recipe.archetype];
  const commands = archetype?.commands;
  if (!archetype || !commands || commands.length === 0) {
    return {
      kind: 'vector',
      applyCellTransform: false,
      draw() {
        // No-op fallback for non-DOM test environments.
      },
    };
  }
  const style = getPathTileArtStyle(atlasId);
  const fillColor = style.fillColor;
  const borderColor = style.borderColor ?? style.fillColor;

  return {
    kind: 'vector',
    applyCellTransform: false,
    draw(context, drawWidth, drawHeight) {
      const scale = Math.min(drawWidth, drawHeight) / CELL_SIZE;
      context.save();
      context.rotate(recipe.rotationSextants * (Math.PI / 3));
      context.scale(recipe.flipHorizontal ? -1 : 1, recipe.flipVertical ? -1 : 1);
      context.translate(-CELL_CENTER * scale, -CELL_CENTER * scale);
      context.scale(scale, scale);
      context.translate(-(recipe.archetype * CELL_SIZE), 0);
      for (const command of commands) {
        drawCommand(context, command, fillColor, borderColor);
      }
      context.restore();
    },
  };
}

function remapDirtPaletteColor(color: string, fillColor: string, borderColor: string): string {
  const normalized = color.toLowerCase();
  if (normalized === DIRT_FILL_COLOR) return fillColor;
  if (normalized === DIRT_BORDER_COLOR) return borderColor;
  return color;
}

function drawCommand(
  context: CanvasRenderingContext2D,
  command: VectorCommand,
  fillColor: string,
  borderColor: string,
): void {
  switch (command.kind) {
    case 'line':
      context.beginPath();
      context.strokeStyle = remapDirtPaletteColor(command.stroke, fillColor, borderColor);
      context.lineWidth = command.strokeWidth;
      context.lineCap = command.lineCap;
      context.moveTo(command.x1, command.y1);
      context.lineTo(command.x2, command.y2);
      context.stroke();
      return;
    case 'circle':
      if (!command.fill || command.fill === 'none') {
        return;
      }
      context.beginPath();
      context.fillStyle = remapDirtPaletteColor(command.fill, fillColor, borderColor);
      context.arc(command.cx, command.cy, command.r, 0, Math.PI * 2);
      context.fill();
      return;
    case 'polygon':
      if (!command.fill || command.fill === 'none' || command.points.length === 0) {
        return;
      }
      context.beginPath();
      context.fillStyle = remapDirtPaletteColor(command.fill, fillColor, borderColor);
      context.moveTo(command.points[0]!.x, command.points[0]!.y);
      for (let index = 1; index < command.points.length; index += 1) {
        context.lineTo(command.points[index]!.x, command.points[index]!.y);
      }
      context.closePath();
      context.fill();
      return;
    case 'path':
      context.strokeStyle = remapDirtPaletteColor(command.stroke, fillColor, borderColor);
      context.lineWidth = command.strokeWidth;
      context.lineCap = command.lineCap;
      context.stroke(new Path2D(command.pathData));
      return;
  }
}

function parseHexAtlasSvg(svgText: string): readonly ParsedArchetype[] {
  const parser = new DOMParser();
  const document = parser.parseFromString(svgText, 'image/svg+xml');
  const groups = Array.from(document.querySelectorAll('svg > g'));
  const parsed = groups.map((group) => parseGroup(group));
  return parsed;
}

function parseGroup(group: Element): ParsedArchetype {
  const commands: VectorCommand[] = [];
  for (const node of Array.from(group.children)) {
    const tag = node.tagName.toLowerCase();
    if (tag === 'polygon') {
      const fill = node.getAttribute('fill');
      commands.push({
        kind: 'polygon',
        points: parsePoints(node.getAttribute('points') ?? ''),
        fill: fill ?? undefined,
      });
      continue;
    }
    if (tag === 'line') {
      commands.push({
        kind: 'line',
        x1: Number(node.getAttribute('x1') ?? '0'),
        y1: Number(node.getAttribute('y1') ?? '0'),
        x2: Number(node.getAttribute('x2') ?? '0'),
        y2: Number(node.getAttribute('y2') ?? '0'),
        stroke: node.getAttribute('stroke') ?? '#000',
        strokeWidth: Number(node.getAttribute('stroke-width') ?? '1'),
        lineCap: parseLineCap(node.getAttribute('stroke-linecap')),
      });
      continue;
    }
    if (tag === 'circle') {
      commands.push({
        kind: 'circle',
        cx: Number(node.getAttribute('cx') ?? '0'),
        cy: Number(node.getAttribute('cy') ?? '0'),
        r: Number(node.getAttribute('r') ?? '0'),
        fill: node.getAttribute('fill') ?? undefined,
      });
      continue;
    }
    if (tag === 'path') {
      const pathData = node.getAttribute('d');
      const stroke = node.getAttribute('stroke');
      const strokeWidth = node.getAttribute('stroke-width');
      if (!pathData || !stroke || !strokeWidth) {
        continue;
      }
      commands.push({
        kind: 'path',
        pathData,
        stroke,
        strokeWidth: Number(strokeWidth),
        lineCap: parseLineCap(node.getAttribute('stroke-linecap')),
      });
    }
  }
  return {
    commands,
  };
}

function parsePoints(points: string): readonly Point[] {
  return points.trim().split(/\s+/).filter(Boolean).map((pair) => {
    const [x, y] = pair.split(',');
    return { x: Number(x ?? '0'), y: Number(y ?? '0') };
  });
}

function parseLineCap(value: string | null): CanvasLineCap {
  return value === 'round' || value === 'square' ? value : 'butt';
}
