import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  window: {
    minimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
    maximize: (): Promise<boolean> => ipcRenderer.invoke('window:maximize'),
    close: (): Promise<void> => ipcRenderer.invoke('window:close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:isMaximized')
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

  data: {
    clearAll: (): Promise<boolean> => ipcRenderer.invoke('data:clearAll')
  },

  favorites: {
    get: (): Promise<Array<{ path: string; name: string; type: 'file' | 'folder'; order: number }>> =>
      ipcRenderer.invoke('favorites:get'),
    add: (item: { path: string; name: string; type: 'file' | 'folder' }): Promise<{ success: boolean; favorites?: any[]; error?: string }> =>
      ipcRenderer.invoke('favorites:add', item),
    remove: (path: string): Promise<{ success: boolean; favorites?: any[] }> =>
      ipcRenderer.invoke('favorites:remove', path),
    reorder: (newOrder: any[]): Promise<{ success: boolean; favorites?: any[] }> =>
      ipcRenderer.invoke('favorites:reorder', newOrder)
  },

  dialog: {
    openFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:openFile'),
    saveFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:saveFile'),
    openFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:openFolder')
  },

  export: {
    pdf: (content: string, filePath: string): Promise<{ success: boolean; filePath?: string; error?: string }> =>
      ipcRenderer.invoke('export:pdf', content, filePath),
    html: (content: string, filePath: string): Promise<{ success: boolean; filePath?: string; error?: string }> =>
      ipcRenderer.invoke('export:html', content, filePath),
    markdown: (content: string, filePath: string): Promise<{ success: boolean; filePath?: string; error?: string }> =>
      ipcRenderer.invoke('export:markdown', content, filePath)
  },

  clipboard: {
    copy: (text: string): Promise<{ success: boolean; error?: string }> =>
      ipcRenderer.invoke('clipboard:copy', text)
  },

  share: {
    generateLink: (content: string): Promise<{ success: boolean; link?: string; error?: string }> =>
      ipcRenderer.invoke('share:generateLink', content)
  }
})
