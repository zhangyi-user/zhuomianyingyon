<script setup lang="ts">
import { ref, computed, onMounted, watch, onUnmounted, nextTick } from 'vue'

interface Tab {
  id: string
  path: string
  name: string
  content: string
  isModified: boolean
  history: VersionHistory[]
}

interface VersionHistory {
  timestamp: number
  content: string
}

interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

interface AppSettings {
  theme: string
  fontSize: number
  autoSaveEnabled: boolean
  autoSaveInterval: number
}

interface SearchState {
  searchText: string
  replaceText: string
  matches: number[]
  currentMatch: number
  caseSensitive: boolean
  showReplace: boolean
}

const tabs = ref<Tab[]>([])
const activeTabId = ref('')
const isMaximized = ref(false)
const statusMessage = ref('就绪')
const recentFiles = ref<RecentFile[]>([])
const settings = ref<AppSettings>({ theme: 'light', fontSize: 14, autoSaveEnabled: true, autoSaveInterval: 30000 })
const showSettings = ref(false)
const isDragging = ref(false)
const contextMenuTabId = ref('')
const showContextMenu = ref(false)
const contextMenuPosition = ref({ x: 0, y: 0 })

const search = ref<SearchState>({
  searchText: '',
  replaceText: '',
  matches: [],
  currentMatch: -1,
  caseSensitive: false,
  showReplace: false
})
const showSearch = ref(false)

let autoSaveTimer: ReturnType<typeof setInterval> | null = null

const activeTab = computed(() => tabs.value.find(t => t.id === activeTabId.value))

const charCount = computed(() => activeTab.value?.content.length || 0)
const lineCount = computed(() => activeTab.value?.content.split('\n').length || 0)
const tabCount = computed(() => tabs.value.length)

const applyTheme = (theme: string) => {
  document.documentElement.setAttribute('data-theme', theme)
}

const applyFontSize = (size: number) => {
  document.documentElement.style.setProperty('--font-size', `${size}px`)
}

const generateId = () => `tab_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

const createNewTab = (path = '', name = '未命名', content = '') => {
  const tab: Tab = {
    id: generateId(),
    path,
    name,
    content,
    isModified: false,
    history: [{ timestamp: Date.now(), content }]
  }
  tabs.value.push(tab)
  activeTabId.value = tab.id
  return tab
}

const switchTab = (tabId: string) => {
  activeTabId.value = tabId
}

const closeTab = (tabId: string) => {
  const index = tabs.value.findIndex(t => t.id === tabId)
  if (index === -1) return
  
  const tab = tabs.value[index]
  if (tab.isModified && !confirm(`"${tab.name}" 有未保存的更改，确定关闭吗？`)) {
    return
  }
  
  tabs.value.splice(index, 1)
  
  if (tabs.value.length === 0) {
    createNewTab()
  } else if (activeTabId.value === tabId) {
    activeTabId.value = tabs.value[Math.max(0, index - 1)].id
  }
}

const closeOtherTabs = (tabId: string) => {
  tabs.value = tabs.value.filter(t => t.id === tabId)
  activeTabId.value = tabId
}

const closeTabsToRight = (tabId: string) => {
  const index = tabs.value.findIndex(t => t.id === tabId)
  tabs.value = tabs.value.slice(0, index + 1)
}

const showTabContextMenu = (e: MouseEvent, tabId: string) => {
  e.preventDefault()
  contextMenuTabId.value = tabId
  contextMenuPosition.value = { x: e.clientX, y: e.clientY }
  showContextMenu.value = true
}

const handleContextMenuClick = (action: string) => {
  showContextMenu.value = false
  const tabId = contextMenuTabId.value
  switch (action) {
    case 'close':
      closeTab(tabId)
      break
    case 'closeOthers':
      closeOtherTabs(tabId)
      break
    case 'closeRight':
      closeTabsToRight(tabId)
      break
  }
}

const handleDocumentClick = () => {
  showContextMenu.value = false
}

const performSearch = () => {
  if (!activeTab.value || !search.value.searchText) {
    search.value.matches = []
    search.value.currentMatch = -1
    return
  }
  
  const flags = search.value.caseSensitive ? 'g' : 'gi'
  const regex = new RegExp(search.value.searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags)
  const matches: number[] = []
  let match
  
  while ((match = regex.exec(activeTab.value.content)) !== null) {
    matches.push(match.index)
  }
  
  search.value.matches = matches
  search.value.currentMatch = matches.length > 0 ? 0 : -1
  
  statusMessage.value = `找到 ${matches.length} 个匹配项`
}

const goToPrevMatch = () => {
  if (search.value.matches.length === 0) return
  search.value.currentMatch = search.value.currentMatch <= 0 
    ? search.value.matches.length - 1 
    : search.value.currentMatch - 1
}

const goToNextMatch = () => {
  if (search.value.matches.length === 0) return
  search.value.currentMatch = search.value.currentMatch >= search.value.matches.length - 1 
    ? 0 
    : search.value.currentMatch + 1
}

const replaceCurrent = () => {
  if (!activeTab.value || search.value.currentMatch === -1) return
  
  const index = search.value.matches[search.value.currentMatch]
  const before = activeTab.value.content.substring(0, index)
  const after = activeTab.value.content.substring(index + search.value.searchText.length)
  
  activeTab.value.content = before + search.value.replaceText + after
  activeTab.value.isModified = true
  performSearch()
}

const replaceAll = () => {
  if (!activeTab.value) return
  
  const flags = search.value.caseSensitive ? 'g' : 'gi'
  const regex = new RegExp(search.value.searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags)
  const count = (activeTab.value.content.match(regex) || []).length
  
  activeTab.value.content = activeTab.value.content.replace(regex, search.value.replaceText)
  activeTab.value.isModified = true
  
  statusMessage.value = `已替换 ${count} 个匹配项`
  performSearch()
}

const saveVersionHistory = () => {
  if (!activeTab.value) return
  
  const lastHistory = activeTab.value.history[activeTab.value.history.length - 1]
  if (lastHistory.content === activeTab.value.content) return
  
  activeTab.value.history.push({
    timestamp: Date.now(),
    content: activeTab.value.content
  })
  
  if (activeTab.value.history.length > 50) {
    activeTab.value.history.shift()
  }
}

const restoreVersion = (index: number) => {
  if (!activeTab.value) return
  const version = activeTab.value.history[index]
  activeTab.value.content = version.content
  activeTab.value.isModified = true
  statusMessage.value = `已恢复到 ${new Date(version.timestamp).toLocaleString()}`
}

const setupAutoSave = () => {
  if (autoSaveTimer) {
    clearInterval(autoSaveTimer)
    autoSaveTimer = null
  }
  
  if (settings.value.autoSaveEnabled && settings.value.autoSaveInterval > 0) {
    autoSaveTimer = setInterval(async () => {
      for (const tab of tabs.value) {
        if (tab.path && tab.isModified) {
          const result = await window.electronAPI.file.write(tab.path, tab.content)
          if (result.success) {
            tab.isModified = false
            saveVersionHistory()
          }
        }
      }
    }, settings.value.autoSaveInterval)
  }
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
  } catch (error) {
    console.error('Failed to load settings:', error)
    if (tabs.value.length === 0) {
      createNewTab()
    }
  }
  
  document.addEventListener('click', handleDocumentClick)
})

onUnmounted(() => {
  if (autoSaveTimer) {
    clearInterval(autoSaveTimer)
  }
  document.removeEventListener('click', handleDocumentClick)
})

watch(() => settings.value.theme, (newTheme) => {
  applyTheme(newTheme)
})

watch(() => settings.value.fontSize, (newSize) => {
  applyFontSize(newSize)
})

watch(() => settings.value.autoSaveEnabled, setupAutoSave)
watch(() => settings.value.autoSaveInterval, setupAutoSave)

watch(() => search.value.searchText, performSearch)
watch(() => search.value.caseSensitive, performSearch)

const handleOpenFile = async () => {
  const filePath = await window.electronAPI.dialog.openFile()
  if (!filePath) return
  
  const existingTab = tabs.value.find(t => t.path === filePath)
  if (existingTab) {
    activeTabId.value = existingTab.id
    statusMessage.value = `已切换到: ${existingTab.name}`
    return
  }
  
  const result = await window.electronAPI.file.read(filePath)
  if (result.success) {
    createNewTab(filePath, result.fileName || '未命名', result.content || '')
    statusMessage.value = `已打开: ${result.fileName}`
    
    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles
  } else {
    statusMessage.value = `打开失败: ${result.error}`
  }
}

const handleSaveFile = async () => {
  if (!activeTab.value) return
  
  if (!activeTab.value.path) {
    return handleSaveAs()
  }
  
  const result = await window.electronAPI.file.write(activeTab.value.path, activeTab.value.content)
  if (result.success) {
    activeTab.value.isModified = false
    saveVersionHistory()
    statusMessage.value = `已保存: ${activeTab.value.name}`
  } else {
    statusMessage.value = `保存失败: ${result.error}`
  }
}

const handleSaveAs = async () => {
  if (!activeTab.value) return
  
  const filePath = await window.electronAPI.dialog.saveFile()
  if (!filePath) return
  
  const result = await window.electronAPI.file.write(filePath, activeTab.value.content)
  if (result.success) {
    activeTab.value.path = filePath
    activeTab.value.name = filePath.split(/[/\\]/).pop() || '未命名'
    activeTab.value.isModified = false
    saveVersionHistory()
    statusMessage.value = `已保存: ${activeTab.value.name}`
  } else {
    statusMessage.value = `保存失败: ${result.error}`
  }
}

const handleNewFile = () => {
  createNewTab()
  statusMessage.value = '新建文件'
}

const handleOpenRecent = async (filePath: string) => {
  const existingTab = tabs.value.find(t => t.path === filePath)
  if (existingTab) {
    activeTabId.value = existingTab.id
    statusMessage.value = `已切换到: ${existingTab.name}`
    return
  }
  
  const result = await window.electronAPI.file.read(filePath)
  if (result.success) {
    createNewTab(filePath, result.fileName || '未命名', result.content || '')
    statusMessage.value = `已打开: ${result.fileName}`
    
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
    settings.value = { theme: 'light', fontSize: 14 }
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
  
  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    const filePath = (file as any).path
    
    if (filePath) {
      const existingTab = tabs.value.find(t => t.path === filePath)
      if (existingTab) {
        activeTabId.value = existingTab.id
        continue
      }
      
      const result = await window.electronAPI.file.read(filePath)
      if (result.success) {
        createNewTab(filePath, result.fileName || '未命名', result.content || '')
        statusMessage.value = `已打开: ${result.fileName}`
      }
    }
  }
  
  const loadedRecentFiles = await window.electronAPI.recentFiles.get()
  recentFiles.value = loadedRecentFiles
}
</script>

<template>
  <div class="app-container" :data-theme="settings.theme">
    <div class="title-bar">
      <span class="title-bar-title">
        {{ activeTab?.name }}{{ activeTab?.isModified ? ' *' : '' }} - Electron Vue App
      </span>
      <div class="title-bar-controls">
        <button class="title-bar-btn" @click="handleMinimize">─</button>
        <button class="title-bar-btn" @click="handleMaximize">
          {{ isMaximized ? '❐' : '□' }}
        </button>
        <button class="title-bar-btn close" @click="handleClose">✕</button>
      </div>
    </div>
    
    <div class="tabs-bar">
      <div
        v-for="tab in tabs"
        :key="tab.id"
        class="tab-item"
        :class="{ active: tab.id === activeTabId }"
        @click="switchTab(tab.id)"
        @contextmenu="showTabContextMenu($event, tab.id)"
      >
        <span class="tab-name">{{ tab.name }}</span>
        <span v-if="tab.isModified" class="tab-modified">●</span>
        <button class="tab-close" @click.stop="closeTab(tab.id)">×</button>
      </div>
      <button class="tab-add" @click="handleNewFile">+</button>
    </div>
    
    <div class="context-menu" v-if="showContextMenu" :style="{ left: contextMenuPosition.x + 'px', top: contextMenuPosition.y + 'px' }">
      <div class="context-menu-item" @click="handleContextMenuClick('close')">关闭</div>
      <div class="context-menu-item" @click="handleContextMenuClick('closeOthers')">关闭其他标签</div>
      <div class="context-menu-item" @click="handleContextMenuClick('closeRight')">关闭右侧标签</div>
    </div>
    
    <div class="toolbar">
      <button class="toolbar-btn" @click="handleNewFile">新建</button>
      <button class="toolbar-btn" @click="handleOpenFile">打开</button>
      <button class="toolbar-btn" @click="handleSaveFile">保存</button>
      <button class="toolbar-btn" @click="handleSaveAs">另存为</button>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="showSearch = !showSearch">搜索替换</button>
      <button class="toolbar-btn" @click="showSettings = true">设置</button>
    </div>
    
    <div class="search-bar" v-if="showSearch">
      <div class="search-row">
        <input
          v-model="search.searchText"
          class="search-input"
          placeholder="搜索..."
        />
        <button class="search-btn" @click="goToPrevMatch">↑</button>
        <button class="search-btn" @click="goToNextMatch">↓</button>
        <label class="search-option">
          <input type="checkbox" v-model="search.caseSensitive" />
          区分大小写
        </label>
        <span class="search-count">
          {{ search.matches.length > 0 ? `${search.currentMatch + 1}/${search.matches.length}` : '' }}
        </span>
      </div>
      <div class="search-row" v-if="search.showReplace">
        <input
          v-model="search.replaceText"
          class="search-input"
          placeholder="替换为..."
        />
        <button class="search-btn replace" @click="replaceCurrent">替换</button>
        <button class="search-btn replace" @click="replaceAll">全部替换</button>
      </div>
      <button class="search-toggle" @click="search.showReplace = !search.showReplace">
        {{ search.showReplace ? '∧' : '∨' }} 替换
      </button>
    </div>
    
    <div class="main-content">
      <div class="sidebar">
        <div class="sidebar-section">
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
        
        <div class="sidebar-section" v-if="activeTab">
          <div class="sidebar-header">版本历史 ({{ activeTab.history.length }})</div>
          <div class="sidebar-content history-list">
            <div 
              v-for="(version, index) in activeTab.history.slice().reverse()" 
              :key="version.timestamp"
              class="history-item"
              @click="restoreVersion(activeTab.history.length - 1 - index)"
            >
              <div class="history-time">{{ new Date(version.timestamp).toLocaleTimeString() }}</div>
              <div class="history-date">{{ new Date(version.timestamp).toLocaleDateString() }}</div>
            </div>
          </div>
        </div>
      </div>
      
      <div class="editor-container" v-if="activeTab">
        <div class="editor-header">
          {{ activeTab.name }}{{ activeTab.isModified ? ' (已修改)' : '' }}
        </div>
        <div 
          class="editor-area"
          @dragover="handleDragOver"
          @dragleave="handleDragLeave"
          @drop="handleDrop"
        >
          <textarea 
            v-model="activeTab.content"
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
        <span>标签页: {{ tabCount }}</span>
        <span v-if="settings.autoSaveEnabled" class="auto-save-indicator">💾 自动保存</span>
        <span>编码: UTF-8</span>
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
          <label class="settings-label">自动保存</label>
          <label class="settings-checkbox">
            <input 
              type="checkbox" 
              v-model="settings.autoSaveEnabled"
              @change="handleSettingsChange"
            />
            启用自动保存
          </label>
        </div>
        
        <div class="settings-group" v-if="settings.autoSaveEnabled">
          <label class="settings-label">自动保存间隔 (秒)</label>
          <input 
            v-model.number="settings.autoSaveInterval"
            type="number"
            min="1000"
            step="1000"
            class="settings-input"
            @change="handleSettingsChange"
          />
          <span class="settings-hint">值: 1000 = 1秒, 30000 = 30秒, 60000 = 1分钟</span>
        </div>
        
        <div class="danger-zone">
          <div class="danger-zone-title">危险区域</div>
          <button class="danger-btn" @click="handleClearAllData">
            清除所有数据
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
