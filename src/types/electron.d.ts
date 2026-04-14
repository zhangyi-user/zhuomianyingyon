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
  versionHistory: {
    save: (filePath: string, content: string) => Promise<{ success: boolean; error?: string }>
    get: (filePath: string) => Promise<VersionSnapshot[]>
    restore: (filePath: string, timestamp: number) => Promise<{ success: boolean; content?: string; error?: string }>
    clear: (filePath: string) => Promise<void>
  }
}

export interface AppSettings {
  theme: string
  fontSize: number
  autoSave: boolean
  autoSaveInterval: number
}

export interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

export interface VersionSnapshot {
  timestamp: number
  content: string
  preview: string
}

export interface EditorTab {
  id: string
  filePath: string
  fileName: string
  content: string
  isModified: boolean
  lastModified: number
}

export interface SearchResult {
  index: number
  length: number
  line: number
  column: number
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
