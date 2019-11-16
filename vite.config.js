import { defineConfig } from 'vite';

// Served from https://knottx.github.io/box-drop/ — dev and preview use the same
// base so asset URLs behave identically locally (http://localhost:5173/box-drop/).
export default defineConfig({
  base: '/box-drop/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
