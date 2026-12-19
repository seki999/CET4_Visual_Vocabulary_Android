# CET-4 Web 至 Android 迁移方案与功能对照

## 1. 上游来源与参考基线

- **CET-4 Web 源仓库**：`https://github.com/seki999/cet4-visual-vocabulary`（`main` 分支，基线 commit：`e5436a2afbcaa31db1bc8976c13931c4b3c2937e`；2026-12-19 词库同步至 commit：`501d1360b968f84b0a7ff9bafecac3fdc2463d00`，新增 76 词条与配图，总计 10 个 List / 463 词 / 463 张配图 / 10 份 learning / 40 份 memory / 10 份 visual）
- **TOEIC Android 参考仓库**：`https://github.com/seki999/TOEIC_Visual_Vocabulary_Android`（参考 commit：`f2be1ff`）
- **TOEIC Web 参考仓库**：`https://github.com/seki999/toeic-visual-vocabulary`
- 所有原仓库均保持只读未修改；当前项目在独立仓库 `CET4_Visual_Vocabulary_Android`（`main` 分支）中开发。

## 2. TOEIC 网页版迁移为 Android 版的技术方案分析

对 `TOEIC_Visual_Vocabulary_Android` 与 `toeic-visual-vocabulary` 的全面分析总结如下：

| 维度 | TOEIC Android 采用方案 | CET-4 Android 复用与增强 |
|---|---|---|
| 容器与构建 | Capacitor 6.2.2 + Vite 6 + React 19 + TypeScript 5.7 + Zustand 5 + Gradle 8.9 (AGP 8.7.2, Kotlin 1.9.25, minSdk 26, targetSdk 35) | 完全沿用并固定相同稳定工具链；增加 Three.js + D3 + React Router HashRouter 分包构建 |
| 原生朗读架构 | Kotlin `PlaybackService` 作为唯一播放器，配合 `QueueCursor`、`PlaylistOrder`、`OfflineVoicePolicy`、`PlaybackHub`、`VocabularyTTSPlugin` | 完整复用并扩展双模式引擎：`vocabulary` 模式（词库六字段）+ `queue` 模式（六维记忆与 3D 步骤队列），共享同一 TTS、MediaSession、AudioFocus、WakeLock 和前台通知 |
| 离线与权限策略 | 无 `INTERNET` 权限；`OfflineVoicePolicy` 拒绝在线语音包；全部 JSON 与图片打包在 `assets/public/` | 扩展打包全部 `data/`、`images/`、`learning/`、`memory/`、`visual/`，并通过 `verify-apk.ps1` 逐文件 SHA-256 校验与 `aapt2` 无 `INTERNET` 权限检查 |
| 生命周期与状态 | `MainActivity` 配置 `configChanges` 防旋转重建，Android 15 Edge-to-Edge WindowInsets，`FLAG_KEEP_SCREEN_ON`，单调 `revision` 快照 | 保留全部机制；增强返回键优先关闭弹窗/从学习子页返回；在 `PlaybackHub` 增加文件缓存队列避免 1MB Intent Binder 限制，并利用 API 26+ `onRangeStart` 实现 3D 实时字幕高亮 |
| 测试与 CI | Vitest + Kotlin JUnit + Android Lint + `PlaybackLifecycleTest` 仪器测试 + `build-android.ps1` + GitHub Actions `android.yml` | 完整继承并新增 `SpeechTextFilterTest`、`CustomQueueCursorTest`、六维解析测试、3D 引擎测试与 `sync-from-web` 同步工具 |

## 3. Web 版与 Android 版功能对照表

| 模块 / 功能 | CET-4 Web 版 | CET-4 Android 版 | 说明 |
|---|---|---|---|
| 主词汇列表与全部 List（List 01–08，387 词） | 支持 | **完整保留** | 动态读取 `manifest.json`，同步新 List 自动生效 |
| 全部单词图片（387 引用 / 离线内置） | 支持 | **完整保留** | 打包进 APK `assets/public/images/`，支持离线等比缩放 |
| 三种显示模式（图文 / 纯文字 / 纯图片） | 支持 | **完整保留** | 手机竖屏上下布局，平板横屏左右分栏 |
| 跨 List 实时单词搜索 | 支持 | **完整保留** | 侧边抽屉实时检索单词、释义与例句 |
| 图片全屏大图与放大细节 | 支持 | **完整保留** | 支持 Android 沉浸式隐藏系统栏与手势/按钮缩放 |
| 图片覆盖文字（字号、颜色、透明度、位置、音标、看图猜词） | 支持 | **完整保留** | 覆盖音标仅显示不朗读 |
| 词性显示（不干扰朗读） | 支持 | **完整保留** | 界面显示词性，TTS 仅朗读干净词义 |
| 词汇朗读（默认 EN 0.8× / ZH 1.2×，六字段顺序） | Web `speechSynthesis` | **升级为 Android 原生 TTS** | 前台服务、锁屏后台连续朗读、通知栏与蓝牙耳机控制 |
| 单字循环 / 单 List 循环 / 多 List 连续循环 | 支持 | **完整保留并增强** | 支持任意勾选多个 List 按词库顺序循环 |
| 过滤音标、词性与括号内容 | 部分支持 | **全面支持** | Kotlin `SpeechTextFilter` 与前端 `filterSpeech` 双向保证 |
| 六维记忆首页与学习报告（Dashboard / Report） | 支持 | **完整保留** | 到期复习、收藏、六维掌握度、JSON/ZIP 进度导入导出 |
| 声音记忆（Listening Memory） | Web TTS | **完整保留 + 原生连续播放** | 支持单词/单 List/多 List 原生后台连续朗读 |
| 朗读记忆（Speaking Practice） | Web TTS + 录音 | **完整保留 + 全列表连续播放** | 原生示范发音 + 本地录音/手动转写评价（IndexedDB 独立库） |
| 词根词缀记忆（Word Roots 文本朗读） | Web TTS | **完整保留 + 原生连续播放** | 自动连续讲解当前词并进入下一词，支持多 List 循环 |
| 3D 动态可视化记忆（Three.js + D3 + 记忆宫殿 + 测验） | Web TTS + WebGL | **完整保留 + 原生同步播放 + 移动端优化** | 朗读与 3D 镜头聚焦、动画节拍及字幕高亮同步；支持触摸旋转缩放、不可见停帧、低功耗 3D 与 2D 降级 |
| 对话记忆（Dialogue Learning） | Web TTS | **完整保留 + 原生连续播放** | 自动连续朗读全部单词搭配与双人情景对话 |
| 多场景记忆（七场景记忆 + 原有图文场景与理解测试） | Web TTS | **完整保留 + 原生连续播放** | 支持 7 场景筛选、快速定位、连续播放及理解测试 |
| 综合实战（Practice Quiz / 模拟考试） | 支持 | **完整保留 + 原生听力播放** | 保留题型筛选、计时模拟考、错题重练与朗读学习模式 |
| 进度与用户设置持久化 | `localStorage` | **完整保留（独立命名空间）** | 覆盖安装升级不丢失进度与设置，且与 TOEIC App 隔离 |
| 本地 Vite 编辑服务（保存到项目 / 图片上传 / 粘贴图片 / 导出修改 ZIP） | 仅本地开发模式 | **不带入移动端** | 仅用于开发者在 PC 端编辑仓库 JSON 与图片，不适用于只读离线 Android App；词库更新通过 `sync-from-web` 脚本完成 |
| Excel 词库导入脚本（Python） | 仓库构建脚本 | **保留在上游 Web 仓库** | Android 仓库通过 `sync-from-web.ps1` 直接同步上游生成并校验好的产物 |

## 4. 统一原生播放器防重复朗读机制

- `PlaybackService` 是全 App 唯一音频与 TTS 所有者，持有单一 `TextToSpeech`、`MediaSession`、`AudioFocusRequest`、`WakeLock` 与前台通知。
- `VocabularyTTSPlugin` 将自定义队列写入私有文件 `filesDir/native_queue.json` 再通知服务加载，避免 Android Binder 1MB `TransactionTooLargeException`。
- 任意模块触发播放都会递增 `generation` 令牌并调用 `invalidateSpeech()`，确保旧回调、旧定时器被彻底丢弃。
- 前端通过 `src/native.ts` 单例订阅原生快照（带单调递增 `revision`），路由切换、屏幕旋转或前后台切换都不会创建第二个播放器或触发重复朗读。
