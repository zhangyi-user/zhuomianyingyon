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
    get: (filePath: string) => Promise<FileVersion[]>
    save: (filePath: string, content: string) => Promise<boolean>
    restore: (filePath: string, versionId: string) => Promise<{ success: boolean; content?: string; error?: string }>
    clear: (filePath: string) => Promise<boolean>
  }
}

export interface AppSettings {
  theme: string
  fontSize: number
  autoSaveInterval: number
}

export interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

export interface FileVersion {
  id: string
  timestamp: number
  preview: string
}

export interface Tab {
  id: string
  filePath: string
  fileName: string
  content: string
  isModified: boolean
  isActive: boolean
}

export interface SearchState {
  isOpen: boolean
  searchText: string
  replaceText: string
  matches: SearchMatch[]
  currentMatchIndex: number
  caseSensitive: boolean
  useRegex: boolean
}

export interface SearchMatch {
  start: number
  end: number
  line: number
  lineStart: number
  lineEnd: number
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
