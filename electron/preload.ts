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
    saveFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:saveFile'),
    openFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:openFolder')
  },
  
  file: {
    read: (filePath: string): Promise<{ success: boolean; content?: string; fileName?: string; error?: string }> => 
      ipcRenderer.invoke('file:read', filePath),
    write: (filePath: string, content: string): Promise<{ success: boolean; error?: string }> => 
      ipcRenderer.invoke('file:write', filePath, content)
  },
  
  settings: {
    get: (): Promise<{ theme: string; fontSize: number }> => ipcRenderer.invoke('settings:get'),
    set: (settings: { theme?: string; fontSize?: number }): Promise<{ theme: string; fontSize: number }> => 
      ipcRenderer.invoke('settings:set', settings)
  },
  
  recentFiles: {
    get: (): Promise<Array<{ path: string; name: string; lastOpened: number }>> => 
      ipcRenderer.invoke('recentFiles:get'),
    clear: (): Promise<void> => ipcRenderer.invoke('recentFiles:clear')
  },
  
  favorites: {
    get: (): Promise<Array<{ path: string; name: string; isFolder: boolean; addedAt: number; order: number }>> => 
      ipcRenderer.invoke('favorites:get'),
    add: (item: { path: string; name: string; isFolder: boolean }): Promise<{ success: boolean; item?: any; error?: string }> => 
      ipcRenderer.invoke('favorites:add', item),
    remove: (path: string): Promise<{ success: boolean; error?: string }> => 
      ipcRenderer.invoke('favorites:remove', path),
    reorder: (favorites: Array<{ path: string; name: string; isFolder: boolean; addedAt: number; order: number }>): Promise<{ success: boolean }> => 
      ipcRenderer.invoke('favorites:reorder', favorites),
    clear: (): Promise<void> => ipcRenderer.invoke('favorites:clear')
  },
  
  clipboard: {
    write: (text: string): Promise<{ success: boolean }> => ipcRenderer.invoke('clipboard:write', text)
  },
  
  shell: {
    openExternal: (url: string): Promise<{ success: boolean }> => ipcRenderer.invoke('shell:openExternal', url)
  },
  
  data: {
    clearAll: (): Promise<boolean> => ipcRenderer.invoke('data:clearAll')
  }
})
