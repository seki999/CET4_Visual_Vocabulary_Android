# CET-4 Visual Vocabulary Android

基于 [cet4-visual-vocabulary](https://github.com/seki999/cet4-visual-vocabulary) 构建的独立 Android 离线词汇学习应用，复用并扩展了 [TOEIC_Visual_Vocabulary_Android](https://github.com/seki999/TOEIC_Visual_Vocabulary_Android) 的原生后台朗读架构，支持 Android 手机与平板电脑完全离线学习、六维记忆训练、3D 动态可视化讲解及锁屏后台连续朗读。

## 应用标识与隔离

- **App 名称**：`CET-4 Visual Vocabulary`
- **applicationId / 包名**：`com.seki999.cet4visualvocabulary`
- **独立应用图标**：深翠绿 + 暖金「4」书本矢量自适应图标（与 TOEIC Android 应用完全区分）
- **独立存储命名空间**：
  - 主阅读器设置：`cet4-android-settings-v1`
  - 六维学习进度与朗读配置：`cet4-android-learning-v1`
  - 3D 动态可视化偏好：`cet4-android-visual-v1`
  - 练习录音 IndexedDB：`cet4-android-recordings-v1`
  - 原生 SharedPreferences：`cet4_playback`
  - 通知渠道：`cet4_reading`
- **并行共存**：可与 `com.seki999.toeicvisualvocabulary` 同时安装、独立运行，互不干扰。

## 核心功能

1. **完全离线学习**：内置全部 List 词库 JSON、全部单词图片、六维记忆脚本、扩展学习数据、3D 可视化场景 JSON、Three.js 及 D3 依赖；默认**不申请 `INTERNET` 权限**。
2. **原生后台连续朗读**：
   - 基于 Kotlin `PlaybackService`（Foreground Service + `MediaSession` + `AudioFocus` + `PARTIAL_WAKE_LOCK` + `ACTION_AUDIO_BECOMING_NOISY`）
   - 默认英语语速 `0.8×`、中文语速 `1.2×`，支持英式/美式英语、独立语速/音调/音量、离线语音包检测与系统 TTS 设置直达
   - 默认六字段朗读顺序：`英语单词 → 中文释义 → 英语固定搭配 → 固定搭配中文 → 英语例句 → 例句中文`
   - 自动跳过国际音标与词性，支持过滤括号内不需要朗读的内容
   - 支持单字循环、单 List 循环、多 List 连续循环、字段/单词重复、字段/单词间隔、锁屏后台朗读、通知栏控制、蓝牙耳机控制、拔耳机自动暂停、播放时屏幕常亮
3. **全学习模块统一原生连续播放**：
   - 声音记忆（Listening Memory）
   - 朗读记忆（Speaking Practice）
   - 词根词缀记忆（Word Roots 文本朗读）
   - **3D 动态可视化记忆（Three.js 3D 场景 + D3 关系/流程图 + 记忆宫殿 + 镜头自动聚焦 + 实时字幕高亮）**
   - 对话记忆（Dialogue Learning）
   - 多场景记忆（七场景记忆 + 原有图文场景与理解测试）
   - 综合实战练习与模拟考试（Practice Quiz）
   - 所有模块共用唯一原生 `PlaybackService`，切换页面或旋转屏幕不会产生重复朗读。
4. **手机与平板优化**：
   - 横竖屏自适应、沉浸式全屏隐藏系统栏、大字号与图文比例调节、可自动隐藏/手动隐藏播放控制栏、单词切换过渡动画
   - 3D 场景支持单指拖动旋转、双指缩放、点击物体查看说明；页面不可见时自动停止渲染循环节省电量；支持低功耗 3D 模式与 2D 节能降级视图，且 3D 加载异常绝不影响常规图文词汇学习。

## 快速开始

### 一键构建与验证（Windows PowerShell）

```powershell
.\build-android.ps1
```

如已安装依赖，可跳过 `npm ci`：

```powershell
.\build-android.ps1 -SkipInstall
```

输出产物：
- `release/cet4-visual-vocabulary-Android-debug.apk`
- `release/SHA256.txt`

### 从 CET-4 Web 仓库同步最新词库与资源

当上游 [cet4-visual-vocabulary](https://github.com/seki999/cet4-visual-vocabulary) `main` 分支新增 List、图片、六维记忆脚本或 3D 可视化场景时：

```powershell
# 优先从本地同级 ../cet4-visual-vocabulary 同步，若不存在则自动拉取 GitHub main 分支
.\sync-from-web.ps1

# 或显式指定远程/本地来源
.\sync-from-web.ps1 -Source "https://github.com/seki999/cet4-visual-vocabulary.git" -Branch "main"
```

同步脚本会：
1. 仅同步 `public/data/` 与 `public/images/`，**绝不覆盖** `android/` 原生代码、签名配置与用户学习进度；
2. 记录来源 commit SHA 与变更统计至 `public/data/sync-meta.json`；
3. 自动执行 `scripts/validate-resources.mjs` 完整校验全部词库、图片、六维记忆与 3D 数据。

同步完成后直接运行 `.\build-android.ps1` 即可生成新版 APK，覆盖安装时保留用户学习进度和设置。

## 相关文档

- [MIGRATION.md](./MIGRATION.md)：TOEIC Android 技术方案分析、Web 与 Android 功能对照表、架构设计及不适用移动端的功能说明
- [TESTING.md](./TESTING.md)：自动化测试结果、APK 校验记录及真机验收矩阵（严格区分已验证与未验证项）
