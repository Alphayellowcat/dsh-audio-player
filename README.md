# 会话内音频播放器

这是 DeepSeek Harness（DSH）的可独立卸载插件，按 Codex 的音频体验工作：助手的 MP3 交付文件直接显示为消息里的播放器卡片；FLAC 等其他音频不在消息里生成播放器，只保留文件卡/链接，点击后在右侧文档预览栏打开独立播放器；另外也支持在右侧预览 MP4/M4V/WebM 视频。每个音频播放器有自己的 `<audio>`，不同音频可以同时播放。

## 安装到 DeepSeek Harness

**要求：DSH Desktop `0.3.0-rc.2`，或兼容的 `0.3.x` 桌面版。** 当前在 Windows 的 DSH Desktop `0.3.0-rc.2` 上实测；macOS 和 Web 版尚未实机验证。插件使用 DSH 内置的 `documentPreviews`、`workspaceFiles`、会话聊天与右侧栏组件，这些基础组件需要处于启用状态。

1. 下载本仓库：`git clone https://github.com/Alphayellowcat/dsh-audio-player.git`，或在 GitHub 页面选择 **Code → Download ZIP** 后解压。
2. 在 DSH Desktop 打开 **插件 → 添加插件**，选择包含 `package.json` 的仓库目录。
3. 确认插件「会话内音频播放器」已启用。无需 `npm install` 或构建，仓库里的 `client.js` 和 `index.js` 就是可直接运行的产物。

也可以让 DSH 里的 agent 调用 `plugin_manager` 的 `install_bundle`，把 `target` 指向这个仓库目录的绝对路径。

安装后，在会话中让助手通过 `present` 交付一个 MP3 文件即可看到内联播放器；MP3 链接/附件也会生成内联卡片。FLAC 等其他格式不显示内联卡，点击交付文件卡后从右侧打开播放器。`present` 交付的 MP4/WebM 视频同样点击文件卡后在右侧预览。

## 使用方式

### 交付音频的内联卡片

- 助手调用 `present` 交付的 **MP3** 文件（会话中的 `deliverables/presented` 事件）会在该轮末尾直接显示音频卡片；FLAC 等其他交付音频不会生成内联卡片，继续显示普通文件卡。
- 卡片显示文件名、格式标记、MIME、来源（交付音频）、播放/暂停、可拖动进度条、已播时间和总时长。
- 播放器直接把插件自己的本机 loopback HTTP 媒体 URL 作为 `<audio src>`：服务端返回普通带 `Content-Length` 的 `206` 字节范围响应，Chromium 因而把整个时长标记为可 seek。不预读完整文件，也不先拼 Blob。
- 每张卡片独立持有播放状态；多个文件可以同时播放。卡片上的「在预览栏打开」打开该文件的独立右侧播放器。

### 右侧音频预览

- 插件注册了音频文档预览器（`documentPreviews`，`loading: renderer`／`binaryExtensions`），通过同一个 loopback 媒体地址流式播放。点击交付文件的原生文件卡，或在音频卡片上点击「在预览栏打开」，会进入右侧的文档预览标签并渲染音频播放器。
- 右侧播放器是独立的 `<audio>` 实例，不会暂停、接管或复用消息里的播放器。
- 用户/助手消息里的 MP3 附件、正文中的 MP3 HTTP(S) 链接生成内联卡片；其他格式的链接仍在右侧打开独立播放器。
- 输入框上方原来的「本机音频」选择/拖放区已移除。

### 右侧视频预览

- 插件注册了视频文档预览器（`documentPreviews`，`loading: renderer`／`binaryExtensions`）来接管 `.mp4`、`.m4v`、`.webm`，同样直接用 loopback 媒体 URL 流式播放，不经过整文件 RPC 或 Blob。
- 点击交付的 MP4 视频文件卡，从右侧预览栏用浏览器原生 `<video controls>` 播放；支持全屏和进度拖动，具体取决于浏览器对视频编码的解码支持（常见 H.264/AAC MP4 可以播放）。
- 视频不生成内联卡片；只有音频的 MP3 才内联。

### 支持的格式

右侧音频预览支持 `aac`、`aif`、`aiff`、`amr`、`ape`、`caf`、`flac`、`m4a`、`m4b`、`mid`、`midi`、`mp2`、`mp3`、`mpga`、`oga`、`ogg`、`opus`、`wav`、`wave`、`weba`、`wma`；内联卡片仅对 `mp3` 启用。右侧视频预览支持 `mp4`、`m4v`、`webm`。实际能否解码取决于浏览器；没有可用时长或无法 seek 的流会显示 `--:--` 并禁用进度条。

## 本机保存的状态

- 会话内保存每个音频的播放进度与时长，刷新后按本机浏览器存储恢复；但**不恢复播放状态**。切走会话时播放器停止，切回来或页面刷新后保持暂停，停在保存的位置，需点击播放才继续。
- 播放器的 loopback 媒体地址在切换会话/重挂载时仍可按已保存的进度恢复，但不会自动继续播放。
- 状态只区分 DSH Web 来源下的会话 ID，不会跨浏览器或跨设备同步。

## 数据边界与卸载

- 交付音频、右侧音频预览和视频预览使用插件自己的只读 loopback HTTP 服务器：只绑定 `127.0.0.1` 的随机端口，每次启用生成随机 token；token 只通过 DSH 已认证的同源 `stream-info` 接口返回。`/file` 只接受音频/视频后缀，并通过该会话的 `workspaceFiles` 作用域读取。
- 媒体服务器使用普通 Node HTTP 响应（带 `Content-Length`），所以 Chromium 的可 seek 范围是完整时长。之前的 DSH `dsh-app` 协议转发会去掉 `Content-Length`，导致 `<audio>.seekable` 为 `[0,0]`。
- 用户/助手消息中的音频附件仍使用原 Host Range 路由；插件的 loopback 服务器和原 Host 路由都随插件卸载关闭。
- 消息内联卡片和音频文档预览不修改原文件，也不写入会话日志或模型上下文。
- 插件的 slot、locale、事件定义、文档预览注册、侧栏预览标签类型与点击监听都随插件上下文注销。

## 已知限制

- 交付音频和视频都直接从 loopback 流地址播放，首屏不需要等完整文件；拖动依赖浏览器的 Range 请求和服务端字节范围读取。视频仍取决于浏览器对编码的支持（H.264/AAC MP4 通常可以）。
- 每次插件启用/重载会生成新的本地随机端口，并自动清理旧服务器；DSH 的 CSP 或安全策略如果阻止连接 `127.0.0.1`，媒体将无法播放。
- 聊天中的音频链接按 URL 路径末端的音频后缀识别，远程服务器需要允许浏览器媒体请求；需要特殊鉴权或不能 Range 传输的链接可能无法播放或只能从头播放。
- 不解析 `<audio>` HTML、`data:`、`blob:` 自定义协议链接。
- 当前源码包完成构建与离线单元检查；实际 DSH 页面、浏览器媒体解码与外观由安装方在目标环境验证。

## 开发与检查

运行时不需要额外的 npm 依赖。`index.js` 是 Host ESM 入口；`src/client.js` 是浏览器 ModuleLoader 工厂源码，`npm run build` 生成自包含的 `client.js`。`npm test` 运行零依赖的 Node 单元检查，`npm run check` 检查清单、补丁、导出、图标和构建产物一致性。
