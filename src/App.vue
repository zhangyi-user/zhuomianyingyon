<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick, onUnmounted } from 'vue'

interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

interface AppSettings {
  theme: string
  fontSize: number
  autoSave: boolean
  autoSaveInterval: number
}

interface EditorTab {
  id: string
  filePath: string
  fileName: string
  content: string
  isModified: boolean
  lastModified: number
}

interface VersionSnapshot {
  timestamp: number
  content: string
  preview: string
}

interface SearchResult {
  index: number
  length: number
  line: number
  column: number
}

const tabs = ref<EditorTab[]>([])
const activeTabId = ref<string>('')
const isMaximized = ref(false)
const statusMessage = ref('就绪')
const recentFiles = ref<RecentFile[]>([])
const settings = ref<AppSettings>({ theme: 'light', fontSize: 14, autoSave: true, autoSaveInterval: 30000 })
const showSettings = ref(false)
const isDragging = ref(false)

const showSearch = ref(false)
const searchQuery = ref('')
const replaceQuery = ref('')
const searchResults = ref<SearchResult[]>([])
const currentSearchIndex = ref(-1)
const isCaseSensitive = ref(false)
const isRegexMode = ref(false)
const showReplace = ref(false)

const showVersionHistory = ref(false)
const versionHistory = ref<VersionSnapshot[]>([])

const textareaRef = ref<HTMLTextAreaElement | null>(null)
let autoSaveTimer: ReturnType<typeof setInterval> | null = null

const activeTab = computed(() => {
  return tabs.value.find(tab => tab.id === activeTabId.value) || null
})

const content = computed({
  get: () => activeTab.value?.content || '',
  set: (value) => {
    const tab = tabs.value.find(t => t.id === activeTabId.value)
    if (tab) {
      tab.content = value
      tab.isModified = true
      tab.lastModified = Date.now()
    }
  }
})

const charCount = computed(() => content.value.length)
const lineCount = computed(() => content.value.split('\n').length)

const generateTabId = () => `tab_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

const applyTheme = (theme: string) => {
  document.documentElement.setAttribute('data-theme', theme)
}

const applyFontSize = (size: number) => {
  document.documentElement.style.setProperty('--font-size', `${size}px`)
}

const startAutoSave = () => {
  if (autoSaveTimer) {
    clearInterval(autoSaveTimer)
  }
  if (settings.value.autoSave && settings.value.autoSaveInterval > 0) {
    autoSaveTimer = setInterval(() => {
      saveAllModifiedTabs()
    }, settings.value.autoSaveInterval)
  }
}

const saveAllModifiedTabs = async () => {
  for (const tab of tabs.value) {
    if (tab.isModified && tab.filePath) {
      await saveTab(tab)
    }
  }
}

const saveTab = async (tab: EditorTab) => {
  if (!tab.filePath) return
  
  const result = await window.electronAPI.file.write(tab.filePath, tab.content)
  if (result.success) {
    tab.isModified = false
    await window.electronAPI.versionHistory.save(tab.filePath, tab.content)
    statusMessage.value = `已自动保存: ${tab.fileName}`
  }
}

onMounted(async () => {
  try {
    const loadedSettings = await window.electronAPI.settings.get()
    settings.value = loadedSettings
    applyTheme(loadedSettings.theme)
    applyFontSize(loadedSettings.fontSize)
    
    startAutoSave()
    
    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles
    
    isMaximized.value = await window.electronAPI.window.isMaximized()
    
    createNewTab()
  } catch (error) {
    console.error('Failed to load settings:', error)
  }
})

onUnmounted(() => {
  if (autoSaveTimer) {
    clearInterval(autoSaveTimer)
  }
})

watch(() => settings.value.theme, (newTheme) => {
  applyTheme(newTheme)
})

watch(() => settings.value.fontSize, (newSize) => {
  applyFontSize(newSize)
})

watch(() => settings.value.autoSave, () => {
  startAutoSave()
})

watch(() => settings.value.autoSaveInterval, () => {
  startAutoSave()
})

const createNewTab = () => {
  const newTab: EditorTab = {
    id: generateTabId(),
    filePath: '',
    fileName: '未命名',
    content: '',
    isModified: false,
    lastModified: Date.now()
  }
  tabs.value.push(newTab)
  activeTabId.value = newTab.id
  statusMessage.value = '新建文件'
}

const handleOpenFile = async () => {
  const filePath = await window.electronAPI.dialog.openFile()
  if (!filePath) return
  
  const existingTab = tabs.value.find(t => t.filePath === filePath)
  if (existingTab) {
    activeTabId.value = existingTab.id
    statusMessage.value = `已切换到: ${existingTab.fileName}`
    return
  }
  
  const result = await window.electronAPI.file.read(filePath)
  if (result.success) {
    const newTab: EditorTab = {
      id: generateTabId(),
      filePath: filePath,
      fileName: result.fileName || '未命名',
      content: result.content || '',
      isModified: false,
      lastModified: Date.now()
    }
    tabs.value.push(newTab)
    activeTabId.value = newTab.id
    statusMessage.value = `已打开: ${newTab.fileName}`
    
    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles
  } else {
    statusMessage.value = `打开失败: ${result.error}`
  }
}

const handleSaveFile = async () => {
  const tab = activeTab.value
  if (!tab) return
  
  if (!tab.filePath) {
    return handleSaveAs()
  }
  
  const result = await window.electronAPI.file.write(tab.filePath, tab.content)
  if (result.success) {
    tab.isModified = false
    await window.electronAPI.versionHistory.save(tab.filePath, tab.content)
    statusMessage.value = `已保存: ${tab.fileName}`
  } else {
    statusMessage.value = `保存失败: ${result.error}`
  }
}

const handleSaveAs = async () => {
  const tab = activeTab.value
  if (!tab) return
  
  const filePath = await window.electronAPI.dialog.saveFile()
  if (!filePath) return
  
  const result = await window.electronAPI.file.write(filePath, tab.content)
  if (result.success) {
    tab.filePath = filePath
    tab.fileName = filePath.split(/[/\\]/).pop() || '未命名'
    tab.isModified = false
    await window.electronAPI.versionHistory.save(filePath, tab.content)
    statusMessage.value = `已保存: ${tab.fileName}`
    
    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles
  } else {
    statusMessage.value = `保存失败: ${result.error}`
  }
}

const handleNewFile = () => {
  createNewTab()
}

const switchTab = (tabId: string) => {
  activeTabId.value = tabId
  const tab = tabs.value.find(t => t.id === tabId)
  if (tab) {
    statusMessage.value = `切换到: ${tab.fileName}`
  }
  clearSearch()
}

const closeTab = async (tabId: string, event?: Event) => {
  if (event) {
    event.stopPropagation()
  }
  
  const tabIndex = tabs.value.findIndex(t => t.id === tabId)
  if (tabIndex === -1) return
  
  const tab = tabs.value[tabIndex]
  
  if (tab.isModified) {
    const confirmed = confirm(`${tab.fileName} 已修改，是否保存？`)
    if (confirmed) {
      if (tab.filePath) {
        await window.electronAPI.file.write(tab.filePath, tab.content)
      } else {
        const filePath = await window.electronAPI.dialog.saveFile()
        if (filePath) {
          await window.electronAPI.file.write(filePath, tab.content)
        }
      }
    }
  }
  
  tabs.value.splice(tabIndex, 1)
  
  if (tabs.value.length === 0) {
    createNewTab()
  } else if (activeTabId.value === tabId) {
    const newActiveIndex = Math.min(tabIndex, tabs.value.length - 1)
    activeTabId.value = tabs.value[newActiveIndex].id
  }
}

const closeOtherTabs = (tabId: string) => {
  const tabsToClose = tabs.value.filter(t => t.id !== tabId)
  tabsToClose.forEach(t => closeTab(t.id))
}

const handleOpenRecent = async (filePath: string) => {
  const existingTab = tabs.value.find(t => t.filePath === filePath)
  if (existingTab) {
    activeTabId.value = existingTab.id
    statusMessage.value = `已切换到: ${existingTab.fileName}`
    return
  }
  
  const result = await window.electronAPI.file.read(filePath)
  if (result.success) {
    const newTab: EditorTab = {
      id: generateTabId(),
      filePath: filePath,
      fileName: result.fileName || '未命名',
      content: result.content || '',
      isModified: false,
      lastModified: Date.now()
    }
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
  const tab = tabs.value.find(t => t.id === activeTabId.value)
  if (tab) {
    tab.isModified = true
    tab.lastModified = Date.now()
  }
  if (showSearch.value && searchQuery.value) {
    performSearch()
  }
}

const handleSettingsChange = async () => {
  settings.value = await window.electronAPI.settings.set(settings.value)
}

const handleClearAllData = async () => {
  if (confirm('确定要清除所有数据吗？这将重置所有设置和最近文件列表。')) {
    await window.electronAPI.data.clearAll()
    settings.value = { theme: 'light', fontSize: 14, autoSave: true, autoSaveInterval: 30000 }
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
  
  for (const file of Array.from(files)) {
    const filePath = (file as any).path
    
    if (filePath) {
      const existingTab = tabs.value.find(t => t.filePath === filePath)
      if (existingTab) {
        activeTabId.value = existingTab.id
        continue
      }
      
      const result = await window.electronAPI.file.read(filePath)
      if (result.success) {
        const newTab: EditorTab = {
          id: generateTabId(),
          filePath: filePath,
          fileName: result.fileName || '未命名',
          content: result.content || '',
          isModified: false,
          lastModified: Date.now()
        }
        tabs.value.push(newTab)
        activeTabId.value = newTab.id
        statusMessage.value = `已打开: ${newTab.fileName}`
      }
    }
  }
  
  const loadedRecentFiles = await window.electronAPI.recentFiles.get()
  recentFiles.value = loadedRecentFiles
}

const toggleSearch = () => {
  showSearch.value = !showSearch.value
  if (showSearch.value) {
    nextTick(() => {
      const searchInput = document.querySelector('.search-input') as HTMLInputElement
      if (searchInput) {
        searchInput.focus()
      }
    })
  } else {
    clearSearch()
  }
}

const clearSearch = () => {
  searchQuery.value = ''
  replaceQuery.value = ''
  searchResults.value = []
  currentSearchIndex.value = -1
}

const performSearch = () => {
  searchResults.value = []
  currentSearchIndex.value = -1
  
  if (!searchQuery.value || !content.value) return
  
  try {
    let regex: RegExp
    if (isRegexMode.value) {
      regex = new RegExp(searchQuery.value, isCaseSensitive.value ? 'g' : 'gi')
    } else {
      const escaped = searchQuery.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      regex = new RegExp(escaped, isCaseSensitive.value ? 'g' : 'gi')
    }
    
    let match
    const text = content.value
    const lines = text.split('\n')
    
    while ((match = regex.exec(text)) !== null) {
      let lineNum = 1
      let colNum = 1
      let pos = 0
      
      for (let i = 0; i < lines.length; i++) {
        if (pos + lines[i].length >= match.index) {
          lineNum = i + 1
          colNum = match.index - pos + 1
          break
        }
        pos += lines[i].length + 1
      }
      
      searchResults.value.push({
        index: match.index,
        length: match[0].length,
        line: lineNum,
        column: colNum
      })
    }
    
    if (searchResults.value.length > 0) {
      currentSearchIndex.value = 0
      scrollToResult(0)
      statusMessage.value = `找到 ${searchResults.value.length} 个匹配`
    } else {
      statusMessage.value = '未找到匹配'
    }
  } catch (e) {
    statusMessage.value = '搜索表达式无效'
  }
}

const scrollToResult = (index: number) => {
  if (!textareaRef.value || index < 0 || index >= searchResults.value.length) return
  
  const result = searchResults.value[index]
  const textarea = textareaRef.value
  
  textarea.focus()
  textarea.setSelectionRange(result.index, result.index + result.length)
  
  const lines = content.value.substring(0, result.index).split('\n')
  const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 20
  const scrollTop = (lines.length - 5) * lineHeight
  textarea.scrollTop = Math.max(0, scrollTop)
}

const navigateSearch = (direction: 'prev' | 'next') => {
  if (searchResults.value.length === 0) return
  
  if (direction === 'next') {
    currentSearchIndex.value = (currentSearchIndex.value + 1) % searchResults.value.length
  } else {
    currentSearchIndex.value = currentSearchIndex.value <= 0 
      ? searchResults.value.length - 1 
      : currentSearchIndex.value - 1
  }
  
  scrollToResult(currentSearchIndex.value)
  statusMessage.value = `匹配 ${currentSearchIndex.value + 1}/${searchResults.value.length}`
}

const replaceCurrent = () => {
  if (currentSearchIndex.value < 0 || !textareaRef.value) return
  
  const result = searchResults.value[currentSearchIndex.value]
  const tab = tabs.value.find(t => t.id === activeTabId.value)
  if (!tab) return
  
  const before = tab.content.substring(0, result.index)
  const after = tab.content.substring(result.index + result.length)
  tab.content = before + replaceQuery.value + after
  tab.isModified = true
  
  performSearch()
  
  if (currentSearchIndex.value >= searchResults.value.length) {
    currentSearchIndex.value = Math.max(0, searchResults.value.length - 1)
  }
  
  if (searchResults.value.length > 0) {
    scrollToResult(currentSearchIndex.value)
  }
}

const replaceAll = () => {
  if (searchResults.value.length === 0) return
  
  const tab = tabs.value.find(t => t.id === activeTabId.value)
  if (!tab) return
  
  try {
    let regex: RegExp
    if (isRegexMode.value) {
      regex = new RegExp(searchQuery.value, isCaseSensitive.value ? 'g' : 'gi')
    } else {
      const escaped = searchQuery.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      regex = new RegExp(escaped, isCaseSensitive.value ? 'g' : 'gi')
    }
    
    const count = (tab.content.match(regex) || []).length
    tab.content = tab.content.replace(regex, replaceQuery.value)
    tab.isModified = true
    
    statusMessage.value = `已替换 ${count} 处`
    clearSearch()
  } catch (e) {
    statusMessage.value = '替换失败'
  }
}

const openVersionHistory = async () => {
  const tab = activeTab.value
  if (!tab || !tab.filePath) {
    statusMessage.value = '请先保存文件'
    return
  }
  
  versionHistory.value = await window.electronAPI.versionHistory.get(tab.filePath)
  showVersionHistory.value = true
}

const restoreVersion = async (timestamp: number) => {
  const tab = activeTab.value
  if (!tab || !tab.filePath) return
  
  const result = await window.electronAPI.versionHistory.restore(tab.filePath, timestamp)
  if (result.success && result.content) {
    tab.content = result.content
    tab.isModified = true
    statusMessage.value = '已恢复到历史版本'
    showVersionHistory.value = false
  } else {
    statusMessage.value = '恢复失败'
  }
}

const formatDate = (timestamp: number) => {
  const date = new Date(timestamp)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

const handleKeydown = (e: KeyboardEvent) => {
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 's') {
      e.preventDefault()
      handleSaveFile()
    } else if (e.key === 'f') {
      e.preventDefault()
      toggleSearch()
    } else if (e.key === 'n') {
      e.preventDefault()
      handleNewFile()
    } else if (e.key === 'o') {
      e.preventDefault()
      handleOpenFile()
    } else if (e.key === 'h') {
      e.preventDefault()
      showReplace.value = !showReplace.value
      if (!showSearch.value) {
        showSearch.value = true
      }
    }
  }
  
  if (e.key === 'F3' || (e.ctrlKey && e.key === 'g')) {
    e.preventDefault()
    if (e.shiftKey) {
      navigateSearch('prev')
    } else {
      navigateSearch('next')
    }
  }
  
  if (e.key === 'Escape' && showSearch.value) {
    showSearch.value = false
    clearSearch()
  }
}
</script>

<template>
  <div class="app-container" :data-theme="settings.theme" @keydown="handleKeydown" tabindex="-1">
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
      <button class="toolbar-btn" @click="handleNewFile">新建</button>
      <button class="toolbar-btn" @click="handleOpenFile">打开</button>
      <button class="toolbar-btn" @click="handleSaveFile">保存</button>
      <button class="toolbar-btn" @click="handleSaveAs">另存为</button>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="toggleSearch">搜索</button>
      <button class="toolbar-btn" @click="openVersionHistory" :disabled="!activeTab?.filePath">历史</button>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="showSettings = true">设置</button>
    </div>
    
    <div class="tabs-container" v-if="tabs.length > 0">
      <div class="tabs-wrapper">
        <div 
          v-for="tab in tabs" 
          :key="tab.id"
          class="tab-item"
          :class="{ active: tab.id === activeTabId }"
          @click="switchTab(tab.id)"
          @contextmenu.prevent="closeOtherTabs(tab.id)"
        >
          <span class="tab-name">{{ tab.fileName }}</span>
          <span class="tab-modified" v-if="tab.isModified">●</span>
          <button class="tab-close" @click="closeTab(tab.id, $event)">✕</button>
        </div>
      </div>
      <button class="new-tab-btn" @click="handleNewFile">+</button>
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
        <div class="search-bar" v-if="showSearch">
          <div class="search-row">
            <input 
              type="text" 
              class="search-input"
              v-model="searchQuery"
              placeholder="搜索..."
              @input="performSearch"
            />
            <button class="search-btn" @click="navigateSearch('prev')" :disabled="searchResults.length === 0">▲</button>
            <span class="search-count" v-if="searchResults.length > 0">
              {{ currentSearchIndex + 1 }}/{{ searchResults.length }}
            </span>
            <button class="search-btn" @click="navigateSearch('next')" :disabled="searchResults.length === 0">▼</button>
            <button class="search-btn" :class="{ active: isCaseSensitive }" @click="isCaseSensitive = !isCaseSensitive; performSearch()">Aa</button>
            <button class="search-btn" :class="{ active: isRegexMode }" @click="isRegexMode = !isRegexMode; performSearch()">.*</button>
            <button class="search-btn" @click="showReplace = !showReplace">{{ showReplace ? '隐藏替换' : '替换' }}</button>
            <button class="search-btn close-search" @click="showSearch = false; clearSearch()">✕</button>
          </div>
          <div class="search-row" v-if="showReplace">
            <input 
              type="text" 
              class="search-input"
              v-model="replaceQuery"
              placeholder="替换为..."
            />
            <button class="search-btn" @click="replaceCurrent" :disabled="currentSearchIndex < 0">替换</button>
            <button class="search-btn" @click="replaceAll" :disabled="searchResults.length === 0">全部替换</button>
          </div>
        </div>
        
        <div class="editor-header">
          {{ activeTab?.fileName || '未命名' }}{{ activeTab?.isModified ? ' (已修改)' : '' }}
        </div>
        <div 
          class="editor-area"
          @dragover="handleDragOver"
          @dragleave="handleDragLeave"
          @drop="handleDrop"
        >
          <textarea 
            ref="textareaRef"
            v-model="content"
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
        <span>标签: {{ tabs.length }}</span>
        <span>字符: {{ charCount }}</span>
        <span>行数: {{ lineCount }}</span>
        <span>编码: UTF-8</span>
        <span v-if="settings.autoSave">自动保存: {{ settings.autoSaveInterval / 1000 }}s</span>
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
          <label class="settings-label">
            <input 
              type="checkbox"
              v-model="settings.autoSave"
              @change="handleSettingsChange"
            />
            启用自动保存
          </label>
        </div>
        
        <div class="settings-group" v-if="settings.autoSave">
          <label class="settings-label">自动保存间隔 (秒)</label>
          <input 
            v-model.number="settings.autoSaveInterval"
            type="number"
            min="5"
            max="300"
            step="5"
            class="settings-input"
            @change="handleSettingsChange"
          />
          <small style="color: #888;">当前: {{ settings.autoSaveInterval / 1000 }} 秒</small>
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
      <div class="settings-header">
        <span class="settings-title">版本历史</span>
        <button class="settings-close" @click="showVersionHistory = false">✕</button>
      </div>
      <div class="settings-content">
        <div v-if="versionHistory.length === 0" class="empty-state">
          <div class="empty-state-icon">📜</div>
          <span>暂无历史版本</span>
        </div>
        <div v-else class="version-list">
          <div 
            v-for="snapshot in versionHistory.slice().reverse()" 
            :key="snapshot.timestamp"
            class="version-item"
          >
            <div class="version-info">
              <div class="version-time">{{ formatDate(snapshot.timestamp) }}</div>
              <div class="version-preview">{{ snapshot.preview }}...</div>
            </div>
            <button class="restore-btn" @click="restoreVersion(snapshot.timestamp)">恢复</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
