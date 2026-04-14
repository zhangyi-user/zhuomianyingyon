import { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage } from 'electron'
import { join } from 'path'
import Store from 'electron-store'

interface WindowState {
  x?: number
  y?: number
  width: number
  height: number
  isMaximized: boolean
}

interface AppSettings {
  theme: string
  fontSize: number
}

interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

interface FavoriteItem {
  path: string
  name: string
  type: 'file' | 'folder'
  order: number
}

interface StoreSchema {
  windowState: WindowState
  settings: AppSettings
  recentFiles: RecentFile[]
  favorites: FavoriteItem[]
}

const store = new Store<StoreSchema>({
  defaults: {
    windowState: {
      width: 1000,
      height: 700,
      isMaximized: false
    },
    settings: {
      theme: 'light',
      fontSize: 14
    },
    recentFiles: [],
    favorites: []
  }
})

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']

function createWindow(): void {
  const windowState = store.get('windowState')
  
  mainWindow = new BrowserWindow({
    width: windowState.width,
    height: windowState.height,
    x: windowState.x,
    y: windowState.y,
    minWidth: 600,
    minHeight: 400,
    frame: true,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    icon: join(__dirname, '../public/icon.png')
  })

  if (windowState.isMaximized) {
    mainWindow.maximize()
  }

  if (VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(VITE_DEV_SERVER_URL)
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(join(__dirname, '../dist/index.html'))
  }

  const saveWindowState = (): void => {
    if (!mainWindow) return
    const bounds = mainWindow.getBounds()
    const isMaximized = mainWindow.isMaximized()
    
    store.set('windowState', {
      x: isMaximized ? windowState.x : bounds.x,
      y: isMaximized ? windowState.y : bounds.y,
      width: isMaximized ? windowState.width : bounds.width,
      height: isMaximized ? windowState.height : bounds.height,
      isMaximized
    })
  }

  mainWindow.on('close', (e) => {
    saveWindowState()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function createTray(): void {
  const icon = nativeImage.createEmpty()
  tray = new Tray(icon)
  
  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示窗口',
      click: (): void => {
        if (mainWindow) {
          mainWindow.show()
          mainWindow.focus()
        } else {
          createWindow()
        }
      }
    },
    {
      label: '退出应用',
      click: (): void => {
        app.quit()
      }
    }
  ])
  
  tray.setToolTip('Electron Vue App')
  tray.setContextMenu(contextMenu)
  
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

app.whenReady().then(() => {
  createWindow()
  createTray()
  
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize()
})

ipcMain.handle('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize()
    return false
  } else {
    mainWindow?.maximize()
    return true
  }
})

ipcMain.handle('window:close', () => {
  mainWindow?.close()
})

ipcMain.handle('window:isMaximized', () => {
  return mainWindow?.isMaximized() ?? false
})

ipcMain.handle('dialog:openFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openFile'],
    filters: [
      { name: '文本文件', extensions: ['txt', 'md', 'json', 'js', 'ts', 'vue', 'html', 'css'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  })
  
  if (result.canceled || result.filePaths.length === 0) {
    return null
  }
  
  return result.filePaths[0]
})

ipcMain.handle('dialog:saveFile', async () => {
  const result = await dialog.showSaveDialog(mainWindow!, {
    filters: [
      { name: '文本文件', extensions: ['txt'] },
      { name: '所有文件', extensions: ['*'] }
    ]
  })
  
  if (result.canceled || !result.filePath) {
    return null
  }
  
  return result.filePath
})

ipcMain.handle('file:read', async (_event, filePath: string) => {
  try {
    const fs = await import('fs/promises')
    const content = await fs.readFile(filePath, 'utf-8')
    
    const recentFiles = store.get('recentFiles')
    const fileName = filePath.split(/[/\\]/).pop() || filePath
    const existingIndex = recentFiles.findIndex(f => f.path === filePath)
    
    if (existingIndex >= 0) {
      recentFiles.splice(existingIndex, 1)
    }
    
    recentFiles.unshift({
      path: filePath,
      name: fileName,
      lastOpened: Date.now()
    })
    
    if (recentFiles.length > 10) {
      recentFiles.pop()
    }
    
    store.set('recentFiles', recentFiles)
    
    return { success: true, content, fileName }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('file:write', async (_event, filePath: string, content: string) => {
  try {
    const fs = await import('fs/promises')
    await fs.writeFile(filePath, content, 'utf-8')
    return { success: true }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('settings:get', () => {
  return store.get('settings')
})

ipcMain.handle('settings:set', (_event, settings: Partial<AppSettings>) => {
  const currentSettings = store.get('settings')
  store.set('settings', { ...currentSettings, ...settings })
  return store.get('settings')
})

ipcMain.handle('recentFiles:get', () => {
  return store.get('recentFiles')
})

ipcMain.handle('recentFiles:clear', () => {
  store.set('recentFiles', [])
  return []
})

ipcMain.handle('data:clearAll', () => {
  store.set('settings', { theme: 'light', fontSize: 14 })
  store.set('recentFiles', [])
  store.set('favorites', [])
  return true
})

ipcMain.handle('favorites:get', () => {
  return store.get('favorites')
})

ipcMain.handle('favorites:add', (_event, item: Omit<FavoriteItem, 'order'>) => {
  const favorites = store.get('favorites')
  const existingIndex = favorites.findIndex(f => f.path === item.path)
  
  if (existingIndex >= 0) {
    return { success: false, error: '该项目已在收藏夹中' }
  }
  
  favorites.push({
    ...item,
    order: favorites.length
  })
  
  store.set('favorites', favorites)
  return { success: true, favorites }
})

ipcMain.handle('favorites:remove', (_event, path: string) => {
  const favorites = store.get('favorites')
  const filtered = favorites.filter(f => f.path !== path)
  store.set('favorites', filtered)
  return { success: true, favorites: filtered }
})

ipcMain.handle('favorites:reorder', (_event, fromIndex: number, toIndex: number) => {
  const favorites = store.get('favorites')
  const [item] = favorites.splice(fromIndex, 1)
  favorites.splice(toIndex, 0, item)
  favorites.forEach((f, i) => f.order = i)
  store.set('favorites', favorites)
  return { success: true, favorites }
})

ipcMain.handle('clipboard:writeText', async (_event, text: string) => {
  const { clipboard } = await import('electron')
  clipboard.writeText(text)
})

ipcMain.handle('export:pdf', async (_event, content: string, fileName: string) => {
  try {
    const fs = await import('fs/promises')
    const pdfContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${fileName}</title>
  <style>
    body { font-family: Arial, sans-serif; white-space: pre-wrap; padding: 20px; }
  </style>
</head>
<body>${content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</body>
</html>`
    await fs.writeFile(fileName, pdfContent, 'utf-8')
    return { success: true }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('export:html', async (_event, content: string, fileName: string) => {
  try {
    const fs = await import('fs/promises')
    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${fileName}</title>
  <style>
    body { font-family: monospace; white-space: pre-wrap; background: #f5f5f5; padding: 20px; }
  </style>
</head>
<body>${content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</body>
</html>`
    await fs.writeFile(fileName, htmlContent, 'utf-8')
    return { success: true }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('export:markdown', async (_event, content: string, fileName: string) => {
  try {
    const fs = await import('fs/promises')
    await fs.writeFile(fileName, content, 'utf-8')
    return { success: true }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})
