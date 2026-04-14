export interface ElectronAPI {
  window: {
    minimize: () => Promise<void>
    maximize: () => Promise<boolean>
    close: () => Promise<void>
    isMaximized: () => Promise<boolean>
  }
  dialog: {
    openFile: () => Promise<string | null>
    saveFile: () => Promise<string | null>
    openFolder: () => Promise<string | null>
  }
  file: {
    read: (filePath: string) => Promise<{
      success: boolean
      content?: string
      fileName?: string
      error?: string
    }>
    write: (filePath: string, content: string) => Promise<{
      success: boolean
      error?: string
    }>
  }
  settings: {
    get: () => Promise<AppSettings>
    set: (settings: Partial<AppSettings>) => Promise<AppSettings>
  }
  recentFiles: {
    get: () => Promise<RecentFile[]>
    clear: () => Promise<void>
  }
  favorites: {
    get: () => Promise<FavoriteItem[]>
    add: (item: { path: string; name: string; isFolder: boolean }) => Promise<{ success: boolean; item?: FavoriteItem; error?: string }>
    remove: (path: string) => Promise<{ success: boolean; error?: string }>
    reorder: (favorites: FavoriteItem[]) => Promise<{ success: boolean }>
    clear: () => Promise<void>
  }
  clipboard: {
    write: (text: string) => Promise<{ success: boolean }>
  }
  shell: {
    openExternal: (url: string) => Promise<{ success: boolean }>
  }
  data: {
    clearAll: () => Promise<boolean>
  }
}

export interface AppSettings {
  theme: string
  fontSize: number
}

export interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

export interface FavoriteItem {
  path: string
  name: string
  isFolder: boolean
  addedAt: number
  order: number
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
