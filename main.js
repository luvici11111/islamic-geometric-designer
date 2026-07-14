const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let devPanelWindow = null;
const isDev = process.argv.includes('--dev');

// ── Log buffer: يحفظ آخر 500 سجل حتى لو Dev Panel لم يكن مفتوحاً ──
const _logBuffer = [];
const LOG_BUFFER_MAX = 500;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1000,
    minWidth: 1200,
    minHeight: 700,
    backgroundColor: '#1a1a2e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    },
    titleBarStyle: 'hiddenInset',
    title: 'Islamic Geometric Designer'
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (devPanelWindow) devPanelWindow.close();
  });

  buildMenu();
}

function createDevPanel() {
  if (devPanelWindow) {
    devPanelWindow.focus();
    return;
  }
  devPanelWindow = new BrowserWindow({
    width: 1100,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0d1117',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    },
    title: 'Dev Panel — Islamic Designer',
    parent: mainWindow,
    show: true
  });

  devPanelWindow.loadFile(path.join(__dirname, 'dev-panel', 'dev-panel.html'));

  devPanelWindow.on('closed', () => {
    devPanelWindow = null;
  });
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'New', accelerator: 'CmdOrCtrl+N', click: () => mainWindow.webContents.send('menu:new') },
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: async () => {
          const result = await dialog.showOpenDialog(mainWindow, {
            filters: [{ name: 'Islamic Designer', extensions: ['igd', 'json'] }]
          });
          if (!result.canceled) mainWindow.webContents.send('menu:open', result.filePaths[0]);
        }},
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => mainWindow.webContents.send('menu:save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: async () => {
          const result = await dialog.showSaveDialog(mainWindow, {
            filters: [{ name: 'Islamic Designer', extensions: ['igd'] }]
          });
          if (!result.canceled) mainWindow.webContents.send('menu:saveAs', result.filePath);
        }},
        { type: 'separator' },
        {
          label: 'Export',
          submenu: [
            { label: 'Export PNG…', click: () => mainWindow.webContents.send('menu:export', 'png') },
            { label: 'Export SVG…', click: () => mainWindow.webContents.send('menu:export', 'svg') },
            { label: 'Export DXF…', click: () => mainWindow.webContents.send('menu:export', 'dxf') },
            { label: 'Export PDF…', click: () => mainWindow.webContents.send('menu:export', 'pdf') },
            { label: 'Export STL…', click: () => mainWindow.webContents.send('menu:export', 'stl') },
            { label: 'Export G-code…', click: () => mainWindow.webContents.send('menu:export', 'gcode') }
          ]
        },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: () => mainWindow.webContents.send('menu:undo') },
        { label: 'Redo', accelerator: 'CmdOrCtrl+Shift+Z', click: () => mainWindow.webContents.send('menu:redo') },
        { type: 'separator' },
        { label: 'Select All', accelerator: 'CmdOrCtrl+A', click: () => mainWindow.webContents.send('menu:selectAll') },
        { label: 'Deselect', accelerator: 'Escape', click: () => mainWindow.webContents.send('menu:deselect') }
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'Zoom In', accelerator: 'CmdOrCtrl+Equal', click: () => mainWindow.webContents.send('menu:zoom', 1.2) },
        { label: 'Zoom Out', accelerator: 'CmdOrCtrl+Minus', click: () => mainWindow.webContents.send('menu:zoom', 0.8) },
        { label: 'Fit to Window', accelerator: 'CmdOrCtrl+0', click: () => mainWindow.webContents.send('menu:fitView') },
        { type: 'separator' },
        { label: 'Toggle Grid', accelerator: 'CmdOrCtrl+G', click: () => mainWindow.webContents.send('menu:toggleGrid') },
        { label: 'Toggle Rulers', accelerator: 'CmdOrCtrl+R', click: () => mainWindow.webContents.send('menu:toggleRulers') },
        { label: 'Toggle Snap', accelerator: 'CmdOrCtrl+Shift+G', click: () => mainWindow.webContents.send('menu:toggleSnap') },
        { type: 'separator' },
        { label: 'Toggle Annotations', click: () => mainWindow.webContents.send('menu:toggleAnnotations') }
      ]
    },
    {
      label: 'Dev',
      submenu: [
        { label: 'Open Dev Panel', accelerator: 'CmdOrCtrl+Shift+D', click: createDevPanel },
        { label: 'Reload App', accelerator: 'CmdOrCtrl+Shift+R', click: () => mainWindow.reload() },
        { label: 'Toggle DevTools', accelerator: 'F12', click: () => mainWindow.webContents.toggleDevTools() }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ── IPC Handlers ──────────────────────────────────────────────

ipcMain.handle('fs:readFile', async (_, filePath) => {
  try {
    return { ok: true, data: fs.readFileSync(filePath, 'utf-8') };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('fs:writeFile', async (_, filePath, data) => {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, data, 'utf-8');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('fs:readDir', async (_, dirPath) => {
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return { ok: true, entries: entries.map(e => ({ name: e.name, isDir: e.isDirectory() })) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ── [جديد] إرسال السجلات المحفوظة عند طلب Dev Panel ──
ipcMain.handle('dev:getLogs', () => {
  return { ok: true, entries: [..._logBuffer] };
});

// ── [جديد] قراءة شجرة الملفات الكاملة بشكل recursive ──
ipcMain.handle('fs:readTree', async (_, rootPath) => {
  try {
    function readDir(dirPath, depth) {
      if (depth > 5) return []; // حماية من التكرار اللانهائي
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      const result = [];
      for (const e of entries) {
        // تجاهل المجلدات والملفات غير المهمة
        if (e.name === 'node_modules' || e.name === '.git' ||
            e.name === 'dist' || e.name.startsWith('.')) continue;
        const fullPath = path.join(dirPath, e.name);
        if (e.isDirectory()) {
          result.push({
            name: e.name,
            isDir: true,
            path: fullPath,
            children: readDir(fullPath, depth + 1)
          });
        } else {
          result.push({
            name: e.name,
            isDir: false,
            path: fullPath
          });
        }
      }
      return result;
    }
    const tree = readDir(rootPath, 0);
    return { ok: true, tree };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ── [جديد] حذف ملف أو مجلد ──
ipcMain.handle('fs:delete', async (_, targetPath) => {
  try {
    const stat = fs.statSync(targetPath);
    if (stat.isDirectory()) {
      fs.rmSync(targetPath, { recursive: true, force: true });
    } else {
      fs.unlinkSync(targetPath);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ── [جديد] إرجاع المسار الحقيقي لمجلد البرنامج ──
ipcMain.handle('fs:getAppRoot', () => {
  return { ok: true, path: __dirname };
});

ipcMain.handle('dialog:save', async (_, options) => {
  return dialog.showSaveDialog(mainWindow, options);
});

ipcMain.handle('dialog:open', async (_, options) => {
  return dialog.showOpenDialog(mainWindow, options);
});

ipcMain.handle('dev:openPanel', () => {
  createDevPanel();
});

ipcMain.handle('dev:reloadModule', async (_, filePath) => {
  // Signal renderer to hot-reload a specific module
  mainWindow.webContents.send('dev:moduleReloaded', filePath);
  return { ok: true };
});


// ── إنشاء مجلد جديد ──
ipcMain.handle('fs:mkdir', async (_, dirPath) => {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ── إعادة تسمية ملف أو مجلد ──
ipcMain.handle('fs:rename', async (_, oldPath, newPath) => {
  try {
    fs.renameSync(oldPath, newPath);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ── نظام Log المُحسَّن: يحفظ في buffer ويرسل للنافذة ──
ipcMain.on('log:fromRenderer', (_, entry) => {
  // احفظ دائماً في الـ buffer بغض النظر عن حالة Dev Panel
  _logBuffer.push(entry);
  if (_logBuffer.length > LOG_BUFFER_MAX) {
    _logBuffer.shift(); // احذف الأقدم عند الامتلاء
  }

  if (isDev) {
    const level = (entry.level || 'INFO').padEnd(5);
    console.log(`[${level}] ${entry.message}`);
  }

  // أرسل للـ Dev Panel فقط إذا كانت مفتوحة
  if (devPanelWindow) {
    devPanelWindow.webContents.send('log:entry', entry);
  }
});

app.whenReady().then(createMainWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (!mainWindow) createMainWindow();
});
