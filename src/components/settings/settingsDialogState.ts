import { create } from 'zustand'
import { useSettings } from '../../services/settings.js'

/** 设置弹窗的分组：通用设置 / 模型 / 数据管理 */
export type SettingsSection = 'general' | 'models' | 'data'

/** 设置弹窗：侧边栏底部、没有 API Key 时的操作与 401 提示都可以打开；section 为打开时选中的分组 */
export const useSettingsDialog = create(() => ({
  open: false,
  section: 'general' as SettingsSection,
}))

export const openSettings = (section: SettingsSection) =>
  useSettingsDialog.setState({ open: true, section })

export const closeSettings = () => useSettingsDialog.setState({ open: false })

/** Ensure the browser has a saved connection and at least one selected model before sending. */
export const ensureApiKey = () => {
  const { apiKey, activeModel } = useSettings.getState()
  if (!apiKey) {
    openSettings('data')
    return false
  }
  if (!activeModel) {
    openSettings('models')
    return false
  }
  return true
}
