import { translate, type TranslationMessage } from '../../i18n/index.js'
import { resizeUploadImage } from '../../utils/resizeUploadImage.js'
import { normalizeBaseUrl, useSettings } from '../settings.js'
import { createChatCompletionRequest, readChatCompletionChunk, toStopReason } from './openai.js'
import { readServerSentEvents } from './sse.js'
import { transportFetch } from './transport.js'
import type {
  ApiErrorBody,
  CreateMessageRequest,
  FileObject,
  FilePurpose,
  MessageStreamEvent,
  MessageUsage,
} from './types.js'

export type ApiErrorKind = 'http' | 'stream' | 'network' | 'interrupted' | 'protocol'

export class ApiError extends Error {
  readonly localMessage?: TranslationMessage

  constructor(
    readonly kind: ApiErrorKind,
    message: string | TranslationMessage,
    readonly status?: number
  ) {
    super(typeof message === 'string' ? message : translate(message.key, message.params))
    this.name = 'ApiError'
    this.localMessage = typeof message === 'string' ? undefined : message
  }
}

const isErrorBody = (value: unknown): value is ApiErrorBody =>
  typeof value === 'object' &&
  value !== null &&
  'error' in value &&
  typeof (value as ApiErrorBody).error?.message === 'string'

const readErrorResponse = async (
  response: Response,
  kind: 'http' | 'protocol' = 'http',
  fallback = response.statusText
): Promise<ApiError> => {
  const text = await response.text().catch(() => '')
  let message = text || fallback
  try {
    const body: unknown = JSON.parse(text)
    if (isErrorBody(body)) {
      message = body.error.message
    }
  } catch {
    // Non-JSON error responses are shown as returned by the provider.
  }
  return new ApiError(kind, message, response.status)
}

export const request = async (url: string, init: RequestInit): Promise<Response> => {
  let response: Response
  try {
    response = await transportFetch(url, init)
  } catch (error) {
    if (init.signal?.aborted) {
      throw error
    }
    throw new ApiError('network', error instanceof Error ? error.message : String(error))
  }
  if (!response.ok) {
    throw await readErrorResponse(response)
  }
  return response
}

export const apiUrl = (path: string, baseUrl = useSettings.getState().baseUrl) =>
  `${normalizeBaseUrl(baseUrl)}/${path.replace(/^\/+/, '')}`

const authorizationHeaders = (apiKey: string): Record<string, string> =>
  apiKey ? { Authorization: `Bearer ${apiKey}` } : {}

/** Fetch every model exposed by the provider's OpenAI-compatible GET /models endpoint. */
export const fetchModels = async (
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<string[]> => {
  const response = await request(apiUrl('/models', baseUrl), {
    method: 'GET',
    headers: authorizationHeaders(apiKey),
    signal,
  })
  const raw = await response.text()
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw new ApiError('protocol', raw)
  }
  if (typeof body !== 'object' || body === null || !('data' in body) || !Array.isArray(body.data)) {
    throw new ApiError('protocol', raw)
  }
  return [
    ...new Set(
      body.data.flatMap((item) =>
        typeof item === 'object' && item !== null && 'id' in item && typeof item.id === 'string'
          ? [item.id]
          : []
      )
    ),
  ].sort((a, b) => a.localeCompare(b))
}

export const verifyApiKey = async (
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal
): Promise<void> => {
  await fetchModels(baseUrl, apiKey, signal)
}

const blobToDataUrl = (blob: Blob, signal?: AbortSignal): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    const abort = () => reader.abort()
    reader.onload = () => {
      signal?.removeEventListener('abort', abort)
      resolve(String(reader.result))
    }
    reader.onerror = () => {
      signal?.removeEventListener('abort', abort)
      reject(reader.error ?? new Error('Unable to read attachment'))
    }
    reader.onabort = () => {
      signal?.removeEventListener('abort', abort)
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'))
    }
    if (signal?.aborted) {
      reader.abort()
      return
    }
    signal?.addEventListener('abort', abort, { once: true })
    reader.readAsDataURL(blob)
  })

/**
 * Images are inlined as standard image_url data URLs. Other attachments use the
 * OpenAI Files API and are referenced by file_id where the provider supports it.
 */
export const uploadFile = async (
  apiKey: string,
  file: File,
  purpose: FilePurpose | null,
  signal?: AbortSignal
): Promise<FileObject> => {
  if (purpose === null) {
    const upload = await resizeUploadImage(file, signal)
    return {
      id: await blobToDataUrl(upload, signal),
      type: 'file',
      size_bytes: upload.size,
      created_at: String(Math.floor(Date.now() / 1000)),
      filename: upload.name,
      mime_type: upload.type,
    }
  }
  const form = new FormData()
  form.append('purpose', 'user_data')
  form.append('file', file)
  const response = await request(apiUrl('/files'), {
    method: 'POST',
    headers: authorizationHeaders(apiKey),
    body: form,
    signal,
  })
  return (await response.json()) as FileObject
}

export const deleteFile = async (apiKey: string, fileId: string): Promise<void> => {
  await request(apiUrl(`/files/${encodeURIComponent(fileId)}`), {
    method: 'DELETE',
    headers: authorizationHeaders(apiKey),
  })
}

/** Stream an OpenAI Chat Completion through the app's existing internal event pipeline. */
export async function* streamMessage(
  apiKey: string,
  body: CreateMessageRequest,
  signal: AbortSignal,
  baseUrl?: string
): AsyncGenerator<MessageStreamEvent> {
  const response = await request(apiUrl('/chat/completions', baseUrl), {
    method: 'POST',
    headers: {
      ...authorizationHeaders(apiKey),
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(createChatCompletionRequest(body)),
    signal,
  })
  const contentType = response.headers.get('Content-Type') ?? ''
  if (!response.body || !contentType.includes('text/event-stream')) {
    throw await readErrorResponse(response, 'protocol', '')
  }

  let started = false
  let finished = false
  let pendingFinishReason: string | null = null
  let currentBlock: 'text' | 'thinking' | null = null
  let currentIndex = -1
  let nextIndex = 0
  let latestUsage: MessageUsage | undefined

  const closeBlock = (events: MessageStreamEvent[]) => {
    if (currentBlock !== null) {
      events.push({ type: 'content_block_stop', index: currentIndex })
      currentBlock = null
    }
  }

  const finish = (events: MessageStreamEvent[], reason: string) => {
    if (finished) {
      return
    }
    closeBlock(events)
    finished = true
    events.push({
      type: 'message_delta',
      delta: { stop_reason: toStopReason(reason), stop_sequence: null },
      usage: latestUsage,
    })
  }

  for await (const { event: eventName, data } of readServerSentEvents(response.body, signal)) {
    if (data.trim() === '[DONE]') {
      const events: MessageStreamEvent[] = []
      finish(events, pendingFinishReason ?? 'stop')
      events.push({ type: 'message_stop' })
      yield* events
      return
    }

    let payload: unknown
    try {
      payload = JSON.parse(data)
    } catch {
      if (eventName === 'error') {
        throw new ApiError('stream', data)
      }
      continue
    }
    if (isErrorBody(payload)) {
      throw new ApiError('stream', payload.error.message)
    }
    if (eventName === 'error') {
      throw new ApiError('stream', data)
    }
    const chunk = readChatCompletionChunk(payload)
    if (!chunk) {
      continue
    }
    latestUsage = chunk.usage ?? latestUsage
    const events: MessageStreamEvent[] = []
    if (!started) {
      started = true
      events.push({
        type: 'message_start',
        message: { id: chunk.id, model: chunk.model || body.model, usage: latestUsage },
      })
    }

    if (!pendingFinishReason && chunk.reasoning) {
      if (currentBlock !== 'thinking') {
        closeBlock(events)
        currentBlock = 'thinking'
        currentIndex = nextIndex++
        events.push({
          type: 'content_block_start',
          index: currentIndex,
          content_block: { type: 'thinking', thinking: '', signature: '' },
        })
      }
      events.push({
        type: 'content_block_delta',
        index: currentIndex,
        delta: { type: 'thinking_delta', thinking: chunk.reasoning },
      })
    }

    if (!pendingFinishReason && chunk.content) {
      if (currentBlock !== 'text') {
        closeBlock(events)
        currentBlock = 'text'
        currentIndex = nextIndex++
        events.push({
          type: 'content_block_start',
          index: currentIndex,
          content_block: { type: 'text', text: '' },
        })
      }
      events.push({
        type: 'content_block_delta',
        index: currentIndex,
        delta: { type: 'text_delta', text: chunk.content },
      })
    }

    if (chunk.finishReason) {
      pendingFinishReason = chunk.finishReason
    }
    yield* events
  }

  if (pendingFinishReason) {
    const events: MessageStreamEvent[] = []
    finish(events, pendingFinishReason)
    events.push({ type: 'message_stop' })
    yield* events
    return
  }
  if (finished) {
    yield { type: 'message_stop' }
    return
  }
  throw new ApiError('interrupted', '')
}
