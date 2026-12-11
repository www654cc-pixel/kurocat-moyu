# 上游 KuroCat 新功能吸收评估报告

- 日期：2026-12-07
- 对比基线：fork 点 `42c5490`（上游 v5.1.8）→ 上游 `upstream/main`（v5.2.1，领先 30 个提交）
- MoyuBox 当前：main `ef9a163` + 工作区未提交改动（已移植上游 #161/#212/#206/#204/#214/#237 等修复）
- 上游仓库：https://github.com/qianyiai/KuroCat（MIT，衍生版声明见 README）
- **2026-12-11 第二轮**：上游发布 v5.2.2 / v5.2.3（较 v5.2.1 领先 32 个提交，含两个 release squash）。第二轮评估见 **§8**；首轮 §1–§7 中钓鱼(v5.1.9)/编织(v5.2.0)/#218/#185/#212 已落地（见 `upstream-absorption-plan.md` 阶段 1–4，全部完成），衣橱广场(B)+奶蛙(C)仍暂缓。

## 0. 总体局面

| 维度 | 数据 |
| --- | --- |
| MoyuBox 自分叉点改动 | 12 个共享关键文件 ~6.1k 行（catEngine3d +2285、menuMain +1040、lib.rs +592、tauriBridge +743、main.ts ±804…） |
| 上游自分叉点改动 | 同口径 11 个文件 ~13.3k 行（lib.rs +2626、input_hook +3382、main.ts +2718、catEngine3d +3309…） |
| 冲突热点 | `main.ts`、`menuMain.ts`、`catEngine3d.ts`、`lib.rs`、`menu.html`、`config.rs` —— 双方都重度修改 |
| 移植方式 | 上游 v5.1.9 / v5.2.0 是 24k–37k 行的 squash 巨型提交，**无法 cherry-pick**，只能按文件手工移植 + 手工集成 |
| 2D 引擎 | MoyuBox 已 3D-only（`b0590b0`），上游功能中所有 2D 分支（~8k 行）天然不适用，吸收范围相应缩小 |
| 资产体积 | 上游 src/assets 共 0.77MB（含奶蛙 GLB ~0.6MB）；MoyuBox 2.58MB（自有素材更多） |

工作区未提交改动已吸收：#161（macOS 内存/IPC/休眠冻结）、#212（HID 泄漏，**game_detect.rs 平板探测一小块漏移植**）、#214（离屏恢复）、#206（65 键键帽气泡）、#204（修饰键重映射）、#237（菜单右键屏蔽）、重负载 66ms 采样分支（与上游 main 一致）。

## 1. 功能 A：桌面帆船钓鱼小游戏（v5.1.9）—— ⭐ 首推

### 玩法
- 猫在桌面场景钓鱼：3 场景（lotus 莲池 / boat 帆船 / ice 冰面）、4 种渔获（鸡腿 / 三文鱼 / 龙虾 / 皇冠）、收线两种模式（bar 拉杆 / wheel 转轮）、陪伴模式 / 手动模式。
- **规则模式：casual（无限甩杆）/ focus（防摸鱼模式）—— 500 次键盘+鼠标输入 = 1 次甩杆**，把真实工作输入转化为钓鱼进度，咬口等待 casual 10–15s、focus 6–10s。
- 渔获转化为零食原料（chicken / salmon / lobster 三味，接 `TREAT_FLAVORS` 喂猫体系）；皇冠解锁 +20 杆、金色鱼竿、渔获图鉴（dexCounts）。
- 杆数是有限资源：初始 5 杆，皇冠奖励 +20。

### 架构与依赖
- 前端 3D：`fishingDesktop.ts`（6127 行，场景+交互+UI 画布）、`fishingCatches3d.ts`（1830）、`fishingTypes.ts`（310）。**渲染在宠物主窗口内，不新增窗口**。
- 后端：`lib.rs` 4 个命令（`set_fishing_active` / `sync_fishing_state` / `get_fishing_state` / `fishing_command_from_menu`）+ AppState 2 字段（`fishing_active`、`fishing_snapshot`）+ Win7 ULW 捕获特例（`win7_layered::release_fishing_capture`）。状态经 `kuro-fishing-state` 事件下发。
- MoyuBox 前置依赖核查：`TaperTube3D` ✅ 已有、`TREAT_FLAVORS` ✅ 已有、i18n `t()/onLocaleChange` ✅ 已有；`customCharacterTypes` 仅 **type-only** 依赖（多角色适配用，纯猫场景可用极小 shim 或随移植带上类型文件）；`isNonCatBreedId`（catSkins）缺失，一行可补。
- 测试：`scripts/test-fishing-modes.mjs`（上游已带，可一并移植）。
- i18n：+11 keys × 9 语言。

### ⚠️ 命名冲突
MoyuBox 已有 `isFishing` 概念（`src/moyu.ts`：存钱罐/咖啡摆件的「摸鱼状态」，触发 forcedIdle + 睡眠眼罩）。与上游钓鱼小游戏是两回事，移植时注意 `fishing*` 命名与摸鱼状态的语义区分，避免菜单/设置项混淆。

### 工作量与价值
- **工作量：中偏大，约 3–5 人日。** 3D 代码本体依赖基本齐全、可近乎原样移植；主要成本在 main.ts / menuMain.ts / catEngine3d.ts 的集成（上游此功能在这三个文件分别 +865 / +656 / +667 行，而 MoyuBox 已重度改造这三个文件，须手工合并）+ 菜单 UI + i18n 九语。
- **价值：⭐⭐⭐⭐⭐。** 「focus 模式 = 一边干活一边摸鱼」与 MoyuBox「带薪摸鱼」品牌叙事天然契合；可把 MoyuBox 现有 `isFishing` 摸鱼状态升级成真实可玩玩法，并与零食/摆件体系联动。

## 2. 功能 B：皮肤&角色广场 / 衣橱系统（v5.2.0 + v5.2.1）

### 功能
- 衣橱窗口（新增 `wardrobe.html` 独立窗口 + `menuInlineWardrobe.ts` 菜单内嵌入口）：饰件槽位 headTop / face / neck / headset、皮肤导入导出（KC-xxxxx 短码 codec）、缩略图渲染、删除清理（#242 修复须一并吸收）。
- 广场开放角色 4 类：`parametric_cat` / `procedural_3d` / `sprite_2d` / `glb_3d`；广场默认地址 `https://kurocat.org/skins`（`open_plaza_url` 命令）。
- 后端 `src-tauri/src/wardrobe.rs` 1210 行：存储、import/apply/delete 皮肤、饰件 CRUD、缩略图存取。
- 前端 3D 部分 ≈ 7.5k 行：wardrobeParts3d（1742）、wardrobeAccessories（1871）、wardrobeCodec（652）、wardrobeMain（1710）、menuInlineWardrobe（960）、wardrobeTypes / ThumbRenderer / ThumbSvgs、plazaSeedPresets（326，离线兜底目录）、plazaCharacter3d（515）。2D 部分（wardrobeParts2d 2616 + plazaSprite2dRenderer 259）不适用。
- i18n：+60 keys × 9 语言；测试 `test-v520-features.mjs`、`test-name-tag-3d.mjs`。

### 工作量与价值
- **工作量：大，约 8–12 人日（3D-only 版）。** 这是一个完整子系统：后端 + 独立窗口 + 菜单内嵌 + 编解码格式 + 广场生态。MoyuBox 的 menu.html / menuMain.ts 已分别分叉 +575 / +1040 行，内嵌衣橱入口冲突严重；广场官方站点指向 kurocat.org，MoyuBox 需自建广场或退化为纯本地导入/导出模式。
- **价值：⭐⭐⭐。** UGC 生态是长期玩法，但需先决问题：
  1. 与 MoyuBox 现有「摆件风格包」（v1.2.2 prop style packs）定位重叠，需先理清产品边界；
  2. 社区皮肤内容的**授权模式**（类似 CC）需要明确，否则有合规风险；
  3. 依赖功能 C 的 GLB 底座（开放角色 glb_3d 类型）。

## 3. 功能 C：奶蛙（Naiwa）3D 角色（v5.2.0）

### 内容
- 角色适配框架：`customCharacterTypes.ts`（Character3DAdapter 接口）+ `glbCharacter3d.ts`（GLB 加载、骨骼 rig、双臂链、TwoBoneIK）+ `naiwaCharacter3d.ts`（102 行适配器）+ `naiwaDeskGlbDev.ts`（4139 行 GLB 桌面对象 rig）。
- 资产：`naiwa.glb` 470KB + 眼部贴图 ~130KB + 笑声 mp3 22KB + eyeShell.json。
- 本质：把引擎从「猫专用」泛化为「任意 3D 角色」——是广场 GLB 开放角色与钓鱼多角色适配的**底座**。

### 工作量与价值
- **工作量：大且风险高，约 5–8 人日 + 全量回归。** MoyuBox 的 catEngine3d.ts 已分叉 +2285 行（moyu skits、睡眠眼罩、摆件），引入适配器框架属引擎级重构，所有 moyu 特色功能都要回归验证。
- **价值：⭐⭐。** 第二角色丰富玩法，但 MoyuBox 品牌以猫为核心；且该框架的主要价值是支撑广场生态——若不做功能 B，单独做 C 的理由不强。**B 与 C 应捆绑决策。**

## 4. 功能 D：圣诞帽编织（v5.2.0）

### 内容
- `knittingState.ts`：猫在休息/睡眠时累计编织进度，**90 分钟解锁圣诞帽**；localStorage ~150B、30s 写节流、18 分钟单次会话上限（解锁后趣味编织）。
- `knitting3d.ts`（907 行）：自发光毛绒材质 shader（零贴图零灯光）+ 编织动画；2D 部分不适用。
- 集成点：挂在睡眠/doze skit 体系上，圣诞帽可作为饰件穿戴（与衣橱有交集，但可独立落地为「特殊帽子」）。

### 工作量与价值
- **工作量：小偏中，约 1.5–2.5 人日。** 自包含状态 + 独立 3D 组件，耦合低，只需在 MoyuBox 睡眠/skit 入口挂钩。
- **价值：⭐⭐⭐。** 长期陪伴感（时间累积解锁）；**当下 12 月，圣诞内容正应季**；与 MoyuBox 睡眠眼罩/doze skit 主题呼应。需决策：90 分钟数值是否沿用、圣诞元素是否常年可见。

## 5. 小项（建议直接吸收）

| 项 | 内容 | 规模 | 建议 |
| --- | --- | --- | --- |
| #218 OBS 眼睛锚点 | `obsEyeAnchor.ts` 152 行 + obsMain +47 + 测试；直播时对齐猫视线与摄像头方位（9 个锚点） | 0.5–1 人日 | ✅ MoyuBox 有 OBS 直播窗口（obs.html/obsMain.ts），契合度高 |
| #212 残留 | game_detect.rs 平板探测改用 `classify_hid_manager_open_result`（Karabiner 共存时平板不误判） | <0.5 人日 | ✅ 补全工作区已有移植 |
| #185 CAD 钩子链 | Windows：CAD 后启动时把 WH_KEYBOARD_LL 移回钩子链头（game_detect +195 / input_hook +37） | 1–2 人日 | ✅ MoyuBox 有 Windows 安装包，CAD 用户受益 |
| #211 悬停渐隐透明 | config `hover_fade_mode` + 引擎渐变 | 1–2 人日 | 🟡 体验优化，可选 |
| f098d84 handover 右扩 | macOS handover 舞台向右扩展（handover_stage +131 / macos_window +45） | 1 人日 | 🟡 视 handover 使用度 |
| #210/#208 Wayland | handover 基宽棘轮修复 + evdev | 1–2 人日 | 🟡 仅当继续维护 Linux/麒麟版 |

## 6. 明确不吸收

- **#199 键盘轴体音效**：上游自己已 revert（40958be）。
- **全部 2D 引擎相关**：catEngine.ts、cat2dMath.ts、wardrobeParts2d、fishingDesktop2d、fishing2dCrown、plazaSprite2dRenderer、dafeiyuRenderer、catNameTag2d 等（MoyuBox 已 3D-only）。
- **android/（Kotlin）与 src-kylin/（麒麟）**：MoyuBox 当前不维护这两端；若恢复麒麟版需另行评估（上游 src-kylin 已相当完整）。
- **README/docs/FUNDING/SEO 脚本/CODE_SIGNING_POLICY**：品牌与治理差异，仅参考不照搬。

## 7. 建议路线

1. **第一批（低风险立即收益）**：#212 残留 + #218 OBS 眼睛锚点 + #185 CAD 钩子链。与工作区现有修复一起提交，形成「上游修复同步」提交。
2. **第二批（主题契合）**：钓鱼小游戏（功能 A）——把 MoyuBox 的「摸鱼状态」升级为真实玩法，focus 模式即「带薪钓鱼」。
3. **第三批（应季）**：圣诞帽编织（功能 D），12 月内上线正应季。
4. **项目级决策（暂缓）**：衣橱广场（B）+ 奶蛙（C）捆绑评估——先定产品定位（自持玩法 vs UGC 生态）与内容授权模式，再决定是否投入 ~15–20 人日。

## 8. 第二轮吸收评估（2026-12-11，上游 v5.2.2 / v5.2.3）

- 对比基线：上轮基线 `upstream/main` v5.2.1 → 现 `upstream/main` v5.2.3（领先 32 个提交）
- MoyuBox 当前：main `9c3b691`（v1.2.7）
- 上轮执行状态：钓鱼(v5.1.9)、圣诞帽编织(v5.2.0)、#218/#185/#212 已吸收（`upstream-absorption-plan.md` 阶段 1–4 全部完成）；衣橱广场(B)+奶蛙(C)仍暂缓
- 关键前提不变：MoyuBox 已 3D-only、不维护 Kylin/Android、CI 只出 Windows/macOS 包 → 上游所有 2D/Kylin/Android/Linux 分支天然不适用

### 8.0 本轮新增概览

- **v5.2.2**（`56293a5`，~11.3k 行）：社区饰品、持久化进度、AI 思考与用量气泡、可折叠更新说明。
- **v5.2.3**（`43dfe20`，~13.2k 行）：开放技能广场、CNB 镜像容灾、广场角色零脱手、Xbox/大麦鱼手柄与菜单打磨。
- 两个 release 的大头仍压在暂缓的 wardrobe/plaza/Naiwa/2D/Kylin/Android 子系统上；可独立摘出的见下表。

### 8.1 决策表

| 更新项 | 内容 | 对 MoyuBox 适用性 | 工作量 | 建议 |
| --- | --- | --- | --- | --- |
| **#257 OpenCode v2.x**（`43c9f69`） | OpenCode 桥接插件升级，兼容 v2.x 并保留 v1.x（共享状态机） | ✅ `mcp.rs` 的 `moyubox.js` 桥接是 v1.x-only，OpenCode v2 用户失灵 | 小，0.5–1 人日 | ⭐ 首推 |
| **AI 伙伴升级**：用量气泡(v5.2.2)+本地化(#254 `d8a0da8`) | 气泡状态 5→~28 种，新增花费/token/缓存命中率元信息，九语本地化 | ✅ `agentCompanion.ts` 自分叉点仅 +5 行，上游 +522 行可近乎干净套用 | 中，2–3 人日 | ⭐ 推荐（前端先行） |
| **持久化进度**（progress.rs，v5.2.2，1785 行） | 钓鱼/编织状态改由 Rust 侧 LevelDB 权威存储（含 snappy 解压） | 🟡 MoyuBox 用 localStorage 已可用；属耐久性/架构升级 | 中偏大，2–3 人日 | 🟡 可选 |
| **开放技能广场**（v5.2.3：skills.rs 767 + skills_image.rs 377 + menuInlineSkills 528 + skillHostMain 395 + skill-host.html） | 多源技能注册表（kurocat.org / cnb.cool / GitHub 镜像）+ 菜单内嵌 + skill host 窗口 | 🟡 全新市场子系统；镜像指向官方域名，需自建或退化为纯本地 | 大，5–8 人日 | 🟡 产品决策，与 B/C 捆绑 |
| **Xbox 手柄打磨**（v5.2.3，gamepad.rs +392） | Xbox USB+蓝牙同连仲裁(#261)、xusb22.sys 合并 Z 扳机轴拆分 | 🟡 仅 benefit 用 Xbox 手柄者；MoyuBox gamepad.rs 已分叉 | 中偏大 | 🟡 可选 |
| #258 Wayland+虚拟摇杆（`b161797`） | Linux Wayland 输入授权、过滤虚拟鼠标 js0..3 | ❌ 不出 Linux 包 | — | 跳过 |
| 广场角色脱手修复（`eedf610`/`0c0abf2`/`753b3e7`） | plazaCharacter3d 肩轴锁定、2D/GLB 手部脱手 | ❌ 无 plaza 角色文件 | — | 随 B 暂缓 |
| #611479d Kylin、CI Linux（`8e21b8f`/`4593a05`）、CI macOS runner（`3082979`） | 麒麟/CI 专属 | ❌ 不维护 | — | 跳过 |
| README/SEO/FUNDING/可折叠更新说明 | 品牌文案；更新说明弹窗 | ❌/🟡 品牌差异；MoyuBox 已有发布说明弹窗 | — | 仅参考 |

### 8.2 重点一：#257 OpenCode v2.x（最该先做）

- 现状核实：`src-tauri/src/mcp.rs` 的 `ensure_opencode_bridge_plugin` 生成 `export const MoyuBoxPlugin = async () => ({...hooks})`，是 OpenCode **v1.x** 格式（异步默认导出返回 hooks 对象）。
- 缺口：OpenCode **v2.x** 要求 default export 带 `id` + `setup()/effect()`（返回 cleanup），v2 下我们的桥接**完全不触发**——AI 伙伴对 OpenCode v2 用户失效。
- 上游做法（`43c9f69`）：把 1.x（`default.server`）与 2.x（`default.setup`）收敛为共享状态机，兼容 OpenCode >=1.3.4 与 2.x，并明确提示 <=1.3.3 需升级。
- 移植注意：保留 MoyuBox 的 `moyubox.js` 文件名与品牌串，只搬 v2.x 状态机与版本探测逻辑；`lib.rs`/`src-kylin` 的少量联动按需（Kylin 可跳过）。
- 价值：补真实功能缺口，非锦上添花；风险低，改动集中在一个函数。

### 8.3 重点二：AI 伙伴升级（用量气泡 + #254 本地化）

- 可行性高：MoyuBox `src/agentCompanion.ts` 自分叉点仅 +5 行、`agentCompanionLabel.ts` +1 行，上游 v5.2.2 的 +522 行升级基本可干净替换；#254（`d8a0da8`）再叠加九语本地化。
- 内容：状态词表从 5 种（写代码/思考/等确认/完成/出错）扩到 ~28 种（含 running_command/researching/calling_tool/context_limit/awaiting_permission 等），并新增 `AgentUsageMeta`（cost/inputTokens/outputTokens/cacheRead/cacheWrite）→ 气泡第二行显示「¥0.0012 · cache 83% · 70.8k tok」。
- #254 机制：内置状态串以固定简中在线上流动（mcp.rs 解析器、DeepSeek/OpenCode 桥接插件、按教程配置的 agent），`localizeAgentStatusText` 把这些固定串当稳定 ID 在显示时翻译，自定义文本原样显示。
- ⚠️ 诚实的耦合点：完整体验需 `mcp.rs` 后端下发扩展后的状态词表，而 MoyuBox `mcp.rs` 已分叉（3505 行 vs 上游 4383 行），后端那块要手工合。**建议拆两步**：先做前端（干净、立刻见效、含本地化），后端状态扩展作为后续单独评估。
- 价值：与 MoyuBox「AI 伙伴/带薪摸鱼」叙事契合；用量（花费/token/缓存）信息对 AI 编码用户有实际意义。

### 8.4 明确跳过（本轮）

- 全部 2D/Kylin/Android/Linux 分支（#258 Wayland、`611479d` Kylin、CI Linux）——MoyuBox 不维护这些端。
- 广场角色脱手修复（`eedf610`/`0c0abf2`/`753b3e7`）——依赖 `plazaCharacter3d.ts`/`plazaSprite2dRenderer.ts`，随衣橱广场(B)一并暂缓。
- README/SEO/FUNDING——品牌差异，仅参考。

### 8.5 本轮建议路线

1. **第一批（低风险补缺口）**：#257 OpenCode v2.x。
2. **第二批（主题契合，前端先行）**：AI 伙伴用量气泡 + #254 九语本地化；mcp.rs 状态扩展视情况跟进。
3. **暂缓/产品决策**：持久化进度(progress.rs)、开放技能广场、Xbox 手柄打磨——与衣橱广场(B)+奶蛙(C)打包，待「自持玩法 vs UGC 生态」定位与内容授权模式确定后再评估。

## 附：冲突热点分叉规模（fork 点 → 各自 HEAD）

| 文件 | MoyuBox | 上游 |
| --- | --- | --- |
| src/main.ts | ±804 | +2718 |
| src/menuMain.ts | +1040 | +1054 |
| src/catEngine3d.ts | +2285 | +3309 |
| src/keyboard3d.ts | +451 | +399 |
| src/obsMain.ts | ±140 | ±124 |
| src-tauri/src/lib.rs | +592 | +2626 |
| src-tauri/src/config.rs | +77 | +110 |
| src-tauri/src/input_hook.rs | +308 | +3382 |
| menu.html | +575 | +1325 |

> 注：上游 input_hook/lib.rs 的大头（#161/#212 修复）工作区已移植，实际剩余冲突面小于表中数字。
## 9. 第三轮吸收执行记录（2026-12-11，用户拍板顺序后逐步做完）

- 方法：上游自 §8 评估后无新提交（HEAD `24ebb16`），改用**文件级 diff**（分叉点→上游 vs 分叉点→MoyuBox）挖 v5.2.2/v5.2.3 大 squash 的漏项。
- 新发现（§8 漏记）：**猫咪咖啡馆 catCafe**（v5.2.3，纯前端、蹭钓鱼命令通道）与 **考勤统计 activity_stats**（v5.2.3，键击/点击遥测）。
- 执行结果（四个独立提交，全部 cargo test / tsc / 标签测试通过）：
  - 阶段 5 `1755d94`：#257 OpenCode v2.x 桥接（v1.x/v2.x 共享状态机；实机验证桥接文件已生成 v2 格式）。
  - 阶段 6 `94d34d4`：catCafe 移植（5 前端文件 + main.ts/pet.html/pet.css/菜单/i18n 九语；引擎唯一缺口 `tailRadiusAt` 已抽方法补齐；运行时视觉冒烟待用户点按钮确认）。
  - 阶段 7 `30a8959`：activity_stats 移植 + 产品角度自定为「下班小票加一行今日键击 · 峰值时段」（不做独立面板）；input_hook 两处喂点；启动即开跟踪（上游绑技能系统，MoyuBox 无）。
  - 阶段 8 `1184407`：AI 用量气泡 + #254 九语本地化（agentCompanion 两文件整替换；mcp.rs usage 管线同批移植：事件 7 字段 + extract/sanitize/attach + parse wrapper；Eq derive 因 f64 移除）。
- 明确留后续：mcp.rs 后端状态词表扩展（前端 localizeAgentStatusText 对到达串做显示期翻译，已覆盖现有词表；词表扩展待需要时单独评估）。

### 9.1 广场皮肤（b 档）范围变更（2026-12-11，用户中途改主意）

- 原 b 档：移植饰品子系统 + 9 预设 + 「粘贴领养码」导入入口（用户去 kurocat.org 拿码）。
- 用户改主意：**不暴露上游领养码/网页**（"暴露我们是抄人家的"）→ 改为**批量做进系统**：9 个预设以 `builtin: true` 进内置猫列表，用户在角色选择器里直接挑；菜单不放粘贴码输入框。
- 饰品子系统照旧移植（wardrobeTypes/wardrobeAccessories/plazaSeedPresets/plazaCats + main.ts 挂载路径）；`wardrobeCodec.ts` 留在盘上但不接 UI（未来若要导入逃生口再接）。
- 猫列表合并走 `withPlazaCats()`（后端列表为准、广场猫追加），双窗口各自合并；导入存储（localStorage）保留但当前无 UI 入口。
- 冒烟验证（2026-12-11，build8）：`update_settings catBreed=midnight-witch-kuro` 被后端接受（cat_exists 放宽后），桌面截图确认**巫师帽渲染在 3D 舞台上**；验证后切回 ragdoll。
