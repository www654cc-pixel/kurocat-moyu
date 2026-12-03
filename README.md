<div align="center">

# MoyuBox · 摸鱼盲盒

**Pop Mart Designer-Toy 3D / 2D Desktop Pet & Pure-Offline Paid-Slacking Companion**

**macOS (Universal · Apple Silicon & Intel) & Windows (x64)**

</div>

---

## ✨ 特性亮点

- **潮玩盲盒精雕风（3D 立体 & 2D 经典双引擎）**
  - 内置 7 款可收集盲盒造型（经典黑猫、暖奶茶布偶、大橘、三花、奶牛、暹罗、大肥鱼），支持「丝滑换班」过场动画与自定义 JSON 捏猫。
  - 哑光搪胶手办质感、棚拍三点光与柔影、7 种金属/滴胶工艺小鱼干名牌、电竞耳机智能切换与 4 口味猫条投喂。
- **纯离线「带薪摸鱼」账本 & 热敏小票战报**
  - 全本地离线计算日薪 / 时薪 / 秒薪与今日实时到账，支持一键切换「带薪摸鱼」戴眼罩喝拿铁姿态与「老板键隐蔽」秒级隐身，下班一键导出长图热敏小票战报。
- **盲盒拆箱新手指引**
  - 首次打开自动弹出 4 张互动式开箱图鉴卡片，支持现场试玩卖萌、戴眼罩摸鱼、3D/2D 切换与快捷键教学（macOS / Windows 自动适配）。
- **职场隐私守护 & AI 编程伴侣联动**
  - 检测到密码输入框瞬间举爪捂眼（防偷窥）、全局一键暂停监听（防反作弊）、MCP + Hooks 实时伴侣联动。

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

## 📄 作者与协议

- 作者：**王昶羽**（[`@www654cc-pixel`](https://github.com/www654cc-pixel)）
- 开源协议：[MIT License](./LICENSE)
