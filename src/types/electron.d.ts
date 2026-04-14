export interface ElectronAPI {
  window: {
    minimize: () => Promise<void>
    maximize: () => Promise<boolean>
    close: () => Promise<void>
    isMaximized: () => Promise<boolean>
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
  data: {
    clearAll: () => Promise<boolean>
  }
  favorites: {
    get: () => Promise<FavoriteItem[]>
    add: (item: { path: string; name: string; type: 'file' | 'folder' }) => Promise<{ success: boolean; favorites?: FavoriteItem[]; error?: string }>
    remove: (path: string) => Promise<{ success: boolean; favorites?: FavoriteItem[] }>
    reorder: (newOrder: FavoriteItem[]) => Promise<{ success: boolean; favorites?: FavoriteItem[] }>
  }
  dialog: {
    openFile: () => Promise<string | null>
    saveFile: () => Promise<string | null>
    openFolder: () => Promise<string | null>
  }
  export: {
    pdf: (content: string, filePath: string) => Promise<{ success: boolean; filePath?: string; error?: string }>
    html: (content: string, filePath: string) => Promise<{ success: boolean; filePath?: string; error?: string }>
    markdown: (content: string, filePath: string) => Promise<{ success: boolean; filePath?: string; error?: string }>
  }
  clipboard: {
    copy: (text: string) => Promise<{ success: boolean; error?: string }>
  }
  share: {
    generateLink: (content: string) => Promise<{ success: boolean; link?: string; error?: string }>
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
  type: 'file' | 'folder'
  order: number
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
