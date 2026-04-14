import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  window: {
    minimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
    maximize: (): Promise<boolean> => ipcRenderer.invoke('window:maximize'),
    close: (): Promise<void> => ipcRenderer.invoke('window:close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:isMaximized')
  },

  dialog: {
    openFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:openFile'),
    saveFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:saveFile')
  },

  file: {
    read: (filePath: string): Promise<{ success: boolean; content?: string; fileName?: string; error?: string }> =>
      ipcRenderer.invoke('file:read', filePath),
    write: (filePath: string, content: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('file:write', filePath, content)
  },

  settings: {
    get: (): Promise<{ theme: string; fontSize: number; autoSaveInterval: number }> => ipcRenderer.invoke('settings:get'),
    set: (settings: { theme?: string; fontSize?: number; autoSaveInterval?: number }): Promise<{ theme: string; fontSize: number; autoSaveInterval: number }> =>
      ipcRenderer.invoke('settings:set', settings)
  },

  recentFiles: {
    get: (): Promise<Array<{ path: string; name: string; lastOpened: number }>> =>
      ipcRenderer.invoke('recentFiles:get'),
    clear: (): Promise<void> => ipcRenderer.invoke('recentFiles:clear')
  },

  data: {
    clearAll: (): Promise<boolean> => ipcRenderer.invoke('data:clearAll')
  },

  versionHistory: {
    get: (filePath: string): Promise<Array<{ id: string; timestamp: number; preview: string }>> =>
      ipcRenderer.invoke('versionHistory:get', filePath),
    save: (filePath: string, content: string): Promise<boolean> =>
      ipcRenderer.invoke('versionHistory:save', filePath, content),
    restore: (filePath: string, versionId: string): Promise<{ success: boolean; content?: string; error?: string }> =>
      ipcRenderer.invoke('versionHistory:restore', filePath, versionId),
    clear: (filePath: string): Promise<boolean> =>
      ipcRenderer.invoke('versionHistory:clear', filePath)
  }
})
