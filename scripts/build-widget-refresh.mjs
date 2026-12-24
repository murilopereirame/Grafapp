// Bundles src/widgets/extension/refresh.ts into one script for the iOS widget extension.
// The patched build phase of the ExpoWidgets pod runs this. Usage: node scripts/build-widget-refresh.mjs <output .js>
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { rolldown } from 'rolldown';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(process.argv[2] ?? 'widget-refresh.js');

const bundle = await rolldown({
  cwd: root,
  input: 'src/widgets/extension/refresh.ts',
  platform: 'neutral',
  // The extension has no fetch, so requests go through Swift.
  resolve: { alias: { '@/grafana/http': path.join(root, 'src/widgets/extension/http.ts'), '@': path.join(root, 'src') } },
  plugins: [{
    name: 'same-http-for-relative-imports',
    resolveId: (id, importer) => (id === './http' && importer?.includes('/src/grafana/') ? path.join(root, 'src/widgets/extension/http.ts') : null),
  }],
  transform: { target: 'safari16.4' },
  external: [],
  onwarn(warning) {
    // Anything unresolved, such as React Native, would only fail on the device.
    throw new Error(warning.message);
  },
});
await bundle.write({ file: output, format: 'iife', minify: true });
console.log(`Wrote ${path.relative(root, output)}`);
