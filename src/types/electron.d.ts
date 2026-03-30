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

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
