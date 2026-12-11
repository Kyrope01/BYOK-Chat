import { useState } from 'react'
import { ApiError, verifyApiKey } from '../../services/api/client.js'
import { classifyApiError } from '../../services/api/errors.js'
import { normalizeBaseUrl, setApiConnection, useSettings } from '../../services/settings.js'
import { useTranslate } from '../../i18n/index.js'

/** Edit and verify one connection snapshot before making it available to chats and model discovery. */
export const useApiKeyForm = (onSaved?: () => void) => {
  const t = useTranslate()
  const savedApiKey = useSettings((state) => state.apiKey)
  const savedBaseUrl = useSettings((state) => state.baseUrl)
  const [baseUrl, setBaseUrl] = useState(savedBaseUrl)
  const [value, setValue] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [failure, setFailure] = useState<{ cause: unknown } | null>(null)
  const cause = failure?.cause
  const error =
    failure === null
      ? null
      : cause instanceof ApiError && cause.localMessage
        ? t(cause.localMessage.key, cause.localMessage.params)
        : classifyApiError(cause) === 'unauthorized'
          ? t('apiKeyInvalid')
          : classifyApiError(cause) === 'network'
            ? t('commonNetworkErrorToast')
            : t('apiKeyVerificationFailed', {
                message: cause instanceof Error ? cause.message : String(cause),
              })

  const updateBaseUrl = (next: string) => {
    setBaseUrl(next)
    setFailure(null)
  }
  const updateValue = (next: string) => {
    setValue(next)
    setFailure(null)
  }

  const submit = async () => {
    const normalized = normalizeBaseUrl(baseUrl)
    const apiKey = value.trim() || savedApiKey || ''
    if (!apiKey || verifying) {
      return
    }
    try {
      const url = new URL(normalized)
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      ) {
        throw new Error('invalid')
      }
    } catch {
      setFailure({ cause: new ApiError('protocol', { key: 'baseUrlInvalid' }) })
      return
    }

    setVerifying(true)
    setFailure(null)
    try {
      await verifyApiKey(normalized, apiKey)
      setApiConnection(normalized, apiKey)
      setBaseUrl(normalized)
      setValue('')
      onSaved?.()
    } catch (error) {
      setFailure({ cause: error })
    } finally {
      setVerifying(false)
    }
  }

  return {
    baseUrl,
    setBaseUrl: updateBaseUrl,
    value,
    setValue: updateValue,
    verifying,
    error,
    dirty: normalizeBaseUrl(baseUrl) !== savedBaseUrl || !!value.trim() || !savedApiKey,
    canSubmit: !verifying && !!(value.trim() || savedApiKey),
    submit,
  }
}
