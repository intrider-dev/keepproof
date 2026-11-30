import { readonly, ref } from 'vue'

export type ThemePreference = 'light' | 'dark' | 'system'

// Must match public/theme-init.js, which applies the stored choice before the first paint.
export const themeStorageKey = 'keepproof-theme'

const isPreference = (value: unknown): value is ThemePreference =>
  value === 'light' || value === 'dark' || value === 'system'

const readStoredPreference = (): ThemePreference => {
  try {
    const stored = window.localStorage.getItem(themeStorageKey)
    return isPreference(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

const preference = ref<ThemePreference>('system')

const applyTheme = (value: ThemePreference): void => {
  document.documentElement.dataset.theme = value
}

export const initTheme = (): void => {
  preference.value = readStoredPreference()
  applyTheme(preference.value)

  // Keep several open tabs in sync without a reload.
  window.addEventListener('storage', (event) => {
    if (event.key !== themeStorageKey) return
    preference.value = isPreference(event.newValue) ? event.newValue : 'system'
    applyTheme(preference.value)
  })
}

export const setThemePreference = (value: ThemePreference): void => {
  preference.value = value
  applyTheme(value)
  try {
    if (value === 'system') window.localStorage.removeItem(themeStorageKey)
    else window.localStorage.setItem(themeStorageKey, value)
  } catch {
    // Private browsing can block storage; the choice still applies to this tab.
  }
}

export const themePreference = readonly(preference)
