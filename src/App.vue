<script setup lang="ts">
import { ref, computed, onMounted, watch, defineOptions } from 'vue'
import type { FavoriteItem, RecentFile, AppSettings } from './types/electron'

defineOptions({
  name: 'App'
})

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
const favorites = ref<FavoriteItem[]>([])
const draggedFavoriteIndex = ref<number | null>(null)
const dragOverFavoriteIndex = ref<number | null>(null)

interface EditorPanel {
  id: number
  content: string
  filePath: string
  fileName: string
}

const panels = ref<EditorPanel[]>([
  { id: 1, content: '', filePath: '', fileName: '未命名' },
  { id: 2, content: '', filePath: '', fileName: '未命名' }
])
const activePanelId = ref(1)
const splitMode = ref<'none' | 'horizontal' | 'vertical'>('none')
const showExportMenu = ref(false)
const showShareMenu = ref(false)

const activePanel = computed(() => panels.value.find(p => p.id === activePanelId.value) || panels.value[0])

// 监听当前文件变化
watch(() => activePanel.value?.content, (newContent) => {
  if (newContent !== undefined) {
    content.value = newContent
  }
})

onMounted(async () => {
  // 加载设置
  const savedSettings = await window.electronAPI.settings.get()
  if (savedSettings) {
    settings.value = savedSettings
    applyTheme(savedSettings.theme)
  }

  // 加载最近文件
  const recent = await window.electronAPI.recentFiles.get()
  recentFiles.value = recent

  // 加载收藏夹
  const savedFavorites = await window.electronAPI.favorites.get()
  favorites.value = savedFavorites

  // 监听窗口最大化状态
  const maximized = await window.electronAPI.window.isMaximized()
  isMaximized.value = maximized
})

function applyTheme(theme: string) {
  document.documentElement.setAttribute('data-theme', theme)
}

async function handleNewFile() {
  content.value = ''
  currentFilePath.value = ''
  currentFileName.value = '未命名'
  isModified.value = false
  statusMessage.value = '新建文件'
}

async function handleOpen() {
  const filePath = await window.electronAPI.dialog.openFile()
  if (filePath) {
    const result = await window.electronAPI.file.read(filePath)
    if (result.success && result.content !== undefined) {
      await handleOpenFile(filePath, result.content)
    } else {
      statusMessage.value = `打开失败: ${result.error}`
    }
  }
}

async function handleOpenFile(filePath: string, fileContent: string) {
  content.value = fileContent
  currentFilePath.value = filePath
  currentFileName.value = filePath.split(/[/\\]/).pop() || '未命名'
  isModified.value = false
  statusMessage.value = `已打开: ${currentFileName.value}`

  // 更新当前面板
  const panel = panels.value.find(p => p.id === activePanelId.value)
  if (panel) {
    panel.content = fileContent
    panel.filePath = filePath
    panel.fileName = currentFileName.value
  }
}

async function handleSave() {
  if (currentFilePath.value) {
    const result = await window.electronAPI.file.write(currentFilePath.value, content.value)
    if (result.success) {
      isModified.value = false
      statusMessage.value = `已保存: ${currentFileName.value}`
    } else {
      statusMessage.value = `保存失败: ${result.error}`
    }
  } else {
    await handleSaveAs()
  }
}

async function handleSaveAs() {
  const filePath = await window.electronAPI.dialog.saveFile()
  if (filePath) {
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
}

function handleContentChange() {
  isModified.value = true
  // 更新当前面板内容
  const panel = panels.value.find(p => p.id === activePanelId.value)
  if (panel) {
    panel.content = content.value
  }
}

async function handleOpenRecent(filePath: string) {
  const result = await window.electronAPI.file.read(filePath)
  if (result.success && result.content !== undefined) {
    await handleOpenFile(filePath, result.content)
  }
}

async function handleClearRecent() {
  await window.electronAPI.recentFiles.clear()
  recentFiles.value = []
  statusMessage.value = '已清空最近文件'
}

function handleMinimize() {
  window.electronAPI.window.minimize()
}

async function handleMaximize() {
  const newState = await window.electronAPI.window.maximize()
  isMaximized.value = newState
}

function handleClose() {
  window.electronAPI.window.close()
}

async function handleAddToFavorites() {
  if (!currentFilePath.value) {
    statusMessage.value = '请先保存文件'
    return
  }

  const result = await window.electronAPI.favorites.add({
    path: currentFilePath.value,
    name: currentFileName.value,
    type: 'file'
  })

  if (result.success && result.favorites) {
    favorites.value = result.favorites
    statusMessage.value = '已添加到收藏夹'
  } else {
    statusMessage.value = result.error || '添加失败'
  }
}

async function handleRemoveFavorite(path: string) {
  const result = await window.electronAPI.favorites.remove(path)
  if (result.success && result.favorites) {
    favorites.value = result.favorites
    statusMessage.value = '已从收藏夹移除'
  }
}

async function handleOpenFavorite(favorite: FavoriteItem) {
  if (favorite.type === 'folder') {
    statusMessage.value = `打开文件夹: ${favorite.name}`
  } else {
    const result = await window.electronAPI.file.read(favorite.path)
    if (result.success && result.content !== undefined) {
      await handleOpenFile(favorite.path, result.content)
    }
  }
}

// 拖拽排序功能
function handleFavoriteDragStart(event: DragEvent, index: number) {
  draggedFavoriteIndex.value = index
  // 设置拖拽效果
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
  }
}

function handleFavoriteDragOver(event: DragEvent, index: number) {
  event.preventDefault()
  event.stopPropagation()
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }
  dragOverFavoriteIndex.value = index
}

function handleFavoriteDragLeave(event: DragEvent) {
  event.preventDefault()
  dragOverFavoriteIndex.value = null
}

async function handleFavoriteDrop(event: DragEvent, index: number) {
  event.preventDefault()
  event.stopPropagation()

  const fromIndex = draggedFavoriteIndex.value

  if (fromIndex !== null && fromIndex !== index) {
    // 重新排序
    const newFavorites = [...favorites.value]
    const [movedItem] = newFavorites.splice(fromIndex, 1)
    newFavorites.splice(index, 0, movedItem)

    favorites.value = newFavorites

    // 保存到存储
    const result = await window.electronAPI.favorites.reorder(newFavorites)
    if (result.success && result.favorites) {
      favorites.value = result.favorites
    }
    statusMessage.value = '收藏夹已重新排序'
  }

  draggedFavoriteIndex.value = null
  dragOverFavoriteIndex.value = null
}

function handleFavoriteDragEnd() {
  draggedFavoriteIndex.value = null
  dragOverFavoriteIndex.value = null
}

// 分屏功能
function setSplitMode(mode: 'none' | 'horizontal' | 'vertical') {
  splitMode.value = mode
  statusMessage.value = mode === 'none' ? '退出分屏' : `切换到${mode === 'horizontal' ? '水平' : '垂直'}分屏`
}

function switchPanel(panelId: number) {
  activePanelId.value = panelId
  const panel = panels.value.find(p => p.id === panelId)
  if (panel) {
    content.value = panel.content
    currentFilePath.value = panel.filePath
    currentFileName.value = panel.fileName
  }
}

function handlePanelContentChange(panelId: number) {
  const panel = panels.value.find(p => p.id === panelId)
  if (panel) {
    panel.content = content.value
    isModified.value = true
  }
}

// 导出功能
async function handleExportPDF() {
  const filePath = await window.electronAPI.dialog.saveFile()
  if (filePath) {
    const result = await window.electronAPI.export.pdf(content.value, filePath)
    if (result.success) {
      statusMessage.value = '已导出为 PDF'
    } else {
      statusMessage.value = `导出失败: ${result.error}`
    }
  }
  showExportMenu.value = false
}

async function handleExportHTML() {
  const filePath = await window.electronAPI.dialog.saveFile()
  if (filePath) {
    const result = await window.electronAPI.export.html(content.value, filePath)
    if (result.success) {
      statusMessage.value = '已导出为 HTML'
    } else {
      statusMessage.value = `导出失败: ${result.error}`
    }
  }
  showExportMenu.value = false
}

async function handleExportMarkdown() {
  const filePath = await window.electronAPI.dialog.saveFile()
  if (filePath) {
    const result = await window.electronAPI.export.markdown(content.value, filePath)
    if (result.success) {
      statusMessage.value = '已导出为 Markdown'
    } else {
      statusMessage.value = `导出失败: ${result.error}`
    }
  }
  showExportMenu.value = false
}

// 分享功能
async function handleCopyToClipboard() {
  const result = await window.electronAPI.clipboard.copy(content.value)
  if (result.success) {
    statusMessage.value = '内容已复制到剪贴板'
  } else {
    statusMessage.value = `复制失败: ${result.error}`
  }
  showShareMenu.value = false
}

async function handleGenerateShareLink() {
  const result = await window.electronAPI.share.generateLink(content.value)
  if (result.success && result.link) {
    await window.electronAPI.clipboard.copy(result.link)
    statusMessage.value = '分享链接已生成并复制到剪贴板'
  } else {
    statusMessage.value = `生成链接失败: ${result.error}`
  }
  showShareMenu.value = false
}

// 文件拖拽
function handleDragOver(event: DragEvent) {
  event.preventDefault()
  isDragging.value = true
}

function handleDragLeave() {
  isDragging.value = false
}

async function handleDrop(event: DragEvent) {
  event.preventDefault()
  isDragging.value = false

  const files = event.dataTransfer?.files
  if (files && files.length > 0) {
    const file = files[0]
    // 使用 FileReader 读取文件内容
    const reader = new FileReader()
    reader.onload = async (e) => {
      const fileContent = e.target?.result as string
      if (fileContent !== undefined) {
        await handleOpenFile((file as any).path || file.name, fileContent)
      }
    }
    reader.readAsText(file)
  }
}

// 设置功能
async function handleThemeChange(theme: string) {
  settings.value.theme = theme
  applyTheme(theme)
  await window.electronAPI.settings.set(settings.value)
}

async function handleFontSizeChange(fontSize: number) {
  settings.value.fontSize = fontSize
  await window.electronAPI.settings.set(settings.value)
}

// 键盘快捷键
function handleKeydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey) {
    switch (event.key) {
      case 'n':
        event.preventDefault()
        handleNewFile()
        break
      case 'o':
        event.preventDefault()
        handleOpen()
        break
      case 's':
        event.preventDefault()
        if (event.shiftKey) {
          handleSaveAs()
        } else {
          handleSave()
        }
        break
    }
  }
}

// 拼写检查与智能提示功能
const isSpellCheckEnabled = ref(true)
const isAutoCompleteEnabled = ref(true)
const suggestions = ref<string[]>([])
const showSuggestions = ref(false)
const currentWord = ref('')

// 常用代码关键字
const codeKeywords: Record<string, string[]> = {
  js: ['function', 'const', 'let', 'var', 'if', 'else', 'for', 'while', 'return', 'class', 'import', 'export', 'from', 'async', 'await', 'try', 'catch', 'throw', 'new', 'this', 'typeof', 'instanceof', 'undefined', 'null', 'true', 'false'],
  ts: ['interface', 'type', 'enum', 'namespace', 'declare', 'abstract', 'implements', 'extends', 'public', 'private', 'protected', 'readonly', 'any', 'number', 'string', 'boolean', 'void', 'null', 'undefined', 'unknown', 'never'],
  vue: ['template', 'script', 'style', 'setup', 'ref', 'reactive', 'computed', 'watch', 'onMounted', 'onUnmounted', 'defineProps', 'defineEmits', 'defineExpose', 'provide', 'inject'],
  html: ['div', 'span', 'p', 'a', 'img', 'input', 'button', 'form', 'table', 'tr', 'td', 'th', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'header', 'footer', 'nav'],
  css: ['display', 'position', 'color', 'background', 'margin', 'padding', 'border', 'width', 'height', 'font-size', 'flex', 'grid', 'animation', 'transition', 'transform', 'opacity', 'z-index']
}

// 代码片段
const codeSnippets: Record<string, Array<{text: string, description: string}>> = {
  js: [
    { text: 'function() {}', description: '函数定义' },
    { text: 'const  = ', description: '常量声明' },
    { text: 'if () {}', description: '条件语句' },
    { text: 'for (let i = 0; i < ; i++) {}', description: 'for循环' },
    { text: 'console.log()', description: '控制台输出' }
  ],
  ts: [
    { text: 'interface  {}', description: '接口定义' },
    { text: 'type  = ', description: '类型别名' },
    { text: 'const :  = ', description: '类型声明' }
  ],
  vue: [
    { text: '<template>\n  \n<\/template>', description: '模板块' },
    { text: '<script setup lang="ts">\n  \n<\/script>', description: '脚本块' }
  ],
  html: [
    { text: '<div></div>', description: 'div标签' },
    { text: '<span></span>', description: 'span标签' },
    { text: '<p></p>', description: '段落标签' }
  ],
  css: [
    { text: 'display: flex;', description: 'Flex布局' },
    { text: 'display: grid;', description: 'Grid布局' },
    { text: 'position: relative;', description: '相对定位' }
  ]
}

// 括号匹配
const bracketPairs: Record<string, string> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '"': '"',
  "'": "'",
  '`': '`'
}

function getFileExtension(filePath: string): string {
  if (!filePath) return ''
  const ext = filePath.split('.').pop()?.toLowerCase() || ''
  if (ext === 'vue') return 'vue'
  if (ext === 'ts' || ext === 'tsx') return 'ts'
  if (ext === 'js' || ext === 'jsx') return 'js'
  if (ext === 'html' || ext === 'htm') return 'html'
  if (ext === 'css' || ext === 'scss' || ext === 'sass' || ext === 'less') return 'css'
  return 'txt'
}

function isCodeFile(filePath: string): boolean {
  const ext = getFileExtension(filePath)
  return ['js', 'ts', 'vue', 'html', 'css'].includes(ext)
}

function getWordAtCursor(text: string, cursorPos: number): { word: string; start: number; end: number } {
  let start = cursorPos
  let end = cursorPos

  while (start > 0 && /[\w_]/.test(text[start - 1])) {
    start--
  }

  while (end < text.length && /[\w_]/.test(text[end])) {
    end++
  }

  return {
    word: text.slice(start, end),
    start,
    end
  }
}

function updateSuggestions(targetTextarea?: HTMLTextAreaElement) {
  if (!isAutoCompleteEnabled.value) return
  if (!isCodeFile(currentFilePath.value)) {
    showSuggestions.value = false
    return
  }

  const activeTextarea = targetTextarea || document.querySelector('textarea') as HTMLTextAreaElement
  if (!activeTextarea) return

  const cursorPos = activeTextarea.selectionStart
  const text = content.value
  const { word } = getWordAtCursor(text, cursorPos)

  currentWord.value = word

  if (word.length < 2) {
    showSuggestions.value = false
    return
  }

  const ext = getFileExtension(currentFilePath.value)
  const newSuggestions: string[] = []

  // 添加关键字提示
  if (codeKeywords[ext]) {
    codeKeywords[ext].forEach(keyword => {
      if (keyword.toLowerCase().startsWith(word.toLowerCase()) && keyword !== word) {
        newSuggestions.push(keyword)
      }
    })
  }

  // 添加代码片段提示
  if (codeSnippets[ext]) {
    codeSnippets[ext].forEach(snippet => {
      if (snippet.text.toLowerCase().includes(word.toLowerCase())) {
        newSuggestions.push(`${snippet.text} - ${snippet.description}`)
      }
    })
  }

  // 去重并限制数量
  const uniqueSuggestions = [...new Set(newSuggestions)].slice(0, 10)

  if (uniqueSuggestions.length > 0) {
    suggestions.value = uniqueSuggestions
    showSuggestions.value = true
  } else {
    showSuggestions.value = false
  }
}

function insertSuggestion(suggestion: string, targetTextarea?: HTMLTextAreaElement) {
  const activeTextarea = targetTextarea || document.querySelector('textarea') as HTMLTextAreaElement
  if (!activeTextarea) return

  const cursorPos = activeTextarea.selectionStart
  const text = content.value
  const { start, end } = getWordAtCursor(text, cursorPos)

  content.value = text.slice(0, start) + suggestion + text.slice(end)
  handleContentChange()

  // 设置光标位置
  setTimeout(() => {
    const newPos = start + suggestion.length
    activeTextarea.setSelectionRange(newPos, newPos)
    activeTextarea.focus()
  }, 0)

  showSuggestions.value = false
}

function handleEditorKeydown(event: KeyboardEvent) {
  const activeTextarea = event.target as HTMLTextAreaElement

  // 处理建议列表导航
  if (showSuggestions.value && suggestions.value.length > 0) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      return
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      return
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault()
      insertSuggestion(suggestions.value[0], activeTextarea)
      return
    } else if (event.key === 'Escape') {
      showSuggestions.value = false
      return
    }
  }

  // 处理括号自动匹配
  if (!isCodeFile(currentFilePath.value)) return

  const key = event.key
  if (bracketPairs[key]) {
    event.preventDefault()

    const start = activeTextarea.selectionStart
    const end = activeTextarea.selectionEnd
    const selectedText = content.value.slice(start, end)

    content.value = content.value.slice(0, start) + key + selectedText + bracketPairs[key] + content.value.slice(end)
    handleContentChange()

    // 设置光标位置
    setTimeout(() => {
      activeTextarea.setSelectionRange(start + 1, end + 1)
      activeTextarea.focus()
    }, 0)
  }
}

function handleEditorInput(event: Event) {
  handleContentChange()
  if (isCodeFile(currentFilePath.value)) {
    const target = event.target as HTMLTextAreaElement
    setTimeout(() => updateSuggestions(target), 300)
  }
}

// 获取 textarea 元素
let textarea: HTMLTextAreaElement | null = null

onMounted(() => {
  textarea = document.querySelector('textarea')
})
</script>

<template>
  <div
    class="app-container"
    :class="{ 'is-dragging': isDragging }"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
  >
    <!-- 标题栏 -->
    <div class="titlebar">
      <div class="titlebar-left">
        <span class="app-icon">📝</span>
        <span class="app-title">文本编辑器</span>
      </div>
      <div class="titlebar-center">
        <span class="file-name">{{ currentFileName }}{{ isModified ? ' *' : '' }}</span>
      </div>
      <div class="titlebar-right">
        <button class="window-btn" @click="handleMinimize">−</button>
        <button class="window-btn" @click="handleMaximize">{{ isMaximized ? '❐' : '□' }}</button>
        <button class="window-btn close" @click="handleClose">×</button>
      </div>
    </div>

    <!-- 工具栏 -->
    <div class="toolbar">
      <div class="toolbar-group">
        <button class="toolbar-btn" @click="handleNewFile" title="新建 (Ctrl+N)">
          <span class="icon">📄</span>
          <span>新建</span>
        </button>
        <button class="toolbar-btn" @click="handleOpen" title="打开 (Ctrl+O)">
          <span class="icon">📂</span>
          <span>打开</span>
        </button>
        <button class="toolbar-btn" @click="handleSave" title="保存 (Ctrl+S)">
          <span class="icon">💾</span>
          <span>保存</span>
        </button>
        <button class="toolbar-btn" @click="handleSaveAs" title="另存为 (Ctrl+Shift+S)">
          <span class="icon">💾</span>
          <span>另存为</span>
        </button>
      </div>

      <div class="toolbar-group">
        <button class="toolbar-btn" @click="handleAddToFavorites" title="添加到收藏">
          <span class="icon">⭐</span>
          <span>收藏</span>
        </button>
        <div class="dropdown">
          <button class="toolbar-btn" @click="showExportMenu = !showExportMenu" title="导出">
            <span class="icon">📤</span>
            <span>导出</span>
          </button>
          <div v-if="showExportMenu" class="dropdown-menu">
            <button @click="handleExportPDF">导出为 PDF</button>
            <button @click="handleExportHTML">导出为 HTML</button>
            <button @click="handleExportMarkdown">导出为 Markdown</button>
          </div>
        </div>
        <div class="dropdown">
          <button class="toolbar-btn" @click="showShareMenu = !showShareMenu" title="分享">
            <span class="icon">🔗</span>
            <span>分享</span>
          </button>
          <div v-if="showShareMenu" class="dropdown-menu">
            <button @click="handleCopyToClipboard">复制到剪贴板</button>
            <button @click="handleGenerateShareLink">生成分享链接</button>
          </div>
        </div>
      </div>

      <div class="toolbar-group">
        <button
          class="toolbar-btn"
          :class="{ active: splitMode === 'horizontal' }"
          @click="setSplitMode(splitMode === 'horizontal' ? 'none' : 'horizontal')"
          title="水平分屏"
        >
          <span class="icon">⬌</span>
          <span>水平分屏</span>
        </button>
        <button
          class="toolbar-btn"
          :class="{ active: splitMode === 'vertical' }"
          @click="setSplitMode(splitMode === 'vertical' ? 'none' : 'vertical')"
          title="垂直分屏"
        >
          <span class="icon">⬍</span>
          <span>垂直分屏</span>
        </button>
        <button class="toolbar-btn" @click="showSettings = true" title="设置">
          <span class="icon">⚙️</span>
          <span>设置</span>
        </button>
      </div>
    </div>

    <!-- 主内容区 -->
    <div class="main-content">
      <!-- 侧边栏 -->
      <div class="sidebar">
        <!-- 收藏夹 -->
        <div class="sidebar-section">
          <div class="sidebar-header">
            <span class="sidebar-title">⭐ 收藏夹</span>
          </div>
          <div class="favorites-list">
            <div
              v-for="(favorite, index) in favorites"
              :key="favorite.path"
              class="favorite-item"
              :class="{
                dragging: draggedFavoriteIndex === index,
                'drag-over': dragOverFavoriteIndex === index
              }"
              :title="favorite.path"
              draggable="true"
              @dragstart="handleFavoriteDragStart($event, index)"
              @dragover="handleFavoriteDragOver($event, index)"
              @dragleave="handleFavoriteDragLeave($event)"
              @drop="handleFavoriteDrop($event, index)"
              @dragend="handleFavoriteDragEnd"
            >
              <span class="drag-handle">⋮⋮</span>
              <span class="favorite-icon" @click="handleOpenFavorite(favorite)">
                {{ favorite.type === 'folder' ? '📁' : '📄' }}
              </span>
              <span class="favorite-name" @click="handleOpenFavorite(favorite)">
                {{ favorite.name }}
              </span>
              <button class="favorite-remove" @click.stop="handleRemoveFavorite(favorite.path)">✕</button>
            </div>
            <div v-if="favorites.length === 0" class="empty-favorites">
              暂无收藏项
            </div>
          </div>
        </div>

        <!-- 最近文件 -->
        <div class="sidebar-section">
          <div class="sidebar-header">
            <span class="sidebar-title">🕐 最近文件</span>
            <button v-if="recentFiles.length > 0" class="clear-btn" @click="handleClearRecent">
              清空
            </button>
          </div>
          <div class="recent-list">
            <div
              v-for="file in recentFiles"
              :key="file.path"
              class="recent-item"
              :title="file.path"
              @click="handleOpenRecent(file.path)"
            >
              <span class="recent-icon">📄</span>
              <span class="recent-name">{{ file.name }}</span>
              <span class="recent-time">{{ new Date(file.lastOpened).toLocaleDateString() }}</span>
            </div>
            <div v-if="recentFiles.length === 0" class="empty-recent">
              暂无最近文件
            </div>
          </div>
        </div>
      </div>

      <!-- 编辑器区域 -->
      <div class="editor-container" :class="{ 'split-horizontal': splitMode === 'horizontal', 'split-vertical': splitMode === 'vertical' }">
        <!-- 面板 1 -->
        <div
          class="editor-panel"
          :class="{ active: activePanelId === 1 }"
          @click="switchPanel(1)"
        >
          <div class="panel-header" v-if="splitMode !== 'none'">
            <span class="panel-title">{{ panels[0].fileName }}</span>
          </div>
          <div class="editor-wrapper">
            <textarea
              v-if="activePanelId === 1"
              v-model="content"
              @input="handleEditorInput"
              @keydown="handleEditorKeydown"
              class="editor"
              :style="{ fontSize: settings.fontSize + 'px' }"
              :spellcheck="isSpellCheckEnabled && !isCodeFile(currentFilePath)"
              placeholder="在此输入内容，或拖拽文件到此处打开..."
            ></textarea>
            <textarea
              v-else
              :value="panels[0].content"
              @input="handlePanelContentChange(1)"
              class="editor readonly"
              :style="{ fontSize: settings.fontSize + 'px' }"
              readonly
            ></textarea>

            <!-- 智能提示弹出框 -->
            <div v-if="showSuggestions && activePanelId === 1" class="suggestions-popup">
              <div
                v-for="(suggestion, index) in suggestions"
                :key="suggestion + index"
                class="suggestion-item"
                @click="insertSuggestion(suggestion)"
              >
                {{ suggestion }}
              </div>
            </div>
          </div>
        </div>

        <!-- 面板 2 -->
        <div
          v-if="splitMode !== 'none'"
          class="editor-panel"
          :class="{ active: activePanelId === 2 }"
          @click="switchPanel(2)"
        >
          <div class="panel-header">
            <span class="panel-title">{{ panels[1].fileName }}</span>
          </div>
          <div class="editor-wrapper">
            <textarea
              v-if="activePanelId === 2"
              v-model="content"
              @input="handleEditorInput"
              @keydown="handleEditorKeydown"
              class="editor"
              :style="{ fontSize: settings.fontSize + 'px' }"
              :spellcheck="isSpellCheckEnabled && !isCodeFile(currentFilePath)"
              placeholder="在此输入内容..."
            ></textarea>
            <textarea
              v-else
              :value="panels[1].content"
              @input="handlePanelContentChange(2)"
              class="editor readonly"
              :style="{ fontSize: settings.fontSize + 'px' }"
              readonly
            ></textarea>
          </div>
        </div>
      </div>
    </div>

    <!-- 状态栏 -->
    <div class="statusbar">
      <div class="status-left">
        <span class="status-item">{{ statusMessage }}</span>
      </div>
      <div class="status-right">
        <span class="status-item">{{ content.length }} 字符</span>
        <span class="status-item">{{ content.split(/\r\n|\r|\n/).length }} 行</span>
        <span class="status-item">UTF-8</span>
      </div>
    </div>

    <!-- 设置面板 -->
    <div v-if="showSettings" class="settings-overlay" @click="showSettings = false">
      <div class="settings-panel" @click.stop>
        <div class="settings-header">
          <h3>设置</h3>
          <button class="close-btn" @click="showSettings = false">×</button>
        </div>
        <div class="settings-content">
          <div class="setting-item">
            <label>主题</label>
            <select :value="settings.theme" @change="handleThemeChange(($event.target as HTMLSelectElement).value)">
              <option value="light">浅色</option>
              <option value="dark">深色</option>
            </select>
          </div>
          <div class="setting-item">
            <label>字体大小</label>
            <input
              type="range"
              min="12"
              max="24"
              :value="settings.fontSize"
              @input="handleFontSizeChange(Number(($event.target as HTMLInputElement).value))"
            />
            <span>{{ settings.fontSize }}px</span>
          </div>
          <div class="setting-item">
            <label>拼写检查</label>
            <input
              type="checkbox"
              v-model="isSpellCheckEnabled"
            />
          </div>
          <div class="setting-item">
            <label>智能提示</label>
            <input
              type="checkbox"
              v-model="isAutoCompleteEnabled"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- 拖拽提示 -->
    <div v-if="isDragging" class="drag-overlay">
      <div class="drag-message">
        <span class="drag-icon">📁</span>
        <span>释放以打开文件</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.app-container {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background-color: var(--bg-color);
  color: var(--text-color);
}

/* 标题栏 */
.titlebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  background-color: var(--titlebar-bg);
  -webkit-app-region: drag;
  padding: 0 12px;
  border-bottom: 1px solid var(--border-color);
}

.titlebar-left,
.titlebar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  -webkit-app-region: no-drag;
}

.titlebar-center {
  flex: 1;
  text-align: center;
  font-size: 13px;
  color: var(--text-color);
}

.app-icon {
  font-size: 16px;
}

.app-title {
  font-size: 13px;
  font-weight: 500;
}

.file-name {
  font-size: 13px;
  opacity: 0.9;
}

.window-btn {
  width: 32px;
  height: 24px;
  border: none;
  background: transparent;
  color: var(--text-color);
  font-size: 14px;
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.window-btn:hover {
  background-color: var(--hover-color);
}

.window-btn.close:hover {
  background-color: #e81123;
  color: white;
}

/* 工具栏 */
.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background-color: var(--toolbar-bg);
  border-bottom: 1px solid var(--border-color);
  flex-wrap: wrap;
}

.toolbar-group {
  display: flex;
  align-items: center;
  gap: 4px;
  padding-right: 12px;
  border-right: 1px solid var(--border-color);
}

.toolbar-group:last-child {
  border-right: none;
  padding-right: 0;
}

.toolbar-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border: 1px solid transparent;
  border-radius: 4px;
  background-color: transparent;
  color: var(--text-color);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
}

.toolbar-btn:hover {
  background-color: var(--hover-color);
  border-color: var(--border-color);
}

.toolbar-btn.active {
  background-color: var(--primary-color);
  color: white;
}

.icon {
  font-size: 14px;
}

/* 下拉菜单 */
.dropdown {
  position: relative;
}

.dropdown-menu {
  position: absolute;
  top: 100%;
  left: 0;
  margin-top: 4px;
  background-color: var(--bg-color);
  border: 1px solid var(--border-color);
  border-radius: 4px;
  box-shadow: 0 4px 12px var(--shadow-color);
  z-index: 1000;
  min-width: 160px;
}

.dropdown-menu button {
  display: block;
  width: 100%;
  padding: 8px 12px;
  border: none;
  background: transparent;
  color: var(--text-color);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.2s;
}

.dropdown-menu button:hover {
  background-color: var(--hover-color);
}

/* 主内容区 */
.main-content {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* 侧边栏 */
.sidebar {
  width: 220px;
  background-color: var(--sidebar-bg);
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.sidebar-section {
  border-bottom: 1px solid var(--border-color);
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-color);
  opacity: 0.8;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.clear-btn {
  padding: 2px 8px;
  border: none;
  background: transparent;
  color: var(--text-color);
  font-size: 11px;
  cursor: pointer;
  border-radius: 3px;
  opacity: 0.6;
  transition: all 0.2s;
}

.clear-btn:hover {
  opacity: 1;
  background-color: var(--hover-color);
}

/* 收藏夹 */
.favorites-list {
  padding: 0 8px 8px;
}

.favorite-item {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
  transition: all 0.2s;
  gap: 6px;
  border: 2px solid transparent;
}

.favorite-item:hover {
  background-color: var(--hover-color);
}

.favorite-item.dragging {
  opacity: 0.5;
  background-color: var(--primary-color);
  color: white;
}

.favorite-item.drag-over {
  border-color: var(--primary-color);
  background-color: rgba(74, 144, 217, 0.1);
}

.drag-handle {
  font-size: 10px;
  color: #888;
  cursor: grab;
  user-select: none;
  padding: 0 2px;
}

.drag-handle:active {
  cursor: grabbing;
}

.favorite-icon {
  font-size: 14px;
  flex-shrink: 0;
}

.favorite-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.favorite-remove {
  width: 18px;
  height: 18px;
  border: none;
  background: transparent;
  color: #888;
  font-size: 11px;
  cursor: pointer;
  border-radius: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: all 0.2s;
}

.favorite-item:hover .favorite-remove {
  opacity: 1;
}

.favorite-remove:hover {
  background-color: #e81123;
  color: white;
}

.empty-favorites {
  padding: 16px;
  text-align: center;
  font-size: 12px;
  color: #888;
  font-style: italic;
}

/* 最近文件 */
.recent-list {
  padding: 0 8px 8px;
}

.recent-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
  transition: background-color 0.2s;
}

.recent-item:hover {
  background-color: var(--hover-color);
}

.recent-icon {
  font-size: 14px;
  flex-shrink: 0;
}

.recent-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recent-time {
  font-size: 11px;
  color: #888;
  flex-shrink: 0;
}

.empty-recent {
  padding: 16px;
  text-align: center;
  font-size: 12px;
  color: #888;
  font-style: italic;
}

/* 编辑器容器 */
.editor-container {
  flex: 1;
  display: flex;
  overflow: hidden;
}

.editor-container.split-horizontal {
  flex-direction: column;
}

.editor-container.split-vertical {
  flex-direction: row;
}

.editor-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--border-color);
}

.editor-container.split-horizontal .editor-panel {
  border-right: none;
  border-bottom: 1px solid var(--border-color);
}

.editor-container.split-vertical .editor-panel {
  border-bottom: none;
  border-right: 1px solid var(--border-color);
}

.editor-panel:last-child {
  border-right: none;
  border-bottom: none;
}

.editor-panel.active {
  background-color: rgba(74, 144, 217, 0.05);
}

.panel-header {
  display: flex;
  align-items: center;
  padding: 6px 12px;
  background-color: var(--toolbar-bg);
  border-bottom: 1px solid var(--border-color);
  font-size: 12px;
  color: var(--text-color);
}

.panel-title {
  font-weight: 500;
}

.editor-wrapper {
  position: relative;
  flex: 1;
  overflow: hidden;
}

.editor {
  width: 100%;
  height: 100%;
  border: none;
  padding: 12px;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  background-color: var(--bg-color);
  color: var(--text-color);
  resize: none;
  outline: none;
  line-height: 1.6;
  white-space: pre;
  overflow-wrap: normal;
  overflow-x: auto;
}

.editor.readonly {
  background-color: var(--hover-color);
  opacity: 0.7;
}

/* 智能提示弹出框 */
.suggestions-popup {
  position: absolute;
  top: 40px;
  left: 20px;
  background-color: var(--bg-color);
  border: 1px solid var(--border-color);
  border-radius: 4px;
  box-shadow: 0 4px 12px var(--shadow-color);
  max-height: 200px;
  overflow-y: auto;
  z-index: 100;
  min-width: 150px;
}

.suggestion-item {
  padding: 8px 12px;
  cursor: pointer;
  font-size: 13px;
  font-family: 'Consolas', 'Monaco', monospace;
  transition: background-color 0.2s;
}

.suggestion-item:hover {
  background-color: var(--hover-color);
}

/* 状态栏 */
.statusbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 24px;
  padding: 0 12px;
  background-color: var(--primary-color);
  color: white;
  font-size: 12px;
}

.status-left,
.status-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.status-item {
  opacity: 0.9;
}

/* 设置面板 */
.settings-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

.settings-panel {
  width: 400px;
  max-height: 80vh;
  background-color: var(--bg-color);
  border-radius: 8px;
  box-shadow: 0 8px 32px var(--shadow-color);
  overflow: hidden;
}

.settings-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
}

.settings-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.close-btn {
  width: 28px;
  height: 28px;
  border: none;
  background: transparent;
  color: var(--text-color);
  font-size: 20px;
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.2s;
}

.close-btn:hover {
  background-color: var(--hover-color);
}

.settings-content {
  padding: 20px;
}

.setting-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.setting-item:last-child {
  margin-bottom: 0;
}

.setting-item label {
  font-size: 14px;
}

.setting-item select,
.setting-item input[type="range"] {
  width: 120px;
  padding: 6px;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  background-color: var(--bg-color);
  color: var(--text-color);
  font-size: 13px;
}

.setting-item input[type="checkbox"] {
  width: 18px;
  height: 18px;
  cursor: pointer;
}

/* 拖拽提示 */
.drag-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(74, 144, 217, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3000;
  pointer-events: none;
}

.drag-message {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 32px 48px;
  background-color: var(--bg-color);
  border: 2px dashed var(--primary-color);
  border-radius: 8px;
  font-size: 16px;
  color: var(--text-color);
}

.drag-icon {
  font-size: 48px;
}

/* 响应式 */
@media (max-width: 768px) {
  .sidebar {
    width: 180px;
  }

  .toolbar-btn span:not(.icon) {
    display: none;
  }
}
</style>
