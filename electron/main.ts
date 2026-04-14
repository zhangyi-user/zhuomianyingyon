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

interface StoreSchema {
  windowState: WindowState
  settings: AppSettings
  recentFiles: RecentFile[]
  favorites: FavoriteItem[]
}

interface FavoriteItem {
  path: string
  name: string
  type: 'file' | 'folder'
  order: number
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
  let favorites = store.get('favorites')
  favorites = favorites.filter(f => f.path !== path)
  favorites = favorites.map((f, index) => ({ ...f, order: index }))
  store.set('favorites', favorites)
  return { success: true, favorites }
})

ipcMain.handle('favorites:reorder', (_event, newOrder: FavoriteItem[]) => {
  store.set('favorites', newOrder)
  return { success: true, favorites: newOrder }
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

ipcMain.handle('export:pdf', async (_event, content: string, filePath: string) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: filePath.replace(/\.[^/.]+$/, '') + '.pdf',
      filters: [
        { name: 'PDF 文件', extensions: ['pdf'] }
      ]
    })

    if (result.canceled || !result.filePath) {
      return { success: false, error: '用户取消' }
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body {
            font-family: 'Microsoft YaHei', 'SimSun', sans-serif;
            font-size: 14px;
            line-height: 1.6;
            padding: 40px;
            white-space: pre-wrap;
            word-wrap: break-word;
          }
        </style>
      </head>
      <body>
        <pre>${content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
      </body>
      </html>
    `

    await mainWindow?.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true
    }).then(async (data) => {
      const fs = await import('fs/promises')
      await fs.writeFile(result.filePath!, data)
    })

    return { success: true, filePath: result.filePath }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('export:html', async (_event, content: string, filePath: string) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: filePath.replace(/\.[^/.]+$/, '') + '.html',
      filters: [
        { name: 'HTML 文件', extensions: ['html'] }
      ]
    })

    if (result.canceled || !result.filePath) {
      return { success: false, error: '用户取消' }
    }

    const htmlContent = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>导出文档</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Microsoft YaHei', sans-serif;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 20px;
      line-height: 1.8;
      color: #333;
    }
    pre {
      background: #f5f5f5;
      padding: 16px;
      border-radius: 8px;
      overflow-x: auto;
    }
    code {
      font-family: 'Consolas', 'Monaco', monospace;
      background: #f5f5f5;
      padding: 2px 6px;
      border-radius: 3px;
    }
  </style>
</head>
<body>
  <pre>${content.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
</body>
</html>`

    const fs = await import('fs/promises')
    await fs.writeFile(result.filePath!, htmlContent, 'utf-8')

    return { success: true, filePath: result.filePath }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('export:markdown', async (_event, content: string, filePath: string) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: filePath.replace(/\.[^/.]+$/, '') + '.md',
      filters: [
        { name: 'Markdown 文件', extensions: ['md'] }
      ]
    })

    if (result.canceled || !result.filePath) {
      return { success: false, error: '用户取消' }
    }

    const fs = await import('fs/promises')
    await fs.writeFile(result.filePath!, content, 'utf-8')

    return { success: true, filePath: result.filePath }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('clipboard:copy', async (_event, text: string) => {
  try {
    const { clipboard } = await import('electron')
    clipboard.writeText(text)
    return { success: true }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})

ipcMain.handle('share:generateLink', async (_event, content: string) => {
  try {
    const encoded = Buffer.from(content).toString('base64')
    const link = `data:text/plain;base64,${encoded}`
    return { success: true, link }
  } catch (error) {
    return { success: false, error: String(error) }
  }
})
