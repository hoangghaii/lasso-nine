import { defineConfig } from 'vitest/config';
import { TITLE } from './src/config.ts';

export default defineConfig({
  // Relative paths, so the build also runs from a sub-folder.
  base: './',
  plugins: [{ name: 'title', transformIndexHtml: (html) => html.replaceAll('%TITLE%', TITLE) }],
  test: {
    include: ['test/**/*.test.ts'],
    // Tests compare the stylesheet with the prototype's.
    css: true,
    testTimeout: 60_000,
  },
});
