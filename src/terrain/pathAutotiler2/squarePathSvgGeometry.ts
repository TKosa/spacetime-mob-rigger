export const CANONICAL_QUARTER_SIZE = 32;

export const OUTER_CORNER_ARCHETYPE = 0;
export const STRAIGHT_ARCHETYPE = 1;
export const INNER_CORNER_ARCHETYPE = 2;
export const INVERSE_INNER_CORNER_ARCHETYPE = 3;
export const SOLID_ARCHETYPE = 4;

export type SquareQuarterArchetype =
  | typeof OUTER_CORNER_ARCHETYPE
  | typeof STRAIGHT_ARCHETYPE
  | typeof INNER_CORNER_ARCHETYPE
  | typeof INVERSE_INNER_CORNER_ARCHETYPE
  | typeof SOLID_ARCHETYPE;

export type SquareQuarterQuadrant = 'northWest' | 'northEast' | 'southWest' | 'southEast';

interface SquareQuarterRecipe {
  readonly archetype: SquareQuarterArchetype;
  readonly rotationQuarterTurns: number;
  readonly flipHorizontal: boolean;
}

const SHARED_QUARTER_RECIPES: readonly SquareQuarterRecipe[] = [
  { archetype: 0, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 1, flipHorizontal: false },
  { archetype: 2, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 3, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 1, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 1, flipHorizontal: false },
  { archetype: 3, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 0, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 0, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 0, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 1, flipHorizontal: false },
  { archetype: 3, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 1, flipHorizontal: false },
  { archetype: 3, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 1, flipHorizontal: false },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 2, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 3, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 2, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 3, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 2, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 3, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 2, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 3, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 3, rotationQuarterTurns: 2, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 3, rotationQuarterTurns: 2, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 2, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 2, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 3, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 3, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 3, rotationQuarterTurns: 2, flipHorizontal: false },
  { archetype: 3, rotationQuarterTurns: 2, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 2, flipHorizontal: false },
  { archetype: 0, rotationQuarterTurns: 2, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 3, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 3, flipHorizontal: false },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 1, rotationQuarterTurns: 0, flipHorizontal: true },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
  { archetype: 4, rotationQuarterTurns: 0, flipHorizontal: false },
] as const;

function formatNumber(value: number): string {
  return Number(value.toFixed(3)).toString();
}

function appendArc(
  commands: string[],
  x: number,
  y: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  anticlockwise: boolean,
): void {
  const delta = endAngle - startAngle;
  const sweepAngle = anticlockwise
    ? (delta <= 0 ? -delta : (Math.PI * 2) - delta)
    : (delta >= 0 ? delta : (Math.PI * 2) + delta);
  if (radius <= 0 || sweepAngle <= 0) {
    return;
  }

  const largeArcFlag = sweepAngle > Math.PI ? 1 : 0;
  const sweepFlag = anticlockwise ? 0 : 1;
  const endX = x + (radius * Math.cos(endAngle));
  const endY = y + (radius * Math.sin(endAngle));
  commands.push(`A ${formatNumber(radius)} ${formatNumber(radius)} 0 ${largeArcFlag} ${sweepFlag} ${formatNumber(endX)} ${formatNumber(endY)}`);
}

export function buildSquareQuarterPathData(
  archetype: SquareQuarterArchetype,
  borderWidthPx: number,
  size = CANONICAL_QUARTER_SIZE,
): string {
  const border = borderWidthPx <= 0
    ? 0
    : Math.max(1, Math.round((size / CANONICAL_QUARTER_SIZE) * borderWidthPx));
  const half = size / 2;
  const diagonalInset = border * 1.5;
  const commands: string[] = [];

  switch (archetype) {
    case OUTER_CORNER_ARCHETYPE: {
      const radius = Math.max(0, half - border);
      const startX = size;
      const startY = size - radius;
      commands.push(`M ${formatNumber(startX)} ${formatNumber(startY)}`);
      appendArc(commands, size, size, radius, -Math.PI / 2, Math.PI, true);
      commands.push(`L ${formatNumber(size)} ${formatNumber(size)}`);
      commands.push('Z');
      break;
    }
    case STRAIGHT_ARCHETYPE:
      commands.push(`M ${formatNumber(half + border)} 0`);
      commands.push(`L ${formatNumber(size)} 0`);
      commands.push(`L ${formatNumber(size)} ${formatNumber(size)}`);
      commands.push(`L ${formatNumber(half + border)} ${formatNumber(size)}`);
      commands.push('Z');
      break;
    case INNER_CORNER_ARCHETYPE: {
      const curveY = half + diagonalInset;
      commands.push(`M 0 ${formatNumber(curveY)}`);
      commands.push(`L 0 ${formatNumber(size)}`);
      commands.push(`L ${formatNumber(size)} ${formatNumber(size)}`);
      commands.push(`L ${formatNumber(size)} ${formatNumber(curveY)}`);
      appendArc(commands, half, curveY, half, 0, Math.PI, true);
      commands.push('Z');
      break;
    }
    case INVERSE_INNER_CORNER_ARCHETYPE: {
      const cutRadius = border > 0 ? half + border : half + diagonalInset;
      commands.push(`M ${formatNumber(cutRadius)} 0`);
      commands.push(`L ${formatNumber(size)} 0`);
      commands.push(`L ${formatNumber(size)} ${formatNumber(size)}`);
      commands.push(`L 0 ${formatNumber(size)}`);
      commands.push(`L 0 ${formatNumber(cutRadius)}`);
      appendArc(commands, 0, 0, cutRadius, Math.PI / 2, 0, true);
      commands.push('Z');
      break;
    }
    case SOLID_ARCHETYPE:
      commands.push('M 0 0');
      commands.push(`L ${formatNumber(size)} 0`);
      commands.push(`L ${formatNumber(size)} ${formatNumber(size)}`);
      commands.push(`L 0 ${formatNumber(size)}`);
      commands.push('Z');
      break;
  }

  return commands.join(' ');
}

function canonicalQuarterTileIndex(quadrant: SquareQuarterQuadrant, mask: number): number {
  switch (quadrant) {
    case 'northWest':
      return mask;
    case 'northEast':
      return mask + 16;
    case 'southWest':
      return mask + 32;
    case 'southEast':
      return mask + 48;
  }
}

export function getSquareQuarterRecipe(
  quadrant: SquareQuarterQuadrant,
  mask: number,
): SquareQuarterRecipe {
  return SHARED_QUARTER_RECIPES[canonicalQuarterTileIndex(quadrant, mask)]!;
}

interface BuildSquareQuarterAtlasSvgOptions {
  readonly size?: number;
  readonly borderWidths?: readonly number[];
}

interface BuildSquareQuarterRecipeAtlasSvgOptions extends BuildSquareQuarterAtlasSvgOptions {
  readonly columns?: number;
  readonly labelHeight?: number;
  readonly gutter?: number;
}

export function buildSquareQuarterAtlasSvg(options: BuildSquareQuarterAtlasSvgOptions = {}): string {
  const size = options.size ?? CANONICAL_QUARTER_SIZE;
  const borderWidths = options.borderWidths ?? [0, 1, 2];
  const archetypes: readonly SquareQuarterArchetype[] = [
    OUTER_CORNER_ARCHETYPE,
    STRAIGHT_ARCHETYPE,
    INNER_CORNER_ARCHETYPE,
    INVERSE_INNER_CORNER_ARCHETYPE,
    SOLID_ARCHETYPE,
  ];

  const groups = archetypes.map((archetype) => {
    const paths = [
      `    <path data-layer="outer" d="${buildSquareQuarterPathData(archetype, 0, size)}" />`,
      ...borderWidths.map((borderWidth) => `    <path data-layer="inner" data-border-width="${borderWidth}" d="${buildSquareQuarterPathData(archetype, borderWidth, size)}" />`),
    ];
    return [
      `  <g data-archetype="${archetype}" data-cell-size="${size}">`,
      ...paths,
      '  </g>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    '  <!-- Generated from squarePathSvgGeometry.ts. Edit the generator, not this asset. -->',
    ...groups,
    '</svg>',
    '',
  ].join('\n');
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function buildQuarterTransform(rotationQuarterTurns: number, flipHorizontal: boolean, size: number): string {
  const transforms = [
    `translate(${formatNumber(size / 2)} ${formatNumber(size / 2)})`,
  ];
  if (rotationQuarterTurns !== 0) {
    transforms.push(`rotate(${rotationQuarterTurns * 90})`);
  }
  if (flipHorizontal) {
    transforms.push('scale(-1 1)');
  }
  transforms.push(`translate(${formatNumber(-size / 2)} ${formatNumber(-size / 2)})`);
  return transforms.join(' ');
}

export function buildSquareQuarterRecipeAtlasSvg(options: BuildSquareQuarterRecipeAtlasSvgOptions = {}): string {
  const size = options.size ?? CANONICAL_QUARTER_SIZE;
  const borderWidths = options.borderWidths ?? [0, 1, 2];
  const columns = options.columns ?? 4;
  const gutter = options.gutter ?? Math.max(8, Math.round(size * 0.25));
  const labelHeight = options.labelHeight ?? 18;
  const rowHeight = size + labelHeight;
  const rows = Math.ceil(64 / columns);
  const width = (columns * size) + ((columns + 1) * gutter);
  const height = (rows * rowHeight) + ((rows + 1) * gutter);

  const cells: string[] = [];

  for (let index = 0; index < 64; index += 1) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = gutter + (column * (size + gutter));
    const y = gutter + (row * (rowHeight + gutter));
    const recipe = SHARED_QUARTER_RECIPES[index]!;
    const borderPaths = borderWidths.map((borderWidth) =>
      `      <path data-layer="inner" data-border-width="${borderWidth}" d="${buildSquareQuarterPathData(recipe.archetype, borderWidth, size)}" />`,
    );
    const transform = buildQuarterTransform(recipe.rotationQuarterTurns, recipe.flipHorizontal, size);
    const quadrant = index < 16
      ? 'northWest'
      : index < 32
        ? 'northEast'
        : index < 48
          ? 'southWest'
          : 'southEast';
    const mask = index % 16;
    cells.push([
      `  <g data-index="${index}" data-quadrant="${quadrant}" data-mask="${mask}" data-archetype="${recipe.archetype}" data-rotation-quarter-turns="${recipe.rotationQuarterTurns}" data-flip-horizontal="${recipe.flipHorizontal ? 'true' : 'false'}" transform="translate(${x} ${y})">`,
      `    <rect width="${size}" height="${size}" fill="none" stroke="#d1d5db" stroke-width="1" />`,
      `    <g data-piece="quarter" transform="${transform}">`,
      `      <path data-layer="outer" d="${buildSquareQuarterPathData(recipe.archetype, 0, size)}" />`,
      ...borderPaths,
      '    </g>',
      `    <text x="${formatNumber(size / 2)}" y="${size + 13}" text-anchor="middle" font-family="monospace" font-size="9">m${mask} ${quadrant}</text>`,
      '  </g>',
    ].join('\n'));
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    '  <!-- Generated from squarePathSvgGeometry.ts. Edit the generator, not this asset. -->',
    `  <desc>${escapeXml('All 64 transformed square quarter recipes used by the square path renderer. Each cell includes outer + inner paths for the configured border widths.')}</desc>`,
    `  <rect width="${width}" height="${height}" fill="#ffffff" />`,
    ...cells,
    '</svg>',
    '',
  ].join('\n');
}

export { SHARED_QUARTER_RECIPES };
