import type {
  CreateMessageRequest,
  FileBlockParam,
  MessageParam,
  MessageUsage,
  StopReason,
} from './types.js'

type OpenAITextPart = { type: 'text'; text: string }
type OpenAIImagePart = { type: 'image_url'; image_url: { url: string } }
type OpenAIFilePart = {
  type: 'file'
  file: { file_id?: string; file_data?: string; filename?: string }
}
type OpenAIContentPart = OpenAITextPart | OpenAIImagePart | OpenAIFilePart

type OpenAIMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string | OpenAIContentPart[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isInlineUrl = (value: string) => /^(?:data:|https?:\/\/)/i.test(value)

const toFilePart = ({ type, source }: FileBlockParam): OpenAIImagePart | OpenAIFilePart => {
  if (type === 'image' && isInlineUrl(source.file_id)) {
    return { type: 'image_url', image_url: { url: source.file_id } }
  }
  return {
    type: 'file',
    file: source.file_id.startsWith('data:')
      ? {
          file_data: source.file_id,
          ...(source.filename ? { filename: source.filename } : {}),
        }
      : { file_id: source.file_id },
  }
}

const toOpenAIMessage = (message: MessageParam): OpenAIMessage | null => {
  if (message.role === 'latest_reminder') {
    return {
      role: 'system',
      content: `Current context (date, weekday, location, platform, language): ${message.content}`,
    }
  }
  if (message.role === 'assistant') {
    const content = message.content
      .map((block) => (block.type === 'text' ? block.text : ''))
      .join('')
    return content ? { role: 'assistant', content } : null
  }
  if (typeof message.content === 'string') {
    return message.content ? { role: 'user', content: message.content } : null
  }
  const content = message.content.flatMap((block): OpenAIContentPart[] => {
    if (block.type === 'text') {
      return block.text ? [block] : []
    }
    return [toFilePart(block)]
  })
  return content.length > 0 ? { role: 'user', content } : null
}

/** Convert the app's internal request snapshot to the interoperable Chat Completions format. */
export const createChatCompletionRequest = (body: CreateMessageRequest) => ({
  model: body.model,
  messages: [
    ...(body.system ? [{ role: 'system' as const, content: body.system }] : []),
    ...body.messages.flatMap((message) => {
      const converted = toOpenAIMessage(message)
      return converted ? [converted] : []
    }),
  ],
  stream: true,
})

export type OpenAIStreamChunk = {
  id: string
  model: string
  content: string
  reasoning: string
  finishReason: string | null
  usage?: MessageUsage
}

const readContent = (value: unknown): string => {
  if (typeof value === 'string') {
    return value
  }
  if (!Array.isArray(value)) {
    return ''
  }
  return value
    .map((part) => (isRecord(part) && typeof part.text === 'string' ? part.text : ''))
    .join('')
}

const readUsage = (value: unknown): MessageUsage | undefined => {
  if (
    !isRecord(value) ||
    typeof value.prompt_tokens !== 'number' ||
    typeof value.completion_tokens !== 'number'
  ) {
    return undefined
  }
  const cached = isRecord(value.prompt_tokens_details)
    ? value.prompt_tokens_details.cached_tokens
    : 0
  return {
    input_tokens: value.prompt_tokens,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: typeof cached === 'number' ? cached : 0,
    output_tokens: value.completion_tokens,
  }
}

/** Accept standard chunks plus reasoning_content/reasoning emitted by common compatible providers. */
export const readChatCompletionChunk = (value: unknown): OpenAIStreamChunk | null => {
  if (!isRecord(value)) {
    return null
  }
  const choices = Array.isArray(value.choices) ? value.choices : []
  const first = choices.find(isRecord)
  const delta = first && isRecord(first.delta) ? first.delta : {}
  const reasoning = isRecord(delta)
    ? [delta.reasoning_content, delta.reasoning].find((item) => typeof item === 'string')
    : undefined
  return {
    id: typeof value.id === 'string' ? value.id : '',
    model: typeof value.model === 'string' ? value.model : '',
    content: readContent(isRecord(delta) ? delta.content : undefined),
    reasoning: typeof reasoning === 'string' ? reasoning : '',
    finishReason: first && typeof first.finish_reason === 'string' ? first.finish_reason : null,
    usage: readUsage(value.usage),
  }
}

export const toStopReason = (finishReason: string): StopReason => {
  switch (finishReason) {
    case 'length':
      return 'max_tokens'
    case 'content_filter':
      return 'refusal'
    case 'tool_calls':
    case 'function_call':
      return 'tool_use'
    default:
      return 'end_turn'
  }
}
