<script setup lang="ts">
import { ref, computed, onMounted, watch, onUnmounted } from 'vue'

interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

interface AppSettings {
  theme: string
  fontSize: number
}

interface SearchResult {
  index: number
  start: number
  end: number
}

const content = ref('')
const currentFilePath = ref('')
const currentFileName = ref('未命名')
const isModified = ref(false)
const isMaximized = ref(false)
const statusMessage = ref('就绪')
const recentFiles = ref<RecentFile[]>([])
const settings = ref<AppSettings>({ theme: 'light', fontSize: 14 })
const showSettings = ref(false)
const isDragging = ref(false)

// 查找替换相关状态
const showSearchPanel = ref(false)
const searchText = ref('')
const replaceText = ref('')
const matchCase = ref(false)
const currentMatchIndex = ref(0)
const matches = ref<SearchResult[]>([])

// 字数统计
const charCount = computed(() => content.value.length)
const lineCount = computed(() => content.value.split('\n').length)
const chineseCharCount = computed(() => (content.value.match(/[\u4e00-\u9fa5]/g) || []).length)
const englishCharCount = computed(() => (content.value.match(/[a-zA-Z]/g) || []).length)
const digitCount = computed(() => (content.value.match(/\d/g) || []).length)
const paragraphCount = computed(() => content.value.split(/\n\s*\n/).filter(p => p.trim()).length)

const applyTheme = (theme: string) => {
  document.documentElement.setAttribute('data-theme', theme)
}

const applyFontSize = (size: number) => {
  document.documentElement.style.setProperty('--font-size', `${size}px`)
}

onMounted(async () => {
  try {
    const loadedSettings = await window.electronAPI.settings.get()
    settings.value = loadedSettings
    applyTheme(loadedSettings.theme)
    applyFontSize(loadedSettings.fontSize)
    
    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles
    
    isMaximized.value = await window.electronAPI.window.isMaximized()
  } catch (error) {
    console.error('Failed to load settings:', error)
  }
})

watch(() => settings.value.theme, (newTheme) => {
  applyTheme(newTheme)
})

watch(() => settings.value.fontSize, (newSize) => {
  applyFontSize(newSize)
})

const handleOpenFile = async () => {
  const filePath = await window.electronAPI.dialog.openFile()
  if (!filePath) return
  
  const result = await window.electronAPI.file.read(filePath)
  if (result.success) {
    content.value = result.content || ''
    currentFilePath.value = filePath
    currentFileName.value = result.fileName || '未命名'
    isModified.value = false
    statusMessage.value = `已打开: ${currentFileName.value}`
    
    const loadedRecentFiles = await window.electronAPI.recentFiles.get()
    recentFiles.value = loadedRecentFiles
  } else {
    statusMessage.value = `打开失败: ${result.error}`
  }
}

const handleSaveFile = async () => {
  if (!currentFilePath.value) {
    return handleSaveAs()
  }
  
  const result = await window.electronAPI.file.write(currentFilePath.value, content.value)
  if (result.success) {
    isModified.value = false
    statusMessage.value = `已保存: ${currentFileName.value}`
  } else {
    statusMessage.value = `保存失败: ${result.error}`
  }
}

const handleSaveAs = async () => {
  const filePath = await window.electronAPI.dialog.saveFile()
  if (!filePath) return
  
  const result = await window.electronAPI.file.write(filePath, content.value)
  if (result.success) {
    currentFilePath.value = filePath
    currentFileName.value = filePath.split(/[/\\]/).pop() || '未命名'
    isModified.value = false
    statusMessage.value = `已保存: ${currentFileName.value}`
  } else {
    statusMessage.value = `保存失败: ${result.error}`
  }
}

const handleNewFile = () => {
  content.value = ''
  currentFilePath.value = ''
  currentFileName.value = '未命名'
  isModified.value = false
  statusMessage.value = '新建文件'
}

const handleOpenRecent = async (filePath: string) => {
  const result = await window.electronAPI.file.read(filePath)
  if (result.success) {
    content.value = result.content || ''
    currentFilePath.value = filePath
    currentFileName.value = result.fileName || '未命名'
    isModified.value = false
    statusMessage.value = `已打开: ${currentFileName.value}`
    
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
  isModified.value = true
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
  
  const file = files[0]
  const filePath = (file as any).path
  
  if (filePath) {
    const result = await window.electronAPI.file.read(filePath)
    if (result.success) {
      content.value = result.content || ''
      currentFilePath.value = filePath
      currentFileName.value = result.fileName || '未命名'
      isModified.value = false
      statusMessage.value = `已打开: ${currentFileName.value}`
      
      const loadedRecentFiles = await window.electronAPI.recentFiles.get()
      recentFiles.value = loadedRecentFiles
    } else {
      statusMessage.value = `打开失败: ${result.error}`
    }
  }
}

// 查找替换功能
const performSearch = () => {
  if (!searchText.value) {
    matches.value = []
    currentMatchIndex.value = 0
    return
  }
  
  const flags = matchCase.value ? 'g' : 'gi'
  const regex = new RegExp(searchText.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags)
  const results: SearchResult[] = []
  let match
  
  while ((match = regex.exec(content.value)) !== null) {
    results.push({
      index: results.length,
      start: match.index,
      end: match.index + match[0].length
    })
  }
  
  matches.value = results
  if (results.length > 0 && currentMatchIndex.value >= results.length) {
    currentMatchIndex.value = 0
  }
}

const goToNextMatch = () => {
  if (matches.value.length === 0) return
  currentMatchIndex.value = (currentMatchIndex.value + 1) % matches.value.length
  scrollToCurrentMatch()
}

const goToPrevMatch = () => {
  if (matches.value.length === 0) return
  currentMatchIndex.value = (currentMatchIndex.value - 1 + matches.value.length) % matches.value.length
  scrollToCurrentMatch()
}

const scrollToCurrentMatch = () => {
  const textarea = document.querySelector('.editor-textarea') as HTMLTextAreaElement
  if (textarea && matches.value[currentMatchIndex.value]) {
    const match = matches.value[currentMatchIndex.value]
    textarea.focus()
    textarea.setSelectionRange(match.start, match.end)
  }
}

const replaceCurrent = () => {
  if (matches.value.length === 0 || !matches.value[currentMatchIndex.value]) return
  
  const match = matches.value[currentMatchIndex.value]
  content.value = content.value.slice(0, match.start) + replaceText.value + content.value.slice(match.end)
  
  isModified.value = true
  performSearch()
}

const replaceAll = () => {
  if (matches.value.length === 0) return
  
  const flags = matchCase.value ? 'g' : 'gi'
  const regex = new RegExp(searchText.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags)
  content.value = content.value.replace(regex, replaceText.value)
  
  isModified.value = true
  performSearch()
  statusMessage.value = `已替换 ${matches.value.length} 处匹配`
}

const toggleSearchPanel = () => {
  showSearchPanel.value = !showSearchPanel.value
  if (showSearchPanel.value) {
    setTimeout(() => {
      const input = document.querySelector('.search-input') as HTMLInputElement
      input?.focus()
    }, 100)
  }
}

// 键盘快捷键
const handleKeydown = (e: KeyboardEvent) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
    e.preventDefault()
    toggleSearchPanel()
  }
  if (e.key === 'Escape' && showSearchPanel.value) {
    showSearchPanel.value = false
  }
}

watch(searchText, () => {
  performSearch()
})

watch(matchCase, () => {
  performSearch()
})

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="app-container" :data-theme="settings.theme">
    <div class="title-bar">
      <span class="title-bar-title">
        {{ currentFileName }}{{ isModified ? ' *' : '' }} - Electron Vue App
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
      <button class="toolbar-btn" @click="toggleSearchPanel">查找替换 (Ctrl+F)</button>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="showSettings = true">设置</button>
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
        <div class="editor-header">
          {{ currentFileName }}{{ isModified ? ' (已修改)' : '' }}
        </div>
        
        <div class="search-panel" :class="{ open: showSearchPanel }">
          <div class="search-row">
            <div class="search-input-group">
              <input 
                v-model="searchText"
                type="text"
                class="search-input"
                placeholder="查找..."
              />
              <span class="search-count">
                {{ matches.length > 0 ? `${currentMatchIndex + 1} / ${matches.length}` : '0 / 0' }}
              </span>
            </div>
            <div class="search-buttons">
              <button class="search-btn" @click="goToPrevMatch" :disabled="matches.length === 0">上一个</button>
              <button class="search-btn" @click="goToNextMatch" :disabled="matches.length === 0">下一个</button>
            </div>
          </div>
          <div class="search-row">
            <div class="search-input-group">
              <input 
                v-model="replaceText"
                type="text"
                class="search-input"
                placeholder="替换为..."
              />
            </div>
            <div class="search-buttons">
              <button class="search-btn" @click="replaceCurrent" :disabled="matches.length === 0">替换</button>
              <button class="search-btn primary" @click="replaceAll" :disabled="matches.length === 0">全部替换</button>
            </div>
          </div>
          <div class="search-options">
            <label class="search-option">
              <input type="checkbox" v-model="matchCase" />
              <span>区分大小写</span>
            </label>
          </div>
          <button class="search-close" @click="toggleSearchPanel">✕</button>
        </div>
        
        <div 
          class="editor-area"
          @dragover="handleDragOver"
          @dragleave="handleDragLeave"
          @drop="handleDrop"
        >
          <textarea 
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
        <span>字符: {{ charCount }}</span>
        <span>中文: {{ chineseCharCount }}</span>
        <span>英文: {{ englishCharCount }}</span>
        <span>数字: {{ digitCount }}</span>
        <span>行数: {{ lineCount }}</span>
        <span>段落: {{ paragraphCount }}</span>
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
