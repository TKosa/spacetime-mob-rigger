import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

const enableBuildSourcemap = process.env.VITE_BUILD_SOURCEMAP === 'true';

export default defineConfig({
  logLevel: 'warn',
  build: {
    outDir: 'dist',
    sourcemap: enableBuildSourcemap,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        notepad: resolve(__dirname, 'notepad.html'),
        mobRigShortcut: resolve(__dirname, 'mob-rig-debug.html'),
        mobRigDebug: resolve(__dirname, 'src/renderer/mobVisuals/rigged_mobs/mob-rig-debug.html'),
      },
    },
  },
  test: {
    environment: 'jsdom'
  }
});
