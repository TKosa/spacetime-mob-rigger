/**
 * Loads the hex path SVG atlas as an HTMLImageElement.
 *
 * The SVG contains 13 archetypes laid out horizontally. It is imported at
 * build time via Vite's `?raw` suffix so the text is bundled inline and
 * available synchronously — no fetch latency.
 *
 * The SVG declares physical dimensions at 4× its viewBox coordinate size
 * (width="6240" height="480" for a viewBox of 1560×120), so browsers
 * rasterise it at high resolution. Each archetype cell is therefore
 * `naturalHeight` pixels wide and tall in the loaded image.
 */
import { getSanitizedDirtHexAtlasSvgText } from '../pathAutotiler2/hexPathSvgSource';

export const HEX_SVG_ARCHETYPE_COUNT = 13;

/** Cached resolved image — loaded once on first call. */
let cachedAtlas: HTMLImageElement | null = null;
let loadingPromise: Promise<HTMLImageElement> | null = null;

/**
 * Returns a pre-loaded HTMLImageElement for the dirt hex SVG atlas.
 * Resolves when the image is ready. Subsequent calls return the same instance.
 */
export function loadDirtHexSvgAtlas(): Promise<HTMLImageElement> {
    if (cachedAtlas) {
        return Promise.resolve(cachedAtlas);
    }
    if (loadingPromise) {
        return loadingPromise;
    }

    loadingPromise = loadSvgFromRawText(getSanitizedDirtHexAtlasSvgText()).then((img) => {
        cachedAtlas = img;
        loadingPromise = null;
        return img;
    });
    return loadingPromise;
}

/** Returns the already-cached atlas, or null if still loading. */
export function getDirtHexSvgAtlasSync(): HTMLImageElement | null {
    return cachedAtlas;
}

// ── internal ──────────────────────────────────────────────────────────────────

function loadSvgFromRawText(svgText: string): Promise<HTMLImageElement> {
    const blob = new Blob([svgText], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);

    return new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Failed to load dirt hex SVG atlas'));
        };
        img.src = url;
    });
}
