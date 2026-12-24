const fs = require('node:fs');
const path = require('node:path');

/** Finds the file for a URL path. Paths without a file are app routes, which index.html handles. */
function resolveFile(root, pathname) {
  const index = path.join(root, 'index.html');
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return index;
  }
  const file = path.resolve(root, `.${path.posix.normalize(`/${decoded}`)}`);
  if (!file.startsWith(root + path.sep)) return index;
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? file : index;
}

const isHttp = (url) => {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

module.exports = { isHttp, resolveFile };
