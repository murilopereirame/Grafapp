const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, ipcMain, nativeTheme, net, protocol, safeStorage, screen, shell } = require('electron');

const { isHttp, resolveFile } = require('./files.cjs');

const ORIGIN = 'app://grafapp';
const WEB = path.join(__dirname, 'web');
const POLICY = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-src 'none'";

// Gives the page a real origin, so that storage persists and routes work.
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

const dataFile = (name) => path.join(app.getPath('userData'), name);

function readJson(name) {
  try {
    return JSON.parse(fs.readFileSync(dataFile(name), 'utf8'));
  } catch {
    return {};
  }
}

/** Replaces the file in one step, so that a crash can't leave half of it. */
function writeJson(name, value) {
  const file = dataFile(name);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(value), { mode: 0o600 });
  fs.renameSync(`${file}.tmp`, file);
}

/** Registers a call that only the app's own page can make. */
function handle(channel, run) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!event.senderFrame?.url.startsWith(`${ORIGIN}/`)) throw new Error('Not allowed');
    return run(...args);
  });
}

handle('request', async ({ method, url, headers, body, timeoutMs }) => {
  if (!isHttp(url) || !['GET', 'POST'].includes(method)) throw new Error('Not allowed');
  const signal = AbortSignal.timeout(Math.min(Number(timeoutMs) || 30_000, 120_000));
  try {
    const response = await net.fetch(url, { method, headers, body, signal, credentials: 'omit' });
    return { status: response.status, contentType: response.headers.get('content-type') ?? '', body: await response.text() };
  } catch (error) {
    throw signal.aborted ? new Error('timeout') : error;
  }
});

handle('secrets:get', (key) => {
  const saved = readJson('credentials.json')[key];
  return saved ? safeStorage.decryptString(Buffer.from(saved, 'base64')) : null;
});
handle('secrets:set', (key, value) => {
  writeJson('credentials.json', { ...readJson('credentials.json'), [key]: safeStorage.encryptString(value).toString('base64') });
});
handle('secrets:remove', (key) => {
  const { [key]: _removed, ...rest } = readJson('credentials.json');
  writeJson('credentials.json', rest);
});

handle('open-external', (url) => {
  if (isHttp(url)) return shell.openExternal(url);
});

/** The last window position, unless that screen is gone. */
function savedBounds() {
  const saved = readJson('window.json');
  if (!saved.width || !saved.height) return {};
  const visible = screen.getAllDisplays().some(({ workArea: a }) =>
    saved.x < a.x + a.width - 80 && saved.x + saved.width > a.x + 80 && saved.y >= a.y - 10 && saved.y < a.y + a.height - 80);
  return visible ? saved : { width: saved.width, height: saved.height };
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 840,
    ...savedBounds(),
    minWidth: 360,
    minHeight: 480,
    title: 'Grafapp',
    autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#111217' : '#F3F4F7',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  window.on('close', () => writeJson('window.json', window.getNormalBounds()));
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttp(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) event.preventDefault();
  });
  void window.loadURL(`${ORIGIN}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (!window) return createWindow();
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
  void app.whenReady().then(() => {
    // Linux without a keyring has nothing to encrypt with. The file is still readable only by this user.
    if (process.platform === 'linux' && !safeStorage.isEncryptionAvailable()) safeStorage.setUsePlainTextEncryption(true);
    protocol.handle('app', async (request) => {
      const file = resolveFile(WEB, new URL(request.url).pathname);
      const response = await net.fetch(pathToFileURL(file).toString());
      const headers = new Headers(response.headers);
      headers.set('Content-Security-Policy', POLICY);
      return new Response(response.body, { status: response.status, headers });
    });
    createWindow();
  });
}
