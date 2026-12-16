import { CHANGELOG_RELEASES } from './websiteData';

export type WhatsNewCategory = 'new' | 'improve' | 'fix';

export interface WhatsNewHighlight {
  category: WhatsNewCategory;
  title: string;
  detail: string;
}

export interface WhatsNewQuickAction {
  tab: 'moyu' | 'looks' | 'interact';
  label: string;
}

export interface WhatsNewRelease {
  version: string;
  date: string;
  headline: string;
  summary: string;
  highlights: WhatsNewHighlight[];
  quickAction?: WhatsNewQuickAction;
  source: 'dynamic' | 'curated' | 'changelog' | 'fallback';
}

export interface PendingWhatsNewPayload {
  version: string;
  pubDate?: string | null;
  notes: string;
  releaseUrl?: string | null;
}

export interface WhatsNewDecisionInput {
  currentVersion: string;
  lastSeenVersion?: string | null;
  onboardingSeen: boolean;
  hasPendingTab?: boolean;
  dismissedThisSession?: boolean;
}

export interface ResolvedWhatsNewData {
  current: WhatsNewRelease;
  history: WhatsNewRelease[];
  releaseUrl?: string;
}

export function normalizeVersion(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^[vV]/, '');
}

export function parseSemver(raw: string | null | undefined): [number, number, number] | null {
  const clean = normalizeVersion(raw);
  if (!clean) return null;
  const parts = clean.split('.');
  if (parts.length !== 3) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isSafeInteger(n) || n < 0) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2]];
}

export function compareSemver(a: string | null | undefined, b: string | null | undefined): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

export function isVersionNewer(
  candidate: string | null | undefined,
  baseline: string | null | undefined,
): boolean {
  const pc = parseSemver(candidate);
  const pb = parseSemver(baseline);
  if (!pc || !pb) return false;
  return compareSemver(candidate, baseline) > 0;
}

export function shouldShowWhatsNew(input: WhatsNewDecisionInput): boolean {
  if (!input.onboardingSeen) return false;
  if (input.hasPendingTab || input.dismissedThisSession) return false;
  if (!parseSemver(input.currentVersion)) return false;
  const seenClean = normalizeVersion(input.lastSeenVersion);
  if (!seenClean) return true;
  if (!parseSemver(seenClean)) return true;
  return isVersionNewer(input.currentVersion, seenClean);
}

function stripMarkdownInline(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferHighlightCategory(text: string): WhatsNewCategory {
  const lower = text.toLowerCase();
  if (/(修复|修正|解决|排查|防|避免|fix|fixed|bug|crash|issue|resolve)/i.test(lower)) {
    return 'fix';
  }
  if (/(新增|上线|全新|推出|加入|支持|解锁|彩蛋|new\b|feat|add|added|launch|introduce)/i.test(lower)) {
    return 'new';
  }
  return 'improve';
}

function splitTitleAndDetail(clean: string): { title: string; detail: string } {
  const sepMatch = clean.match(/^([^:：—\-]{2,26})(?:[:：]|\s+[—-]\s+)(.+)$/);
  if (sepMatch) {
    const title = sepMatch[1].trim();
    const detail = sepMatch[2].trim();
    if (title.length >= 2 && detail.length >= 2) {
      return { title, detail };
    }
  }
  if (clean.length <= 24) {
    return { title: clean, detail: '' };
  }
  const commaIdx = clean.search(/[，,。;；]/);
  if (commaIdx >= 4 && commaIdx <= 22) {
    return {
      title: clean.slice(0, commaIdx).trim(),
      detail: clean.slice(commaIdx + 1).trim(),
    };
  }
  return { title: clean, detail: '' };
}

export function parseMarkdownReleaseNotes(rawNotes: string, maxItems = 6): WhatsNewHighlight[] {
  if (!rawNotes || typeof rawNotes !== 'string') return [];
  const results: WhatsNewHighlight[] = [];
  const seen = new Set<string>();
  let sectionCategory: WhatsNewCategory | null = null;

  for (const rawLine of rawNotes.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^#{1,4}\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#{1,4}\s+/, '').trim();
      if (/(修复|bug\s*fix|fixes)/i.test(heading)) sectionCategory = 'fix';
      else if (/(新增功能|新功能|新特性|features|highlights)/i.test(heading)) sectionCategory = 'new';
      else if (/(优化|改进|体验|improvements|polish|performance)/i.test(heading)) sectionCategory = 'improve';
      else sectionCategory = null;
      continue;
    }
    if (/^(sha256|md5|checksum|full changelog|https?:\/\/)/i.test(trimmed)) {
      continue;
    }
    const bulletMatch = trimmed.match(/^(?:[-*•·]|\d+[.)])\s+(.+)$/);
    const body = bulletMatch ? bulletMatch[1] : trimmed;
    const cleaned = stripMarkdownInline(body);
    if (cleaned.length < 4) continue;
    const dedupKey = cleaned.toLowerCase();
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const { title, detail } = splitTitleAndDetail(cleaned);
    const inferred = inferHighlightCategory(cleaned);
    const category =
      inferred === 'fix' || inferred === 'new'
        ? inferred
        : (sectionCategory ?? inferred);
    results.push({ category, title, detail });
    if (results.length >= maxItems) break;
  }

  return results;
}

function formatPubDate(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  const m = raw.trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (!m) return raw.trim().slice(0, 10);
  const mm = m[2].padStart(2, '0');
  const dd = m[3].padStart(2, '0');
  return `${m[1]}.${mm}.${dd}`;
}

function isChineseLocale(locale: string): boolean {
  return locale.toLowerCase().startsWith('zh');
}

const CURATED_ZH: Record<string, Omit<WhatsNewRelease, 'source'>> = {
  '1.2.10': {
    version: '1.2.10',
    date: '2026.12.16',
    headline: '修复 macOS 应用内自动更新',
    summary: '修复签名校验规则导致的 macOS 自动更新失败，加入实时下载进度百分比与明确的失败提示，从此一键升级不再卡住。',
    highlights: [
      {
        category: 'fix',
        title: '修复签名校验中止升级',
        detail: '补全 macOS codesign -R 规则表达式前缀，解决 v1.2.8 起应用内升级校验必败的问题；从 v1.2.10 起可正常一键自动升级。',
      },
      {
        category: 'new',
        title: '实时下载进度与失败提示',
        detail: 'macOS 下载更新包时实时显示百分比与已下载体积，失败时不再卡在「正在下载/校验」状态，自动弹出原因与手动下载入口。',
      },
      {
        category: 'improve',
        title: '换包与权限安全加固',
        detail: '升级前提前检查隔离目录与写入权限并修正 .app 包权限；已在 v1.2.8/v1.2.9 的用户本次手动覆盖安装一次后即可持续自动更新。',
      },
    ],
  },
  '1.2.9': {
    version: '1.2.9',
    date: '2026.12.14',
    headline: '气泡不挡脸，AI 状态更懂你',
    summary: '自言自语气泡智能避开小猫的脸蛋和帽子；AI 伙伴写代码时浮出「思考写代码中」新状态；咖啡馆拉花可一键直达。',
    quickAction: { tab: 'looks', label: '给小猫试新帽子' },
    highlights: [
      {
        category: 'improve',
        title: '气泡再也不挡脸',
        detail: '碎碎念气泡自动避开眼睛、鼻子和帽子；窗口太窄时优雅地移到头顶正上方，怎么摆都不挡小猫的脸。',
      },
      {
        category: 'new',
        title: 'AI 新状态：思考写代码中',
        detail: 'AI 伙伴进入写代码阶段时，小猫同步浮出「思考写代码中…」状态气泡，九种语言支持。',
      },
      {
        category: 'improve',
        title: '拉花直达与连接修复',
        detail: '咖啡馆拉花升级立体奶泡并支持一键快进直达拉花；修复 WorkBuddy/CodeBuddy 配置路径与答题后误响提示音等 AI 连接问题。',
      },
    ],
  },
  '1.2.8': {
    version: '1.2.8',
    date: '2026.12.11',
    headline: '咖啡馆、新伙伴与 AI 气泡',
    summary: '桌面开起猫咪咖啡馆，衣橱进驻 9 只新伙伴，AI 干活时小猫还会浮出状态气泡。',
    quickAction: { tab: 'looks', label: '去挑新猫' },
    highlights: [
      {
        category: 'new',
        title: '猫咪咖啡馆',
        detail: '钓鱼面板一键把桌面变成咖啡馆场景，键鼠操作让店里热闹起来，Esc 退出。',
      },
      {
        category: 'new',
        title: '9 只新伙伴与饰品',
        detail: '星夜小巫师、贝雷帽学霸布偶、异瞳天使白猫等自带女巫帽、贝雷帽与围巾，衣橱直接挑。',
      },
      {
        category: 'new',
        title: 'AI 用量气泡',
        detail: 'AI 伙伴干活时小猫浮出状态与用量气泡，兼容 OpenCode v1.x/v2.x，九种语言支持。',
      },
    ],
  },
  '1.2.7': {
    version: '1.2.7',
    date: '2026.12.10',
    headline: '碎碎念频率随心调',
    summary: '觉得小猫话太多或太安静？现在可以在安静、正常、话痨三档之间随时切换。',
    quickAction: { tab: 'interact', label: '去互动设置调整' },
    highlights: [
      {
        category: 'new',
        title: '三档说话频率',
        detail: '互动设置「陪伴与防误触」及右键菜单新增自言自语档位：安静、正常（默认）、话痨。',
      },
      {
        category: 'improve',
        title: '安静模式更专注',
        detail: '开启安静后关闭打字、发呆与摸鱼小剧场自动气泡，只在摸头、戳鼻、待办与发薪等互动时开口。',
      },
      {
        category: 'improve',
        title: '话痨模式更活泼',
        detail: '缩短自发闲聊间隔与互动冷却，同时支持通过 MCP 工具配置并同步九种语言文案。',
      },
    ],
  },
  '1.2.6': {
    version: '1.2.6',
    date: '2026.12.09',
    headline: '今日清单与猫咪心声',
    summary: '桌角多了一张今日清单，猫咪也开始自己嘀咕了。',
    quickAction: { tab: 'moyu', label: '去摸鱼面板看看' },
    highlights: [
      {
        category: 'new',
        title: '今日清单便签座',
        detail: '桌角立起一张今日清单，五种款式随手换，完成进度一眼看清，点击便签就能记待办。',
      },
      {
        category: 'new',
        title: '待办随手记',
        detail: '添加、勾选、置顶、就地修改、删除与清空已完成都在一张便签里，全部完成时猫咪会替你庆祝。',
      },
      {
        category: 'new',
        title: '宠物碎碎念',
        detail: '打盹、偷瞄、喝咖啡、打字、被摸头、被戳、发薪日与早晚时段等 13 种场景都会自言自语，每位伙伴还有专属台词。',
      },
      {
        category: 'improve',
        title: '便签音效与多语言',
        detail: '勾选、添加配上细微的铅笔与铃铛声，七种额外语言的待办文案同步补齐。',
      },
    ],
  },
  '1.2.5': {
    version: '1.2.5',
    date: '2026.12.09',
    headline: '九位伙伴与带薪摸鱼仪式',
    summary: '新伙伴、周期战报和健康摸鱼一次到位，现在就能上手。',
    quickAction: { tab: 'moyu', label: '去摸鱼面板看看' },
    highlights: [
      {
        category: 'new',
        title: '卡皮巴拉与草地牛',
        detail: '桌面伙伴增至九位：头顶橘子的卡皮巴拉情绪稳定，皱眉的草地牛陪你一起搬砖。',
      },
      {
        category: 'new',
        title: '周报 / 月报小票',
        detail: '日报之外一键切换本周、本月战报，累计到账、连签和最佳摸鱼日一票看清。',
      },
      {
        category: 'new',
        title: '「合法摸鱼」健康提醒',
        detail: '喝水、护眼、拉伸到点提醒，可一键开始带薪休息或延后，健康与摸鱼两不误。',
      },
      {
        category: 'new',
        title: '下班撤退与发薪日仪式',
        detail: '下班前 5 分钟提醒、到点彩带庆祝，存钱罐显示屏还能切到发薪日倒计时。',
      },
      {
        category: 'improve',
        title: '悬停渐隐与更新说明',
        detail: '鼠标悬停时桌宠变淡让点击穿过，菜单「更新说明」随时回看版本改动。',
      },
    ],
  },
  '1.2.4': {
    version: '1.2.4',
    date: '2026.12.08',
    headline: '桌面迎来新玩法与手织彩蛋',
    summary: '已自动升至最新版，这几个新变化现在就能上手。',
    quickAction: { tab: 'moyu', label: '去摸鱼面板看看' },
    highlights: [
      {
        category: 'new',
        title: '摸鱼钓鱼上线',
        detail: '工位也能悄悄甩竿收鱼，集满图鉴还有专属小惊喜。',
      },
      {
        category: 'new',
        title: '手织圣诞帽彩蛋',
        detail: '小猫悄悄为你织好圣诞帽，解锁提醒气泡可直接关闭不再挡视线。',
      },
      {
        category: 'new',
        title: '版本更新播报',
        detail: '每次自动更新后首次打开，都会简明告诉你这次新加了什么好玩内容。',
      },
      {
        category: 'improve',
        title: '角色与气泡体验打磨',
        detail: '细化草地牛等 3D 角色神态比例，并修复小尺寸窗口顶部气泡裁切问题。',
      },
    ],
  },
};

const CURATED_EN: Record<string, Omit<WhatsNewRelease, 'source'>> = {
  '1.2.10': {
    version: '1.2.10',
    date: '2026.12.16',
    headline: 'Fixed macOS In-App Auto-Updater',
    summary: 'Fixed the codesign rule bug that blocked macOS in-app updates, and added live download progress plus clear error feedback.',
    highlights: [
      {
        category: 'fix',
        title: 'Fixed Signature Requirement Check',
        detail: 'Added the missing "=" prefix to codesign -R inline requirements so macOS in-app auto-updates succeed from v1.2.10 onward.',
      },
      {
        category: 'new',
        title: 'Live Download Progress & Clear Errors',
        detail: 'macOS update downloads now show live percentage and MB progress, and failures broadcast to the pet toast with a download-page fallback.',
      },
      {
        category: 'improve',
        title: 'Swap & Bundle Permission Hardening',
        detail: 'Pre-checks App Translocation and directory writability before downloading, and packages .app bundles with standard 0755 permissions.',
      },
    ],
  },
  '1.2.9': {
    version: '1.2.9',
    date: '2026.12.14',
    headline: 'Bubbles Off the Face, Smarter AI Status',
    summary: 'Monologue bubbles now dodge your cat\u2019s face and hats, a new \u201Cthinking & coding\u201D status appears while AI companions work, and caf\u00E9 latte art is one tap away.',
    quickAction: { tab: 'looks', label: 'Try a New Hat' },
    highlights: [
      {
        category: 'improve',
        title: 'Bubbles No Longer Cover the Face',
        detail: 'Monologue bubbles automatically avoid eyes, nose and hats \u2014 and float centered above the head when windows are tight.',
      },
      {
        category: 'new',
        title: 'New AI Status: Thinking & Coding',
        detail: 'When an AI companion starts coding, your cat floats a \u201CThinking & coding\u2026\u201D status bubble. Nine locales supported.',
      },
      {
        category: 'improve',
        title: 'Latte Art & Connection Fixes',
        detail: 'Caf\u00E9 latte art gets 3D domed foam with one-tap fast-forward; WorkBuddy/CodeBuddy config paths and false waiting chimes are fixed.',
      },
    ],
  },
  '1.2.8': {
    version: '1.2.8',
    date: '2026.12.11',
    headline: 'Cat Café, New Cats & AI Bubbles',
    summary: 'A desktop cat café opens, nine new cats move into the wardrobe, and your cat shows live AI status bubbles.',
    quickAction: { tab: 'looks', label: 'Pick a New Cat' },
    highlights: [
      {
        category: 'new',
        title: 'Desktop Cat Café',
        detail: 'One click in the fishing panel turns your desktop into a café scene; typing and clicking keep it lively, Esc to exit.',
      },
      {
        category: 'new',
        title: 'Nine New Cats & Accessories',
        detail: 'Starry-night witch, beret scholar ragdoll, odd-eyed angel and more ship with witch hats, berets and scarves — pick them in the wardrobe.',
      },
      {
        category: 'new',
        title: 'AI Usage Bubbles',
        detail: 'Your cat floats status and usage bubbles while an AI companion works. OpenCode v1.x/v2.x and nine locales supported.',
      },
    ],
  },
  '1.2.7': {
    version: '1.2.7',
    date: '2026.12.10',
    headline: 'Pet Chatter Frequency Control',
    summary: 'Switch between Quiet, Normal, and Chatty tiers anytime to match your focus.',
    quickAction: { tab: 'interact', label: 'Open Interact Settings' },
    highlights: [
      {
        category: 'new',
        title: 'Three Chatter Tiers',
        detail: 'Pick Quiet, Normal (default), or Chatty right from Companion settings or the context menu.',
      },
      {
        category: 'improve',
        title: 'Distraction-Free Quiet Mode',
        detail: 'Mutes spontaneous idle, typing, and slacking-skit bubbles while keeping direct petting, boop, todo, and payday reactions.',
      },
      {
        category: 'improve',
        title: 'Livelier Chatty Mode',
        detail: 'Shortens spontaneous delays and scenario cooldowns, with full 9-locale copy and MCP configure_pet support.',
      },
    ],
  },
  '1.2.6': {
    version: '1.2.6',
    date: '2026.12.09',
    headline: "Today's List and a Chattier Companion",
    summary: 'A memo stand lands on the desk, and your pet starts talking to itself.',
    quickAction: { tab: 'moyu', label: 'Open Moyu Desk' },
    highlights: [
      {
        category: 'new',
        title: "Today's List Memo Stand",
        detail: 'A memo stand now sits on the desk with five styles and a live progress bar; click it to open your list.',
      },
      {
        category: 'new',
        title: 'Handy Todo Editing',
        detail: 'Add, check off, pin, edit inline, delete and clear finished items in one place, with a little celebration once all are done.',
      },
      {
        category: 'new',
        title: 'Pet Self-Talk',
        detail: 'Around 220 lines per language across 13 scenarios, from napping and peeking to head pats, boops, payday and time of day, plus lines unique to each companion.',
      },
      {
        category: 'improve',
        title: 'Tidy Sounds & Locales',
        detail: 'Soft pencil and chime feedback for todo actions, with todo copy filled in for all seven extra locales.',
      },
    ],
  },
  '1.2.5': {
    version: '1.2.5',
    date: '2026.12.09',
    headline: 'Nine desk buddies & paid-break rituals',
    summary: 'New companions, weekly receipts and healthier breaks are ready right now.',
    quickAction: { tab: 'moyu', label: 'Open Moyu Desk' },
    highlights: [
      {
        category: 'new',
        title: 'Capybara & Grass Cow',
        detail: 'Your desk roster grows to nine: a very calm capybara and a grumpy grass cow.',
      },
      {
        category: 'new',
        title: 'Weekly & Monthly Receipts',
        detail: 'Switch between daily, weekly and monthly reports with streaks and top slacking days.',
      },
      {
        category: 'new',
        title: 'Legit Break Reminders',
        detail: 'Water, eye and stretch nudges with one-tap paid breaks or a quick snooze.',
      },
      {
        category: 'new',
        title: 'Clock-Out & Payday Rituals',
        detail: 'A 5-minute heads-up, confetti at clock-out, and a payday countdown on the piggy screen.',
      },
      {
        category: 'improve',
        title: 'Hover Fade & Release Notes',
        detail: 'Hover fades the pet for click-through, and the menu keeps every release note.',
      },
    ],
  },
  '1.2.4': {
    version: '1.2.4',
    date: '2026.12.08',
    headline: 'Fresh desk play & cozy winter surprises',
    summary: 'MoyuBox just updated automatically. Here is what is new right now.',
    quickAction: { tab: 'moyu', label: 'Open Moyu Desk' },
    highlights: [
      {
        category: 'new',
        title: 'Desk Fishing Mini-Game',
        detail: 'Cast a line during breaks and fill your cozy desk fish collection.',
      },
      {
        category: 'new',
        title: 'Hand-Knitted Santa Hat Surprise',
        detail: 'Your pet secretly knits a festive hat, with a crisp dismissible unlock toast.',
      },
      {
        category: 'new',
        title: 'Post-Update Release Highlights',
        detail: 'After every auto-update, the first launch greets you with what changed.',
      },
      {
        category: 'improve',
        title: '3D Character & Toast Polish',
        detail: 'Refined character proportions and fixed top-edge toast clipping in compact windows.',
      },
    ],
  },
};

function releaseFromChangelog(
  entry: (typeof CHANGELOG_RELEASES)[number],
  zh: boolean,
): WhatsNewRelease {
  const version = normalizeVersion(entry.version);
  const highlights: WhatsNewHighlight[] = entry.items.slice(0, 5).map((item) => {
    const cleaned = stripMarkdownInline(item);
    const { title, detail } = splitTitleAndDetail(cleaned);
    return {
      category: inferHighlightCategory(cleaned),
      title,
      detail,
    };
  });
  return {
    version,
    date: formatPubDate(entry.date),
    headline: zh ? `v${version} 版本更新` : `Version v${version}`,
    summary: zh
      ? `v${version} 版本主要更新内容如下。`
      : `Highlights from version v${version}.`,
    highlights,
    source: 'changelog',
  };
}

export function resolveWhatsNewData(
  currentVersion: string,
  locale: string,
  pendingNotes?: PendingWhatsNewPayload | null,
): ResolvedWhatsNewData {
  const cleanVer = normalizeVersion(currentVersion) || '1.2.10';
  const zh = isChineseLocale(locale);
  const curatedMap = zh ? CURATED_ZH : CURATED_EN;

  let current: WhatsNewRelease | null = null;
  let releaseUrl: string | undefined;

  if (pendingNotes && normalizeVersion(pendingNotes.version) === cleanVer) {
    const parsed = parseMarkdownReleaseNotes(pendingNotes.notes, 6);
    if (pendingNotes.releaseUrl) {
      releaseUrl = pendingNotes.releaseUrl;
    }
    if (parsed.length > 0 && !curatedMap[cleanVer]) {
      current = {
        version: cleanVer,
        date: formatPubDate(pendingNotes.pubDate),
        headline: zh ? `已更新至 v${cleanVer}` : `Updated to v${cleanVer}`,
        summary: zh
          ? '这是本次自动更新带来的最新改动。'
          : 'Here is everything included in this update.',
        highlights: parsed,
        source: 'dynamic',
      };
    }
  }

  if (!current && curatedMap[cleanVer]) {
    current = {
      ...curatedMap[cleanVer],
      source: 'curated',
    };
  }

  if (!current) {
    const matchedChangelog = CHANGELOG_RELEASES.find(
      (entry) => normalizeVersion(entry.version) === cleanVer,
    );
    if (matchedChangelog) {
      current = releaseFromChangelog(matchedChangelog, zh);
    }
  }

  if (!current) {
    current = {
      version: cleanVer,
      date: '',
      headline: zh ? `欢迎使用 v${cleanVer}` : `Welcome to v${cleanVer}`,
      summary: zh
        ? '已自动完成版本升级，带来体验优化与稳定性提升。'
        : 'MoyuBox has been upgraded with fresh polish and stability improvements.',
      highlights: [
        {
          category: 'improve',
          title: zh ? '体验与稳定性升级' : 'Experience & Stability Improvements',
          detail: zh
            ? '包含最新的界面细节打磨与问题修复，祝你今天摸鱼愉快。'
            : 'Includes the latest refinements and reliability fixes.',
        },
      ],
      source: 'fallback',
    };
  }

  const history: WhatsNewRelease[] = [];
  for (const entry of CHANGELOG_RELEASES) {
    const entryVer = normalizeVersion(entry.version);
    if (entryVer === current.version) continue;
    history.push(releaseFromChangelog(entry, zh));
  }

  return { current, history, releaseUrl };
}
