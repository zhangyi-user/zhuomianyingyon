import { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage } from 'electron'
import { join } from 'path'
import Store from 'electron-store'
import { createHash } from 'crypto'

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
  autoSaveInterval: number
}

interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

interface FileVersion {
  id: string
  timestamp: number
  content: string
  preview: string
}

interface VersionHistory {
  versions: FileVersion[]
}

interface StoreSchema {
  windowState: WindowState
  settings: AppSettings
  recentFiles: RecentFile[]
  versionHistory: Record<string, VersionHistory>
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
      fontSize: 14,
      autoSaveInterval: 30
    },
    recentFiles: [],
    versionHistory: {}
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

// Window controls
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

// Dialog handlers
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

// File handlers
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

// Settings handlers
ipcMain.handle('settings:get', () => {
  return store.get('settings')
})

ipcMain.handle('settings:set', (_event, settings: Partial<AppSettings>) => {
  const currentSettings = store.get('settings')
  store.set('settings', { ...currentSettings, ...settings })
  return store.get('settings')
})

// Recent files handlers
ipcMain.handle('recentFiles:get', () => {
  return store.get('recentFiles')
})

ipcMain.handle('recentFiles:clear', () => {
  store.set('recentFiles', [])
  return []
})

// Data handlers
ipcMain.handle('data:clearAll', () => {
  store.set('settings', { theme: 'light', fontSize: 14, autoSaveInterval: 30 })
  store.set('recentFiles', [])
  store.set('versionHistory', {})
  return true
})

// Version history handlers
function getFileHash(filePath: string): string {
  return createHash('md5').update(filePath).digest('hex').substring(0, 16)
}

function getPreview(content: string): string {
  const firstLine = content.split('\n')[0] || ''
  return firstLine.substring(0, 50) + (firstLine.length > 50 ? '...' : '')
}

ipcMain.handle('versionHistory:get', (_event, filePath: string) => {
  const fileHash = getFileHash(filePath)
  const history = store.get('versionHistory')
  const fileHistory = history[fileHash]

  if (!fileHistory || !fileHistory.versions) {
    return []
  }

  return fileHistory.versions.map(v => ({
    id: v.id,
    timestamp: v.timestamp,
    preview: v.preview
  })).sort((a, b) => b.timestamp - a.timestamp)
})

ipcMain.handle('versionHistory:save', (_event, filePath: string, content: string) => {
  try {
    const fileHash = getFileHash(filePath)
    const history = store.get('versionHistory')

    if (!history[fileHash]) {
      history[fileHash] = { versions: [] }
    }

    const fileHistory = history[fileHash]
    const versionId = `v_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`

    fileHistory.versions.push({
      id: versionId,
      timestamp: Date.now(),
      content,
      preview: getPreview(content)
    })

    if (fileHistory.versions.length > 20) {
      fileHistory.versions = fileHistory.versions.slice(-20)
    }

    store.set('versionHistory', history)
    return true
  } catch (error) {
    console.error('Failed to save version:', error)
    return false
  }
})

ipcMain.handle('versionHistory:restore', (_event, filePath: string, versionId: string) => {
  try {
    const fileHash = getFileHash(filePath)
    const history = store.get('versionHistory')
    const fileHistory = history[fileHash]

    if (!fileHistory || !fileHistory.versions) {
      return { success: false, error: 'No version history found' }
    }

    const version = fileHistory.versions.find(v => v.id === versionId)
    if (!version) {
      return { success: false, error: 'Version not found' }
    }

    return { success: true, content: version.content }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('versionHistory:clear', (_event, filePath: string) => {
  try {
    const fileHash = getFileHash(filePath)
    const history = store.get('versionHistory')

    if (history[fileHash]) {
      delete history[fileHash]
      store.set('versionHistory', history)
    }

    return true
  } catch (error) {
    console.error('Failed to clear version history:', error)
    return false
  }
})