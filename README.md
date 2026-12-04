<div align="center">

# MoyuBox · 摸鱼盲盒

**Designer-Toy Blind-Box 3D / 2D Desktop Pet & Local-First Paid-Slacking Companion**

**macOS (Universal · Apple Silicon & Intel) & Windows (x64)**

</div>

---

> **非官方衍生版声明**：本项目是基于开源项目 [qianyiai/KuroCat](https://github.com/qianyiai/KuroCat)（MIT License）二次开发的**第三方衍生版**，与 KuroCat 官方无隶属关系。上游官方渠道只有 [kurocat.org](https://kurocat.org/)、[qianyiai/KuroCat](https://github.com/qianyiai/KuroCat) 等（详见上游 `SECURITY.md`）。本项目使用独立品牌 **MoyuBox**，不会冒充上游发布。

## ✨ 特性亮点

- **潮玩盲盒精雕风（3D 立体 & 2D 经典双引擎）**
  - 内置 7 款可收集盲盒造型（经典黑猫、暖奶茶布偶、大橘、三花、奶牛、暹罗、英短蓝猫），支持「丝滑换班」过场动画与自定义 JSON 捏猫。
  - 哑光搪胶手办质感、棚拍三点光与柔影、7 种金属/滴胶工艺小鱼干名牌、电竞耳机智能切换与 4 口味猫条投喂。
- **纯离线「带薪摸鱼」账本 & 热敏小票战报**
  - 全本地离线计算日薪 / 时薪 / 秒薪与今日实时到账，支持一键切换「带薪摸鱼」戴眼罩喝拿铁姿态与「老板键隐蔽」秒级隐身，下班一键导出长图热敏小票战报。
- **盲盒拆箱新手指引**
  - 首次打开自动弹出 4 张互动式开箱图鉴卡片，支持现场试玩卖萌、戴眼罩摸鱼、3D/2D 切换与快捷键教学（macOS / Windows 自动适配）。
- **职场隐私守护 & AI 编程伴侣联动**
  - 检测到密码输入框瞬间举爪捂眼（防偷窥）、全局一键暂停监听（兼容全屏游戏 / 避免误触）、MCP + Hooks 实时伴侣联动。

---

## 📦 安装与更新

### Windows

- **安装版**：运行 `MoyuBox-x.y.z-x64-setup.exe`，按安装向导完成安装。
- **绿色便携版**：完整解压 `MoyuBox-x.y.z-x64-portable.zip`，进入 `MoyuBox` 文件夹并运行 `MoyuBox.exe`，无需安装。
- 便携版更新时完全退出旧版，再用新版文件夹替换旧文件夹；也可通过应用内更新使用专用的 `MoyuBox-x.y.z-windows-x64.exe` 主程序。
- 便携版与安装版的薪资、计时和设置均仅保存在当前用户的 `%APPDATA%\moyubox`，不会随 ZIP 更新被删除。需要 64 位 Windows 10/11 与 Microsoft Edge WebView2 Runtime（Windows 11 通常已自带）。

### macOS

当前自动构建使用 ad hoc 签名，**尚未进行 Apple Developer ID 签名与公证**。首次打开时 Gatekeeper 可能提示“Apple 无法验证 MoyuBox”。确认安装包来自本仓库后：

1. 点击“完成”，不要移到废纸篓。
2. 打开“系统设置 → 隐私与安全性”，在安全性提示中点击“仍要打开”。
3. 或将 `MoyuBox.app` 拖入“应用程序”后执行：

   ```bash
   xattr -dr com.apple.quarantine /Applications/MoyuBox.app
   open /Applications/MoyuBox.app
   ```

4. 按需要授予“辅助功能”和“输入监控”权限。

上述操作仅针对可信来源的构建。要彻底移除此提示，需要使用 Developer ID Application 证书签名并通过 Apple 公证；普通自签名证书只能稳定权限授权，不能替代 Apple 公证。

---

## 🔒 隐私说明

- 全局键盘 / 鼠标钩子仅用于驱动桌面动画与互动，**不记录按键内容、不写入磁盘、不上传网络**。
- 检测到密码输入框时，只在本地切换「捂眼」动画与暂停监听，不读取、不记录输入内容。
- 年薪、工时、摸鱼状态、设置与历史流水仅保存在本机用户目录，不做云同步。
- 应用无账号、无遥测、无广告，**默认不联网**；仅在手动点击「检查更新」或在设置中开启「自动检查更新」（默认关闭，可随时关闭）后，通过 HTTPS 连接 `moyu.wangchangyu.cn`（不可达时回退 GitHub Releases）校验签名清单与 SHA-256，不上传任何使用数据。
- Windows 安装说明：应用默认离线运行；仅当系统缺少 Microsoft Edge WebView2 Runtime 时，安装器会向微软官方地址下载运行时。macOS 安装包不涉及此下载。
- 官网在线试玩数据仅保存在浏览器 `localStorage`，不上传服务器；官网不使用第三方统计或广告脚本。详见[隐私说明](https://moyu.wangchangyu.cn/privacy.html)。

---

## 🛠 本地构建（macOS / Windows）

依赖：Node.js 22+、Rust stable 工具链。

```bash
npm install
npm run build
npm run tauri -- build
```

仅运行校验与测试：

```bash
npx tsc --noEmit && npm run build
cd src-tauri && cargo test
```

---

## 📄 作者、致谢与协议

- 作者：**王昶羽**（[`@www654cc-pixel`](https://github.com/www654cc-pixel)）
- 上游项目：本项目基于开源项目 [qianyiai/KuroCat](https://github.com/qianyiai/KuroCat)（MIT License）二次开发（Fork），保留其桌面猫渲染引擎与基础交互能力，并新增「带薪摸鱼」账本、桌面存钱罐/拿铁互动摆件、热敏小票战报、盲盒潮玩风格界面、开箱新手指引及老板键等功能。
- 第三方素材声明：仓库内保留的 `src/assets/dafeiyu/` 素材源自 MIT 开源项目 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（衍生自 [QCYTSN/dsh-dafeiyu](https://github.com/QCYTSN/dsh-dafeiyu)），详见 [`src/assets/dafeiyu/LICENSE-MIT.txt`](./src/assets/dafeiyu/LICENSE-MIT.txt)。
- 第三方组件与素材清单：详见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)（含 KuroCat、dsh-pet、three.js、Tauri 与官网字体）。
- 开源协议：[MIT License](./LICENSE)（完整保留上游 `KuroCat Contributors` 及本项目版权声明）
