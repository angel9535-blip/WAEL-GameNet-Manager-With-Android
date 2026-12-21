const { app, BrowserWindow, Menu, Tray, nativeImage, ipcMain } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { getLicenseStatus, activateLicense } = require('./licensing.cjs');
const {
  loadLanConfig,
  saveLanConfig,
  regeneratePin,
  startLanServer,
  stopLanServer,
  getServerStatus,
  discoverLanServers,
  getLocalIPv4Addresses,
  broadcastLicenseStatus,
} = require('./syncServer.cjs');

let mainWindow = null;
let tray = null;
let isQuitting = false;

function resolveAppIconPath() {
  const candidates = [
    path.join(__dirname, '../dist/icon.png'),
    path.join(__dirname, '../build/icon.png'),
    path.join(__dirname, '../public/icon.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function getTrayTooltipText(shopName) {
  const cleaned = String(shopName || '').trim();
  return cleaned ? `${cleaned} | مدیریت گیم‌نت` : 'مدیریت و صندوق گیم‌نت';
}

function restoreMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createTray() {
  if (tray && !tray.isDestroyed()) return tray;
  const iconPath = resolveAppIconPath();
  let trayImage = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
  if (!trayImage.isEmpty() && process.platform === 'win32') {
    trayImage = trayImage.resize({ width: 32, height: 32 });
  }

  tray = new Tray(trayImage);
  tray.setToolTip(getTrayTooltipText(loadBrandingShopName()));

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'باز کردن برنامه',
      click: () => {
        restoreMainWindow();
      },
    },
    { type: 'separator' },
    {
      label: 'Exit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    restoreMainWindow();
  });
  tray.on('double-click', () => {
    restoreMainWindow();
  });

  return tray;
}

function getBrandingPath() {
  return path.join(app.getPath('userData'), 'branding.json');
}

function readInstallerShopNameFromRegistry() {
  if (process.platform !== 'win32') return '';
  try {
    const out = execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; (Get-ItemProperty -Path 'HKCU:\\Software\\WaelGameNetManager' -Name 'ShopName' -ErrorAction SilentlyContinue).ShopName",
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 3000 }
    );
    const cleaned = String(out || '').trim().slice(0, 64);
    if (cleaned) return cleaned;
  } catch {
    // Fallback to reg query if PowerShell unavailable
  }
  try {
    const out = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\WaelGameNetManager', '/v', 'ShopName'],
      { encoding: 'utf8', windowsHide: true, timeout: 2500 }
    );
    const match = out.match(/ShopName\s+REG_SZ\s+([^\r\n]+)/i);
    return match ? match[1].trim().slice(0, 64) : '';
  } catch {
    return '';
  }
}

function saveBrandingShopName(shopName) {
  const cleaned = String(shopName || '').trim().slice(0, 64);
  try {
    const brandingPath = getBrandingPath();
    const dir = path.dirname(brandingPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${brandingPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ shopName: cleaned }, null, 2), 'utf8');
    fs.renameSync(tmp, brandingPath);
  } catch {
    // Best effort
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setTitle(
      cleaned ? `${cleaned} | مدیریت و صندوق گیم‌نت` : 'مدیریت و صندوق گیم‌نت | GameNet Manager'
    );
  }
  if (tray && !tray.isDestroyed()) {
    tray.setToolTip(getTrayTooltipText(cleaned));
  }
  return cleaned;
}

function loadBrandingShopName() {
  try {
    const brandingPath = getBrandingPath();
    if (fs.existsSync(brandingPath)) {
      const parsed = JSON.parse(fs.readFileSync(brandingPath, 'utf8'));
      if (parsed && typeof parsed.shopName === 'string' && parsed.shopName.trim()) {
        return parsed.shopName.trim().slice(0, 64);
      }
    }
  } catch {
    // Ignore invalid JSON
  }
  const fromReg = readInstallerShopNameFromRegistry();
  if (fromReg) {
    saveBrandingShopName(fromReg);
    return fromReg;
  }
  return '';
}

function createWindow() {
  const initialShopName = loadBrandingShopName();
  const windowIcon = resolveAppIconPath();

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: initialShopName
      ? `${initialShopName} | مدیریت و صندوق گیم‌نت`
      : 'مدیریت و صندوق گیم‌نت | GameNet Manager',
    icon: windowIcon,
    backgroundColor: '#090d18',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false, // Prevents throttling when minimized!
      webSecurity: true,
    },
  });

  // Load the built Vite index.html
  mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      createTray();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Single instance lock (prevent multiple instances opening simultaneously)
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    restoreMainWindow();
  });

  app.whenReady().then(async () => {
    // Set App User Model ID for Windows Notifications
    app.setAppUserModelId('com.wael.gamenet');

    ipcMain.handle('license:get-status', () => {
      return getLicenseStatus();
    });

    ipcMain.handle('license:activate', (_event, key) => {
      const result = activateLicense(key);
      if (result && result.success) {
        try {
          broadcastLicenseStatus();
        } catch {}
      }
      return result;
    });

    ipcMain.handle('lan:get-config', () => {
      const cfg = loadLanConfig();
      return {
        ...cfg,
        localIps: getLocalIPv4Addresses(),
        serverName: os.hostname(),
      };
    });

    ipcMain.handle('lan:save-config', async (_event, partial) => {
      return await saveLanConfig(partial || {});
    });

    ipcMain.handle('lan:regenerate-pin', () => {
      return regeneratePin();
    });

    ipcMain.handle('lan:get-server-status', () => {
      return getServerStatus();
    });

    ipcMain.handle('lan:discover-servers', async () => {
      return await discoverLanServers(1500);
    });

    ipcMain.handle('branding:get-shop-name', () => {
      return { shopName: loadBrandingShopName() };
    });

    ipcMain.handle('branding:set-shop-name', (_event, shopName) => {
      return { shopName: saveBrandingShopName(shopName) };
    });

    const initialLanConfig = loadLanConfig();
    if (initialLanConfig.role === 'server') {
      await startLanServer();
    }

    createTray();
    createWindow();

    app.on('activate', () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        createWindow();
      } else {
        restoreMainWindow();
      }
    });
  });
}

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  if (tray && !tray.isDestroyed()) {
    tray.destroy();
    tray = null;
  }
  stopLanServer().catch(() => {});
});

app.on('window-all-closed', () => {
  if (isQuitting && process.platform !== 'darwin') {
    app.quit();
  }
});
