export type PlatformKind = 'macos' | 'windows' | 'other';

export interface DownloadPackage {
  id: 'macos-dmg' | 'windows-setup' | 'windows-portable';
  platform: 'macos' | 'windows';
  title: string;
  subtitle: string;
  requirement: string;
  buttonLabel: string;
  url: string;
  recommendedLabel: string;
}

export interface ChangelogRelease {
  version: string;
  date: string;
  label: string;
  items: string[];
}

export interface ShowcaseCat {
  id: string;
  name: string;
  subtitle: string;
  coatHex: string;
  eyeHex: string;
  tagDefault: string;
}

/**
 * Self-hosted release configuration.
 * Place your packaged installers in `public/downloads/` or replace the URLs below before deploying.
 */
export const SITE_RELEASE_CONFIG = {
  version: '1.2.10',
  releaseDate: '2026-12-16',
  downloads: {
    macosDmg: './downloads/MoyuBox-macOS.dmg',
    windowsSetup: './downloads/MoyuBox-Windows-Setup.exe',
    windowsPortable: './downloads/MoyuBox-Windows-Portable.zip',
  },
} as const;

export const SHOWCASE_CATS: ShowcaseCat[] = [
  {
    id: 'british-blue',
    name: '英短蓝猫',
    subtitle: '绒面灰蓝 · 琥珀铜眼',
    coatHex: '#768292',
    eyeHex: '#f0b34c',
    tagDefault: '蓝胖',
  },
  {
    id: 'capybara',
    name: '卡皮巴拉',
    subtitle: '头顶橘子 · 情绪稳定',
    coatHex: '#a67b51',
    eyeHex: '#5c3a22',
    tagDefault: '卡皮',
  },
  {
    id: 'caodiniu',
    name: '草地牛',
    subtitle: '皱眉奶牛 · 严肃呆萌',
    coatHex: '#f6f4f0',
    eyeHex: '#202025',
    tagDefault: '草地牛',
  },
  {
    id: 'black',
    name: '小黑猫',
    subtitle: '哑光曜黑 · 荧光柠眼',
    coatHex: '#1c1d22',
    eyeHex: '#d4f044',
    tagDefault: 'Moyu',
  },
  {
    id: 'ragdoll',
    name: '布偶猫',
    subtitle: '奶油双色 · 冰蓝大眼',
    coatHex: '#efe7d8',
    eyeHex: '#7ac7ff',
    tagDefault: '朵朵',
  },
  {
    id: 'orange-tabby',
    name: '大橘猫',
    subtitle: '暖橘虎斑 · 蜜糖金眼',
    coatHex: '#f2a452',
    eyeHex: '#ffd369',
    tagDefault: '大橘',
  },
  {
    id: 'calico',
    name: '三花猫',
    subtitle: '乳白三花 · 青苹果眼',
    coatHex: '#f7efe3',
    eyeHex: '#9ed963',
    tagDefault: '花卷',
  },
  {
    id: 'tuxedo',
    name: '奶牛猫',
    subtitle: '燕尾礼服 · 翡翠绿眼',
    coatHex: '#23262e',
    eyeHex: '#8ce35e',
    tagDefault: '奥利奥',
  },
  {
    id: 'siamese',
    name: '暹罗猫',
    subtitle: '焦糖重点色 · 蓝宝石眼',
    coatHex: '#d8c3a5',
    eyeHex: '#68b7ff',
    tagDefault: '煤球',
  },
];

export function buildDefaultDownloadPackages(): DownloadPackage[] {
  const packages: DownloadPackage[] = [
    {
      id: 'macos-dmg',
      platform: 'macos',
      title: 'macOS 版',
      subtitle: '支持新款 M 芯片与旧款苹果电脑',
      requirement: 'macOS 10.15 及以上',
      buttonLabel: '下载 macOS 版',
      url: SITE_RELEASE_CONFIG.downloads.macosDmg,
      recommendedLabel: '当前设备推荐',
    },
    {
      id: 'windows-setup',
      platform: 'windows',
      title: 'Windows 安装版',
      subtitle: '双击安装，可设置开机自动出现',
      requirement: 'Windows 10 / 11',
      buttonLabel: '下载安装版',
      url: SITE_RELEASE_CONFIG.downloads.windowsSetup,
      recommendedLabel: '当前设备推荐',
    },
    {
      id: 'windows-portable',
      platform: 'windows',
      title: 'Windows 免安装版',
      subtitle: '解压打开即用，不留多余文件',
      requirement: 'Windows 10 / 11',
      buttonLabel: '下载压缩包',
      url: SITE_RELEASE_CONFIG.downloads.windowsPortable,
      recommendedLabel: '免安装便携',
    },
  ];
  return packages;
}

export function detectVisitorPlatform(userAgent: string, platformHint = ''): PlatformKind {
  const combined = `${platformHint} ${userAgent}`.toLowerCase();
  if (combined.includes('mac') || combined.includes('darwin')) return 'macos';
  if (combined.includes('win')) return 'windows';
  return 'other';
}

export const CHANGELOG_RELEASES: ChangelogRelease[] = [
  {
    version: 'v1.2.10',
    date: '2026.12.16',
    label: '最新版本',
    items: [
      '修复 macOS 应用内自动更新签名校验失败的问题（补全 codesign -R 规则表达式前缀），从 v1.2.10 起可正常一键自动升级重启',
      '新增 macOS 更新包下载实时进度百分比与体积显示，告别下载期间长时间静止等待',
      '修复菜单触发升级失败时错误被静默吞掉、气泡卡在「正在下载/正在校验」状态的问题，失败时自动展示原因与手动下载入口',
      '加固 macOS 换包脚本与签名打包权限：提前检测隔离目录/无写权限场景并修正 .app 包目录权限（注：已在 v1.2.8/v1.2.9 的 macOS 用户需本次手动下载 DMG 覆盖安装一次，原有权限与数据完整保留）',
    ],
  },
  {
    version: 'v1.2.9',
    date: '2026.12.14',
    label: '历史版本',
    items: [
      '小猫碎碎念气泡全面重排：自动避开眼睛、鼻子与帽子，窗口太窄时优雅移到头顶正上方悬浮，怎么摆都不挡脸',
      '新增 AI 状态「思考写代码中…」：AI 伙伴进入写代码阶段时小猫同步浮出新状态气泡，九种语言支持',
      '猫咪咖啡馆拉花升级：3D 拉花改为立体穹顶奶泡造型，制作过程可一键快进直接开始画拉花',
      '下班与发薪倒计时更精准：上班前显示「距上班」倒计时，下班庆祝仪式状态机重构，健康提醒与下班横幅自动避开小猫头部',
      'AI 连接修复包：WorkBuddy 与 CodeBuddy 配置路径分离（~/.workbuddy 与 ~/.codebuddy），回答 AI 提问后不再误响等待提示音，OpenCode 子代理不再被误判为提问，UTF-8 参数正确解析',
      '摸鱼统计日期校验收紧：严格按日历校验 ISO 日期，杜绝非法日期污染统计',
    ],
  },
  {
    version: 'v1.2.8',
    date: '2026.12.11',
    label: '历史版本',
    items: [
      '新增「猫咪咖啡馆」：钓鱼面板一键把桌面变成咖啡馆场景，小猫在店里营业，你的键鼠操作让店里热闹起来，按 Esc 或再点菜单即可退出，音量跟随系统设置实时变化',
      '9 只新伙伴进驻猫咪衣橱：星夜小巫师、贝雷帽学霸布偶、异瞳天使白猫、发芽奶牛小咪等自带女巫帽、贝雷帽、围巾等专属饰品，直接挑选即可换装',
      'AI 扩展重新上线：Claude Code、Codex、OpenCode 等 AI 伙伴可连接摸鱼盒切换猫咪、调整设置，同时兼容 OpenCode v1.x 与 v2.x',
      '新增 AI 用量气泡：AI 伙伴干活时，小猫在旁边浮出状态与用量气泡，九种语言同步支持',
      '下班小票新增「今日键击」统计：按键与鼠标点击次数登上小票，下班打卡当场生成摸鱼战绩',
      '修复 macOS 每次更新后重复索要「设备控制」权限的问题：改用稳定自签名，授权一次即可长期生效',
    ],
  },
  {
    version: 'v1.2.7',
    date: '2026.12.10',
    label: '历史版本',
    items: [
      '新增「宠物自言自语」三档频率调节：安静（仅互动说话）、正常（默认）、话痨（缩短冷却），互动设置与右键菜单随手切换',
      '安静模式下停止打字、发呆与摸鱼小剧场的自动气泡，仅保留摸头、戳鼻、待办完成与发薪等互动回应；切换至安静时立即收起当前闲聊气泡',
      '话痨模式下缩短自发闲聊与互动冷却时间，补齐九种语言界面文案并支持 MCP configure_pet 远程调节',
    ],
  },
  {
    version: 'v1.2.6',
    date: '2026.12.09',
    label: '历史版本',
    items: [
      '新增「今日清单」桌面便签座：桌角立起一张今日待办便签，实时显示完成进度，奶油画架 / 原木书桌 / 樱花便签 / 猫耳木架 / 赛博霓虹五种款式随摸鱼面板切换',
      '点击便签座即可随手记录待办：添加、勾选完成、置顶、就地修改、删除与一键清空已完成都在这张便签里，全部完成时猫咪会替你庆祝',
      '便签音效上线：勾选与添加都有细微的铅笔、铃铛反馈音，静音后同样安静',
      '新增宠物碎碎念：打盹、偷瞄、喝咖啡、打字、被摸头、被戳、发薪日与早晚时段等 13 种场景都会自言自语，每位伙伴还有专属台词',
      '碎碎念覆盖九种语言，每种约 220 句，并会记住最近说过的话，避免连续重复',
      '补齐西语、葡语、德语、俄语、日语、韩语、繁体中文的待办文案，九种语言界面保持一致',
      '优化便签座窗口交互：弹出清单时自动放大窗口保证可读，关闭后恢复原尺寸与穿透状态',
    ],
  },
  {
    version: 'v1.2.5',
    date: '2026.12.09',
    label: '历史版本',
    items: [
      '新伙伴卡皮巴拉与草地牛上线：桌面伙伴增至九位，卡皮巴拉头顶橘子情绪稳定，草地牛皱着眉陪你一起搬砖',
      '新增周报 / 月报小票：日报之外一键切换周期战报，本周本月累计到账、目标总薪、出勤连签与最佳摸鱼日一票看完',
      '新增战报物价换算：小票金额直接换算成冰美式、奶茶、疯狂星期四或盲盒，也能自定义自己的快乐物价',
      '新增「合法摸鱼」健康提醒：到点弹出喝水 / 护眼 / 拉伸气泡，可一键开始带薪休息或延后，健康与摸鱼两不误',
      '新增下班准点撤退仪式与发薪日倒计时：下班前 5 分钟提醒、到点彩带庆祝，存钱罐显示屏可切收益 / 下班 / 发薪日',
      '新增鼠标悬停渐隐穿透与更新说明弹窗：悬停时桌宠自动变淡让点击穿过，菜单「更新说明」随时回看每个版本改了什么',
      '优化 3D 渲染与窗口交互：细化卡皮巴拉、草地牛等新角色的神态比例，修复多屏与缩放下的穿透判定，并同步上游稳定性修复',
    ],
  },
  {
    version: 'v1.2.4',
    date: '2026.12.07',
    label: '历史版本',
    items: [
      '新增「摸鱼钓鱼」小游戏：猫咪随时开竿，休闲 / 防摸鱼双模式，防摸鱼模式下键鼠操作攒竿数、上钩更快',
      '休息时段猫咪会织圣诞帽：闲置一会儿它就掏出毛线开织，织好即可解锁帽子给猫咪戴上',
      '新增 OBS / 直播眼神锚点：猫咪放在角落悬浮窗里，视线也会朝向直播画面',
      '修复两处兼容问题：Windows 上 CAD / 三维大型软件在摸鱼盒之后启动时按键可能失灵；macOS 上 Karabiner 等改键软件运行时设备探测异常',
      '同步上游稳定性修复（macOS 内存与 IPC、输入设备健壮性、离屏恢复），并完成一轮独立代码审查修复',
    ],
  },
  {
    version: 'v1.2.3',
    date: '2026.12.04',
    label: '历史版本',
    items: [
      '「摸鱼小剧场」上线：打盹、掀眼罩偷瞄老板、举杯喝咖啡与梦话气泡随机轮播，九种语言说梦话',
      '新增 5 款眼罩（午夜好梦 / 樱花猫耳 / 奶油云朵 / 青蛙呱呱 / 赛博霓虹），松紧带真实环绕头侧，设置页与官网试玩均可切换',
      '桌面渲染统一为 3D 并移除 2D 切换，喝咖啡改为左爪伸爪握杯、举杯就口再放回；WebGL 不可用时给出明确提示',
      '默认眼神模式改为「看向光标」，视线更自然；修复官网试玩在窗口缩放时的显示问题，安装包附 MIT 许可证',
    ],
  },
  {
    version: 'v1.2.2',
    date: '2026.12.04',
    label: '历史版本',
    items: [
      '设置新增「自动检查更新」开关，默认关闭、不联网；手动或开启后检查时通过官网签名清单与 SHA-256 校验，下载后原地替换并自动重启，设置与摸鱼流水完整保留',
      '桌面存钱罐新增奶油萌猪 / 樱花粉猪 / 招财猫罐 / 鎏金招财 / 赛博金库 5 款造型，咖啡杯新增奶油陶杯 / 冰美式 / 抹茶茶碗 / 猫耳萌杯 / 极客保温杯 5 款，设置与官网试玩均可即时切换',
      '官网在线试玩支持切换咖啡杯与存钱罐款式，并同步「默认不联网、可选更新」的说明，明确只在检查更新时联网、不上传使用数据',
      '新增更新清单生成与校验工具及回归测试，发布包附带 Ed25519 签名清单，更新链路可自动验证',
    ],
  },
  {
    version: 'v1.2.1',
    date: '2026.12.03',
    label: '历史版本',
    items: [
      '官网新增「带薪摸鱼算薪引擎」专题介绍与实时互动算薪模拟器，透明展示日薪 / 时薪 / 秒薪公式、午休扣减、老板键隐蔽与 4 档小票段位',
      '官网首页实时预览小猫开放桌角存钱罐与冰拿铁互动摆件，支持直接点击切换摸鱼、查看并导出热敏小票，并与算薪模拟器实时联动',
      '补全 MIT 开源协议上游署名（KuroCat）与第三方素材声明，全面清理元信息与界面中的第三方商标词',
      '官网新增开源许可、隐私说明与第三方组件声明页，补充「非官方衍生版」声明，并将官网字体改为本地托管',
    ],
  },
  {
    version: 'v1.2.0',
    date: '2026.12.03',
    label: '历史版本',
    items: [
      '全新桌角实景小物件：3D / 2D 带实时金额屏的存钱罐与可点击冰拿铁咖啡杯，告别顶部遮挡浮窗',
      '轻点咖啡杯一键切换摸鱼状态，点击存钱罐直接查看今日小票或直达薪资设置',
      '修复 3D 模式下调大窗口缩放时猫咪被裁切与键盘比例失调的问题，缩放实时预览更顺滑',
      '系统托盘新增「薪资设置」直达入口，首次上手更省心',
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026.12.02',
    label: '历史版本',
    items: [
      '新增「英短蓝猫」，支持 3D / 2D 双形态与专属鱼牌',
      '移除「大肥鱼」，桌面全员回归 7 款纯正猫咪',
      '全新官网上线，支持在线试玩与一键下载',
    ],
  },
];
