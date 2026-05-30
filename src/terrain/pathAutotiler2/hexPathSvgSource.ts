import rawDirtHexAtlasSvg from '../../visual-assets/paths/dirt_hex_atlas.svg?raw';

const EDITOR_HEX_BOUNDARY_STROKE = '#ff00ff';

let sanitizedDirtHexAtlasSvgText: string | null = null;

// The engine owns the canonical hex boundary. The magenta polygons embedded in
// the authored SVG are editor/debug guides and should not participate in final
// clipping or rasterisation.
export function getSanitizedDirtHexAtlasSvgText(): string {
  if (sanitizedDirtHexAtlasSvgText) {
    return sanitizedDirtHexAtlasSvgText;
  }
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    sanitizedDirtHexAtlasSvgText = rawDirtHexAtlasSvg;
    return sanitizedDirtHexAtlasSvgText;
  }

  const parser = new DOMParser();
  const document = parser.parseFromString(rawDirtHexAtlasSvg, 'image/svg+xml');
  for (const polygon of Array.from(document.querySelectorAll('svg > g > polygon'))) {
    const fill = polygon.getAttribute('fill');
    const stroke = polygon.getAttribute('stroke');
    if (fill === 'none' && stroke === EDITOR_HEX_BOUNDARY_STROKE) {
      polygon.remove();
    }
  }
  sanitizedDirtHexAtlasSvgText = new XMLSerializer().serializeToString(document);
  return sanitizedDirtHexAtlasSvgText;
}
