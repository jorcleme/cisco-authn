import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: ['cjs'],
  target: 'node18',
  splitting: false,
  clean: true,
  dts: false,
  sourcemap: false,
  shims: true,
  banner: { js: '#!/usr/bin/env node' },
  outExtension: () => ({ js: '.js' }),
});
