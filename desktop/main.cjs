const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const mac = process.platform === 'darwin'
app.setName('TruckMatch')
if (!app.isPackaged && process.env.TRUCKMATCH_TEST_DIR)
  app.setPath('userData', process.env.TRUCKMATCH_TEST_DIR)
let main
function createWindow() {
  main = new BrowserWindow({
    width: 1270,
    height: 850,
    minWidth: 920,
    minHeight: 670,
    show: false,
    title: 'TruckMatch',
    backgroundColor: '#f6f7f4',
    icon: path.join(__dirname, 'icon.png'),
    ...(mac ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 17 } } : {}),
    autoHideMenuBar: !mac,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
    },
  })
  main.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  main.webContents.on('will-navigate', (event) => event.preventDefault())
  main.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(false))
  main.webContents.session.setPermissionCheckHandler(() => false)
  main.loadFile(path.join(__dirname, 'index.html'))
  main.once('ready-to-show', () => main.show())
  main.on('closed', () => {
    main = null
  })
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (main) {
      if (main.isMinimized()) main.restore()
      main.show()
      main.focus()
    }
  })
  app.whenReady().then(() => {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(mac ? [{ role: 'appMenu' }] : []),
        { role: 'fileMenu' },
        { role: 'editMenu' },
        {
          label: 'View',
          submenu: [
            { role: 'resetZoom' },
            { role: 'zoomIn' },
            { role: 'zoomOut' },
            { type: 'separator' },
            { role: 'togglefullscreen' },
          ],
        },
        { role: 'windowMenu' },
      ]),
    )
    ipcMain.handle('save-report', async (event, bytes, title) => {
      if (
        !main ||
        event.sender !== main.webContents ||
        event.senderFrame !== main.webContents.mainFrame ||
        !(bytes instanceof Uint8Array)
      )
        throw Error('Invalid export')
      const clean =
        String(title)
          .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
          .slice(0, 100)
          .trim() || 'Deliveries'
      const { filePath, canceled } = await dialog.showSaveDialog(main, {
        title: 'Save Excel report',
        defaultPath: 'TruckMatch - ' + clean + '.xlsx',
        filters: [{ name: 'Excel', extensions: ['xlsx'] }],
        properties: ['showOverwriteConfirmation', 'createDirectory'],
      })
      if (!filePath || canceled) return false
      if (!/\.xlsx$/i.test(filePath)) throw Error('Expected .xlsx')
      await fs.writeFile(filePath, bytes)
      return true
    })
    createWindow()
    app.on('activate', () => {
      if (!main) createWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (!mac) app.quit()
  })
}
