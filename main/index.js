'use strict';

const { app, BrowserWindow, ipcMain, desktopCapturer, screen, systemPreferences, dialog, Tray, Menu, nativeImage } = require('electron');
const path = require('path');

const isDev = process.argv.includes('--dev');

// ── Config store (sem dependência externa no MVP) ─────────────────────────────
const configPath = path.join(app.getPath('userData'), 'config.json');
const fs = require('fs');

function loadConfig() {
  try { return JSON.parse(fs.readFileSync(configPath, 'utf8')); }
  catch { return {}; }
}
function saveConfig(data) {
  fs.writeFileSync(configPath, JSON.stringify({ ...loadConfig(), ...data }, null, 2));
}

// ── Window management ─────────────────────────────────────────────────────────

let mainWindow = null;
let tray = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 920,
    height: 640,
    minWidth: 760,
    minHeight: 520,
    frame: false,           // custom title bar
    transparent: false,
    backgroundColor: '#0a0a0f',
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
    icon: path.join(__dirname, '../assets/icon.png'),
    show: false,
  });

  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });
  });

  mainWindow.on('close', (e) => {
    // Hide to tray instead of closing
    e.preventDefault();
    mainWindow.hide();
  });

  return mainWindow;
}

function createSessionWindow(sessionId) {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  const win = new BrowserWindow({
    width: Math.min(1400, width - 100),
    height: Math.min(900, height - 100),
    minWidth: 800,
    minHeight: 600,
    frame: false,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: false,
  });

  win.loadFile(path.join(__dirname, '../renderer/session.html'));
  win.once('ready-to-show', () => win.show());
  win.sessionId = sessionId;

  return win;
}

// ── Tray ──────────────────────────────────────────────────────────────────────

function createTray() {
  // Use a simple 16x16 image as tray icon fallback
  const icon = nativeImage.createFromDataURL(
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAABmJLR0QA/wD/AP+gvaeTAAAAV0lEQVQ4jWNgGAVUBv//MzAw/KeGASz//zP8J9MAFvz/GfATp4H/DPiJUw8DBv/E6cGHARdFNkE2gNQA3ABSNYAiQGoAqQGkBpAaQGoAqQGkBpAaQGoAZAAA7C8JGdZVZHMAAAAASUVORK5CYII='
  );

  tray = new Tray(icon);
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Abrir RemoteAccess', click: () => mainWindow?.show() },
    { type: 'separator' },
    { label: 'Sair', click: () => { app.isQuiting = true; app.quit(); } },
  ]);
  tray.setToolTip('RemoteAccess');
  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => mainWindow?.show());
}

// ── IPC Handlers ──────────────────────────────────────────────────────────────

// Window controls
ipcMain.on('window:minimize', () => mainWindow?.minimize());
ipcMain.on('window:maximize', () => {
  if (mainWindow?.isMaximized()) mainWindow.unmaximize();
  else mainWindow?.maximize();
});
ipcMain.on('window:close', () => mainWindow?.hide());
ipcMain.on('window:show-main', () => mainWindow?.show());

// Screen sources for host
ipcMain.handle('screen:get-sources', async () => {
  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 320, height: 180 },
      fetchWindowIcons: true,
    });
    return sources.map((s) => ({
      id: s.id,
      name: s.name,
      thumbnail: s.thumbnail.toDataURL(),
    }));
  } catch (err) {
    console.error('getSources error:', err);
    return [];
  }
});

// Config persistence
ipcMain.handle('config:get', (_, key) => {
  const cfg = loadConfig();
  return key ? cfg[key] : cfg;
});
ipcMain.handle('config:set', (_, key, value) => {
  saveConfig({ [key]: value });
  return true;
});

// Open session window
ipcMain.handle('session:open-window', (_, sessionId) => {
  createSessionWindow(sessionId);
  return true;
});

// Input injection (host side) — requires robotjs or native API
// In MVP: log only; in production replace with actual robot/input library
ipcMain.on('input:mouse-move', (_, { x, y, scaleX, scaleY }) => {
  // In production: robot.moveMouse(x * scaleX, y * scaleY)
  // console.log('MOUSE_MOVE', x, y);
});
ipcMain.on('input:mouse-click', (_, { x, y, button, scaleX, scaleY }) => {
  // robot.mouseClick(button)
});
ipcMain.on('input:key-press', (_, { key, modifiers }) => {
  // robot.keyTap(key, modifiers)
});
ipcMain.on('input:scroll', (_, { deltaY }) => {
  // robot.scrollMouse(0, deltaY > 0 ? 3 : -3)
});

// System info
ipcMain.handle('system:info', () => ({
  platform: process.platform,
  hostname: require('os').hostname(),
  username: require('os').userInfo().username,
}));

// Screen permission check (macOS)
ipcMain.handle('system:check-screen-permission', async () => {
  if (process.platform === 'darwin') {
    const status = systemPreferences.getMediaAccessStatus('screen');
    return status === 'granted';
  }
  return true;
});

// ── App lifecycle ─────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  createMainWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    else mainWindow?.show();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  app.isQuiting = true;
});
