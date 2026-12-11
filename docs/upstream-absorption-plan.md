# 上游功能吸收执行计划

- 日期：2026-12-07
- 前置：工作区已提交的审计改动 `f1a3799`（上游 #161/#212/#206/#204/#214/#237 移植）
- 评估依据：`docs/upstream-feature-assessment.md`

## 阶段 1：小修复（低风险）

- [x] 1a. #212 残留：`game_detect.rs` 平板探测改用 `classify_hid_manager_open_result`（提交 13b341f）
- [x] 1b. #185：Windows CAD 钩子链——`CadKeyboardRehookGuard` + input_hook 集成（提交 694517d）
- [x] 1c. #218：OBS 眼睛锚点——obsEyeAnchor.ts、obsMain/catEngine3d/menu/MCP/config/i18n 九语、CI 接入（提交 cb8dcc7；原生托盘子菜单未移植，MoyuBox 托盘无 OBS 区）

验证：`npx tsc --noEmit`、`cargo test`、相关测试脚本、CI 工作流。

## 阶段 2：钓鱼小游戏（上游 v5.1.9，3D-only 移植）

- [x] 2a. 核心 3D 文件：`fishingTypes.ts`、`fishingDesktop.ts`、`fishingCatches3d.ts`、 sail icon 资产；依赖 shim（`isNonCatBreedId`、character adapter 类型）
- [x] 2b. 后端：lib.rs 命令（set_fishing_active / sync_fishing_state / get_fishing_state / fishing_command_from_menu）+ AppState 字段 + Win7 捕获特例
- [x] 2c. 引擎集成：catEngine3d.ts 钓鱼状态钩子（注意与 MoyuBox `isFishing` 摸鱼状态的命名区分）
- [x] 2d. 主窗口与菜单：main.ts 场景挂载、menuMain.ts 菜单命令、menu.html 入口
- [x] 2e. i18n 九语 + `test-fishing-modes.mjs` 接入 CI

## 阶段 3：圣诞帽编织（上游 v5.2.0，应季）— 提交 65387ad

- [x] 3a. `knittingState.ts`（进度持久化）+ `knitting3d.ts`（毛绒 shader 圣诞帽）
- [x] 3b. 睡眠/doze skit 挂钩 + 穿戴入口；90 分钟解锁数值沿用与否在提交说明中注明

## 阶段 4：独立审计

- [x] 4a. reviewer 子代理独立审计阶段 1–3 全部改动（无 P0；P1×2、P2×9）
- [x] 4b. 修复审计发现的问题并复验（提交 06b04c2：P1 全修 + P2-2/3/5/6/7/8/9c；P2-1 Win7 死胶水与 P2-9b 按上游一致性保留并记录）

## 暂缓（项目级决策）

- 衣橱广场（B）+ 奶蛙（C）：待产品定位（自持玩法 vs UGC 生态）与内容授权模式确定后再启动。
---

# 第三轮吸收计划（2026-12-11，评估见 upstream-feature-assessment.md §9）

前提：MoyuBox 3D-only、不维护 Kylin/Android/Linux；v5.2.2/v5.2.3 大 squash 中漏项经文件级 diff 挖出。
执行方式：用户已拍板顺序并授权逐步做完（2026-12-11）。每阶段独立提交，全部完成后总装构建+冒烟。

## 阶段 5：#257 OpenCode v2.x 桥接（上游 43c9f69）

- [x] 5a. `src-tauri/src/mcp.rs`：桥接插件生成升级——v1.x（`default.server`）与 v2.x（`default.setup` + `id`）共享状态机、版本探测（>=1.3.4 与 2.x；<=1.3.3 提示升级），保留 `moyubox.js` 文件名与 MoyuBox 品牌串
- [x] 5b. `cargo check` 通过；生成物人工核对（v1/v2 两种形态）

## 阶段 6：猫咪咖啡馆 catCafe（上游 v5.2.3）

- [x] 6a. 移植 5 个前端文件：`catCafeTypes.ts`、`catCafe3d.ts`、`catCafeAudio.ts`、`catCafeLatteArt.ts`、`catCafeDesktop.ts`
- [x] 6b. `fishingTypes.ts` 扩展 cafe-start/stop/toggle 动作；`main.ts` 接线（startCafeDesktop/stopCafeDesktop、事件 case、HUD 挂载）
- [x] 6c. `index.html` 加 cafe-hud-canvas / cafe-top-bar / cafe-latte-studio；`pet.css`/`style.css` 拷入咖啡馆样式
- [x] 6d. 菜单入口：menu.html + menuMain.ts `toggle-cafe`（guard 简化为猫品种判断，跳过广场皮肤判断）；入口文案九语 i18n；饮品名沿用上游内嵌中英
- [ ] 6e. 引擎 rig bridge 兼容验证（眼睛/耳朵/尾巴结构鸭子类型）；构建 + 运行冒烟（咖啡馆能开、能拉花）

## 阶段 7：考勤统计 activity_stats + 摸鱼战报（上游 v5.2.3）

- [x] 7a. 移植 `src-tauri/src/activity_stats.rs`（730 行，含 Win/mac 本地时钟）
- [x] 7b. `input_hook.rs` 两处喂点：record_key_press / record_mouse_click
- [x] 7c. `lib.rs`：mod 声明 + 命令注册（activity_get_day / get_history / clock_out / clear_clock_out / get_workday_config / set_workday_config）+ 下班提醒循环
- [x] 7d. 产品角度（自定）：数据接入现有下班小票体系——小票显示当日键击数/峰值时段/下班打卡时间；文案九语 i18n；不做独立面板（控制范围）

## 阶段 8：AI 伙伴用量气泡 + #254 本地化（上游 v5.2.2 + d8a0da8）

- [x] 8a. `agentCompanion.ts` / `agentCompanionLabel.ts` 按上游升级替换（MoyuBox 自分叉点仅 +5 行，预期干净）：状态词表 5→~28 种、AgentUsageMeta 气泡第二行、localizeAgentStatusText 九语
- [x] 8b. `mcp.rs` 后端状态词表扩展：视分叉规模决定同批做或留后续（上游 mcp.rs 4383 行 vs MoyuBox 3505 行，需手工合）
- [x] 8c. `scripts/test-agent-companion-label.mjs` 移植接入

## 阶段 9：总装收尾

- [ ] 9a.（进行中） `npm run tauri:build` 全量构建 + 安装 + 冒烟（咖啡馆/#257 桥接/考勤记录/AI 气泡）
- [ ] 9b. 评估文档补 §9（第三轮结论）+ 本计划勾选状态
- [ ] 9c. 按功能分 commit，向用户汇报
