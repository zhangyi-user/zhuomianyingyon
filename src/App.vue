<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue'

interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

interface FavoriteItem {
  path: string
  name: string
  type: 'file' | 'folder'
  order: number
}

interface EditorTab {
  id: string
  content: string
  filePath: string
  fileName: string
  isModified: boolean
}

interface AppSettings {
  theme: string
  fontSize: number
}

interface Suggestion {
  label: string
  detail: string
}

const content = ref('')
const currentFilePath = ref('')
const currentFileName = ref('未命名')
const isModified = ref(false)
const isMaximized = ref(false)
const statusMessage = ref('就绪')
const recentFiles = ref<RecentFile[]>([])
const favorites = ref<FavoriteItem[]>([])
const settings = ref<AppSettings>({ theme: 'light', fontSize: 14 })
const showSettings = ref(false)
const showExportMenu = ref(false)
const isDragging = ref(false)
const draggedFavorite = ref<number | null>(null)
const dragOverFavorite = ref<number | null>(null)

const splitMode = ref<'none' | 'horizontal' | 'vertical'>('none')
const rightPanelContent = ref('')
const rightPanelFilePath = ref('')
const rightPanelFileName = ref('未命名')
const rightPanelModified = ref(false)

const enableSpellCheck = ref(true)
const suggestions = ref<Suggestion[]>([])
const showSuggestions = ref(false)
const suggestionIndex = ref(0)
const caretPosition = ref({ top: 0, left: 0 })

const codeSnippets: Record<string, Suggestion[]> = {
  js: [
    { label: 'console.log', detail: '控制台输出' },
    { label: 'function', detail: '函数声明' },
    { label: 'const', detail: '常量声明' },
    { label: 'let', detail: '变量声明' },
    { label: 'if', detail: '条件语句' },
    { label: 'for', detail: 'for循环' },
    { label: 'class', detail: '类声明' }
  ],
  ts: [
    { label: 'interface', detail: '接口声明' },
    { label: 'type', detail: '类型别名' },
    { label: 'const', detail: '常量声明' },
    { label: 'function', detail: '函数声明' }
  ],
  default: [
    { label: '# TODO', detail: '待办事项标记' },
    { label: '===', detail: '分隔线' }
  ]
}

const charCount = computed(() => content.value.length)
const lineCount = computed(() => content.value.split('\n').length)
const sortedFavorites = computed(() => 
  [...favorites.value].sort((a, b) => a.order - b.order)
)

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
    
    const loadedFavorites = await window.electronAPI.favorites.get()
    favorites.value = loadedFavorites
    
    isMaximized.value = await window.electronAPI.window.isMaximized()
  } catch (error) {
    console.error('Failed to load settings:', error)
  }
  
  document.addEventListener('click', () => {
    showSuggestions.value = false
  })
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

const handleAddFavorite = async () => {
  if (!currentFilePath.value) {
    statusMessage.value = '请先打开一个文件'
    return
  }
  
  const result = await window.electronAPI.favorites.add({
    path: currentFilePath.value,
    name: currentFileName.value,
    type: 'file'
  })
  
  if (result.success) {
    favorites.value = result.favorites || []
    statusMessage.value = `已添加到收藏夹: ${currentFileName.value}`
  } else {
    statusMessage.value = result.error || '添加失败'
  }
}

const handleRemoveFavorite = async (path: string) => {
  const result = await window.electronAPI.favorites.remove(path)
  favorites.value = result.favorites
  statusMessage.value = '已从收藏夹移除'
}

const handleFavoriteDragStart = (index: number) => {
  draggedFavorite.value = index
}

const handleFavoriteDragOver = (e: DragEvent, index: number) => {
  e.preventDefault()
  dragOverFavorite.value = index
}

const handleFavoriteDrop = async (e: DragEvent, toIndex: number) => {
  e.preventDefault()
  if (draggedFavorite.value !== null && draggedFavorite.value !== toIndex) {
    const result = await window.electronAPI.favorites.reorder(draggedFavorite.value, toIndex)
    favorites.value = result.favorites
  }
  draggedFavorite.value = null
  dragOverFavorite.value = null
}

const handleFavoriteDragEnd = () => {
  draggedFavorite.value = null
  dragOverFavorite.value = null
}

const handleOpenFavorite = async (item: FavoriteItem, useRightPanel: boolean = false) => {
  const result = await window.electronAPI.file.read(item.path)
  if (result.success) {
    if (useRightPanel && splitMode.value !== 'none') {
      rightPanelContent.value = result.content || ''
      rightPanelFilePath.value = item.path
      rightPanelFileName.value = result.fileName || '未命名'
      rightPanelModified.value = false
    } else {
      content.value = result.content || ''
      currentFilePath.value = item.path
      currentFileName.value = result.fileName || '未命名'
      isModified.value = false
    }
    statusMessage.value = `已打开: ${result.fileName}`
  }
}

const handleSplitScreen = (mode: 'horizontal' | 'vertical') => {
  splitMode.value = splitMode.value === mode ? 'none' : mode
  if (splitMode.value !== 'none') {
    rightPanelContent.value = content.value
    rightPanelFilePath.value = currentFilePath.value
    rightPanelFileName.value = currentFileName.value
    statusMessage.value = `已启用${mode === 'horizontal' ? '水平' : '垂直'}分屏`
  } else {
    statusMessage.value = '已关闭分屏模式'
  }
}

const handleSwapPanels = () => {
  const tempContent = content.value
  const tempPath = currentFilePath.value
  const tempName = currentFileName.value
  
  content.value = rightPanelContent.value
  currentFilePath.value = rightPanelFilePath.value
  currentFileName.value = rightPanelFileName.value
  
  rightPanelContent.value = tempContent
  rightPanelFilePath.value = tempPath
  rightPanelFileName.value = tempName
  rightPanelModified.value = false
  isModified.value = false
  statusMessage.value = '已交换面板内容'
}

const matchBrackets = (text: string, position: number): string => {
  const bracketMap: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" }
  const char = text[position - 1]
  return bracketMap[char] || ''
}

const triggerAutocomplete = (text: string, textarea: HTMLTextAreaElement) => {
  const ext = currentFileName.value.split('.').pop()?.toLowerCase() || ''
  const snippets = codeSnippets[ext] || codeSnippets.default
  
  const words = text.split(/[\s;(){}\[\]]+/)
  const lastWord = words[words.length - 1]
  
  if (lastWord && lastWord.length >= 2) {
    const filtered = snippets.filter(s => 
      s.label.toLowerCase().includes(lastWord.toLowerCase())
    )
    
    if (filtered.length > 0) {
      suggestions.value = filtered
      suggestionIndex.value = 0
      
      const rect = textarea.getBoundingClientRect()
      const lines = text.substr(0, textarea.selectionStart).split('\n')
      const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 22
      
      caretPosition.value = {
        top: (lines.length * lineHeight) + 20,
        left: (lines[lines.length - 1].length * 8) + 10
      }
      
      showSuggestions.value = true
    } else {
      showSuggestions.value = false
    }
  } else {
    showSuggestions.value = false
  }
}

const handleEditorInput = (e: Event) => {
  isModified.value = true
  const textarea = e.target as HTMLTextAreaElement
  
  const closing = matchBrackets(textarea.value, textarea.selectionStart)
  if (closing) {
    const start = textarea.selectionStart
    textarea.value = textarea.value.substring(0, start) + closing + textarea.value.substring(start)
    textarea.selectionStart = start
    textarea.selectionEnd = start
    content.value = textarea.value
  }
  
  triggerAutocomplete(textarea.value, textarea)
}

const handleEditorKeydown = (e: KeyboardEvent) => {
  const textarea = e.target as HTMLTextAreaElement
  
  if (showSuggestions.value) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      suggestionIndex.value = Math.min(suggestionIndex.value + 1, suggestions.value.length - 1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      suggestionIndex.value = Math.max(suggestionIndex.value - 1, 0)
    } else if (e.key === 'Tab' || e.key === 'Enter') {
      e.preventDefault()
      insertSuggestion(suggestions.value[suggestionIndex.value], textarea)
    } else if (e.key === 'Escape') {
      showSuggestions.value = false
    }
  }
  
  if (e.key === 'Tab') {
    e.preventDefault()
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    textarea.value = textarea.value.substring(0, start) + '  ' + textarea.value.substring(end)
    textarea.selectionStart = textarea.selectionEnd = start + 2
    content.value = textarea.value
  }
}

const insertSuggestion = (suggestion: Suggestion, textarea: HTMLTextAreaElement) => {
  const words = content.value.split(/[\s;(){}\[\]]+/)
  const lastWord = words[words.length - 1]
  const pos = content.value.lastIndexOf(lastWord)
  
  content.value = content.value.substring(0, pos) + suggestion.label + content.value.substring(pos + lastWord.length)
  showSuggestions.value = false
  nextTick(() => {
    textarea.focus()
  })
}

const handleCopyToClipboard = async () => {
  await window.electronAPI.clipboard.writeText(content.value)
  statusMessage.value = '已复制到剪贴板'
}

const handleExport = async (format: 'pdf' | 'html' | 'md') => {
  const filePath = await window.electronAPI.dialog.saveFile()
  if (!filePath) return
  
  const extensions = { pdf: '.html', html: '.html', md: '.md' }
  const fullPath = filePath.endsWith(extensions[format]) ? filePath : filePath + extensions[format]
  let result
  
  switch (format) {
    case 'pdf':
      result = await window.electronAPI.export.toPDF(content.value, fullPath)
      break
    case 'html':
      result = await window.electronAPI.export.toHTML(content.value, fullPath)
      break
    case 'md':
      result = await window.electronAPI.export.toMarkdown(content.value, fullPath)
      break
  }
  
  if (result.success) {
    statusMessage.value = `已导出为 ${format.toUpperCase()}: ${fullPath}`
  } else {
    statusMessage.value = `导出失败: ${result.error}`
  }
  showExportMenu.value = false
}

const handleClearAllData = async () => {
  if (confirm('确定要清除所有数据吗？这将重置所有设置和最近文件列表。')) {
    await window.electronAPI.data.clearAll()
    settings.value = { theme: 'light', fontSize: 14 }
    recentFiles.value = []
    favorites.value = []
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
      <button class="toolbar-btn" @click="handleAddFavorite" title="添加到收藏夹">⭐ 收藏</button>
      <div class="toolbar-divider"></div>
      <div class="split-buttons">
        <button class="toolbar-btn" :class="{ active: splitMode === 'horizontal' }" @click="handleSplitScreen('horizontal')" title="水平分屏">━ 横分</button>
        <button class="toolbar-btn" :class="{ active: splitMode === 'vertical' }" @click="handleSplitScreen('vertical')" title="垂直分屏">┃ 竖分</button>
        <button v-if="splitMode !== 'none'" class="toolbar-btn" @click="handleSwapPanels" title="交换面板">⇄ 交换</button>
      </div>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="handleCopyToClipboard" title="复制到剪贴板">📋 复制</button>
      <div class="export-menu">
        <button class="toolbar-btn" @click="showExportMenu = !showExportMenu">📤 导出</button>
        <div class="export-dropdown" :class="{ open: showExportMenu }">
          <div class="export-item" @click="handleExport('pdf')">PDF 格式</div>
          <div class="export-item" @click="handleExport('html')">HTML 格式</div>
          <div class="export-item" @click="handleExport('md')">Markdown 格式</div>
        </div>
      </div>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="showSettings = true">设置</button>
    </div>
    
    <div class="main-content">
      <div class="sidebar">
        <div class="sidebar-section">
          <div class="sidebar-header">⭐ 收藏夹</div>
          <div class="sidebar-content">
            <div 
              v-for="(item, index) in sortedFavorites" 
              :key="item.path"
              class="favorite-item"
              :class="{ 
                'dragging': draggedFavorite === index,
                'drag-over': dragOverFavorite === index
              }"
              :title="item.path"
              draggable="true"
              @dragstart="handleFavoriteDragStart(index)"
              @dragover="handleFavoriteDragOver($event, index)"
              @drop="handleFavoriteDrop($event, index)"
              @dragend="handleFavoriteDragEnd"
              @click="handleOpenFavorite(item)"
              @contextmenu.prevent.stop="$event.stopPropagation()"
            >
              <span class="favorite-icon">{{ item.type === 'file' ? '📄' : '📁' }}</span>
              <span class="favorite-name">{{ item.name }}</span>
              <button 
                class="favorite-remove" 
                title="移除收藏"
                @click.stop="handleRemoveFavorite(item.path)"
              >✕</button>
            </div>
            <div v-if="sortedFavorites.length === 0" class="empty-state">
              <div class="empty-state-icon">⭐</div>
              <span>暂无收藏</span>
            </div>
          </div>
        </div>
        
        <div class="sidebar-section">
          <div class="sidebar-header">🕐 最近文件</div>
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
      </div>
      
      <div class="editor-container" :class="splitMode">
        <div class="editor-panel left-panel">
          <div class="editor-header">
            <span class="panel-label">[左] </span>
            {{ currentFileName }}{{ isModified ? ' (已修改)' : '' }}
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
              :spellcheck="enableSpellCheck"
              placeholder="在此输入内容，或拖拽文件到此处打开..."
              @input="handleEditorInput"
              @keydown="handleEditorKeydown"
            ></textarea>
            <div class="autocomplete-panel" v-if="showSuggestions" :style="{ top: caretPosition.top + 'px', left: caretPosition.left + 'px' }">
              <div 
                v-for="(suggestion, idx) in suggestions" 
                :key="suggestion.label"
                class="suggestion-item"
                :class="{ active: idx === suggestionIndex }"
                @click.stop="insertSuggestion(suggestion, $event.target.parentElement?.previousElementSibling as HTMLTextAreaElement)"
              >
                <span class="suggestion-label">{{ suggestion.label }}</span>
                <span class="suggestion-detail">{{ suggestion.detail }}</span>
              </div>
            </div>
            <div class="drop-overlay" :class="{ active: isDragging }">
              释放文件以打开
            </div>
          </div>
        </div>
        
        <div class="editor-panel right-panel" v-if="splitMode !== 'none'">
          <div class="editor-header">
            <span class="panel-label">[右] </span>
            {{ rightPanelFileName }}{{ rightPanelModified ? ' (已修改)' : '' }}
          </div>
          <div class="editor-area">
            <textarea 
              v-model="rightPanelContent"
              class="editor-textarea"
              :spellcheck="enableSpellCheck"
              placeholder="在此输入内容..."
              @input="rightPanelModified = true"
            ></textarea>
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
          <label class="settings-label">编辑选项</label>
          <div class="checkbox-group">
            <input 
              type="checkbox"
              v-model="enableSpellCheck"
              id="spellCheck"
            />
            <label for="spellCheck">启用拼写检查</label>
          </div>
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
