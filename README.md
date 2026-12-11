# chat-demo

English | [简体中文](README.zh-CN.md)

A static chat app for OpenAI-compatible APIs. No application backend is required: the browser connects directly to the API service configured by each user.

You can [try the app online](https://deepseek-ai.github.io/chat-demo/) or download the archive from [Releases](https://github.com/deepseek-ai/deepseek-chat-demo/releases), extract it, and double-click `index.html` to use it locally without installation or a build. Before your first chat, open Settings → Data and enter the provider's Base URL and API key, then open Settings → Models to fetch and select a model.

## Getting started

Install Node.js 22.12+ and pnpm, then run:

```sh
git clone https://github.com/deepseek-ai/chat-demo.git
cd chat-demo
pnpm install
pnpm dev
```

Open http://localhost:8090.

To build the static site:

```sh
pnpm build
```

The output is written to `dist/`. Deploy it to a static web server or open `dist/index.html` directly. Opening the file directly requires browser support for storage on `file://` pages and an API service that permits their cross-origin requests.

## Features

- Configurable OpenAI-compatible Base URL and API key; fetch a provider's model catalog and choose the models exposed in chat.
- Multiple conversations with automatic titles, renaming, and deletion; edit prompts, regenerate replies, and switch between message branches.
- Streaming replies, deep thinking, smart search, link reading, and source citations; stop generation or continue eligible replies.
- Upload, paste, or drag and drop attachments; use voice input and read replies aloud. A live audio spectrum appears in the first row of the input area while recording on mobile.
- Markdown, syntax highlighting, KaTeX math, and Mermaid diagrams.
- Simplified Chinese and English, light and dark themes, mobile layouts, location settings, and chat history import and export.

## Data and storage

Your Base URL, API key, selected models, and other settings are stored in the browser's localStorage. Conversations and original attachments are stored in IndexedDB. Local data is isolated by browser profile and site origin. Sending messages, uploading attachments, and using speech features sends the relevant content to the configured API service.

History import and export in Settings use ZIP archives. After confirmation and successful validation, importing replaces all local conversations and attachments. Exports include conversations and locally available original images, but exclude API keys, settings, and original non-image attachments. See the [history import/export documentation (Chinese)](src/services/chat/history/README.md) for the archive format and preservation details.

Settings → Data → Delete all chats clears all local conversations, original attachments, and unsent drafts after confirmation. It stops ongoing replies and returns to a new chat. Your API key and settings are preserved; files already uploaded to the API service are not deleted.

## GitHub Pages and direct API calls

The built app can be hosted on GitHub Pages and can make API calls directly from each visitor's browser. The browser is the client, however—not an application backend hosted on the user's machine—and the API provider must allow the GitHub Pages origin through CORS. Preflight requests must allow `POST`, `Authorization`, and `Content-Type`, and the provider must return an HTTPS response with a valid certificate.

The Base URL is the API root including any path required by the provider, such as `https://api.openai.com/v1` or `https://openrouter.ai/api/v1`. The app requests `<base URL>/models` and `<base URL>/chat/completions`.

GitHub Pages cannot add CORS headers to the provider or protect a shared API key. If a provider does not support browser CORS, use a separate HTTPS proxy or serverless backend. An HTTPS GitHub Pages site also cannot call a plain-HTTP or local-network endpoint because browsers block mixed content and may apply private-network-access restrictions.

## Development

| Command       | Description                  |
| ------------- | ---------------------------- |
| `pnpm dev`    | Start the development server |
| `pnpm build`  | Build into `dist/`           |
| `pnpm type`   | Run TypeScript type checks   |
| `pnpm lint`   | Lint with oxlint             |
| `pnpm format` | Format with oxfmt            |

[rspack.config.ts](rspack.config.ts) uses `https://api.deepseek.com/v1` as the initial Base URL. Use `createConfig({ apiOrigin, devServer })` to customize that default and the development server proxy; users can then change the Base URL in Settings.

Chat uses OpenAI-compatible Chat Completions streaming. Model discovery uses `GET /models`, and only models selected in Settings appear in the chat model menu. Provider-specific features such as web search, server-side reasoning controls, attachment parsing, and speech depend on the selected provider's capabilities; unsupported endpoints should be used for text chat only.

```text
src/
  app/                 Application layout, themes, and global styles
  components/          Chat, settings, Markdown, and other UI components
  i18n/                English and Chinese translations
  services/
    api/               API requests, SSE, and protocol types
    chat/              Conversations, message branches, storage, and history import/export
    markdown/          Markdown parsing, syntax highlighting, and diagrams
    speech/            Audio recording and read-aloud playback
  utils/               Shared utilities
```

## License

[MIT](LICENSE). The build copies the license to `dist/LICENSE`; include it when distributing the app. Third-party dependencies are subject to their own licenses.
