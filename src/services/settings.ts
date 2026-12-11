import { create } from 'zustand'
import type { TtsVoice } from './api/speech.js'
import { normalizeLocation, type UserLocation } from './location.js'

export type Locale = 'zh-CN' | 'en-US'

/** 主题偏好；默认跟随系统 */
export type ThemePreference = 'light' | 'dark' | 'system'

/** 本机设置，存 localStorage：连接信息、可用模型、语言、主题与界面偏好 */
type Settings = {
  baseUrl: string
  apiKey: string | null
  selectedModels: string[]
  activeModel: string | null
  locale: Locale
  themePreference: ThemePreference
  location: UserLocation | null
  ttsVoice: TtsVoice
  thinking: boolean
  search: boolean
  siderCollapsed: boolean
}

const KEYS = {
  baseUrl: 'chat-demo:base-url',
  apiKey: 'chat-demo:api-key',
  selectedModels: 'chat-demo:selected-models',
  activeModel: 'chat-demo:active-model',
  locale: 'chat-demo:locale',
  location: 'chat-demo:location',
  themePreference: 'chat-demo:theme-preference',
  ttsVoice: 'chat-demo:tts-voice',
  thinking: 'chat-demo:thinking',
  search: 'chat-demo:search',
  siderCollapsed: 'chat-demo:sider-collapsed',
} as const

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string | null) => {
  try {
    if (value === null) {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, value)
    }
  } catch {
    // 存储不可用时只在内存中生效
  }
}

/** 位置选择模式跟随浏览器语言，与应用内选择的界面语言无关。 */
export const isChineseBrowser = (): boolean =>
  (typeof navigator === 'undefined' ? 'zh' : navigator.language).toLowerCase().startsWith('zh')

const initialLocale = (): Locale => {
  const saved = read(KEYS.locale)
  if (saved === 'zh-CN' || saved === 'en-US') {
    return saved
  }
  return isChineseBrowser() ? 'zh-CN' : 'en-US'
}

const initialLocation = (): UserLocation | null => {
  try {
    const location = normalizeLocation(JSON.parse(read(KEYS.location) ?? 'null'))
    if (!location) {
      return null
    }
    return isChineseBrowser()
      ? location.region === 'CN' && location.province
        ? location
        : null
      : { region: location.region }
  } catch {
    return null
  }
}

/** 未保存过时跟随系统 */
const initialThemePreference = (): ThemePreference => {
  const saved = read(KEYS.themePreference)
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

/** 未保存过时使用服务端默认音色 stella（海星） */
const initialTtsVoice = (): TtsVoice => (read(KEYS.ttsVoice) === 'tide' ? 'tide' : 'stella')

export const normalizeBaseUrl = (value: string) => value.trim().replace(/\/+$/, '')

const initialSelectedModels = (): string[] => {
  try {
    const value: unknown = JSON.parse(read(KEYS.selectedModels) ?? '[]')
    return Array.isArray(value)
      ? [...new Set(value.filter((model): model is string => typeof model === 'string' && !!model))]
      : []
  } catch {
    return []
  }
}

export const useSettings = create<Settings>(() => {
  const selectedModels = initialSelectedModels()
  const savedActiveModel = read(KEYS.activeModel)
  return {
    baseUrl: normalizeBaseUrl(read(KEYS.baseUrl) ?? __API_ORIGIN__),
    apiKey: read(KEYS.apiKey),
    selectedModels,
    activeModel:
      savedActiveModel && selectedModels.includes(savedActiveModel)
        ? savedActiveModel
        : (selectedModels[0] ?? null),
    locale: initialLocale(),
    location: initialLocation(),
    themePreference: initialThemePreference(),
    ttsVoice: initialTtsVoice(),
    thinking: read(KEYS.thinking) === 'true',
    search: read(KEYS.search) === 'true',
    siderCollapsed: read(KEYS.siderCollapsed) === 'true',
  }
})

export const setLocale = (locale: Locale) => {
  write(KEYS.locale, locale)
  useSettings.setState({ locale })
}

export const setLocation = (value: UserLocation | null) => {
  const location = normalizeLocation(value)
  write(KEYS.location, location ? JSON.stringify(location) : null)
  useSettings.setState({ location })
}

export const setThemePreference = (themePreference: ThemePreference) => {
  write(KEYS.themePreference, themePreference)
  useSettings.setState({ themePreference })
}

export const setTtsVoice = (ttsVoice: TtsVoice) => {
  write(KEYS.ttsVoice, ttsVoice)
  useSettings.setState({ ttsVoice })
}

export const setApiConnection = (baseUrl: string, apiKey: string) => {
  const normalized = normalizeBaseUrl(baseUrl)
  const endpointChanged = useSettings.getState().baseUrl !== normalized
  write(KEYS.baseUrl, normalized)
  write(KEYS.apiKey, apiKey)
  if (endpointChanged) {
    write(KEYS.selectedModels, null)
    write(KEYS.activeModel, null)
  }
  useSettings.setState({
    baseUrl: normalized,
    apiKey,
    ...(endpointChanged ? { selectedModels: [], activeModel: null } : {}),
  })
}

export const setSelectedModels = (models: string[]) => {
  const selectedModels = [...new Set(models)]
  const current = useSettings.getState().activeModel
  const activeModel =
    current && selectedModels.includes(current) ? current : (selectedModels[0] ?? null)
  write(KEYS.selectedModels, JSON.stringify(selectedModels))
  write(KEYS.activeModel, activeModel)
  useSettings.setState({ selectedModels, activeModel })
}

export const setActiveModel = (activeModel: string) => {
  if (!useSettings.getState().selectedModels.includes(activeModel)) {
    return
  }
  write(KEYS.activeModel, activeModel)
  useSettings.setState({ activeModel })
}

export const setThinking = (thinking: boolean) => {
  write(KEYS.thinking, String(thinking))
  useSettings.setState({ thinking })
}

export const setSearch = (search: boolean) => {
  write(KEYS.search, String(search))
  useSettings.setState({ search })
}

export const setSiderCollapsed = (siderCollapsed: boolean) => {
  write(KEYS.siderCollapsed, String(siderCollapsed))
  useSettings.setState({ siderCollapsed })
}
