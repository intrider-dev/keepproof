import { createApp } from 'vue'
// Tokens first: every other stylesheet only reads the semantic roles defined there.
import './styles/tokens.css'
import './styles/fonts.css'
import './styles/base.css'
import './styles/components.css'
import './styles/keepproof.css'
import './styles/shell.css'
import './styles/pages.css'
import App from './App.vue'
import router from './router'
import { initTheme } from './lib/theme'

initTheme()
createApp(App).use(router).mount('#app')
