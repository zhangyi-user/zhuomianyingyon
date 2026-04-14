import { createApp } from 'vue'
import './style.css'

// 动态导入 App 组件以解决 TypeScript 模块导出问题
import * as AppModule from './App.vue'
const App = (AppModule as any).default || AppModule

createApp(App).mount('#app')
