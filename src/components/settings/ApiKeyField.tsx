import { useState } from 'react'
import { IconEditOutline16 } from '../base/icons.js'
import { useSettings } from '../../services/settings.js'
import { useIsMobile } from '../../app/viewport.js'
import { IconButton } from '../base/IconButton.js'
import { Button } from '../base/Button.js'
import { useApiKeyForm } from './useApiKeyForm.js'
import { useTranslate } from '../../i18n/index.js'
import styles from './Settings.module.css'

/** Base URL and API Key share one draft so verification and saving never mix providers. */
export const useApiKeyEditor = () => {
  const apiKey = useSettings((state) => state.apiKey)
  const [editing, setEditing] = useState(false)
  const form = useApiKeyForm(() => setEditing(false))
  return { apiKey, editing, setEditing, form, showInput: !apiKey || editing }
}

type ApiKeyEditor = ReturnType<typeof useApiKeyEditor>

export const ApiKeyField = ({ editor }: { editor: ApiKeyEditor }) => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const { apiKey, editing, setEditing, form, showInput } = editor
  const submitOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      void form.submit()
    }
  }

  return (
    <>
      <div className={styles.cell}>
        <div className={styles.apiKey}>
          <div className={styles.label}>{t('baseUrlLabel')}</div>
          <div className={styles.apiKeyInput}>
            <input
              type="url"
              aria-label={t('baseUrlLabel')}
              placeholder={t('baseUrlPlaceholder')}
              autoComplete="url"
              spellCheck={false}
              disabled={form.verifying}
              value={form.baseUrl}
              onChange={(event) => form.setBaseUrl(event.target.value)}
              onKeyDown={submitOnEnter}
            />
          </div>
          <div className={styles.description}>{t('baseUrlDescription')}</div>
        </div>
      </div>
      <div className={styles.cell}>
        <div className={styles.apiKey}>
          <div className={styles.label}>{t('apiKeyStart')}</div>
          {apiKey && !editing ? (
            <div className={styles.apiKeySaved}>
              <span className={styles.apiKeyMask}>{'*'.repeat(apiKey.length)}</span>
              <IconButton
                tone="primary"
                icon={<IconEditOutline16 />}
                tooltip={t('apiKeyEdit')}
                disabled={form.verifying}
                onClick={() => setEditing(true)}
              />
            </div>
          ) : (
            <div className={styles.apiKeyInput}>
              <input
                type="password"
                aria-label={t('apiKeyStart')}
                placeholder={t(apiKey ? 'apiKeyKeepSaved' : 'apiKeyPlaceholder')}
                autoComplete="off"
                spellCheck={false}
                disabled={form.verifying}
                autoFocus={!isMobile || editing}
                value={form.value}
                onChange={(event) => form.setValue(event.target.value)}
                onKeyDown={submitOnEnter}
                onBlur={() => {
                  const baseUrlUnchanged =
                    form.baseUrl.trim().replace(/\/+$/, '') === useSettings.getState().baseUrl
                  if (apiKey && !form.value.trim() && baseUrlUnchanged) {
                    setEditing(false)
                  }
                }}
              />
            </div>
          )}
          {form.error ? <div className={styles.error}>{form.error}</div> : null}
        </div>
      </div>
      {(form.dirty || form.verifying) && (showInput || form.dirty) ? (
        <div className={styles.connectionActions}>
          <Button
            size="m"
            disabled={!form.canSubmit}
            aria-busy={form.verifying}
            onClick={() => void form.submit()}
          >
            {form.verifying ? t('apiKeyVerifying') : t('saveConnection')}
          </Button>
        </div>
      ) : null}
    </>
  )
}
