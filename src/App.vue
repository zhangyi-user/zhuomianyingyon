<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue'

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
  length: number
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

const showFindReplace = ref(false)
const findText = ref('')
const replaceText = ref('')
const caseSensitive = ref(false)
const searchResults = ref<SearchResult[]>([])
const currentMatchIndex = ref(-1)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const highlightLayerRef = ref<HTMLDivElement | null>(null)

const charCount = computed(() => content.value.length)
const lineCount = computed(() => content.value.split('\n').length)

const chineseCount = computed(() => {
  const matches = content.value.match(/[\u4e00-\u9fa5]/g)
  return matches ? matches.length : 0
})

const englishCount = computed(() => {
  const matches = content.value.match(/[a-zA-Z]/g)
  return matches ? matches.length : 0
})

const numberCount = computed(() => {
  const matches = content.value.match(/[0-9]/g)
  return matches ? matches.length : 0
})

const paragraphCount = computed(() => {
  const paragraphs = content.value.split(/\n\s*\n/).filter(p => p.trim().length > 0)
  return paragraphs.length
})

const matchCount = computed(() => searchResults.value.length)
const currentMatchDisplay = computed(() => {
  if (matchCount.value === 0) return '0/0'
  return `${currentMatchIndex.value + 1}/${matchCount.value}`
})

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

const performSearch = () => {
  searchResults.value = []
  currentMatchIndex.value = -1
  
  if (!findText.value) return
  
  const text = content.value
  const searchStr = caseSensitive.value ? findText.value : findText.value.toLowerCase()
  const searchText = caseSensitive.value ? text : text.toLowerCase()
  
  let index = 0
  while (true) {
    const foundIndex = searchText.indexOf(searchStr, index)
    if (foundIndex === -1) break
    
    searchResults.value.push({
      index: foundIndex,
      length: findText.value.length
    })
    index = foundIndex + 1
  }
  
  if (searchResults.value.length > 0) {
    currentMatchIndex.value = 0
    scrollToMatch(0)
  }
  
  updateHighlightLayer()
  statusMessage.value = `找到 ${searchResults.value.length} 个匹配项`
}

const updateHighlightLayer = () => {
  if (!highlightLayerRef.value || !textareaRef.value) return
  
  const highlightLayer = highlightLayerRef.value
  
  highlightLayer.innerHTML = ''
  
  if (searchResults.value.length === 0) return
  
  const text = content.value
  
  let html = ''
  let lastIndex = 0
  
  for (let i = 0; i < searchResults.value.length; i++) {
    const match = searchResults.value[i]
    const isCurrentMatch = i === currentMatchIndex.value
    
    if (match.index > lastIndex) {
      html += escapeHtml(text.substring(lastIndex, match.index))
    }
    
    const matchText = text.substring(match.index, match.index + match.length)
    const highlightClass = isCurrentMatch ? 'highlight-current' : 'highlight-match'
    html += `<span class="${highlightClass}">${escapeHtml(matchText)}</span>`
    
    lastIndex = match.index + match.length
  }
  
  if (lastIndex < text.length) {
    html += escapeHtml(text.substring(lastIndex))
  }
  
  highlightLayer.innerHTML = html + '\n'
}

const escapeHtml = (text: string): string => {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
    .replace(/\n/g, '<br>')
    .replace(/ /g, '&nbsp;')
}

const syncHighlightScroll = () => {
  if (!highlightLayerRef.value || !textareaRef.value) return
  highlightLayerRef.value.scrollTop = textareaRef.value.scrollTop
  highlightLayerRef.value.scrollLeft = textareaRef.value.scrollLeft
}

const scrollToMatch = (matchIndex: number) => {
  if (!textareaRef.value || matchIndex < 0 || matchIndex >= searchResults.value.length) return
  
  const match = searchResults.value[matchIndex]
  const textarea = textareaRef.value
  
  textarea.focus()
  textarea.setSelectionRange(match.index, match.index + match.length)
  
  const lines = content.value.substring(0, match.index).split('\n')
  const lineNumber = lines.length
  const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 20
  const scrollTop = (lineNumber - 5) * lineHeight
  textarea.scrollTop = Math.max(0, scrollTop)
  
  updateHighlightLayer()
}

const findNext = () => {
  if (searchResults.value.length === 0) return
  
  currentMatchIndex.value = (currentMatchIndex.value + 1) % searchResults.value.length
  scrollToMatch(currentMatchIndex.value)
  updateHighlightLayer()
}

const findPrevious = () => {
  if (searchResults.value.length === 0) return
  
  currentMatchIndex.value = currentMatchIndex.value === 0 
    ? searchResults.value.length - 1 
    : currentMatchIndex.value - 1
  scrollToMatch(currentMatchIndex.value)
  updateHighlightLayer()
}

const replaceCurrent = () => {
  if (currentMatchIndex.value < 0 || searchResults.value.length === 0) return
  
  const match = searchResults.value[currentMatchIndex.value]
  const before = content.value.substring(0, match.index)
  const after = content.value.substring(match.index + match.length)
  
  content.value = before + replaceText.value + after
  isModified.value = true
  
  performSearch()
  
  if (currentMatchIndex.value >= searchResults.value.length) {
    currentMatchIndex.value = Math.max(0, searchResults.value.length - 1)
  }
  
  if (searchResults.value.length > 0) {
    scrollToMatch(currentMatchIndex.value)
  }
  
  statusMessage.value = `已替换，剩余 ${searchResults.value.length} 个匹配项`
}

const replaceAll = () => {
  if (searchResults.value.length === 0) return
  
  const count = searchResults.value.length
  let newContent = content.value
  let offset = 0
  
  for (const match of searchResults.value) {
    const actualIndex = match.index + offset
    const before = newContent.substring(0, actualIndex)
    const after = newContent.substring(actualIndex + match.length)
    newContent = before + replaceText.value + after
    offset += replaceText.value.length - match.length
  }
  
  content.value = newContent
  isModified.value = true
  searchResults.value = []
  currentMatchIndex.value = -1
  
  statusMessage.value = `已替换 ${count} 处`
}

const toggleFindReplace = () => {
  showFindReplace.value = !showFindReplace.value
  if (showFindReplace.value) {
    nextTick(() => {
      const input = document.querySelector('.find-input') as HTMLInputElement
      if (input) input.focus()
    })
  }
}

watch(findText, () => {
  if (findText.value) {
    performSearch()
  } else {
    searchResults.value = []
    currentMatchIndex.value = -1
  }
})

watch(caseSensitive, () => {
  if (findText.value) {
    performSearch()
  }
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
      <button class="toolbar-btn" @click="toggleFindReplace">查找替换</button>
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
        <div 
          class="editor-area"
          @dragover="handleDragOver"
          @dragleave="handleDragLeave"
          @drop="handleDrop"
        >
          <div 
            ref="highlightLayerRef"
            class="highlight-layer"
            :class="{ visible: searchResults.length > 0 }"
          ></div>
          <textarea 
            ref="textareaRef"
            v-model="content"
            class="editor-textarea"
            placeholder="在此输入内容，或拖拽文件到此处打开..."
            @input="handleContentChange"
            @scroll="syncHighlightScroll"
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
        <span>总字符: {{ charCount }}</span>
        <span>中文: {{ chineseCount }}</span>
        <span>英文: {{ englishCount }}</span>
        <span>数字: {{ numberCount }}</span>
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
    
    <div class="find-replace-panel" :class="{ open: showFindReplace }">
      <div class="find-replace-header">
        <span class="find-replace-title">查找与替换</span>
        <button class="find-replace-close" @click="showFindReplace = false">✕</button>
      </div>
      <div class="find-replace-content">
        <div class="find-replace-row">
          <input 
            v-model="findText"
            type="text"
            class="find-input"
            placeholder="查找内容..."
          />
          <div class="find-replace-buttons">
            <button class="find-nav-btn" @click="findPrevious" title="上一个">▲</button>
            <button class="find-nav-btn" @click="findNext" title="下一个">▼</button>
          </div>
          <span class="match-counter">{{ currentMatchDisplay }}</span>
        </div>
        
        <div class="find-replace-row">
          <input 
            v-model="replaceText"
            type="text"
            class="replace-input"
            placeholder="替换为..."
          />
          <button class="replace-btn" @click="replaceCurrent" :disabled="matchCount === 0">
            替换
          </button>
          <button class="replace-btn" @click="replaceAll" :disabled="matchCount === 0">
            全部替换
          </button>
        </div>
        
        <div class="find-replace-options">
          <label class="option-label">
            <input type="checkbox" v-model="caseSensitive" />
            <span>区分大小写</span>
          </label>
        </div>
      </div>
    </div>
  </div>
</template>
