# 上游功能吸收执行计划

- 日期：2026-12-07
- 前置：工作区已提交的审计改动 `f1a3799`（上游 #161/#212/#206/#204/#214/#237 移植）
- 评估依据：`docs/upstream-feature-assessment.md`

## 阶段 1：小修复（低风险）

- [ ] 1a. #212 残留：`game_detect.rs` 平板探测改用 `classify_hid_manager_open_result`，Karabiner 共存时平板不误判（<0.5 人日）
- [ ] 1b. #185：Windows CAD 钩子链——`CadKeyboardRehookGuard`（game_detect.rs）+ input_hook.rs 集成，CAD 后启动时 WH_KEYBOARD_LL 移回链头（1–2 人日）
- [ ] 1c. #218：OBS 眼睛锚点——`obsEyeAnchor.ts`、obsMain 集成、config `obs_eye_anchor` 字段、i18n、`test-obs-eye-anchor.mjs` 接入 CI（0.5–1 人日）

验证：`npx tsc --noEmit`、`cargo test`、相关测试脚本、CI 工作流。

## 阶段 2：钓鱼小游戏（上游 v5.1.9，3D-only 移植）

- [ ] 2a. 核心 3D 文件：`fishingTypes.ts`、`fishingDesktop.ts`、`fishingCatches3d.ts`、 sail icon 资产；依赖 shim（`isNonCatBreedId`、character adapter 类型）
- [ ] 2b. 后端：lib.rs 命令（set_fishing_active / sync_fishing_state / get_fishing_state / fishing_command_from_menu）+ AppState 字段 + Win7 捕获特例
- [ ] 2c. 引擎集成：catEngine3d.ts 钓鱼状态钩子（注意与 MoyuBox `isFishing` 摸鱼状态的命名区分）
- [ ] 2d. 主窗口与菜单：main.ts 场景挂载、menuMain.ts 菜单命令、menu.html 入口
- [ ] 2e. i18n 九语 + `test-fishing-modes.mjs` 接入 CI

## 阶段 3：圣诞帽编织（上游 v5.2.0，应季）

- [ ] 3a. `knittingState.ts`（进度持久化）+ `knitting3d.ts`（毛绒 shader 圣诞帽）
- [ ] 3b. 睡眠/doze skit 挂钩 + 穿戴入口；90 分钟解锁数值沿用与否在提交说明中注明

## 阶段 4：独立审计

- [ ] 4a. reviewer 子代理独立审计阶段 1–3 全部改动
- [ ] 4b. 修复审计发现的问题并复验

## 暂缓（项目级决策）

- 衣橱广场（B）+ 奶蛙（C）：待产品定位（自持玩法 vs UGC 生态）与内容授权模式确定后再启动。