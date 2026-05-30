import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CameraController } from '../../src/controller/CameraController';
import type { TileMapRenderer } from '../../src/renderer/tilemap/TileMapRenderer';

function createRendererStub(): TileMapRenderer {
  return {
    getCameraFocus: vi.fn(() => ({ x: 5, y: 5 })),
    getVisualCharacterPosition: vi.fn(() => ({ x: 5, y: 5 })),
    panCameraByScreen: vi.fn(),
    setCameraFocus: vi.fn(),
  } as unknown as TileMapRenderer;
}

function dispatchKey(target: EventTarget, type: 'keydown' | 'keyup', init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe('CameraController', () => {
  let rafCallback: FrameRequestCallback | null = null;

  beforeEach(() => {
    rafCallback = null;
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => {
      rafCallback = callback;
      return 1;
    }));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('consumes plain arrow keys and pans the camera', () => {
    const renderer = createRendererStub();
    const controller = new CameraController(renderer);

    const keydown = dispatchKey(window, 'keydown', { key: 'ArrowRight' });
    rafCallback?.(16);

    expect(keydown.defaultPrevented).toBe(true);
    expect(renderer.panCameraByScreen).toHaveBeenCalled();

    const keyup = dispatchKey(window, 'keyup', { key: 'ArrowRight' });

    expect(keyup.defaultPrevented).toBe(true);

    controller.dispose();
  });

  it('leaves modified arrow keys available for placement shortcuts', () => {
    const renderer = createRendererStub();
    const controller = new CameraController(renderer);

    const keydown = dispatchKey(window, 'keydown', { key: 'ArrowRight', shiftKey: true });
    rafCallback?.(16);

    expect(keydown.defaultPrevented).toBe(false);
    expect(renderer.panCameraByScreen).not.toHaveBeenCalled();

    controller.dispose();
  });
});
