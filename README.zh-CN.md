# chat-demo

[English](README.md) | 简体中文

面向 OpenAI 兼容接口的静态聊天应用。无需应用后端，浏览器直接请求每位用户配置的 API 服务。

点击 [在线体验](https://deepseek-ai.github.io/chat-demo/) 即可使用，也可以前往 [Releases](https://github.com/deepseek-ai/deepseek-chat-demo/releases) 下载压缩包，解压后双击 `index.html` 在本地使用，无需安装或构建。首次聊天前，请在“设置 → 数据管理”中填写服务商的 Base URL 和 API Key，再到“设置 → 模型”中获取并选择模型。

## 运行

准备 Node.js 22.12+ 和 pnpm：

```sh
git clone https://github.com/deepseek-ai/chat-demo.git
cd chat-demo
pnpm install
pnpm dev
```

打开 http://localhost:8090 。

生成静态产物：

```sh
pnpm build
```

产物位于 `dist/`，可部署到静态服务器，也可直接打开 `dist/index.html`。直接打开时，浏览器和 API 服务需允许 `file://` 页面的存储与跨域请求。

## 功能

- 可配置 OpenAI 兼容的 Base URL 和 API Key；获取服务商模型列表，并选择聊天中可用的模型。
- 多会话、自动标题、重命名与删除；编辑提问、重新生成和切换消息分支。
- 流式回答、深度思考、智能搜索、链接阅读与来源引用；支持停止和符合条件的继续生成。
- 附件上传、粘贴与拖拽，语音输入和回复朗读；移动端录音时输入框首行显示实时频谱。
- Markdown、代码高亮、KaTeX 公式和 Mermaid 图表。
- 简体中文与英文、浅色与深色主题、移动端布局、位置设置、历史导入导出。

## 数据

Base URL、API Key、已选模型和其他设置保存在浏览器 localStorage，会话及附件原件保存在 IndexedDB，本地数据按浏览器用户配置和站点源（origin）隔离。发送对话、上传附件和使用语音功能时，相应内容会提交给配置的 API 服务。

设置中的历史导入导出使用 ZIP 格式。导入会在确认并校验成功后替换全部本地会话和附件；导出包含会话与本地可用的图片原件，不包含 API Key、设置或非图片附件原件。格式与保留范围见[历史导入导出](src/services/chat/history/README.md)。

设置 → 数据管理 → 删除所有对话，会在确认后清空全部本地会话、附件原件和未发送的草稿，停止正在生成的回复并回到新对话。API Key 和其他设置保留，已上传到 API 服务的文件不受影响。

## GitHub Pages 与直接调用 API

构建后的应用可以部署到 GitHub Pages，并由每位访客的浏览器直接发起 API 请求。浏览器在这里是客户端，并不是部署在用户机器上的应用后端；API 服务商必须通过 CORS 允许 GitHub Pages 的站点源。预检请求需允许 `POST`、`Authorization` 和 `Content-Type`，服务商也必须返回证书有效的 HTTPS 响应。

Base URL 是包含服务商所需路径的 API 根地址，例如 `https://api.openai.com/v1` 或 `https://openrouter.ai/api/v1`。应用会请求 `<Base URL>/models` 和 `<Base URL>/chat/completions`。

GitHub Pages 无法替服务商添加 CORS 响应头，也无法保护共享的 API Key。如果服务商不支持浏览器 CORS，可以使用下方的原生应用、另建 HTTPS 代理或无服务器后端。HTTPS GitHub Pages 站点也不能调用普通 HTTP 或局域网接口，因为浏览器会拦截混合内容，并可能应用私有网络访问限制。

## 原生应用（Android APK / Linux AppImage）

同一套前端通过 [`src-tauri/`](src-tauri/) 中的 [Tauri 2](https://v2.tauri.app/) 打包。在原生壳中，模型发现、聊天流式响应和文件上传都改由 Tauri 的 Rust HTTP 客户端发起，不经过浏览器 `fetch`，因此不要求服务商提供 CORS 响应头。请求仍然从设备直接发往 Base URL，没有代理服务器，API Key 也保留在本地。原有的 `pnpm dev` / `pnpm build` 网页构建保持不变。

| 命令                  | 用途                                              |
| --------------------- | ------------------------------------------------- |
| `pnpm desktop:dev`    | 使用开发服务器运行桌面原生窗口                    |
| `pnpm appimage:build` | 构建 Linux `.AppImage`                            |
| `pnpm android:init`   | 在 `src-tauri/gen/` 生成 Android Studio 工程      |
| `pnpm android:dev`    | 在 Android 设备或模拟器上运行                     |
| `pnpm android:build`  | 构建可安装的 `.apk`                               |

本地构建前置条件：

- **Linux：** Rust（stable）、`libwebkit2gtk-4.1-dev`、`libgtk-3-dev`、`libayatana-appindicator3-dev`、`librsvg2-dev`、`patchelf`。AppImage 输出到 `src-tauri/target/release/bundle/appimage/`。
- **Android：** Android Studio（SDK + NDK 27）、JDK 21、Rust 及 Android Rust targets。先执行一次 `pnpm android:init`，再执行 `pnpm android:build`。APK 输出在 `src-tauri/gen/android/app/build/outputs/apk/` 下。若要发布正式签名的 APK，请按 [Tauri Android 签名文档](https://v2.tauri.app/distribute/sign/android/) 配置 keystore。
- Android 上普通 HTTP 的 Base URL 仍可能被系统限制，建议使用 HTTPS 接口。

[原生构建工作流](.github/workflows/build-native.yml) 需通过 **Actions → Build native apps → Run workflow** 手动触发。两项构建成功后，会创建标题为 **BYOK Chat**、标签为 `release` 的 GitHub Release，并把 AppImage 和 APK 作为附件上传，可直接在 Release 页面下载，本地无需安装 Rust 或 Android SDK。CI 生成的 APK 使用调试签名，可直接侧载安装；如需上架应用商店，请配置正式签名 keystore。


## 开发

| 命令          | 用途                |
| ------------- | ------------------- |
| `pnpm dev`    | 启动开发服务器      |
| `pnpm build`  | 构建到 `dist/`      |
| `pnpm type`   | TypeScript 类型检查 |
| `pnpm lint`   | oxlint 检查         |
| `pnpm format` | oxfmt 格式化        |
| `pnpm tauri`  | 运行 Tauri CLI      |

[rspack.config.ts](rspack.config.ts) 的初始 Base URL 为 `https://api.deepseek.com/v1`。`createConfig({ apiOrigin, devServer })` 支持自定义初始地址和开发服务器代理；用户随后可以在设置中修改 Base URL。

聊天使用 OpenAI 兼容的 Chat Completions 流式接口。模型发现使用 `GET /models`，只有设置中勾选的模型才会出现在聊天模型菜单中。联网搜索、服务端推理控制、附件解析和语音等能力取决于所选服务商；不支持这些扩展的接口应仅用于文本聊天。

```text
src/
  app/                 应用布局、主题与全局样式
  components/          聊天、设置、Markdown 等界面组件
  i18n/                中英文文案
  services/
    api/               API 请求、SSE 与协议类型
    chat/              会话、消息分支、本地存储与历史导入导出
    markdown/          Markdown 解析、代码高亮与图表
    speech/            录音与朗读
  utils/               通用工具
```

## 许可证

[MIT](LICENSE)。构建会将许可证复制到 `dist/LICENSE`，分发时请一并保留；第三方依赖遵循各自的许可证。
