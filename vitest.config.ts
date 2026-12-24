import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src'), 'react-native': path.resolve(__dirname, 'tests/react-native.ts') } },
  test: { include: ['tests/**/*.test.ts'] },
});
