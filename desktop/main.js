'use strict';

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const { ProfileStore } = require('./lib/profiles');
const { VpnManager } = require('./lib/vpn');

const configsDir = () => path.join(app.getPath('userData'), 'configs');
const logLines = [];

function log(msg) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  logLines.push(line);
  if (logLines.length > 400) logLines.shift();
  console.log(line);
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send('vpn:log', line);
  }
}

let store;
let vpn;
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 720,
    minHeight: 520,
    title: 'RoamVPN',
    backgroundColor: '#070b14',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

function loadCatalog() {
  const file = path.join(__dirname, '..', 'shared', 'servers.json');
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
}

// ---------- IPC ----------
function registerIpc() {
  ipcMain.handle('servers:list', () => loadCatalog());

  ipcMain.handle('profiles:list', () => store.list());
  ipcMain.handle('profiles:add', (_e, profile) => {
    const created = store.add(profile);
    vpn.setProfiles(store.list());
    return created;
  });
  ipcMain.handle('profiles:update', (_e, id, patch) => {
    const updated = store.update(id, patch);
    vpn.setProfiles(store.list());
    return updated;
  });
  ipcMain.handle('profiles:remove', (_e, id) => {
    const removed = store.remove(id);
    vpn.setProfiles(store.list());
    return removed;
  });
  ipcMain.handle('profiles:import', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: 'Import a VPN config',
      properties: ['openFile'],
      filters: [
        { name: 'VPN configs', extensions: ['conf', 'ovpn', 'wg'] },
        { name: 'All files', extensions: ['*'] },
      ],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const file = res.filePaths[0];
    const isOvn = /\.ovpn$/i.test(file);
    const base = path.basename(file);
    const profile = store.add({
      name: base.replace(/\.(conf|ovpn|wg)$/i, ''),
      protocol: isOvn ? 'openvpn' : 'wireguard',
      configPath: file,
      country: base,
      flag: '📄',
    });
    vpn.setProfiles(store.list());
    log(`[profiles] imported ${base}`);
    return profile;
  });

  ipcMain.handle('vpn:connect', (_e, profileId) => {
    const profile = store.get(profileId);
    if (!profile) throw new Error('Unknown profile.');
    return vpn.connect(profile);
  });
  ipcMain.handle('vpn:disconnect', () => vpn.disconnect());
  ipcMain.handle('vpn:state', () => vpn.state);

  ipcMain.handle('settings:get', () => vpn.settings);
  ipcMain.handle('settings:set', (_e, patch) => {
    vpn.setSettings(patch);
    return vpn.settings;
  });

  ipcMain.handle('logs:get', () => logLines.slice(-150));
}

// ---------- lifecycle ----------
app.whenReady().then(() => {
  store = new ProfileStore(app.getPath('userData'));
  vpn = new VpnManager(configsDir(), log);
  vpn.setProfiles(store.list());
  vpn.on('state', (state) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('vpn:state', state);
  });
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  // Keep the tunnel alive when the window closes (like a tray app would).
  if (process.platform !== 'darwin' && vpn && vpn.session) {
    log('[vpn] window closed while connected — tunnel stays up. Use the app to disconnect.');
  }
  if (process.platform !== 'darwin') app.quit();
});
