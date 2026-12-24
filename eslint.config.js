const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expo,
  { ignores: ['dist/*', 'desktop/web/*', 'desktop/dist/*', 'ios/*', 'android/*'] },
  { files: ['desktop/*.cjs'], languageOptions: { globals: { __dirname: 'readonly', Buffer: 'readonly', process: 'readonly' } } },
]);
