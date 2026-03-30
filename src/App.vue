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

interface MatchPosition {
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

const showFindReplace = ref(false)
const findText = ref('')
const replaceText = ref('')
const matchCase = ref(false)
const matchWholeWord = ref(false)
const matchPositions = ref<MatchPosition[]>([])
const currentMatchIndex = ref(-1)
const textareaRef = ref<HTMLTextAreaElement | null>(null)

const charCount = computed(() => content.value.length)
const lineCount = computed(() => content.value.split('\n').length)

const chineseCharCount = computed(() => {
  const matches = content.value.match(/[\u4e00-\u9fa5]/g)
  return matches ? matches.length : 0
})

const englishCharCount = computed(() => {
  const matches = content.value.match(/[a-zA-Z]/g)
  return matches ? matches.length : 0
})

const digitCount = computed(() => {
  const matches = content.value.match(/[0-9]/g)
  return matches ? matches.length : 0
})

const paragraphCount = computed(() => {
  const paragraphs = content.value.split(/\n\s*\n/).filter(p => p.trim().length > 0)
  return paragraphs.length
})

const findResultText = computed(() => {
  if (findText.value === '') return ''
  if (matchPositions.value.length === 0) return '无匹配'
  return `${currentMatchIndex.value + 1} / ${matchPositions.value.length}`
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
  if (showFindReplace.value && findText.value) {
    performFind()
  }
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

const performFind = () => {
  matchPositions.value = []
  currentMatchIndex.value = -1
  
  if (!findText.value || !content.value) return
  
  const text = content.value
  const search = findText.value
  const positions: MatchPosition[] = []
  
  let searchStr = search
  let contentStr = text
  
  if (!matchCase.value) {
    searchStr = searchStr.toLowerCase()
    contentStr = contentStr.toLowerCase()
  }
  
  let startIndex = 0
  while (true) {
    let index = contentStr.indexOf(searchStr, startIndex)
    if (index === -1) break
    
    if (matchWholeWord.value) {
      const beforeChar = index > 0 ? text[index - 1] : ' '
      const afterChar = index + searchStr.length < text.length ? text[index + searchStr.length] : ' '
      const isWordBoundary = /[\s\p{P}]/u.test(beforeChar) && /[\s\p{P}]/u.test(afterChar)
      
      if (!isWordBoundary) {
        startIndex = index + 1
        continue
      }
    }
    
    positions.push({
      start: index,
      end: index + search.length
    })
    startIndex = index + 1
  }
  
  matchPositions.value = positions
  if (positions.length > 0) {
    currentMatchIndex.value = 0
    highlightMatch(0)
  }
}

const highlightMatch = (index: number) => {
  if (!textareaRef.value || matchPositions.value.length === 0) return
  
  const match = matchPositions.value[index]
  if (!match) return
  
  const textarea = textareaRef.value
  textarea.focus()
  textarea.setSelectionRange(match.start, match.end)
  
  const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 20
  const linesBefore = content.value.substring(0, match.start).split('\n')
  const targetLine = linesBefore.length - 1
  const scrollTop = targetLine * lineHeight - textarea.clientHeight / 2
  textarea.scrollTop = Math.max(0, scrollTop)
}

const findNext = () => {
  if (matchPositions.value.length === 0) return
  
  currentMatchIndex.value = (currentMatchIndex.value + 1) % matchPositions.value.length
  highlightMatch(currentMatchIndex.value)
}

const findPrevious = () => {
  if (matchPositions.value.length === 0) return
  
  currentMatchIndex.value = currentMatchIndex.value === 0 
    ? matchPositions.value.length - 1 
    : currentMatchIndex.value - 1
  highlightMatch(currentMatchIndex.value)
}

const replaceCurrent = () => {
  if (matchPositions.value.length === 0 || currentMatchIndex.value < 0) return
  
  const match = matchPositions.value[currentMatchIndex.value]
  if (!match) return
  
  const before = content.value.substring(0, match.start)
  const after = content.value.substring(match.end)
  content.value = before + replaceText.value + after
  isModified.value = true
  
  performFind()
  
  if (currentMatchIndex.value >= matchPositions.value.length) {
    currentMatchIndex.value = 0
  }
  
  if (matchPositions.value.length > 0) {
    highlightMatch(currentMatchIndex.value)
  }
}

const replaceAll = () => {
  if (matchPositions.value.length === 0) return
  
  let newContent = content.value
  const replacement = replaceText.value
  const searchLen = findText.value.length
  
  let offset = 0
  for (const match of matchPositions.value) {
    const start = match.start + offset
    const end = match.end + offset
    newContent = newContent.substring(0, start) + replacement + newContent.substring(end)
    offset += replacement.length - searchLen
  }
  
  content.value = newContent
  isModified.value = true
  
  const count = matchPositions.value.length
  matchPositions.value = []
  currentMatchIndex.value = -1
  
  statusMessage.value = `已替换 ${count} 处匹配`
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
        
        <div class="find-replace-panel" :class="{ open: showFindReplace }">
          <div class="find-replace-header">
            <span class="find-replace-title">查找与替换</span>
            <button class="find-replace-close" @click="showFindReplace = false">✕</button>
          </div>
          <div class="find-replace-content">
            <div class="find-row">
              <input 
                v-model="findText"
                type="text"
                class="find-input"
                placeholder="查找内容..."
                @input="performFind"
                @keydown.enter="findNext"
                @keydown.esc="showFindReplace = false"
              />
              <span class="find-result">{{ findResultText }}</span>
              <div class="find-nav-btns">
                <button class="find-nav-btn" @click="findPrevious" title="上一个">↑</button>
                <button class="find-nav-btn" @click="findNext" title="下一个">↓</button>
              </div>
            </div>
            <div class="find-row">
              <input 
                v-model="replaceText"
                type="text"
                class="find-input"
                placeholder="替换内容..."
                @keydown.enter="replaceCurrent"
                @keydown.esc="showFindReplace = false"
              />
              <button class="replace-btn" @click="replaceCurrent">替换</button>
              <button class="replace-btn" @click="replaceAll">全部替换</button>
            </div>
            <div class="find-options">
              <label class="find-option">
                <input type="checkbox" v-model="matchCase" @change="performFind" />
                <span>区分大小写</span>
              </label>
              <label class="find-option">
                <input type="checkbox" v-model="matchWholeWord" @change="performFind" />
                <span>全词匹配</span>
              </label>
            </div>
          </div>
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
        <span class="status-item" title="总字符数">总字符: {{ charCount }}</span>
        <span class="status-item" title="中文字符数">中文: {{ chineseCharCount }}</span>
        <span class="status-item" title="英文字符数">英文: {{ englishCharCount }}</span>
        <span class="status-item" title="数字字符数">数字: {{ digitCount }}</span>
        <span class="status-item" title="总行数">行数: {{ lineCount }}</span>
        <span class="status-item" title="段落数">段落: {{ paragraphCount }}</span>
        <span class="status-item">编码: UTF-8</span>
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
