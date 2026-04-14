<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick, onUnmounted } from 'vue'
import type { FavoriteItem } from './types/electron'

interface RecentFile {
  path: string
  name: string
  lastOpened: number
}

interface AppSettings {
  theme: string
  fontSize: number
}

interface EditorPane {
  id: number
  content: string
  filePath: string
  fileName: string
  isModified: boolean
  cursorPosition: number
}

interface AutocompleteItem {
  text: string
  type: 'keyword' | 'snippet' | 'function' | 'variable'
  description?: string
  insertText?: string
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
const isDragging = ref(false)
const draggedFavorite = ref<FavoriteItem | null>(null)

const splitMode = ref<'none' | 'horizontal' | 'vertical'>('none')
const activePane = ref(0)
const panes = ref<EditorPane[]>([
  { id: 0, content: '', filePath: '', fileName: '未命名', isModified: false, cursorPosition: 0 }
])

const showExportMenu = ref(false)
const showSpellingSuggestions = ref(false)
const spellingSuggestions = ref<string[]>([])
const currentMisspelledWord = ref('')
const misspelledWords = ref<{ word: string; position: number }[]>([])
const showContextMenu = ref(false)
const contextMenuPosition = ref({ top: 0, left: 0 })
const contextMenuTargetWord = ref('')

const showAutocomplete = ref(false)
const autocompleteItems = ref<AutocompleteItem[]>([])
const autocompletePosition = ref({ top: 0, left: 0 })
const selectedAutocompleteIndex = ref(0)
const currentWord = ref('')
const autocompleteStartPos = ref(0)

const commonEnglishWords = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i',
  'it', 'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at',
  'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she',
  'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what',
  'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me',
  'when', 'make', 'can', 'like', 'time', 'no', 'just', 'him', 'know', 'take',
  'people', 'into', 'year', 'your', 'good', 'some', 'could', 'them', 'see', 'other',
  'than', 'then', 'now', 'look', 'only', 'come', 'its', 'over', 'think', 'also',
  'back', 'after', 'use', 'two', 'how', 'our', 'work', 'first', 'well', 'way',
  'even', 'new', 'want', 'because', 'any', 'these', 'give', 'day', 'most', 'us',
  'is', 'are', 'was', 'were', 'been', 'being', 'has', 'had', 'having', 'does',
  'did', 'doing', 'should', 'would', 'could', 'might', 'must', 'shall', 'can', 'may',
  'hello', 'world', 'code', 'file', 'data', 'user', 'name', 'type', 'value', 'function',
  'return', 'const', 'let', 'var', 'class', 'import', 'export', 'default', 'new', 'this',
  'true', 'false', 'null', 'undefined', 'string', 'number', 'boolean', 'object', 'array',
  'error', 'success', 'warning', 'info', 'debug', 'log', 'console', 'window', 'document',
  'test', 'run', 'build', 'start', 'stop', 'end', 'begin', 'create', 'delete', 'update',
  'read', 'write', 'open', 'close', 'save', 'load', 'get', 'set', 'add', 'remove',
  'show', 'hide', 'display', 'render', 'component', 'props', 'state', 'method', 'property',
  'event', 'handler', 'listener', 'callback', 'promise', 'async', 'await', 'fetch', 'request',
  'response', 'header', 'body', 'content', 'text', 'html', 'css', 'style', 'script', 'json',
  'xml', 'api', 'url', 'path', 'route', 'page', 'view', 'model', 'controller', 'service',
  'database', 'table', 'column', 'row', 'field', 'key', 'index', 'query', 'result', 'record',
  'item', 'list', 'array', 'map', 'set', 'filter', 'reduce', 'find', 'sort', 'slice',
  'push', 'pop', 'shift', 'unshift', 'splice', 'join', 'split', 'replace', 'match', 'search',
  'length', 'size', 'count', 'total', 'sum', 'avg', 'min', 'max', 'range', 'limit',
  'page', 'size', 'offset', 'order', 'group', 'having', 'where', 'select', 'from', 'join',
  'left', 'right', 'inner', 'outer', 'full', 'cross', 'union', 'except', 'intersect', 'with',
  'case', 'when', 'then', 'else', 'end', 'if', 'while', 'for', 'each', 'every',
  'some', 'none', 'any', 'all', 'both', 'either', 'neither', 'not', 'only', 'also',
  'just', 'still', 'already', 'yet', 'ever', 'never', 'always', 'often', 'sometimes', 'usually',
  'here', 'there', 'where', 'everywhere', 'nowhere', 'somewhere', 'anywhere', 'now', 'then', 'soon',
  'today', 'tomorrow', 'yesterday', 'tonight', 'morning', 'afternoon', 'evening', 'night', 'week', 'month',
  'year', 'century', 'decade', 'hour', 'minute', 'second', 'time', 'date', 'calendar', 'schedule',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march',
  'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
  'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundred', 'thousand', 'million',
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  'last', 'next', 'previous', 'current', 'old', 'new', 'young', 'big', 'small', 'large',
  'little', 'long', 'short', 'high', 'low', 'tall', 'wide', 'narrow', 'thick', 'thin',
  'good', 'bad', 'better', 'worse', 'best', 'worst', 'great', 'small', 'large', 'huge',
  'fast', 'slow', 'quick', 'rapid', 'swift', 'sudden', 'gradual', 'steady', 'constant', 'variable',
  'easy', 'hard', 'difficult', 'simple', 'complex', 'complicated', 'clear', 'obvious', 'evident', 'apparent',
  'important', 'necessary', 'essential', 'basic', 'fundamental', 'primary', 'secondary', 'main', 'major', 'minor',
  'possible', 'impossible', 'probable', 'improbable', 'likely', 'unlikely', 'certain', 'uncertain', 'sure', 'doubtful',
  'real', 'true', 'actual', 'fact', 'reality', 'truth', 'correct', 'right', 'wrong', 'false',
  'free', 'open', 'closed', 'public', 'private', 'general', 'specific', 'particular', 'special', 'unique',
  'common', 'rare', 'usual', 'unusual', 'normal', 'strange', 'weird', 'odd', 'funny', 'interesting',
  'beautiful', 'ugly', 'pretty', 'handsome', 'attractive', 'nice', 'lovely', 'wonderful', 'amazing', 'awesome',
  'happy', 'sad', 'angry', 'excited', 'bored', 'tired', 'hungry', 'thirsty', 'sleepy', 'awake',
  'love', 'hate', 'like', 'dislike', 'prefer', 'want', 'need', 'wish', 'hope', 'dream',
  'think', 'believe', 'know', 'understand', 'realize', 'remember', 'forget', 'imagine', 'suppose', 'guess',
  'say', 'tell', 'speak', 'talk', 'ask', 'answer', 'reply', 'explain', 'describe', 'discuss',
  'write', 'read', 'listen', 'watch', 'see', 'look', 'hear', 'feel', 'touch', 'smell',
  'eat', 'drink', 'cook', 'make', 'buy', 'sell', 'pay', 'spend', 'save', 'cost',
  'work', 'play', 'rest', 'sleep', 'wake', 'rise', 'fall', 'stand', 'sit', 'lie',
  'walk', 'run', 'jump', 'fly', 'swim', 'drive', 'ride', 'travel', 'move', 'stay',
  'come', 'go', 'leave', 'arrive', 'enter', 'exit', 'start', 'begin', 'finish', 'complete',
  'continue', 'stop', 'pause', 'resume', 'repeat', 'retry', 'cancel', 'confirm', 'accept', 'reject',
  'agree', 'disagree', 'approve', 'disapprove', 'support', 'oppose', 'fight', 'argue', 'discuss', 'negotiate',
  'win', 'lose', 'beat', 'tie', 'draw', 'score', 'point', 'game', 'match', 'competition',
  'team', 'player', 'coach', 'fan', 'audience', 'crowd', 'group', 'party', 'meeting', 'conference',
  'school', 'university', 'college', 'student', 'teacher', 'professor', 'class', 'lesson', 'course', 'subject',
  'book', 'paper', 'article', 'story', 'novel', 'poem', 'song', 'music', 'movie', 'film',
  'art', 'science', 'history', 'geography', 'math', 'physics', 'chemistry', 'biology', 'medicine', 'law',
  'politics', 'economics', 'business', 'finance', 'marketing', 'management', 'engineering', 'technology', 'computer', 'internet',
  'phone', 'email', 'message', 'letter', 'note', 'memo', 'report', 'document', 'file', 'folder',
  'house', 'home', 'room', 'door', 'window', 'wall', 'floor', 'ceiling', 'roof', 'building',
  'city', 'town', 'village', 'country', 'nation', 'state', 'province', 'region', 'area', 'place',
  'street', 'road', 'highway', 'bridge', 'tunnel', 'station', 'airport', 'port', 'harbor', 'dock',
  'car', 'bus', 'train', 'plane', 'ship', 'boat', 'bicycle', 'motorcycle', 'truck', 'taxi',
  'man', 'woman', 'boy', 'girl', 'child', 'baby', 'adult', 'person', 'people', 'human',
  'family', 'parent', 'father', 'mother', 'son', 'daughter', 'brother', 'sister', 'husband', 'wife',
  'friend', 'enemy', 'neighbor', 'stranger', 'guest', 'visitor', 'customer', 'client', 'patient', 'doctor',
  'nurse', 'dentist', 'lawyer', 'judge', 'police', 'soldier', 'officer', 'worker', 'employee', 'employer',
  'boss', 'manager', 'director', 'president', 'chairman', 'leader', 'member', 'partner', 'colleague', 'assistant',
  'dog', 'cat', 'bird', 'fish', 'horse', 'cow', 'pig', 'sheep', 'chicken', 'animal',
  'tree', 'flower', 'grass', 'plant', 'fruit', 'vegetable', 'food', 'drink', 'water', 'air',
  'fire', 'earth', 'sky', 'sun', 'moon', 'star', 'cloud', 'rain', 'snow', 'wind',
  'storm', 'thunder', 'lightning', 'weather', 'temperature', 'hot', 'cold', 'warm', 'cool', 'dry',
  'wet', 'clean', 'dirty', 'fresh', 'stale', 'raw', 'cooked', 'frozen', 'melted', 'boiled'
])

const commonMisspellingsDict: Record<string, string[]> = {
  'teh': ['the'], 'recieve': ['receive'], 'occured': ['occurred'],
  'seperate': ['separate'], 'definately': ['definitely'],
  'accomodate': ['accommodate'], 'occurence': ['occurrence'],
  'wierd': ['weird'], 'untill': ['until'], 'begining': ['beginning'],
  'beleive': ['believe'], 'calender': ['calendar'], 'collegue': ['colleague'],
  'commited': ['committed'], 'concious': ['conscious'],
  'enviroment': ['environment'], 'goverment': ['government'],
  'grammer': ['grammar'], 'happend': ['happened'],
  'independant': ['independent'], 'knowlege': ['knowledge'],
  'liason': ['liaison'], 'maintainance': ['maintenance'],
  'millenium': ['millennium'], 'neccessary': ['necessary'],
  'noticable': ['noticeable'], 'occurance': ['occurrence'],
  'paralell': ['parallel'], 'posession': ['possession'],
  'prefered': ['preferred'], 'privelege': ['privilege'],
  'recomend': ['recommend'], 'refered': ['referred'],
  'relevent': ['relevant'], 'responsable': ['responsible'],
  'shouldnt': ["shouldn't"], 'succesful': ['successful'],
  'suprise': ['surprise'], 'tommorow': ['tomorrow'],
  'truely': ['truly'], 'writting': ['writing'],
  'acheive': ['achieve'], 'accross': ['across'],
  'agressive': ['aggressive'], 'apparant': ['apparent'],
  'arguement': ['argument'], 'basicly': ['basically'],
  'beggining': ['beginning'], 'beleif': ['belief'],
  'calender': ['calendar'], 'catagory': ['category'],
  'cemetary': ['cemetery'], 'changable': ['changeable'],
  'comming': ['coming'], 'comittee': ['committee'],
  'completly': ['completely'], 'dissapear': ['disappear'],
  'embarass': ['embarrass'], 'enviroment': ['environment'],
  'exagerate': ['exaggerate'], 'excercise': ['exercise'],
  'existance': ['existence'], 'familar': ['familiar'],
  'finaly': ['finally'], 'foriegn': ['foreign'],
  'fourty': ['forty'], 'freind': ['friend'],
  'gaurd': ['guard'], 'gratefull': ['grateful'],
  'garantee': ['guarantee'], 'harrass': ['harass'],
  'heighth': ['height'], 'heros': ['heroes'],
  'humourous': ['humorous'], 'immediatly': ['immediately'],
  'independance': ['independence'], 'intresting': ['interesting'],
  'knowlege': ['knowledge'], 'lenght': ['length'],
  'liason': ['liaison'], 'libary': ['library'],
  'lisence': ['license'], 'maintainance': ['maintenance'],
  'managment': ['management'], 'millenium': ['millennium'],
  'mispell': ['misspell'], 'neccessary': ['necessary'],
  'neighbour': ['neighbor'], 'noticable': ['noticeable'],
  'occassion': ['occasion'], 'occured': ['occurred'],
  'offical': ['official'], 'oportunity': ['opportunity'],
  'paralell': ['parallel'], 'particulary': ['particularly'],
  'passtime': ['pastime'], 'percieve': ['perceive'],
  'performence': ['performance'], 'perseverence': ['perseverance'],
  'personel': ['personnel'], 'posession': ['possession'],
  'potatos': ['potatoes'], 'precede': ['precede'],
  'predjudice': ['prejudice'], 'privelege': ['privilege'],
  'profesion': ['profession'], 'promiss': ['promise'],
  'pronounciation': ['pronunciation'], 'publically': ['publicly'],
  'questionaire': ['questionnaire'], 'realy': ['really'],
  'recieve': ['receive'], 'recomend': ['recommend'],
  'refrences': ['references'], 'religous': ['religious'],
  'remeber': ['remember'], 'repetition': ['repetition'],
  'resistence': ['resistance'], 'responsability': ['responsibility'],
  'rythm': ['rhythm'], 'sacrilegious': ['sacrilegious'],
  'sargent': ['sergeant'], 'scedule': ['schedule'],
  'sentance': ['sentence'], 'seperate': ['separate'],
  'sieze': ['seize'], 'similiar': ['similar'],
  'sincerly': ['sincerely'], 'speach': ['speech'],
  'strenght': ['strength'], 'succede': ['succeed'],
  'supercede': ['supersede'], 'suprise': ['surprise'],
  'temperture': ['temperature'], 'tendancy': ['tendency'],
  'therefor': ['therefore'], 'thier': ['their'],
  'tomatos': ['tomatoes'], 'tommorow': ['tomorrow'],
  'tounge': ['tongue'], 'truely': ['truly'],
  'unfortunatly': ['unfortunately'], 'untill': ['until'],
  'unusuall': ['unusual'], 'upholstry': ['upholstery'],
  'usible': ['usable'], 'vaccuum': ['vacuum'],
  'vegatable': ['vegetable'], 'vehical': ['vehicle'],
  'visious': ['vicious'], 'wierd': ['weird'],
  'wellfare': ['welfare'], 'wether': ['whether'],
  'wich': ['which'], 'writting': ['writing'],
  'yeild': ['yield']
}

const charCount = computed(() => content.value.length)
const lineCount = computed(() => content.value.split('\n').length)

const codeKeywords: Record<string, AutocompleteItem[]> = {
  js: [
    { text: 'const', type: 'keyword', description: '声明常量' },
    { text: 'let', type: 'keyword', description: '声明变量' },
    { text: 'var', type: 'keyword', description: '声明变量(旧)' },
    { text: 'function', type: 'keyword', description: '声明函数' },
    { text: 'return', type: 'keyword', description: '返回值' },
    { text: 'if', type: 'keyword', description: '条件判断' },
    { text: 'else', type: 'keyword', description: '否则' },
    { text: 'for', type: 'keyword', description: '循环' },
    { text: 'while', type: 'keyword', description: '循环' },
    { text: 'class', type: 'keyword', description: '类声明' },
    { text: 'extends', type: 'keyword', description: '继承' },
    { text: 'import', type: 'keyword', description: '导入模块' },
    { text: 'export', type: 'keyword', description: '导出模块' },
    { text: 'async', type: 'keyword', description: '异步函数' },
    { text: 'await', type: 'keyword', description: '等待异步' },
    { text: 'try', type: 'keyword', description: '异常处理' },
    { text: 'catch', type: 'keyword', description: '捕获异常' },
    { text: 'throw', type: 'keyword', description: '抛出异常' },
    { text: 'new', type: 'keyword', description: '创建实例' },
    { text: 'this', type: 'keyword', description: '当前实例' },
    { text: 'console.log', type: 'function', description: '控制台输出', insertText: 'console.log($1)' },
    { text: 'console.error', type: 'function', description: '错误输出', insertText: 'console.error($1)' },
    { text: 'setTimeout', type: 'function', description: '定时器', insertText: 'setTimeout(() => {\n  $1\n}, ${2:1000})' },
    { text: 'setInterval', type: 'function', description: '间隔定时器', insertText: 'setInterval(() => {\n  $1\n}, ${2:1000})' },
    { text: 'Promise', type: 'function', description: 'Promise对象', insertText: 'new Promise((resolve, reject) => {\n  $1\n})' },
    { text: 'fetch', type: 'function', description: '网络请求', insertText: "fetch('${1:url}')\n  .then(res => res.json())\n  .then(data => $2)" },
    { text: 'JSON.stringify', type: 'function', description: '对象转JSON', insertText: 'JSON.stringify($1, null, 2)' },
    { text: 'JSON.parse', type: 'function', description: 'JSON转对象', insertText: 'JSON.parse($1)' },
    { text: 'document.getElementById', type: 'function', description: '获取元素', insertText: "document.getElementById('${1:id}')" },
    { text: 'document.querySelector', type: 'function', description: '选择元素', insertText: "document.querySelector('${1:selector}')" },
    { text: 'addEventListener', type: 'function', description: '事件监听', insertText: "addEventListener('${1:event}', (e) => {\n  $2\n})" },
  ],
  ts: [
    { text: 'interface', type: 'keyword', description: '接口定义' },
    { text: 'type', type: 'keyword', description: '类型别名' },
    { text: 'enum', type: 'keyword', description: '枚举' },
    { text: 'namespace', type: 'keyword', description: '命名空间' },
    { text: 'implements', type: 'keyword', description: '实现接口' },
    { text: 'public', type: 'keyword', description: '公共访问' },
    { text: 'private', type: 'keyword', description: '私有访问' },
    { text: 'protected', type: 'keyword', description: '保护访问' },
    { text: 'readonly', type: 'keyword', description: '只读属性' },
    { text: 'abstract', type: 'keyword', description: '抽象类' },
    { text: 'as', type: 'keyword', description: '类型断言' },
    { text: 'Partial', type: 'function', description: '部分类型', insertText: 'Partial<$1>' },
    { text: 'Required', type: 'function', description: '必需类型', insertText: 'Required<$1>' },
    { text: 'Record', type: 'function', description: '记录类型', insertText: 'Record<$1, $2>' },
    { text: 'Pick', type: 'function', description: '选取类型', insertText: 'Pick<$1, $2>' },
    { text: 'Omit', type: 'function', description: '省略类型', insertText: 'Omit<$1, $2>' },
  ],
  vue: [
    { text: 'props', type: 'keyword', description: '组件属性' },
    { text: 'emit', type: 'keyword', description: '组件事件' },
    { text: 'ref', type: 'function', description: '响应式引用', insertText: "ref($1)" },
    { text: 'reactive', type: 'function', description: '响应式对象', insertText: 'reactive({\n  $1\n})' },
    { text: 'computed', type: 'function', description: '计算属性', insertText: 'computed(() => {\n  return $1\n})' },
    { text: 'watch', type: 'function', description: '侦听器', insertText: "watch(() => $1, (newVal) => {\n  $2\n})" },
    { text: 'watchEffect', type: 'function', description: '副作用侦听', insertText: 'watchEffect(() => {\n  $1\n})' },
    { text: 'onMounted', type: 'function', description: '挂载后', insertText: 'onMounted(() => {\n  $1\n})' },
    { text: 'onUnmounted', type: 'function', description: '卸载后', insertText: 'onUnmounted(() => {\n  $1\n})' },
    { text: 'onBeforeMount', type: 'function', description: '挂载前', insertText: 'onBeforeMount(() => {\n  $1\n})' },
    { text: 'onBeforeUnmount', type: 'function', description: '卸载前', insertText: 'onBeforeUnmount(() => {\n  $1\n})' },
    { text: 'provide', type: 'function', description: '提供依赖', insertText: "provide('$1', $2)" },
    { text: 'inject', type: 'function', description: '注入依赖', insertText: "inject('$1')" },
    { text: 'defineProps', type: 'function', description: '定义属性', insertText: 'defineProps<{\n  $1\n}>()' },
    { text: 'defineEmits', type: 'function', description: '定义事件', insertText: "defineEmits<{\n  (e: '$1', value: $2): void\n}>()" },
    { text: 'defineExpose', type: 'function', description: '暴露方法', insertText: 'defineExpose({\n  $1\n})' },
  ],
  html: [
    { text: 'div', type: 'snippet', description: 'div容器', insertText: '<div>\n  $1\n</div>' },
    { text: 'span', type: 'snippet', description: 'span元素', insertText: '<span>$1</span>' },
    { text: 'p', type: 'snippet', description: '段落', insertText: '<p>$1</p>' },
    { text: 'a', type: 'snippet', description: '链接', insertText: '<a href="${1:#}">$2</a>' },
    { text: 'img', type: 'snippet', description: '图片', insertText: '<img src="${1:url}" alt="${2:description}" />' },
    { text: 'ul', type: 'snippet', description: '无序列表', insertText: '<ul>\n  <li>$1</li>\n</ul>' },
    { text: 'ol', type: 'snippet', description: '有序列表', insertText: '<ol>\n  <li>$1</li>\n</ol>' },
    { text: 'table', type: 'snippet', description: '表格', insertText: '<table>\n  <thead>\n    <tr>\n      <th>$1</th>\n    </tr>\n  </thead>\n  <tbody>\n    <tr>\n      <td>$2</td>\n    </tr>\n  </tbody>\n</table>' },
    { text: 'form', type: 'snippet', description: '表单', insertText: '<form action="${1:#}" method="${2:post}">\n  $3\n</form>' },
    { text: 'input', type: 'snippet', description: '输入框', insertText: '<input type="${1:text}" name="${2:name}" placeholder="${3:placeholder}" />' },
    { text: 'button', type: 'snippet', description: '按钮', insertText: '<button type="${1:button}">$2</button>' },
    { text: 'script', type: 'snippet', description: '脚本标签', insertText: '<scr' + 'ipt>\n  $1\n</scr' + 'ipt>' },
    { text: 'style', type: 'snippet', description: '样式标签', insertText: '<sty' + 'le>\n  $1\n</sty' + 'le>' },
    { text: 'link', type: 'snippet', description: '链接标签', insertText: '<link rel="${1:stylesheet}" href="${2:style.css}" />' },
    { text: 'meta', type: 'snippet', description: '元信息', insertText: '<meta charset="UTF-8" />' },
    { text: 'header', type: 'snippet', description: '头部', insertText: '<header>\n  $1\n</header>' },
    { text: 'footer', type: 'snippet', description: '底部', insertText: '<footer>\n  $1\n</footer>' },
    { text: 'nav', type: 'snippet', description: '导航', insertText: '<nav>\n  $1\n</nav>' },
    { text: 'section', type: 'snippet', description: '区块', insertText: '<section>\n  $1\n</section>' },
    { text: 'article', type: 'snippet', description: '文章', insertText: '<article>\n  $1\n</article>' },
  ],
  css: [
    { text: 'display', type: 'keyword', description: '显示类型' },
    { text: 'flex', type: 'keyword', description: '弹性布局' },
    { text: 'grid', type: 'keyword', description: '网格布局' },
    { text: 'position', type: 'keyword', description: '定位' },
    { text: 'margin', type: 'keyword', description: '外边距' },
    { text: 'padding', type: 'keyword', description: '内边距' },
    { text: 'border', type: 'keyword', description: '边框' },
    { text: 'background', type: 'keyword', description: '背景' },
    { text: 'color', type: 'keyword', description: '颜色' },
    { text: 'font-size', type: 'keyword', description: '字体大小' },
    { text: 'font-weight', type: 'keyword', description: '字体粗细' },
    { text: 'width', type: 'keyword', description: '宽度' },
    { text: 'height', type: 'keyword', description: '高度' },
    { text: 'justify-content', type: 'keyword', description: '主轴对齐' },
    { text: 'align-items', type: 'keyword', description: '交叉轴对齐' },
    { text: 'flex-direction', type: 'keyword', description: '主轴方向' },
    { text: 'flex-wrap', type: 'keyword', description: '换行' },
    { text: 'gap', type: 'keyword', description: '间隙' },
    { text: 'transform', type: 'keyword', description: '变换' },
    { text: 'transition', type: 'keyword', description: '过渡' },
    { text: 'animation', type: 'keyword', description: '动画' },
    { text: 'box-shadow', type: 'keyword', description: '阴影' },
    { text: 'border-radius', type: 'keyword', description: '圆角' },
    { text: 'opacity', type: 'keyword', description: '透明度' },
    { text: 'z-index', type: 'keyword', description: '层级' },
    { text: 'overflow', type: 'keyword', description: '溢出' },
    { text: 'cursor', type: 'keyword', description: '光标' },
    { text: 'text-align', type: 'keyword', description: '文本对齐' },
    { text: 'line-height', type: 'keyword', description: '行高' },
    { text: 'letter-spacing', type: 'keyword', description: '字间距' },
  ],
  python: [
    { text: 'def', type: 'keyword', description: '定义函数' },
    { text: 'class', type: 'keyword', description: '定义类' },
    { text: 'import', type: 'keyword', description: '导入模块' },
    { text: 'from', type: 'keyword', description: '从模块导入' },
    { text: 'return', type: 'keyword', description: '返回值' },
    { text: 'if', type: 'keyword', description: '条件判断' },
    { text: 'elif', type: 'keyword', description: '否则如果' },
    { text: 'else', type: 'keyword', description: '否则' },
    { text: 'for', type: 'keyword', description: '循环' },
    { text: 'while', type: 'keyword', description: '循环' },
    { text: 'try', type: 'keyword', description: '异常处理' },
    { text: 'except', type: 'keyword', description: '捕获异常' },
    { text: 'finally', type: 'keyword', description: '最终执行' },
    { text: 'with', type: 'keyword', description: '上下文管理' },
    { text: 'as', type: 'keyword', description: '别名' },
    { text: 'lambda', type: 'keyword', description: '匿名函数' },
    { text: 'yield', type: 'keyword', description: '生成器' },
    { text: 'async', type: 'keyword', description: '异步' },
    { text: 'await', type: 'keyword', description: '等待' },
    { text: 'pass', type: 'keyword', description: '占位' },
    { text: 'True', type: 'keyword', description: '真' },
    { text: 'False', type: 'keyword', description: '假' },
    { text: 'None', type: 'keyword', description: '空' },
    { text: 'self', type: 'keyword', description: '实例自身' },
    { text: 'print', type: 'function', description: '打印输出', insertText: 'print($1)' },
    { text: 'len', type: 'function', description: '长度', insertText: 'len($1)' },
    { text: 'range', type: 'function', description: '范围', insertText: 'range(${1:0}, ${2:10})' },
    { text: 'enumerate', type: 'function', description: '枚举', insertText: 'enumerate($1)' },
    { text: 'zip', type: 'function', description: '压缩', insertText: 'zip($1, $2)' },
    { text: 'map', type: 'function', description: '映射', insertText: 'map(${1:func}, ${2:iterable})' },
    { text: 'filter', type: 'function', description: '过滤', insertText: 'filter(${1:func}, ${2:iterable})' },
    { text: 'sorted', type: 'function', description: '排序', insertText: 'sorted($1)' },
    { text: 'open', type: 'function', description: '打开文件', insertText: "open('${1:file}', '${2:r}')" },
    { text: 'input', type: 'function', description: '输入', insertText: "input('${1:prompt}')" },
    { text: 'str', type: 'function', description: '转字符串', insertText: 'str($1)' },
    { text: 'int', type: 'function', description: '转整数', insertText: 'int($1)' },
    { text: 'float', type: 'function', description: '转浮点', insertText: 'float($1)' },
    { text: 'list', type: 'function', description: '转列表', insertText: 'list($1)' },
    { text: 'dict', type: 'function', description: '转字典', insertText: 'dict($1)' },
  ],
  json: [
    { text: 'true', type: 'keyword', description: '布尔真' },
    { text: 'false', type: 'keyword', description: '布尔假' },
    { text: 'null', type: 'keyword', description: '空值' },
  ],
}

const codeSnippets: Record<string, AutocompleteItem[]> = {
  js: [
    { text: 'clg', type: 'snippet', description: 'console.log', insertText: 'console.log($1)' },
    { text: 'cle', type: 'snippet', description: 'console.error', insertText: 'console.error($1)' },
    { text: 'fn', type: 'snippet', description: '函数声明', insertText: 'function ${1:name}(${2:params}) {\n  $3\n}' },
    { text: 'afn', type: 'snippet', description: '箭头函数', insertText: 'const ${1:name} = (${2:params}) => {\n  $3\n}' },
    { text: 'ife', type: 'snippet', description: 'if-else', insertText: 'if ($1) {\n  $2\n} else {\n  $3\n}' },
    { text: 'for', type: 'snippet', description: 'for循环', insertText: 'for (let ${1:i} = 0; ${1:i} < ${2:length}; ${1:i}++) {\n  $3\n}' },
    { text: 'forof', type: 'snippet', description: 'for...of', insertText: 'for (const ${1:item} of ${2:array}) {\n  $3\n}' },
    { text: 'forin', type: 'snippet', description: 'for...in', insertText: 'for (const ${1:key} in ${2:object}) {\n  $3\n}' },
    { text: 'foreach', type: 'snippet', description: 'forEach', insertText: '${1:array}.forEach((${2:item}) => {\n  $3\n})' },
    { text: 'map', type: 'snippet', description: 'map', insertText: '${1:array}.map((${2:item}) => {\n  return $3\n})' },
    { text: 'filter', type: 'snippet', description: 'filter', insertText: '${1:array}.filter((${2:item}) => {\n  return $3\n})' },
    { text: 'reduce', type: 'snippet', description: 'reduce', insertText: '${1:array}.reduce((${2:acc}, ${3:cur}) => {\n  return $4\n}, ${5:initial})' },
    { text: 'find', type: 'snippet', description: 'find', insertText: '${1:array}.find((${2:item}) => {\n  return $3\n})' },
    { text: 'try', type: 'snippet', description: 'try-catch', insertText: 'try {\n  $1\n} catch (error) {\n  console.error(error)\n}' },
    { text: 'class', type: 'snippet', description: '类定义', insertText: 'class ${1:Name} {\n  constructor(${2:params}) {\n    $3\n  }\n}' },
    { text: 'imp', type: 'snippet', description: '导入', insertText: "import { $2 } from '${1:module}'" },
    { text: 'exp', type: 'snippet', description: '导出', insertText: 'export { $1 }' },
    { text: 'expd', type: 'snippet', description: '默认导出', insertText: 'export default $1' },
    { text: 'asyncfn', type: 'snippet', description: '异步函数', insertText: 'async function ${1:name}(${2:params}) {\n  $3\n}' },
    { text: 'await', type: 'snippet', description: 'await', insertText: 'await $1' },
    { text: 'promise', type: 'snippet', description: 'Promise', insertText: 'new Promise((resolve, reject) => {\n  $1\n})' },
    { text: 'settimeout', type: 'snippet', description: 'setTimeout', insertText: 'setTimeout(() => {\n  $1\n}, ${2:1000})' },
    { text: 'setinterval', type: 'snippet', description: 'setInterval', insertText: 'setInterval(() => {\n  $1\n}, ${2:1000})' },
  ],
  ts: [
    { text: 'int', type: 'snippet', description: '接口', insertText: 'interface ${1:Name} {\n  $2\n}' },
    { text: 'type', type: 'snippet', description: '类型别名', insertText: 'type ${1:Name} = $2' },
    { text: 'enum', type: 'snippet', description: '枚举', insertText: 'enum ${1:Name} {\n  $2\n}' },
    { text: 'fn', type: 'snippet', description: '函数', insertText: 'function ${1:name}(${2:params}): ${3:ReturnType} {\n  $4\n}' },
    { text: 'afn', type: 'snippet', description: '箭头函数', insertText: 'const ${1:name} = (${2:params}): ${3:ReturnType} => {\n  $4\n}' },
    { text: 'class', type: 'snippet', description: '类', insertText: 'class ${1:Name} {\n  ${2:property}: ${3:type}\n\n  constructor(${4:params}) {\n    $5\n  }\n}' },
  ],
  vue: [
    { text: 'sfc', type: 'snippet', description: 'Vue组件', insertText: '<scr' + 'ipt setup lang="ts">\n$1\n</scr' + 'ipt>\n\n<temp' + 'late>\n  $2\n</temp' + 'late>\n\n<style scoped>\n$3\n</style>' },
    { text: 'ref', type: 'snippet', description: 'ref响应式', insertText: "const ${1:name} = ref(${2:defaultValue})" },
    { text: 'reactive', type: 'snippet', description: 'reactive响应式', insertText: 'const ${1:state} = reactive({\n  $2\n})' },
    { text: 'computed', type: 'snippet', description: '计算属性', insertText: 'const ${1:name} = computed(() => {\n  return $2\n})' },
    { text: 'watch', type: 'snippet', description: '侦听器', insertText: "watch(() => ${1:source}, (newVal, oldVal) => {\n  $2\n})" },
    { text: 'props', type: 'snippet', description: '定义属性', insertText: 'const props = defineProps<{\n  ${1:propName}: ${2:string}\n}>()' },
    { text: 'emit', type: 'snippet', description: '定义事件', insertText: "const emit = defineEmits<{\n  (e: '${1:eventName}', value: ${2:string}): void\n}>()" },
    { text: 'onmounted', type: 'snippet', description: '挂载后', insertText: 'onMounted(() => {\n  $1\n})' },
    { text: 'vfor', type: 'snippet', description: 'v-for循环', insertText: 'v-for="${1:item} in ${2:items}" :key="${1:item}.${3:id}"' },
    { text: 'vif', type: 'snippet', description: 'v-if条件', insertText: 'v-if="$1"' },
    { text: 'vmodel', type: 'snippet', description: 'v-model双向绑定', insertText: 'v-model="$1"' },
    { text: 'vbind', type: 'snippet', description: 'v-bind绑定', insertText: ':$1="$2"' },
    { text: 'von', type: 'snippet', description: 'v-on事件', insertText: '@${1:click}="${2:handler}"' },
  ],
  html: [
    { text: 'html5', type: 'snippet', description: 'HTML5模板', insertText: '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>${1:Document}</title>\n</head>\n<body>\n  $2\n</body>\n</html>' },
    { text: 'div', type: 'snippet', description: 'div容器', insertText: '<div>\n  $1\n</div>' },
    { text: 'a', type: 'snippet', description: '链接', insertText: '<a href="${1:#}">$2</a>' },
    { text: 'img', type: 'snippet', description: '图片', insertText: '<img src="${1:url}" alt="${2:description}" />' },
    { text: 'form', type: 'snippet', description: '表单', insertText: '<form action="${1:#}" method="${2:post}">\n  $3\n</form>' },
    { text: 'input', type: 'snippet', description: '输入框', insertText: '<input type="${1:text}" name="${2:name}" placeholder="${3:placeholder}" />' },
    { text: 'btn', type: 'snippet', description: '按钮', insertText: '<button type="${1:button}">$2</button>' },
    { text: 'table', type: 'snippet', description: '表格', insertText: '<table>\n  <thead>\n    <tr>\n      <th>$1</th>\n    </tr>\n  </thead>\n  <tbody>\n    <tr>\n      <td>$2</td>\n    </tr>\n  </tbody>\n</table>' },
    { text: 'ul', type: 'snippet', description: '无序列表', insertText: '<ul>\n  <li>$1</li>\n</ul>' },
    { text: 'ol', type: 'snippet', description: '有序列表', insertText: '<ol>\n  <li>$1</li>\n</ol>' },
  ],
  css: [
    { text: 'flex', type: 'snippet', description: 'Flex布局', insertText: 'display: flex;\njustify-content: ${1:center};\nalign-items: ${2:center};' },
    { text: 'grid', type: 'snippet', description: 'Grid布局', insertText: 'display: grid;\ngrid-template-columns: ${1:repeat(3, 1fr)};\ngap: ${2:16px};' },
    { text: 'abs', type: 'snippet', description: '绝对定位', insertText: 'position: absolute;\ntop: ${1:0};\nleft: ${2:0};' },
    { text: 'fixed', type: 'snippet', description: '固定定位', insertText: 'position: fixed;\ntop: ${1:0};\nleft: ${2:0};' },
    { text: 'trans', type: 'snippet', description: '过渡', insertText: 'transition: ${1:all} ${2:0.3s} ${3:ease};' },
    { text: 'anim', type: 'snippet', description: '动画', insertText: '@keyframes ${1:name} {\n  from {\n    $2\n  }\n  to {\n    $3\n  }\n}' },
    { text: 'media', type: 'snippet', description: '媒体查询', insertText: '@media (max-width: ${1:768px}) {\n  $2\n}' },
    { text: 'shadow', type: 'snippet', description: '阴影', insertText: 'box-shadow: 0 ${1:2px} ${2:8px} ${3:rgba(0, 0, 0, 0.1)};' },
    { text: 'radius', type: 'snippet', description: '圆角', insertText: 'border-radius: ${1:4px};' },
  ],
  python: [
    { text: 'def', type: 'snippet', description: '函数定义', insertText: 'def ${1:name}(${2:params}):\n    $3' },
    { text: 'class', type: 'snippet', description: '类定义', insertText: 'class ${1:Name}:\n    def __init__(self, ${2:params}):\n        $3' },
    { text: 'if', type: 'snippet', description: 'if条件', insertText: 'if $1:\n    $2' },
    { text: 'ife', type: 'snippet', description: 'if-else', insertText: 'if $1:\n    $2\nelse:\n    $3' },
    { text: 'elif', type: 'snippet', description: 'elif', insertText: 'elif $1:\n    $2' },
    { text: 'for', type: 'snippet', description: 'for循环', insertText: 'for ${1:i} in ${2:range(10)}:\n    $3' },
    { text: 'while', type: 'snippet', description: 'while循环', insertText: 'while $1:\n    $2' },
    { text: 'try', type: 'snippet', description: 'try-except', insertText: 'try:\n    $1\nexcept ${2:Exception} as e:\n    print(e)' },
    { text: 'with', type: 'snippet', description: 'with语句', insertText: "with open('${1:file}', '${2:r}') as f:\n    $3" },
    { text: 'main', type: 'snippet', description: '主函数', insertText: "if __name__ == '__main__':\n    $1" },
    { text: 'lambda', type: 'snippet', description: 'lambda', insertText: 'lambda ${1:x}: ${2:x}' },
    { text: 'import', type: 'snippet', description: '导入', insertText: 'import $1' },
    { text: 'from', type: 'snippet', description: '从...导入', insertText: 'from ${1:module} import ${2:name}' },
    { text: 'print', type: 'snippet', description: '打印', insertText: 'print($1)' },
  ],
}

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
    
    document.addEventListener('click', handleGlobalClick)
  } catch (error) {
    console.error('Failed to load settings:', error)
  }
})

onUnmounted(() => {
  document.removeEventListener('click', handleGlobalClick)
})

const handleGlobalClick = (e: MouseEvent) => {
  const target = e.target as HTMLElement
  if (!target.closest('.autocomplete-popup') && !target.closest('.editor-textarea')) {
    showAutocomplete.value = false
    showSpellingSuggestions.value = false
    showExportMenu.value = false
    showContextMenu.value = false
  }
}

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
  performSpellCheck()
  updateAutocomplete()
}

const handleSettingsChange = async () => {
  settings.value = await window.electronAPI.settings.set(settings.value)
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

const handleAddToFavorites = async () => {
  if (!currentFilePath.value) {
    statusMessage.value = '请先保存文件'
    return
  }
  
  const result = await window.electronAPI.favorites.add({
    path: currentFilePath.value,
    name: currentFileName.value,
    isFolder: false
  })
  
  if (result.success) {
    favorites.value = await window.electronAPI.favorites.get()
    statusMessage.value = `已添加到收藏夹: ${currentFileName.value}`
  } else {
    statusMessage.value = result.error || '添加失败'
  }
}

const handleAddFolderToFavorites = async () => {
  const folderPath = await window.electronAPI.dialog.openFolder()
  if (!folderPath) return
  
  const folderName = folderPath.split(/[/\\]/).pop() || folderPath
  
  const result = await window.electronAPI.favorites.add({
    path: folderPath,
    name: folderName,
    isFolder: true
  })
  
  if (result.success) {
    favorites.value = await window.electronAPI.favorites.get()
    statusMessage.value = `已添加文件夹到收藏夹: ${folderName}`
  } else {
    statusMessage.value = result.error || '添加失败'
  }
}

const handleOpenFavorite = async (item: FavoriteItem) => {
  if (item.isFolder) {
    await window.electronAPI.shell.openExternal(`file://${item.path}`)
    statusMessage.value = `已打开文件夹: ${item.name}`
  } else {
    const result = await window.electronAPI.file.read(item.path)
    if (result.success) {
      content.value = result.content || ''
      currentFilePath.value = item.path
      currentFileName.value = item.name
      isModified.value = false
      statusMessage.value = `已打开: ${item.name}`
      
      const loadedRecentFiles = await window.electronAPI.recentFiles.get()
      recentFiles.value = loadedRecentFiles
    } else {
      statusMessage.value = `打开失败: ${result.error}`
    }
  }
}

const handleRemoveFavorite = async (path: string) => {
  await window.electronAPI.favorites.remove(path)
  favorites.value = await window.electronAPI.favorites.get()
  statusMessage.value = '已从收藏夹移除'
}

const handleFavoriteDragStart = (item: FavoriteItem) => {
  draggedFavorite.value = item
}

const handleFavoriteDragOver = (e: DragEvent, index: number) => {
  e.preventDefault()
  if (!draggedFavorite.value) return
  
  const draggedIndex = favorites.value.findIndex(f => f.path === draggedFavorite.value?.path)
  if (draggedIndex === index) return
  
  const newFavorites = [...favorites.value]
  const [removed] = newFavorites.splice(draggedIndex, 1)
  newFavorites.splice(index, 0, removed)
  
  newFavorites.forEach((f, i) => f.order = i)
  favorites.value = newFavorites
}

const handleFavoriteDragEnd = async () => {
  if (favorites.value.length > 0) {
    await window.electronAPI.favorites.reorder(favorites.value)
  }
  draggedFavorite.value = null
}

const handleClearFavorites = async () => {
  await window.electronAPI.favorites.clear()
  favorites.value = []
  statusMessage.value = '已清空收藏夹'
}

const performSpellCheck = () => {
  if (isCodeFile.value) {
    misspelledWords.value = []
    currentMisspelledWord.value = ''
    spellingSuggestions.value = []
    return
  }
  
  const text = content.value
  const words = text.match(/\b[a-zA-Z]+\b/g)
  if (!words) {
    misspelledWords.value = []
    currentMisspelledWord.value = ''
    spellingSuggestions.value = []
    return
  }
  
  misspelledWords.value = []
  let firstMisspelled = ''
  let firstSuggestions: string[] = []
  
  let position = 0
  for (const word of words) {
    const lowerWord = word.toLowerCase()
    const wordPos = text.indexOf(word, position)
    position = wordPos + word.length
    
    if (commonMisspellingsDict[lowerWord]) {
      misspelledWords.value.push({ word, position: wordPos })
      if (!firstMisspelled) {
        firstMisspelled = word
        firstSuggestions = commonMisspellingsDict[lowerWord]
      }
    } else if (!commonEnglishWords.has(lowerWord) && word.length > 2) {
      const hasSimilar = Array.from(commonEnglishWords).some(w => {
        if (Math.abs(w.length - lowerWord.length) > 2) return false
        let diff = 0
        for (let i = 0; i < Math.max(w.length, lowerWord.length); i++) {
          if (w[i] !== lowerWord[i]) diff++
        }
        return diff <= 2
      })
      
      if (!hasSimilar) {
        misspelledWords.value.push({ word, position: wordPos })
        if (!firstMisspelled) {
          firstMisspelled = word
          const similar = Array.from(commonEnglishWords)
            .filter(w => {
              if (Math.abs(w.length - lowerWord.length) > 2) return false
              let diff = 0
              for (let i = 0; i < Math.max(w.length, lowerWord.length); i++) {
                if (w[i] !== lowerWord[i]) diff++
              }
              return diff <= 2
            })
            .slice(0, 5)
          firstSuggestions = similar.length > 0 ? similar : ['(无建议)']
        }
      }
    }
  }
  
  currentMisspelledWord.value = firstMisspelled
  spellingSuggestions.value = firstSuggestions
}

const getWordAtPosition = (pos: number): string => {
  const text = content.value
  let start = pos
  let end = pos
  
  while (start > 0 && /[a-zA-Z]/.test(text[start - 1])) start--
  while (end < text.length && /[a-zA-Z]/.test(text[end])) end++
  
  return text.substring(start, end)
}

const handleContextMenu = (e: MouseEvent) => {
  const textarea = e.target as HTMLTextAreaElement
  if (!textarea.classList.contains('editor-textarea')) return
  if (isCodeFile.value) return
  
  const rect = textarea.getBoundingClientRect()
  const clickX = e.clientX - rect.left + textarea.scrollLeft
  const clickY = e.clientY - rect.top + textarea.scrollTop
  
  const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 20
  const charWidth = 8
  const line = Math.floor(clickY / lineHeight)
  const col = Math.floor(clickX / charWidth)
  
  const lines = content.value.split('\n')
  if (line >= lines.length) return
  
  const lineText = lines[line]
  let charCount = 0
  for (let i = 0; i < line; i++) {
    charCount += lines[i].length + 1
  }
  const pos = charCount + Math.min(col, lineText.length)
  
  const word = getWordAtPosition(pos)
  if (!word) return
  
  const lowerWord = word.toLowerCase()
  let suggestions: string[] = []
  
  if (commonMisspellingsDict[lowerWord]) {
    suggestions = commonMisspellingsDict[lowerWord]
  } else if (!commonEnglishWords.has(lowerWord)) {
    suggestions = Array.from(commonEnglishWords)
      .filter(w => {
        if (Math.abs(w.length - lowerWord.length) > 2) return false
        let diff = 0
        for (let i = 0; i < Math.max(w.length, lowerWord.length); i++) {
          if (w[i] !== lowerWord[i]) diff++
        }
        return diff <= 2
      })
      .slice(0, 5)
  }
  
  if (suggestions.length > 0) {
    contextMenuTargetWord.value = word
    spellingSuggestions.value = suggestions
    contextMenuPosition.value = { top: e.clientY, left: e.clientX }
    showContextMenu.value = true
  }
}

const applyContextMenuSuggestion = (suggestion: string) => {
  if (!contextMenuTargetWord.value || suggestion === '(无建议)') {
    showContextMenu.value = false
    return
  }
  
  const regex = new RegExp(`\\b${contextMenuTargetWord.value}\\b`, 'gi')
  content.value = content.value.replace(regex, suggestion)
  showContextMenu.value = false
  contextMenuTargetWord.value = ''
  isModified.value = true
  statusMessage.value = `已更正为: ${suggestion}`
  performSpellCheck()
}

const applySpellingSuggestion = (suggestion: string) => {
  if (!currentMisspelledWord.value) return
  
  const regex = new RegExp(currentMisspelledWord.value, 'gi')
  content.value = content.value.replace(regex, suggestion)
  showSpellingSuggestions.value = false
  currentMisspelledWord.value = ''
  spellingSuggestions.value = []
  isModified.value = true
  statusMessage.value = `已更正为: ${suggestion}`
}

const getFileExtension = (fileName: string): string => {
  const parts = fileName.split('.')
  return parts.length > 1 ? parts.pop()?.toLowerCase() || '' : ''
}

const isCodeFile = computed(() => {
  const ext = getFileExtension(currentFileName.value)
  const codeExtensions = ['js', 'ts', 'vue', 'jsx', 'tsx', 'html', 'css', 'scss', 'json', 'py', 'java', 'c', 'cpp', 'h', 'go', 'rs', 'rb', 'php']
  return codeExtensions.includes(ext)
})

const getCurrentLanguage = (): string => {
  const ext = getFileExtension(currentFileName.value)
  const langMap: Record<string, string> = {
    'js': 'js', 'jsx': 'js', 'ts': 'ts', 'tsx': 'ts',
    'vue': 'vue', 'html': 'html', 'htm': 'html',
    'css': 'css', 'scss': 'css', 'sass': 'css',
    'json': 'json', 'py': 'python'
  }
  return langMap[ext] || 'js'
}

const updateAutocomplete = () => {
  if (!isCodeFile.value) {
    showAutocomplete.value = false
    return
  }
  
  const textarea = document.querySelector('.editor-textarea') as HTMLTextAreaElement
  if (!textarea) return
  
  const cursorPos = textarea.selectionStart
  const textBeforeCursor = content.value.substring(0, cursorPos)
  
  const wordMatch = textBeforeCursor.match(/[\w$]+$/)
  if (!wordMatch || wordMatch[0].length < 2) {
    showAutocomplete.value = false
    return
  }
  
  currentWord.value = wordMatch[0]
  autocompleteStartPos.value = cursorPos - currentWord.value.length
  
  const language = getCurrentLanguage()
  const keywords = codeKeywords[language] || []
  const snippets = codeSnippets[language] || []
  const allItems = [...keywords, ...snippets]
  
  const filtered = allItems.filter(item => 
    item.text.toLowerCase().startsWith(currentWord.value.toLowerCase())
  ).slice(0, 10)
  
  if (filtered.length > 0) {
    autocompleteItems.value = filtered
    selectedAutocompleteIndex.value = 0
    calculateAutocompletePosition(textarea)
    showAutocomplete.value = true
  } else {
    showAutocomplete.value = false
  }
}

const calculateAutocompletePosition = (textarea: HTMLTextAreaElement) => {
  const rect = textarea.getBoundingClientRect()
  const text = content.value.substring(0, textarea.selectionStart)
  const lines = text.split('\n')
  const currentLineIndex = lines.length - 1
  const currentCol = lines[currentLineIndex].length
  
  const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 20
  const charWidth = 8
  
  const top = rect.top + (currentLineIndex + 1) * lineHeight - textarea.scrollTop
  const left = rect.left + currentCol * charWidth - textarea.scrollLeft
  
  autocompletePosition.value = {
    top: Math.min(top, window.innerHeight - 200),
    left: Math.min(left, window.innerWidth - 300)
  }
}

const selectAutocompleteItem = (item: AutocompleteItem) => {
  const insertText = item.insertText || item.text
  
  if (insertText.includes('$')) {
    const processedText = insertText.replace(/\$\d+/g, '')
    const before = content.value.substring(0, autocompleteStartPos.value)
    const after = content.value.substring(autocompleteStartPos.value + currentWord.value.length)
    content.value = before + processedText + after
    
    nextTick(() => {
      const textarea = document.querySelector('.editor-textarea') as HTMLTextAreaElement
      if (textarea) {
        const cursorOffset = processedText.indexOf('|')
        if (cursorOffset >= 0) {
          textarea.selectionStart = textarea.selectionEnd = before.length + cursorOffset
        } else {
          const newPos = before.length + processedText.length
          textarea.selectionStart = textarea.selectionEnd = newPos
        }
        textarea.focus()
      }
    })
  } else {
    const before = content.value.substring(0, autocompleteStartPos.value)
    const after = content.value.substring(autocompleteStartPos.value + currentWord.value.length)
    content.value = before + insertText + after
    
    nextTick(() => {
      const textarea = document.querySelector('.editor-textarea') as HTMLTextAreaElement
      if (textarea) {
        const newPos = before.length + insertText.length
        textarea.selectionStart = textarea.selectionEnd = newPos
        textarea.focus()
      }
    })
  }
  
  showAutocomplete.value = false
  isModified.value = true
  statusMessage.value = `已插入: ${item.text}`
}

const handleTextareaKeydown = (e: KeyboardEvent) => {
  const textarea = e.target as HTMLTextAreaElement
  const start = textarea.selectionStart
  const end = textarea.selectionEnd
  const text = content.value
  
  if (showAutocomplete.value) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      selectedAutocompleteIndex.value = Math.min(
        selectedAutocompleteIndex.value + 1,
        autocompleteItems.value.length - 1
      )
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      selectedAutocompleteIndex.value = Math.max(selectedAutocompleteIndex.value - 1, 0)
      return
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      selectAutocompleteItem(autocompleteItems.value[selectedAutocompleteIndex.value])
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      showAutocomplete.value = false
      return
    }
  }
  
  if (e.key === 'Tab' && !showAutocomplete.value) {
    e.preventDefault()
    const before = text.substring(0, start)
    const after = text.substring(end)
    content.value = before + '  ' + after
    nextTick(() => {
      textarea.selectionStart = textarea.selectionEnd = start + 2
    })
    isModified.value = true
  }
  
  if (e.key === 'Enter') {
    const beforeCursor = text.substring(0, start)
    const currentLine = beforeCursor.split('\n').pop() || ''
    const indentMatch = currentLine.match(/^(\s*)/)
    const indent = indentMatch ? indentMatch[1] : ''
    
    const increaseIndentPatterns = [
      /{\s*$/, /\(\s*$/, /:\s*$/, /\[\s*$/, /=>\s*$/
    ]
    let extraIndent = ''
    for (const pattern of increaseIndentPatterns) {
      if (pattern.test(currentLine)) {
        extraIndent = '  '
        break
      }
    }
    
    if (indent || extraIndent) {
      e.preventDefault()
      const before = text.substring(0, start)
      const after = text.substring(end)
      content.value = before + '\n' + indent + extraIndent + after
      nextTick(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 1 + indent.length + extraIndent.length
      })
      isModified.value = true
    }
  }
  
  const openBrackets: Record<string, string> = {
    '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`'
  }
  
  if (openBrackets[e.key]) {
    const before = text.substring(0, start)
    const after = text.substring(end)
    
    if (e.key === '"' || e.key === "'" || e.key === '`') {
      if (after.length > 0 && after[0] === e.key) {
        e.preventDefault()
        textarea.selectionStart = textarea.selectionEnd = start + 1
        return
      }
    }
    
    e.preventDefault()
    const closing = openBrackets[e.key]
    content.value = before + e.key + closing + after
    nextTick(() => {
      textarea.selectionStart = textarea.selectionEnd = start + 1
    })
    isModified.value = true
  }
  
  if (e.key === 'Backspace') {
    const before = text.substring(0, start)
    const after = text.substring(start)
    const pairs = ['()', '[]', '{}', '""', "''", '``']
    const lastTwo = before.slice(-1) + after.slice(0, 1)
    
    if (pairs.includes(lastTwo)) {
      e.preventDefault()
      content.value = before.slice(0, -1) + after.slice(1)
      nextTick(() => {
        textarea.selectionStart = textarea.selectionEnd = start - 1
      })
      isModified.value = true
    }
  }
  
  if (e.key === ' ') {
    const snippets = codeSnippets[getCurrentLanguage()] || []
    const wordMatch = text.substring(0, start).match(/[\w$]+$/)
    if (wordMatch) {
      const snippet = snippets.find(s => s.text === wordMatch[0])
      if (snippet && snippet.insertText) {
        e.preventDefault()
        const wordStart = start - wordMatch[0].length
        const insertText = snippet.insertText.replace(/\$\d+/g, '')
        const before = text.substring(0, wordStart)
        const after = text.substring(start)
        content.value = before + insertText + after
        
        nextTick(() => {
          const newPos = before.length + insertText.length
          textarea.selectionStart = textarea.selectionEnd = newPos
        })
        isModified.value = true
        statusMessage.value = `已展开代码片段: ${snippet.text}`
        return
      }
    }
  }
}

const handleSplitHorizontal = () => {
  splitMode.value = 'horizontal'
  panes.value = [
    { id: 0, content: content.value, filePath: currentFilePath.value, fileName: currentFileName.value, isModified: isModified.value, cursorPosition: 0 },
    { id: 1, content: '', filePath: '', fileName: '未命名', isModified: false, cursorPosition: 0 }
  ]
  statusMessage.value = '已切换到水平分屏模式'
}

const handleSplitVertical = () => {
  splitMode.value = 'vertical'
  panes.value = [
    { id: 0, content: content.value, filePath: currentFilePath.value, fileName: currentFileName.value, isModified: isModified.value, cursorPosition: 0 },
    { id: 1, content: '', filePath: '', fileName: '未命名', isModified: false, cursorPosition: 0 }
  ]
  statusMessage.value = '已切换到垂直分屏模式'
}

const handleCloseSplit = () => {
  const activePaneData = panes.value[activePane.value]
  content.value = activePaneData.content
  currentFilePath.value = activePaneData.filePath
  currentFileName.value = activePaneData.fileName
  isModified.value = activePaneData.isModified
  
  splitMode.value = 'none'
  panes.value = [{ id: 0, content: content.value, filePath: currentFilePath.value, fileName: currentFileName.value, isModified: isModified.value, cursorPosition: 0 }]
  statusMessage.value = '已关闭分屏模式'
}

const handlePaneContentChange = (paneId: number, newContent: string) => {
  const pane = panes.value.find(p => p.id === paneId)
  if (pane) {
    pane.content = newContent
    pane.isModified = true
  }
}

const handleExportPDF = async () => {
  showExportMenu.value = false
  const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${currentFileName.value}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 40px; line-height: 1.6; }
    pre { white-space: pre-wrap; word-wrap: break-word; }
  </style>
</head>
<body>
  <pre>${content.value.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
</body>
</html>`
  
  const filePath = await window.electronAPI.dialog.saveFile()
  if (filePath) {
    const result = await window.electronAPI.file.write(filePath.replace(/\.[^.]+$/, '.html'), htmlContent)
    if (result.success) {
      statusMessage.value = '已导出为 HTML（可使用浏览器打印为 PDF）'
      await window.electronAPI.shell.openExternal(`file://${filePath.replace(/\.[^.]+$/, '.html')}`)
    }
  }
}

const handleExportHTML = async () => {
  showExportMenu.value = false
  const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${currentFileName.value}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 40px; line-height: 1.6; background: #fff; color: #333; }
    pre { white-space: pre-wrap; word-wrap: break-word; }
  </style>
</head>
<body>
  <pre>${content.value.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>
</body>
</html>`
  
  const filePath = await window.electronAPI.dialog.saveFile()
  if (filePath) {
    const result = await window.electronAPI.file.write(filePath.replace(/\.[^.]+$/, '.html'), htmlContent)
    if (result.success) {
      statusMessage.value = '已导出为 HTML'
    }
  }
}

const handleExportMarkdown = async () => {
  showExportMenu.value = false
  const filePath = await window.electronAPI.dialog.saveFile()
  if (filePath) {
    const result = await window.electronAPI.file.write(filePath.replace(/\.[^.]+$/, '.md'), content.value)
    if (result.success) {
      statusMessage.value = '已导出为 Markdown'
    }
  }
}

const handleCopyToClipboard = async () => {
  await window.electronAPI.clipboard.write(content.value)
  statusMessage.value = '内容已复制到剪贴板'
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
      <button class="toolbar-btn" @click="handleAddToFavorites">收藏当前文件</button>
      <button class="toolbar-btn" @click="handleAddFolderToFavorites">收藏文件夹</button>
      <div class="toolbar-divider"></div>
      <div class="toolbar-dropdown">
        <button class="toolbar-btn" @click="showExportMenu = !showExportMenu">导出 ▼</button>
        <div class="dropdown-menu" v-if="showExportMenu">
          <button class="dropdown-item" @click="handleExportPDF">导出为 PDF</button>
          <button class="dropdown-item" @click="handleExportHTML">导出为 HTML</button>
          <button class="dropdown-item" @click="handleExportMarkdown">导出为 Markdown</button>
        </div>
      </div>
      <button class="toolbar-btn" @click="handleCopyToClipboard">复制内容</button>
      <div class="toolbar-divider"></div>
      <div class="toolbar-dropdown">
        <button class="toolbar-btn">分屏 ▼</button>
        <div class="dropdown-menu">
          <button class="dropdown-item" @click="handleSplitHorizontal">水平分屏</button>
          <button class="dropdown-item" @click="handleSplitVertical">垂直分屏</button>
          <button class="dropdown-item" v-if="splitMode !== 'none'" @click="handleCloseSplit">关闭分屏</button>
        </div>
      </div>
      <div class="toolbar-divider"></div>
      <button class="toolbar-btn" @click="showSettings = true">设置</button>
    </div>
    
    <div class="main-content">
      <div class="sidebar">
        <div class="sidebar-section">
          <div class="sidebar-header">
            <span>收藏夹</span>
            <button class="sidebar-action-btn" @click="handleClearFavorites" title="清空收藏夹">🗑</button>
          </div>
          <div class="sidebar-content">
            <div 
              v-for="(item, index) in favorites" 
              :key="item.path"
              class="favorite-item"
              :class="{ folder: item.isFolder }"
              :title="item.path"
              draggable="true"
              @click="handleOpenFavorite(item)"
              @dragstart="handleFavoriteDragStart(item)"
              @dragover="handleFavoriteDragOver($event, index)"
              @dragend="handleFavoriteDragEnd"
            >
              <span class="favorite-icon">{{ item.isFolder ? '📁' : '📄' }}</span>
              <span class="favorite-name">{{ item.name }}</span>
              <button class="favorite-remove" @click.stop="handleRemoveFavorite(item.path)">✕</button>
            </div>
            <div v-if="favorites.length === 0" class="empty-state small">
              <span>暂无收藏项</span>
            </div>
          </div>
        </div>
        
        <div class="sidebar-section">
          <div class="sidebar-header">
            <span>最近文件</span>
            <button class="sidebar-action-btn" @click="handleClearRecent" title="清空列表">🗑</button>
          </div>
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
            <div v-if="recentFiles.length === 0" class="empty-state small">
              <span>暂无最近文件</span>
            </div>
          </div>
        </div>
      </div>
      
      <div class="editor-container">
        <div v-if="splitMode === 'none'" class="editor-single">
          <div class="editor-header">
            <span>{{ currentFileName }}{{ isModified ? ' (已修改)' : '' }}</span>
            <span v-if="isCodeFile" class="code-indicator">代码模式</span>
            <span v-if="currentMisspelledWord" class="spell-warning" @click="showSpellingSuggestions = true">
              拼写提示: {{ currentMisspelledWord }}
            </span>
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
              :class="{ 'code-editor': isCodeFile }"
              placeholder="在此输入内容，或拖拽文件到此处打开..."
              @input="handleContentChange"
              @keydown="handleTextareaKeydown"
              @contextmenu.prevent="handleContextMenu"
              spellcheck="true"
            ></textarea>
            <div class="drop-overlay" :class="{ active: isDragging }">
              释放文件以打开
            </div>
          </div>
        </div>
        
        <div v-else class="editor-split" :class="splitMode">
          <div 
            v-for="pane in panes" 
            :key="pane.id"
            class="editor-pane"
            :class="{ active: activePane === pane.id }"
            @click="activePane = pane.id"
          >
            <div class="editor-header">
              <span>{{ pane.fileName }}{{ pane.isModified ? ' (已修改)' : '' }}</span>
              <button class="pane-close" @click.stop="handleCloseSplit">✕</button>
            </div>
            <div class="editor-area">
              <textarea 
                v-model="pane.content"
                class="editor-textarea"
                placeholder="在此输入内容..."
                @input="handlePaneContentChange(pane.id, pane.content)"
                @keydown="handleTextareaKeydown"
                spellcheck="true"
              ></textarea>
            </div>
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
        <span v-if="splitMode !== 'none'">分屏: {{ splitMode === 'horizontal' ? '水平' : '垂直' }}</span>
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
    
    <Teleport to="body">
      <div 
        v-if="showAutocomplete && autocompleteItems.length > 0" 
        class="autocomplete-popup"
        :style="{ top: autocompletePosition.top + 'px', left: autocompletePosition.left + 'px' }"
      >
        <div 
          v-for="(item, index) in autocompleteItems" 
          :key="item.text"
          class="autocomplete-item"
          :class="{ selected: index === selectedAutocompleteIndex }"
          @click="selectAutocompleteItem(item)"
          @mouseenter="selectedAutocompleteIndex = index"
        >
          <span class="autocomplete-icon" :class="item.type">{{ 
            item.type === 'keyword' ? '🔑' : 
            item.type === 'snippet' ? '📝' : 
            item.type === 'function' ? '⚡' : '📦' 
          }}</span>
          <span class="autocomplete-text">{{ item.text }}</span>
          <span class="autocomplete-desc">{{ item.description }}</span>
        </div>
      </div>
    </Teleport>
    
    <div class="spelling-popup" v-if="showSpellingSuggestions && spellingSuggestions.length > 0">
      <div class="spelling-header">
        <span>拼写建议</span>
        <button @click="showSpellingSuggestions = false">✕</button>
      </div>
      <div class="spelling-content">
        <div class="spelling-word">{{ currentMisspelledWord }}</div>
        <button 
          v-for="suggestion in spellingSuggestions" 
          :key="suggestion"
          class="spelling-suggestion"
          @click="applySpellingSuggestion(suggestion)"
        >
          {{ suggestion }}
        </button>
      </div>
    </div>
    
    <Teleport to="body">
      <div 
        v-if="showContextMenu && spellingSuggestions.length > 0" 
        class="context-menu-popup"
        :style="{ top: contextMenuPosition.top + 'px', left: contextMenuPosition.left + 'px' }"
      >
        <div class="context-menu-header">
          <span>📝 "{{ contextMenuTargetWord }}" 的建议</span>
        </div>
        <div class="context-menu-items">
          <button 
            v-for="suggestion in spellingSuggestions" 
            :key="suggestion"
            class="context-menu-item"
            @click="applyContextMenuSuggestion(suggestion)"
          >
            {{ suggestion }}
          </button>
        </div>
      </div>
    </Teleport>
    
    <div v-if="misspelledWords.length > 0 && !isCodeFile" class="spelling-indicator">
      <span class="spelling-count">🔍 发现 {{ misspelledWords.length }} 个可能的拼写错误</span>
      <span class="spelling-hint">（右键点击查看建议）</span>
    </div>
  </div>
</template>
