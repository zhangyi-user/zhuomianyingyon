<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import type { Tab, SearchState, SearchMatch, FileVersion, AppSettings, RecentFile } from './types/electron'

const tabs = ref<Tab[]>([])
const activeTabId = ref<string>('')
const recentFiles = ref<RecentFile[]>([])
const settings = ref<AppSettings>({ theme: 'light', fontSize: 14, autoSaveInterval: 30 })
const showSettings = ref(false)
const showVersionHistory = ref(false)
const isMaximized = ref(false)
const statusMessage = ref('就绪')
const isDragging = ref(false)

const searchState = ref<SearchState>({
  isOpen: false,
  searchText: '',
  replaceText: '',
  matches: [],
  currentMatchIndex: -1,
  caseSensitive: false,
  useRegex: false
})

const versionHistory = ref<FileVersion[]>([])
const currentVersionFilePath = ref('')

let autoSaveIntervalId: number | null = null

const activeTab = computed(() => tabs.value.find(tab => tab.id === activeTabId.value))

const activeContent = computed({
  get: () => activeTab.value?.content || '',
  set: (value: string) => {
    if (activeTab.value) {
      activeTab.value.content = value
      activeTab.value.isModified = true
    }
  }
})

const charCount = computed(() => activeContent.value.length)
const lineCount = computed(() => activeContent.value.split('\n').length)

const applyTheme = (theme: string) => {
  document.documentElement.setAttribute('data-theme', theme)
}

const applyFontSize = (size: number) => {
  document.documentElement.style.setProperty('--font-size', `${size}px`)
}

onMounted(async () => {
  try {
    const loadedSettings = await window.electronAPI.settings.get()
    settings.value = { ...settings.value, ...loadedSettings }
    applyTheme(loadedSettings.theme)
    applyFontSize(loadedSettings.fontSize)

    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles

    isMaximized.value = await window.electronAPI.window.isMaximized()

    createNewTab()

    setupAutoSave()

    document.addEventListener('keydown', handleKeyDown)
  } catch (error) {
    console.error('Failed to load settings:', error)
  }
})

const setupAutoSave = () => {
  if (autoSaveIntervalId) {
    clearInterval(autoSaveIntervalId)
  }

  const intervalMs = (settings.value.autoSaveInterval || 30) * 1000
  autoSaveIntervalId = window.setInterval(async () => {
    for (const tab of tabs.value) {
      if (tab.isModified && tab.filePath) {
        await saveTab(tab)
      }
    }
  }, intervalMs)
}

watch(() => settings.value.theme, (newTheme) => {
  applyTheme(newTheme)
})

watch(() => settings.value.fontSize, (newSize) => {
  applyFontSize(newSize)
})

watch(() => settings.value.autoSaveInterval, () => {
  setupAutoSave()
})

const generateId = () => `tab_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`

const createNewTab = () => {
  const newTab: Tab = {
    id: generateId(),
    filePath: '',
    fileName: '未命名',
    content: '',
    isModified: false,
    isActive: true
  }

  tabs.value.forEach(tab => tab.isActive = false)
  tabs.value.push(newTab)
  activeTabId.value = newTab.id
  statusMessage.value = '新建文件'
}

const switchTab = (tabId: string) => {
  activeTabId.value = tabId
  tabs.value.forEach(tab => {
    tab.isActive = tab.id === tabId
  })
}

const closeTab = async (tabId: string, event?: Event) => {
  if (event) {
    event.stopPropagation()
  }

  const tab = tabs.value.find(t => t.id === tabId)
  if (!tab) return

  if (tab.isModified) {
    const shouldSave = confirm(`"${tab.fileName}" 已修改，是否保存？`)
    if (shouldSave) {
      const saved = await saveTab(tab)
      if (!saved) return
    }
  }

  const index = tabs.value.findIndex(t => t.id === tabId)
  tabs.value = tabs.value.filter(t => t.id !== tabId)

  if (tabs.value.length === 0) {
    createNewTab()
  } else if (activeTabId.value === tabId) {
    const newIndex = Math.min(index, tabs.value.length - 1)
    switchTab(tabs.value[newIndex].id)
  }
}

// closeOtherTabs function reserved for future implementation of "close other tabs" feature

const saveTab = async (tab: Tab): Promise<boolean> => {
  if (!tab.filePath) {
    return saveTabAs(tab)
  }

  const result = await window.electronAPI.file.write(tab.filePath, tab.content)
  if (result.success) {
    tab.isModified = false
    await window.electronAPI.versionHistory.save(tab.filePath, tab.content)
    statusMessage.value = `已保存: ${tab.fileName}`
    return true
  } else {
    statusMessage.value = `保存失败: ${result.error}`
    return false
  }
}

const saveTabAs = async (tab: Tab): Promise<boolean> => {
  const filePath = await window.electronAPI.dialog.saveFile()
  if (!filePath) return false

  const result = await window.electronAPI.file.write(filePath, tab.content)
  if (result.success) {
    tab.filePath = filePath
    tab.fileName = filePath.split(/[/\\]/).pop() || '未命名'
    tab.isModified = false
    await window.electronAPI.versionHistory.save(tab.filePath, tab.content)
    statusMessage.value = `已保存: ${tab.fileName}`
    return true
  } else {
    statusMessage.value = `保存失败: ${result.error}`
    return false
  }
}

const handleSaveFile = async () => {
  if (activeTab.value) {
    await saveTab(activeTab.value)
  }
}

const handleSaveAs = async () => {
  if (activeTab.value) {
    await saveTabAs(activeTab.value)
  }
}

const handleOpenFile = async () => {
  const filePath = await window.electronAPI.dialog.openFile()
  if (!filePath) return

  const existingTab = tabs.value.find(tab => tab.filePath === filePath)
  if (existingTab) {
    switchTab(existingTab.id)
    return
  }

  const result = await window.electronAPI.file.read(filePath)
  if (result.success) {
    if (activeTab.value && !activeTab.value.filePath && !activeTab.value.isModified && activeTab.value.content === '') {
      tabs.value = tabs.value.filter(t => t.id !== activeTab.value!.id)
    }

    const newTab: Tab = {
      id: generateId(),
      filePath: filePath,
      fileName: result.fileName || '未命名',
      content: result.content || '',
      isModified: false,
      isActive: true
    }

    tabs.value.forEach(tab => tab.isActive = false)
    tabs.value.push(newTab)
    activeTabId.value = newTab.id
    statusMessage.value = `已打开: ${newTab.fileName}`

    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles
  } else {
    statusMessage.value = `打开失败: ${result.error}`
  }
}

const handleOpenRecent = async (filePath: string) => {
  const existingTab = tabs.value.find(tab => tab.filePath === filePath)
  if (existingTab) {
    switchTab(existingTab.id)
    return
  }

  const result = await window.electronAPI.file.read(filePath)
  if (result.success) {
    if (activeTab.value && !activeTab.value.filePath && !activeTab.value.isModified && activeTab.value.content === '') {
      tabs.value = tabs.value.filter(t => t.id !== activeTab.value!.id)
    }

    const newTab: Tab = {
      id: generateId(),
      filePath: filePath,
      fileName: result.fileName || '未命名',
      content: result.content || '',
      isModified: false,
      isActive: true
    }

    tabs.value.forEach(tab => tab.isActive = false)
    tabs.value.push(newTab)
    activeTabId.value = newTab.id
    statusMessage.value = `已打开: ${newTab.fileName}`

    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles
  } else {
    statusMessage.value = `打开失败: ${result.error}`
  }
}

const handleClearRecent = async () => {
  await window.electronAPI.recentFiles.clear()
  recentFiles.value = []
  statusMessage.value = '已清空最近文件列表'
}

const handleMinimize = async () => {
  await window.electronAPI.window.minimize()
}

const handleMaximize = async () => {
  isMaximized.value = await window.electronAPI.window.maximize()
}

const handleClose = async () => {
  await window.electronAPI.window.close()
}

const handleContentChange = () => {
  if (activeTab.value) {
    activeTab.value.isModified = true
  }
}

const handleSettingsChange = async () => {
  settings.value = await window.electronAPI.settings.set(settings.value)
}

const handleClearAllData = async () => {
  if (confirm('确定要清除所有数据吗？这将重置所有设置和最近文件列表。')) {
    await window.electronAPI.data.clearAll()
    settings.value = { theme: 'light', fontSize: 14, autoSaveInterval: 30 }
    recentFiles.value = []
    applyTheme('light')
    applyFontSize(14)
    statusMessage.value = '已清除所有数据'
  }
}

const handleDragOver = (e: DragEvent) => {
  e.preventDefault()
  isDragging.value = true
}

const handleDragLeave = () => {
  isDragging.value = false
}

const handleDrop = async (e: DragEvent) => {
  e.preventDefault()
  isDragging.value = false

  const files = e.dataTransfer?.files
  if (!files || files.length === 0) return

  const file = files[0]
  const filePath = (file as any).path

  if (filePath) {
    const result = await window.electronAPI.file.read(filePath)
    if (result.success) {
      if (activeTab.value && !activeTab.value.filePath && !activeTab.value.isModified && activeTab.value.content === '') {
        tabs.value = tabs.value.filter(t => t.id !== activeTab.value!.id)
      }

      const newTab: Tab = {
        id: generateId(),
        filePath: filePath,
        fileName: result.fileName || '未命名',
        content: result.content || '',
        isModified: false,
        isActive: true
      }

      tabs.value.forEach(tab => tab.isActive = false)
      tabs.value.push(newTab)
      activeTabId.value = newTab.id
      statusMessage.value = `已打开: ${newTab.fileName}`

      const loadedRecentFiles = await window.electronAPI.recentFiles.get()
      recentFiles.value = loadedRecentFiles
    } else {
      statusMessage.value = `打开失败: ${result.error}`
    }
  }
}

const handleKeyDown = (e: KeyboardEvent) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
    e.preventDefault()
    openSearch()
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
    e.preventDefault()
    createNewTab()
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'w') {
    e.preventDefault()
    if (activeTab.value) {
      closeTab(activeTab.value.id)
    }
  }
  if (e.key === 'Escape' && searchState.value.isOpen) {
    closeSearch()
  }
}

const openSearch = () => {
  searchState.value.isOpen = true
  searchState.value.searchText = ''
  searchState.value.replaceText = ''
  searchState.value.matches = []
  searchState.value.currentMatchIndex = -1
  nextTick(() => {
    const searchInput = document.querySelector('.search-input') as HTMLInputElement
    if (searchInput) {
      searchInput.focus()
    }
  })
}

const closeSearch = () => {
  searchState.value.isOpen = false
  searchState.value.matches = []
  searchState.value.currentMatchIndex = -1
}

const performSearch = () => {
  const content = activeContent.value
  const searchText = searchState.value.searchText

  if (!searchText) {
    searchState.value.matches = []
    searchState.value.currentMatchIndex = -1
    return
  }

  const matches: SearchMatch[] = []

  try {
    const flags = searchState.value.caseSensitive ? 'g' : 'gi'
    const pattern = searchState.value.useRegex ? searchText : searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(pattern, flags)

    let match
    while ((match = regex.exec(content)) !== null) {
      const lineInfo = getLineInfo(content, match.index)
      matches.push({
        start: match.index,
        end: match.index + match[0].length,
        line: lineInfo.line,
        lineStart: lineInfo.lineStart,
        lineEnd: lineInfo.lineEnd
      })

      if (matches.length >= 1000) break
    }
  } catch (e) {
    console.error('Search error:', e)
  }

  searchState.value.matches = matches
  searchState.value.currentMatchIndex = matches.length > 0 ? 0 : -1

  if (matches.length > 0) {
    scrollToMatch(0)
  }
}

const getLineInfo = (content: string, position: number) => {
  let line = 0
  let lineStart = 0

  for (let i = 0; i < position; i++) {
    if (content[i] === '\n') {
      line++
      lineStart = i + 1
    }
  }

  let lineEnd = content.indexOf('\n', lineStart)
  if (lineEnd === -1) {
    lineEnd = content.length
  }

  return { line, lineStart, lineEnd }
}

const scrollToMatch = (index: number) => {
  const match = searchState.value.matches[index]
  if (!match) return

  const textarea = document.querySelector('.editor-textarea') as HTMLTextAreaElement
  if (!textarea) return

  const lines = activeContent.value.substring(0, match.start).split('\n')
  const lineNumber = lines.length - 1

  const lineHeight = 1.6 * settings.value.fontSize
  const scrollPosition = lineHeight * lineNumber

  textarea.scrollTop = scrollPosition
}

const navigateToPrevMatch = () => {
  if (searchState.value.matches.length === 0) return

  const newIndex = searchState.value.currentMatchIndex > 0
    ? searchState.value.currentMatchIndex - 1
    : searchState.value.matches.length - 1

  searchState.value.currentMatchIndex = newIndex
  scrollToMatch(newIndex)
}

const navigateToNextMatch = () => {
  if (searchState.value.matches.length === 0) return

  const newIndex = searchState.value.currentMatchIndex < searchState.value.matches.length - 1
    ? searchState.value.currentMatchIndex + 1
    : 0

  searchState.value.currentMatchIndex = newIndex
  scrollToMatch(newIndex)
}

const replaceCurrent = () => {
  if (searchState.value.currentMatchIndex < 0 || !searchState.value.replaceText) return

  const match = searchState.value.matches[searchState.value.currentMatchIndex]
  const content = activeContent.value

  const newContent = content.substring(0, match.start) +
    searchState.value.replaceText +
    content.substring(match.end)

  activeContent.value = newContent

  performSearch()
}

const replaceAll = () => {
  if (!searchState.value.searchText || !searchState.value.replaceText) return

  const content = activeContent.value
  const flags = searchState.value.caseSensitive ? 'g' : 'gi'
  const pattern = searchState.value.useRegex
    ? searchState.value.searchText
    : searchState.value.searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(pattern, flags)

  const newContent = content.replace(regex, searchState.value.replaceText)
  activeContent.value = newContent

  performSearch()
}

const openVersionHistory = async () => {
  if (!activeTab.value || !activeTab.value.filePath) {
    alert('请先保存文件才能查看版本历史')
    return
  }

  currentVersionFilePath.value = activeTab.value.filePath
  versionHistory.value = await window.electronAPI.versionHistory.get(activeTab.value.filePath)
  showVersionHistory.value = true
}

const restoreVersion = async (versionId: string) => {
  if (!currentVersionFilePath.value) return

  const result = await window.electronAPI.versionHistory.restore(currentVersionFilePath.value, versionId)
  if (result.success && result.content && activeTab.value) {
    activeTab.value.content = result.content
    activeTab.value.isModified = true
    showVersionHistory.value = false
    statusMessage.value = '已恢复到选定版本'
  } else {
    alert(`恢复失败: ${result.error}`)
  }
}

const clearVersionHistory = async () => {
  if (!currentVersionFilePath.value) return

  if (confirm('确定要清除此文件的版本历史吗？')) {
    await window.electronAPI.versionHistory.clear(currentVersionFilePath.value)
    versionHistory.value = []
    statusMessage.value = '已清除版本历史'
  }
}

const formatTimestamp = (timestamp: number) => {
  const date = new Date(timestamp)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<template>
  <div class="app-container" :data-theme="settings.theme">
    <div class="title-bar">
      <span class="title-bar-title">
        {{ activeTab?.fileName || '未命名' }}{{ activeTab?.isModified ? ' *' : '' }} - Electron Vue App
      </span>
      <div class="title-bar-controls">
        <button class="title-bar-btn" @click="handleMinimize">─</button>
        <button class="title-bar-btn" @click="handleMaximize">
          {{ isMaximized ? '❐' : '□' }}
        </button>
        <button class="title-bar-btn close" @click="handleClose">✕</button>
      </div>
    </div>

    <div class="toolbar">
      <button class="toolbar-btn" @click="createNewTab">新建</button>
      <button class="toolbar-btn" @click="handleOpenFile">打开</button>
      <button class="toolbar-btn" @click="handleSaveFile">保存</button>
      <button class="toolbar-btn" @click="handleSaveAs">另存为</button>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="openSearch">搜索</button>
      <button class="toolbar-btn" @click="openVersionHistory" :disabled="!activeTab?.filePath">版本历史</button>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="showSettings = true">设置</button>
    </div>

    <div class="tab-bar" v-if="tabs.length > 0">
      <div
        v-for="tab in tabs"
        :key="tab.id"
        class="tab"
        :class="{ active: tab.isActive }"
        @click="switchTab(tab.id)"
        @contextmenu.prevent="() => { switchTab(tab.id) }"
      >
        <span class="tab-name">
          <span v-if="tab.isModified" class="tab-modified-dot"></span>
          {{ tab.fileName }}
        </span>
        <div class="tab-actions">
          <button class="tab-close" @click="closeTab(tab.id, $event)" title="关闭">✕</button>
        </div>
      </div>
      <button class="tab-new" @click="createNewTab" title="新建标签">+</button>
    </div>

    <div class="search-bar" v-if="searchState.isOpen">
      <div class="search-row">
        <input
          v-model="searchState.searchText"
          class="search-input"
          placeholder="搜索..."
          @input="performSearch"
          @keydown.enter="navigateToNextMatch"
        />
        <button class="search-btn" @click="navigateToPrevMatch" title="上一个">↑</button>
        <button class="search-btn" @click="navigateToNextMatch" title="下一个">↓</button>
        <span class="search-count" v-if="searchState.matches.length > 0">
          {{ searchState.currentMatchIndex + 1 }} / {{ searchState.matches.length }}
        </span>
        <span class="search-count" v-else-if="searchState.searchText">
          无匹配
        </span>
        <div class="search-options">
          <label class="search-option">
            <input type="checkbox" v-model="searchState.caseSensitive" @change="performSearch" />
            区分大小写
          </label>
          <label class="search-option">
            <input type="checkbox" v-model="searchState.useRegex" @change="performSearch" />
            正则表达式
          </label>
        </div>
        <button class="search-btn search-close" @click="closeSearch" title="关闭">✕</button>
      </div>
      <div class="replace-row" v-if="searchState.matches.length > 0">
        <input
          v-model="searchState.replaceText"
          class="search-input replace-input"
          placeholder="替换为..."
          @keydown.enter="replaceCurrent"
        />
        <button class="search-btn replace-btn" @click="replaceCurrent">替换</button>
        <button class="search-btn replace-btn" @click="replaceAll">全部替换</button>
      </div>
    </div>

    <div class="main-content">
      <div class="sidebar">
        <div class="sidebar-header">最近文件</div>
        <div class="sidebar-content">
          <div
            v-for="file in recentFiles"
            :key="file.path"
            class="recent-file-item"
            :title="file.path"
            @click="handleOpenRecent(file.path)"
          >
            {{ file.name }}
          </div>
          <div v-if="recentFiles.length === 0" class="empty-state">
            <div class="empty-state-icon">📁</div>
            <span>暂无最近文件</span>
          </div>
        </div>
        <div class="sidebar-footer">
          <button class="clear-btn" @click="handleClearRecent">清空列表</button>
        </div>
      </div>

      <div class="editor-container">
        <div class="editor-area"
          @dragover="handleDragOver"
          @dragleave="handleDragLeave"
          @drop="handleDrop"
        >
          <textarea
            v-model="activeContent"
            class="editor-textarea"
            placeholder="在此输入内容，或拖拽文件到此处打开..."
            @input="handleContentChange"
          ></textarea>
          <div class="drop-overlay" :class="{ active: isDragging }">
            释放文件以打开
          </div>
        </div>
      </div>
    </div>

    <div class="status-bar">
      <span class="status-message">{{ statusMessage }}</span>
      <div class="status-info">
        <span>字符: {{ charCount }}</span>
        <span>行数: {{ lineCount }}</span>
        <span>编码: UTF-8</span>
        <span v-if="settings.autoSaveInterval > 0">自动保存: {{ settings.autoSaveInterval }}秒</span>
      </div>
    </div>

    <div class="settings-panel" :class="{ open: showSettings }">
      <div class="settings-header">
        <span class="settings-title">设置</span>
        <button class="settings-close" @click="showSettings = false">✕</button>
      </div>
      <div class="settings-content">
        <div class="settings-group">
          <label class="settings-label">主题</label>
          <select
            v-model="settings.theme"
            class="settings-select"
            @change="handleSettingsChange"
          >
            <option value="light">浅色</option>
            <option value="dark">深色</option>
          </select>
        </div>

        <div class="settings-group">
          <label class="settings-label">字体大小</label>
          <input
            v-model.number="settings.fontSize"
            type="number"
            min="10"
            max="24"
            class="settings-input"
            @change="handleSettingsChange"
          />
        </div>

        <div class="settings-group">
          <label class="settings-label">自动保存间隔 (秒)</label>
          <input
            v-model.number="settings.autoSaveInterval"
            type="number"
            min="0"
            max="300"
            class="settings-input"
            @change="handleSettingsChange"
          />
          <span class="settings-hint">设置为0表示禁用自动保存</span>
        </div>

        <div class="danger-zone">
          <div class="danger-zone-title">危险区域</div>
          <button class="danger-btn" @click="handleClearAllData">
            清除所有数据
          </button>
        </div>
      </div>
    </div>

    <div class="version-history-panel" :class="{ open: showVersionHistory }">
      <div class="version-history-header">
        <span class="version-history-title">版本历史</span>
        <button class="settings-close" @click="showVersionHistory = false">✕</button>
      </div>
      <div class="version-history-content">
        <div v-if="versionHistory.length === 0" class="empty-state">
          <div class="empty-state-icon">📜</div>
          <span>暂无版本历史</span>
        </div>
        <div
          v-for="version in versionHistory"
          :key="version.id"
          class="version-item"
          @click="restoreVersion(version.id)"
        >
          <div class="version-time">{{ formatTimestamp(version.timestamp) }}</div>
          <div class="version-preview">{{ version.preview }}</div>
        </div>
      </div>
      <div class="version-history-footer" v-if="versionHistory.length > 0">
        <button class="clear-btn" @click="clearVersionHistory">清除历史</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tab-bar {
  display: flex;
  align-items: center;
  background-color: var(--bg-color);
  border-bottom: 1px solid var(--border-color);
  padding: 4px 8px 0;
  overflow-x: auto;
}

.tab {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background-color: var(--hover-color);
  border: 1px solid var(--border-color);
  border-bottom: none;
  border-radius: 6px 6px 0 0;
  cursor: pointer;
  font-size: 13px;
  min-width: 100px;
  max-width: 200px;
  margin-right: 2px;
  transition: background-color 0.2s;
}

.tab.active {
  background-color: var(--bg-color);
  border-bottom: 1px solid var(--bg-color);
  margin-bottom: -1px;
}

.tab:hover {
  background-color: var(--primary-color);
  color: white;
}

.tab.active:hover {
  background-color: var(--bg-color);
  color: var(--text-color);
}

.tab-name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: flex;
  align-items: center;
  gap: 4px;
}

.tab-modified-dot {
  width: 8px;
  height: 8px;
  background-color: #4a90d9;
  border-radius: 50%;
  flex-shrink: 0;
}

.tab.active .tab-modified-dot {
  background-color: #e81123;
}

.tab-actions {
  display: flex;
  align-items: center;
}

.tab-close {
  width: 18px;
  height: 18px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 12px;
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.6;
}

.tab-close:hover {
  background-color: rgba(0, 0, 0, 0.1);
  opacity: 1;
}

.tab.active .tab-close:hover {
  background-color: rgba(255, 255, 255, 0.2);
}

.tab-new {
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 18px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-color);
}

.tab-new:hover {
  background-color: var(--hover-color);
}

.search-bar {
  background-color: var(--bg-color);
  border-bottom: 1px solid var(--border-color);
  padding: 8px 12px;
}

.search-row,
.replace-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.replace-row {
  margin-top: 8px;
}

.search-input {
  flex: 1;
  padding: 6px 10px;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  font-size: 13px;
  background-color: var(--bg-color);
  color: var(--text-color);
}

.search-input:focus {
  outline: none;
  border-color: var(--primary-color);
}

.replace-input {
  flex: 2;
}

.search-btn {
  padding: 6px 12px;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  background-color: var(--bg-color);
  color: var(--text-color);
  cursor: pointer;
  font-size: 13px;
}

.search-btn:hover {
  background-color: var(--hover-color);
}

.search-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.search-close {
  margin-left: auto;
}

.replace-btn {
  padding: 6px 10px;
}

.search-count {
  font-size: 12px;
  color: #888;
  min-width: 60px;
  text-align: center;
}

.search-options {
  display: flex;
  gap: 12px;
}

.search-option {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  cursor: pointer;
}

.search-option input {
  cursor: pointer;
}

.settings-hint {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #888;
}

.version-history-panel {
  position: fixed;
  top: 0;
  right: -350px;
  width: 350px;
  height: 100vh;
  background-color: var(--bg-color);
  border-left: 1px solid var(--border-color);
  box-shadow: -2px 0 8px var(--shadow-color);
  transition: right 0.3s;
  z-index: 1000;
  display: flex;
  flex-direction: column;
}

.version-history-panel.open {
  right: 0;
}

.version-history-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid var(--border-color);
}

.version-history-title {
  font-size: 16px;
  font-weight: 600;
}

.version-history-content {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.version-item {
  padding: 12px;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  margin-bottom: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.version-item:hover {
  border-color: var(--primary-color);
  background-color: var(--hover-color);
}

.version-time {
  font-size: 12px;
  color: #888;
  margin-bottom: 4px;
}

.version-preview {
  font-size: 13px;
  color: var(--text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.version-history-footer {
  padding: 12px;
  border-top: 1px solid var(--border-color);
}

.editor-area {
  flex: 1;
  position: relative;
  overflow: hidden;
}

.editor-textarea {
  width: 100%;
  height: 100%;
  border: none;
  padding: 12px;
  font-family: 'Consolas', 'Monaco', monospace;
  font-size: var(--font-size, 14px);
  background-color: var(--bg-color);
  color: var(--text-color);
  resize: none;
  outline: none;
  line-height: 1.6;
}

.drop-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(74, 144, 217, 0.1);
  border: 2px dashed var(--primary-color);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  color: var(--primary-color);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s;
}

.drop-overlay.active {
  opacity: 1;
}
</style>
