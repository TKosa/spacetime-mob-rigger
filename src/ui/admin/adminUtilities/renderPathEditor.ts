import { getGrid } from '../../../grid';
import { drawGridClippedPathTileImage } from '../../../renderer/tilemap/pathTileRenderGeometry';
import { composeHexPathBrushPreview } from '../../../terrain/pathAutotiler2/hexPathProcedural';
import { composeSquarePathBrushPreview } from '../../../terrain/pathAutotiler2/squarePathProcedural';
import { composeTrianglePathBrushPreview, getTrianglePathBrushLabel } from '../../../terrain/pathAutotiler2/trianglePathProcedural';
import type { PathTileAtlasId } from '../../../terrain/pathArtStyles';
import {
    CLIFF_MANUAL_TILE_INDICES,
    PATH_TILE_ATLASES,
    getPathTileAtlasDefinition,
    getPathTileBrushCount,
    getPathTileTextureSync,
    type PathTileAtlasDefinition,
} from '../../../terrain/pathTileRegistry';
import type { AdminToolSelection } from '../types';
import { buttonStyle, createSectionLabel } from './common';
import { appendNoResultsMessage, createEditorActionRow, matchesTileEditorSearch } from './tileEditorCommon';

// ---------------------------------------------------------------------------
// Path brush preview infrastructure
// ---------------------------------------------------------------------------

type PathBrushPreviewComposer = (
    atlasId: PathTileAtlasId,
    tileSize: number,
    tileIndex: number,
    textureImage?: HTMLImageElement,
) => HTMLCanvasElement;

export const PATH_BRUSH_PREVIEW_BY_GRID: Record<
    'square' | 'hex' | 'triangle',
    {
        readonly compose: PathBrushPreviewComposer;
        readonly clippedGridType: 'square' | 'hex' | 'triangle';
    }
> = {
    square: {
        compose: composeSquarePathBrushPreview,
        clippedGridType: 'square',
    },
    hex: {
        compose: composeHexPathBrushPreview,
        clippedGridType: 'hex',
    },
    triangle: {
        compose: composeTrianglePathBrushPreview,
        clippedGridType: 'triangle',
    },
};

export function createClippedPathBrushPreview(
    source: CanvasImageSource,
    gridType: 'square' | 'hex' | 'triangle',
    tileSize: number,
    drawScale = 1,
): HTMLCanvasElement {
    if (gridType === 'square') {
        const canvas = document.createElement('canvas');
        canvas.width = tileSize;
        canvas.height = tileSize;
        const context = canvas.getContext('2d');
        if (!context) {
            return canvas;
        }
        context.imageSmoothingEnabled = false;
        context.drawImage(source, 0, 0, tileSize, tileSize);
        return canvas;
    }

    const canvas = document.createElement('canvas');
    canvas.width = tileSize;
    canvas.height = tileSize;

    const context = canvas.getContext('2d');
    if (!context) {
        return canvas;
    }

    context.imageSmoothingEnabled = false;
    const drawSize = gridType === 'hex' ? tileSize * drawScale : tileSize;
    drawGridClippedPathTileImage({
        context,
        grid: getGrid(gridType),
        gridType,
        tileSize,
        tileX: 0,
        tileY: 0,
        boxCenterX: tileSize / 2,
        boxCenterY: tileSize / 2,
        drawWidth: drawSize,
        drawHeight: drawSize,
        image: source,
        rotationSteps: 0,
        flipHorizontal: false,
        flipVertical: false,
    });

    return canvas;
}

export function createPathBrushPreviewNode(
    atlasId: PathTileAtlasId,
    gridType: 'square' | 'hex' | 'triangle',
    tileSize: number,
    tileIndex: number,
    drawScale = 1,
): HTMLCanvasElement {
    const previewConfig = PATH_BRUSH_PREVIEW_BY_GRID[gridType];
    const source = previewConfig.compose(atlasId, tileSize, tileIndex, getPathTileTextureSync(atlasId, gridType));
    return createClippedPathBrushPreview(source, previewConfig.clippedGridType, tileSize, drawScale);
}

function createImageAtlasBrushPreview(
    atlas: PathTileAtlasDefinition,
    tileIndex: number,
): { previewImage: string; previewStyle: Partial<CSSStyleDeclaration> } | null {
    if (atlas.source !== 'image' || !atlas.imagePath) {
        return null;
    }
    const column = tileIndex % atlas.columns;
    const row = Math.floor(tileIndex / atlas.columns);
    return {
        previewImage: atlas.imagePath,
        previewStyle: {
            backgroundSize: `${atlas.columns * 100}% ${atlas.rows * 100}%`,
            backgroundPosition: `${atlas.columns <= 1 ? 0 : (column / (atlas.columns - 1)) * 100}% ${atlas.rows <= 1 ? 0 : (row / (atlas.rows - 1)) * 100}%`,
        },
    };
}

type FixedPathToolSelection = Extract<AdminToolSelection, { kind: 'path-tile-place' }>;

function normalizeRotationSteps(value: number | undefined): number {
    return Number.isFinite(value) ? ((Number(value) % 12) + 12) % 12 : 0;
}

function getFixedPathTransform(tool: FixedPathToolSelection | null): Pick<FixedPathToolSelection, 'flipHorizontal' | 'flipVertical' | 'rotationSteps'> {
    return {
        flipHorizontal: tool?.flipHorizontal === true,
        flipVertical: tool?.flipVertical === true,
        rotationSteps: normalizeRotationSteps(tool?.rotationSteps),
    };
}

function getPathBrushTileIndices(atlasId: PathTileAtlasId, brushCount: number): number[] {
    if (atlasId === 'cliff') {
        return CLIFF_MANUAL_TILE_INDICES.filter((tileIndex) => tileIndex < brushCount);
    }
    return Array.from({ length: brushCount }, (_, tileIndex) => tileIndex);
}

export function createPathBrushTileGrid(
    atlas: { columns: number; tileSize: number },
    items: Array<{
        label?: string;
        previewImage?: string;
        previewNode?: HTMLElement | null;
        previewStyle?: Partial<CSSStyleDeclaration>;
        active: boolean;
        onClick: () => void;
    }>
): HTMLDivElement {
    const previewSizePx = Math.max(32, Math.min(48, Math.round(atlas.tileSize * 0.6875)));
    const grid = document.createElement('div');
    Object.assign(grid.style, {
        display: 'grid',
        gridTemplateColumns: `repeat(${atlas.columns}, ${previewSizePx}px)`,
        gap: '0',
        alignSelf: 'start',
    });

    for (const item of items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-pressed', item.active ? 'true' : 'false');
        if (item.label) {
            button.title = item.label;
            button.setAttribute('aria-label', item.label);
        }
        Object.assign(button.style, {
            width: `${previewSizePx}px`,
            height: `${previewSizePx}px`,
            padding: '0',
            margin: '0',
            border: 'none',
            borderRadius: '0',
            background: 'transparent',
            cursor: 'pointer',
            overflow: 'hidden',
            appearance: 'none',
        });
        button.addEventListener('click', item.onClick);

        const preview = document.createElement('div');
        Object.assign(preview.style, {
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            imageRendering: 'pixelated',
            filter: item.active ? 'brightness(1.18) saturate(1.15)' : 'none',
            transform: item.active ? 'scale(0.94)' : 'scale(1)',
            transformOrigin: 'center',
            transition: 'filter 120ms ease, transform 120ms ease',
        });
        if (item.previewImage) {
            preview.style.backgroundImage = `url(${item.previewImage})`;
            preview.style.backgroundPosition = 'center';
            preview.style.backgroundSize = 'cover';
            preview.style.backgroundRepeat = 'no-repeat';
        }
        if (item.previewStyle) {
            Object.assign(preview.style, item.previewStyle);
        }
        if (item.previewNode) {
            Object.assign(item.previewNode.style, {
                width: '100%',
                height: '100%',
                display: 'block',
            });
            preview.appendChild(item.previewNode);
        }

        button.appendChild(preview);
        grid.appendChild(button);
    }

    return grid;
}

// ---------------------------------------------------------------------------
// renderPathEditor — the full Paths tab renderer
// ---------------------------------------------------------------------------

export interface PathEditorState {
    activePathAtlasId: PathTileAtlasId;
    selectedTool: AdminToolSelection | null;
    tileEditorSearchQuery: string;
}

export interface PathEditorActions {
    setSelectedTool: (tool: AdminToolSelection | null) => void;
    setActivePathAtlasId: (id: PathTileAtlasId) => void;
    render: () => void;
}

export function renderPathEditor(
    content: HTMLElement,
    state: PathEditorState,
    actions: PathEditorActions,
    getCurrentMapGridShape: () => string,
): void {
    const { activePathAtlasId, selectedTool, tileEditorSearchQuery } = state;
    const { setSelectedTool, setActivePathAtlasId, render } = actions;

    const currentMapGridShape = getCurrentMapGridShape();
    const currentGridShape = currentMapGridShape === 'hex' || currentMapGridShape === 'triangle'
        ? currentMapGridShape
        : 'square';
    const section = createSectionLabel('Path Brushes');
    section.appendChild(createEditorActionRow({
        onClear: () => setSelectedTool(null),
        onErase: () => setSelectedTool({ kind: 'path-tile-erase', atlasId: activePathAtlasId }),
        eraseActive: selectedTool?.kind === 'path-tile-erase' && selectedTool.atlasId === activePathAtlasId,
    }));

    const paletteTabs = document.createElement('div');
    Object.assign(paletteTabs.style, {
        display: 'flex',
        gap: '8px',
        flexWrap: 'wrap',
    });
    const filteredAtlases = PATH_TILE_ATLASES.filter((atlas) => (
        matchesTileEditorSearch(atlas.label, tileEditorSearchQuery)
        && (currentGridShape === 'square' || atlas.id !== 'cliff')
    ));
    filteredAtlases.forEach((atlas) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = atlas.label;
        Object.assign(button.style, buttonStyle(activePathAtlasId === atlas.id ? '#0f766e' : '#334155'));
        button.addEventListener('click', () => {
            setActivePathAtlasId(atlas.id);
            setSelectedTool(atlas.autotileProfile === 'manual-image-v1'
                ? { kind: 'path-tile-place', atlasId: atlas.id, tileIndex: 0 }
                : { kind: 'path-tile-autotile', atlasId: atlas.id });
            render();
        });
        paletteTabs.appendChild(button);
    });
    section.appendChild(paletteTabs);

    const activeAtlas = filteredAtlases.find((atlas) => atlas.id === activePathAtlasId)
        ?? filteredAtlases[0]
        ?? null;
    if (!activeAtlas) {
        appendNoResultsMessage(section, true);
        content.appendChild(section);
        return;
    }
    const resolvedAtlas = getPathTileAtlasDefinition(activeAtlas.id, currentGridShape) ?? activeAtlas;
    const pathModeNote = document.createElement('div');
    pathModeNote.textContent = resolvedAtlas.autotileProfile === 'manual-image-v1'
        ? `${resolvedAtlas.label} uses manual fixed tiles. Select a tile below and place it directly.`
        : `${resolvedAtlas.label} uses ${currentGridShape}-grid autotiling. Dirt and water share the same tile order for each grid shape.`;
    Object.assign(pathModeNote.style, {
        color: '#94a3b8',
        fontSize: '12px',
        lineHeight: '1.35',
    });
    section.appendChild(pathModeNote);

    const brushCount = getPathTileBrushCount(activeAtlas.id, currentGridShape);
    const brushTileIndices = getPathBrushTileIndices(activeAtlas.id, brushCount);
    const selectedFixedTool = selectedTool?.kind === 'path-tile-place' && selectedTool.atlasId === resolvedAtlas.id
        ? selectedTool
        : null;
    section.appendChild(createPathBrushTileGrid(
        resolvedAtlas,
        brushTileIndices.map((tileIndex) => {
            const imagePreview = createImageAtlasBrushPreview(resolvedAtlas, tileIndex);
            const currentTransform = getFixedPathTransform(selectedFixedTool);
            return {
                label: currentGridShape === 'triangle'
                    ? getTrianglePathBrushLabel(tileIndex)
                    : `${resolvedAtlas.label} Brush ${tileIndex}`,
                previewNode: imagePreview ? null : createPathBrushPreviewNode(
                  activeAtlas.id,
                  currentGridShape,
                  resolvedAtlas.tileSize,
                  tileIndex,
                  resolvedAtlas.drawScale ?? 1,
                ),
                previewImage: imagePreview?.previewImage,
                previewStyle: imagePreview?.previewStyle,
                active: selectedTool?.kind === 'path-tile-place'
                    && selectedTool.atlasId === activeAtlas.id
                    && selectedTool.tileIndex === tileIndex,
                onClick: () => setSelectedTool({
                    kind: 'path-tile-place',
                    atlasId: resolvedAtlas.id,
                    tileIndex,
                    ...currentTransform,
                }),
            };
        }),
    ));
    content.appendChild(section);
}
