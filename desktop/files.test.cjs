const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { isHttp, resolveFile } = require('./files.cjs');

test('serves only files inside the web folder', () => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'grafapp-'));
  const root = path.join(top, 'web');
  fs.mkdirSync(path.join(root, 'js'), { recursive: true });
  fs.writeFileSync(path.join(root, 'index.html'), '');
  fs.writeFileSync(path.join(root, 'js', 'a b.js'), '');
  fs.writeFileSync(path.join(top, 'secret.txt'), '');
  const index = path.join(root, 'index.html');

  assert.equal(resolveFile(root, '/js/a%20b.js'), path.join(root, 'js', 'a b.js'));
  assert.equal(resolveFile(root, '/'), index);
  assert.equal(resolveFile(root, '/dashboard/abc'), index);
  assert.equal(resolveFile(root, '/../secret.txt'), index);
  assert.equal(resolveFile(root, '/%2e%2e%2fsecret.txt'), index);
  assert.equal(resolveFile(root, '/%'), index);
  fs.rmSync(top, { recursive: true });
});

test('allows only web addresses', () => {
  assert.ok(isHttp('https://example.com'));
  assert.ok(!isHttp('file:///etc/passwd'));
  assert.ok(!isHttp('not a url'));
});
