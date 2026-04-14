import { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage, clipboard, shell } from 'electron'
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
  isFolder: boolean
  addedAt: number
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

ipcMain.handle('favorites:add', async (_event, item: Omit<FavoriteItem, 'addedAt' | 'order'>) => {
  const favorites = store.get('favorites')
  const exists = favorites.find(f => f.path === item.path)
  if (exists) {
    return { success: false, error: '已存在于收藏夹' }
  }
  const newItem: FavoriteItem = {
    ...item,
    addedAt: Date.now(),
    order: favorites.length
  }
  favorites.push(newItem)
  store.set('favorites', favorites)
  return { success: true, item: newItem }
})

ipcMain.handle('favorites:remove', (_event, path: string) => {
  const favorites = store.get('favorites')
  const index = favorites.findIndex(f => f.path === path)
  if (index >= 0) {
    favorites.splice(index, 1)
    store.set('favorites', favorites)
    return { success: true }
  }
  return { success: false, error: '未找到收藏项' }
})

ipcMain.handle('favorites:reorder', (_event, favorites: FavoriteItem[]) => {
  store.set('favorites', favorites)
  return { success: true }
})

ipcMain.handle('favorites:clear', () => {
  store.set('favorites', [])
  return []
})

ipcMain.handle('clipboard:write', (_event, text: string) => {
  clipboard.writeText(text)
  return { success: true }
})

ipcMain.handle('shell:openExternal', async (_event, url: string) => {
  await shell.openExternal(url)
  return { success: true }
})

ipcMain.handle('dialog:openFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openDirectory']
  })
  if (result.canceled || result.filePaths.length === 0) {
    return null
  }
  return result.filePaths[0]
})
