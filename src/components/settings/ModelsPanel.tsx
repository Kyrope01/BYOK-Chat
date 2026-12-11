import { useEffect, useRef, useState } from 'react'
import { IconLoadingOutline16, IconRefreshOutline16 } from '../base/icons.js'
import { ApiError, fetchModels } from '../../services/api/client.js'
import { classifyApiError } from '../../services/api/errors.js'
import { setSelectedModels, useSettings } from '../../services/settings.js'
import { useTranslate } from '../../i18n/index.js'
import { Button } from '../base/Button.js'
import styles from './Settings.module.css'

/** Fetch the provider's model catalog and let the user keep the models exposed in chat. */
export const ModelsPanel = () => {
  const t = useTranslate()
  const baseUrl = useSettings((state) => state.baseUrl)
  const apiKey = useSettings((state) => state.apiKey)
  const selectedModels = useSettings((state) => state.selectedModels)
  const [models, setModels] = useState<string[]>([])
  const [fetched, setFetched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => controllerRef.current?.abort(), [])

  const onFetch = async () => {
    if (!apiKey || loading) {
      return
    }
    const controller = new AbortController()
    controllerRef.current?.abort()
    controllerRef.current = controller
    setLoading(true)
    setError(null)
    try {
      const result = await fetchModels(baseUrl, apiKey, controller.signal)
      setModels(result)
      setFetched(true)
      setSelectedModels(
        useSettings.getState().selectedModels.filter((model) => result.includes(model))
      )
    } catch (cause) {
      if (controller.signal.aborted) {
        return
      }
      setError(
        cause instanceof ApiError && cause.localMessage
          ? t(cause.localMessage.key, cause.localMessage.params)
          : classifyApiError(cause) === 'unauthorized'
            ? t('apiKeyInvalid')
            : classifyApiError(cause) === 'network'
              ? t('commonNetworkErrorToast')
              : t('modelsFetchFailed', {
                  message: cause instanceof Error ? cause.message : String(cause),
                })
      )
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }

  const toggleModel = (model: string) => {
    setSelectedModels(
      selectedModels.includes(model)
        ? selectedModels.filter((item) => item !== model)
        : [...selectedModels, model]
    )
  }

  return (
    <>
      <div className={styles.cell}>
        <div className={styles.modelsHeader}>
          <div className={styles.modelsHeading}>
            <div className={styles.label}>{t('modelsLabel')}</div>
            <div className={styles.description}>{t('modelsDescription')}</div>
          </div>
          <Button
            variant="outlined"
            size="m"
            className={styles.fetchModelsButton}
            disabled={!apiKey || loading}
            aria-busy={loading}
            onClick={() => void onFetch()}
          >
            {loading ? <IconLoadingOutline16 /> : <IconRefreshOutline16 />}
            {loading ? t('modelsFetching') : t('modelsFetch')}
          </Button>
        </div>
        {!apiKey ? <div className={styles.warning}>{t('modelsConnectionRequired')}</div> : null}
        {error ? <div className={styles.error}>{error}</div> : null}
      </div>
      {models.length > 0 ? (
        <div className={styles.modelsList} role="group" aria-label={t('modelsLabel')}>
          {models.map((model) => (
            <label key={model} className={styles.modelOption}>
              <input
                type="checkbox"
                checked={selectedModels.includes(model)}
                onChange={() => toggleModel(model)}
              />
              <span>{model}</span>
            </label>
          ))}
        </div>
      ) : fetched && !loading ? (
        <div className={styles.modelsEmpty}>{t('modelsEmpty')}</div>
      ) : null}
      {selectedModels.length > 0 ? (
        <div className={styles.modelsSelected}>
          {t('modelsSelected', { count: selectedModels.length })}
        </div>
      ) : null}
    </>
  )
}
