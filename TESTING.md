# 测试记录与真机验收清单

更新日期：2026-12-15（日本时间）。自动化验证与真机实测严格区分，本机无已连接 Android 设备或模拟器，所有真机项明确标注为「未验证（待真机）」。

## 1. 已执行的自动化检查与构建验证

| 检查项 | 命令 / 工具 | 结果 | 详情 |
|---|---|---|---|
| Web -> Android 同步 | `node scripts/sync-from-web.mjs` | **通过** | 源仓库 `cet4-visual-vocabulary` `main` commit `e5436a2afbcaa31db1bc8976c13931c4b3c2937e`，记录至 `public/data/sync-meta.json` |
| 离线资源完整性校验 | `npm run validate` | **通过** | `0` 错误、`0` 警告；共 `8` 个 List、`387` 个词条、`387` 张单词图片引用、`8` 份 `learning` JSON、`32` 份 `memory` 脚本、`8` 份 `visual` 3D JSON |
| TypeScript 类型检查 | `npm run typecheck` | **通过** | `tsc --noEmit` 0 错误 |
| ESLint 静态检查 | `npm run lint` | **通过** | 0 错误（仅 1 条原上游 `src/visual/registry.ts` `no-explicit-any` 警告） |
| 前端单元测试 | `npm test` (Vitest) | **通过** | 4 个测试文件、13 项全部通过（覆盖资源校验、存储命名空间隔离、默认语速 `EN=0.8/ZH=1.2`、六字段默认顺序、括号/音标过滤、六维解析、原生队列映射与 3D 场景构建） |
| 生产前端构建 | `npm run build` (Vite 6) | **通过** | 1679 模块转换，含 `three` 与 `d3` 独立分包 |
| Capacitor 同步 | `npx cap sync android` | **通过** | 前端构建产物与全部离线数据/图片同步至 Android `assets/public/` |
| Kotlin 原生单元测试 | `gradlew testDebugUnitTest` | **通过** | 13 项全部通过（`OfflineVoicePolicyTest`、`SpeechTextFilterTest`、`QueueCursorTest`、`CustomQueueCursorTest`、`PlaylistOrderTest`） |
| Android Lint | `gradlew lintDebug` | **通过** | 0 阻断错误，报告生成至 `android/app/build/reports/lint-results-debug.html` |
| Debug APK & 仪器测试包 | `gradlew assembleDebug assembleDebugAndroidTest` | **通过** | 应用 APK 与 `PlaybackLifecycleTest` 仪器测试 APK 均编译成功 |
| APK 内置资源逐文件验证 | `scripts/verify-apk.ps1` | **通过** | `445` 个离线文件（`manifest`、`sync-meta`、8 个 List、图片、`learning`、`memory`、`visual`）逐文件 SHA-256 与源码 100% 一致 |
| APK 清单与签名验证 | `aapt2 dump badging` + `apksigner verify` | **通过** | `package='com.seki999.cet4visualvocabulary'`、`versionCode=1`、`versionName=1.0.0`、`minSdk=26`、`targetSdk=35`、**无 `INTERNET` 权限**、Debug v2 签名有效 |

### 构建产物信息

- **最新版本**：`1.0.6`（`versionCode=7`）— 启用 Android 彻底沉浸全屏（隐藏顶部状态栏与底部导航栏、适配刘海屏并在恢复焦点时自动重隐），新增独立常驻全屏纯图片舞台（切词零闪烁、不露左边栏、预加载相邻图片、文字直接叠加在图片上、提供「铺满全屏 / 完整显示」「隐藏按钮」「退出全屏」）。
- **Debug APK 路径**：`release/cet4-visual-vocabulary-Android-debug.apk`
- **APK SHA-256**：`B6A4F3B03C8FD87BBE04C8C66E8D5683903BF0CC78B341038FD42A86898EF23B`（同步记录于 `release/SHA256.txt`）
- **调试签名证书 SHA-256**：`3da6d225c23c9f41ea2ca5dc4a18e41a07fc8142e872db07b69edfdbaa3dce49`

## 2. 未执行的真机验证（明确列为未验证）

本机执行 `adb devices` 结果为空（无已连接的 Android 手机/平板或模拟器）。因此以下真机验收项均**尚未在实体设备上实测**，需在真机安装后逐项验收：

| 验收项 | 操作与期望 | 状态 |
|---|---|---|
| 手机安装与启动 | 安装 Debug APK，冷启动进入主词库页面，独立翠绿「4」图标显示正常 | **未验证（待真机）** |
| 与 TOEIC Android App 并行共存 | 在已安装 `com.seki999.toeicvisualvocabulary` 的设备上安装本 APK，两者均可独立运行、设置和进度互不覆盖 | **未验证（待真机）** |
| 平板横屏/竖屏显示与沉浸全屏 | 平板横屏图文并列显示、大字号、全屏隐藏系统栏、隐藏/恢复播放控制栏 | **未验证（待真机）** |
| 飞行模式完全离线学习 | 开启飞行模式，切换全部 8 个 List、查看全部图片、打开六维记忆与 3D 页面无网络报错 | **未验证（待真机）** |
| 离线语音包检测与连续朗读 | 未装离线语音包时弹出明确提示并可跳转系统设置；安装英/中离线包后以 `EN 0.8× / ZH 1.2×` 连续朗读，不误读音标、词性与括号内容 | **未验证（待真机）** |
| 六维各学习模块独立连续播放 | 声音记忆、朗读记忆、词根词缀、对话记忆、七场景记忆、原有图文场景、综合实战均可独立连续播放及多 List 循环 | **未验证（待真机）** |
| 3D 模型及动态讲解同步 | 3D 页面自动聚焦当前讲解部件，字幕实时高亮与语音同步，触摸旋转/双指缩放正常，切后台停止渲染，低功耗 3D / 2D 降级可用 | **未验证（待真机）** |
| 切页与旋转防重复朗读 | 播放中切换模块或旋转横竖屏，绝不产生双重叠加朗读 | **未验证（待真机）** |
| 锁屏后台播放与持续 30 分钟 | 播放中按电源键锁屏，通知栏与蓝牙耳机控制正常，拔出耳机自动暂停，连续朗读至少 30 分钟不中断 | **未验证（待真机）** |
| 覆盖安装保留进度 | 提高 `APP_VERSION_CODE` 后使用同一签名覆盖安装，学习位置、设置、收藏与考试记录完整保留 | **未验证（待真机）** |
| 仪器生命周期测试执行 | 连接真机后执行 `.\gradlew.bat connectedDebugAndroidTest` 验证 `PlaybackLifecycleTest`（反复启停与 WakeLock 释放） | **未验证（待真机）** |

## 3. 真机安装与日志采集命令

```powershell
adb devices
adb install -r .\release\cet4-visual-vocabulary-Android-debug.apk
Set-Location android
.\gradlew.bat connectedDebugAndroidTest
```

采集服务、WakeLock 与 MediaSession 状态快照：

```powershell
New-Item -ItemType Directory -Force device-test-logs
adb shell dumpsys power > device-test-logs/power.txt
adb shell dumpsys activity services com.seki999.cet4visualvocabulary > device-test-logs/services.txt
adb shell dumpsys media_session > device-test-logs/media-session.txt
adb shell dumpsys audio > device-test-logs/audio.txt
adb logcat -d > device-test-logs/logcat.txt
```
