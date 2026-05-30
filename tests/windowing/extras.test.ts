import { describe, expect, it } from 'vitest';
import { decodeChatWindowExtras, decodeMinimapWindowExtras } from '../../src/ui/windowing/extras';

describe('window extras codecs', () => {
    it('decodes chat extras with defaults on bad input', () => {
        const decoded = decodeChatWindowExtras(
            { expandedPosition: { x: 50 }, isCollapsed: true },
            {
                expandedPosition: { x: 1, y: 2 },
                expandedSize: { width: 3, height: 4 },
                isCollapsed: false,
            }
        );
        expect(decoded).toEqual({
            expandedPosition: { x: 50, y: 2 },
            expandedSize: { width: 3, height: 4 },
            isCollapsed: true,
        });
    });

    it('decodes minimap extras with defaults on bad input', () => {
        const decoded = decodeMinimapWindowExtras(
            { expandedPosition: { y: 11 } },
            {
                expandedPosition: { x: 9, y: 8 },
                isCollapsed: false,
            }
        );
        expect(decoded).toEqual({
            expandedPosition: { x: 9, y: 11 },
            isCollapsed: false,
        });
    });

    it('rejects NaN/Infinity values and falls back to defaults', () => {
        const decoded = decodeChatWindowExtras(
            {
                expandedPosition: { x: Number.NaN, y: Number.POSITIVE_INFINITY },
                expandedSize: { width: Number.NEGATIVE_INFINITY, height: 120 },
            },
            {
                expandedPosition: { x: 10, y: 20 },
                expandedSize: { width: 300, height: 200 },
                isCollapsed: false,
            }
        );
        expect(decoded).toEqual({
            expandedPosition: { x: 10, y: 20 },
            expandedSize: { width: 300, height: 120 },
            isCollapsed: false,
        });
    });
});
