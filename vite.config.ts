import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Alles in één HTML-bestand, zodat dist/index.html met dubbelklikken opent.
export default defineConfig({
  plugins: [viteSingleFile()],
  // De test van de thema's leest hun kleuren.
  test: { css: { include: /themes/ } },
  build: { assetsInlineLimit: 100_000_000 },
});
