import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareSemver,
  isVersionNewer,
  parseMarkdownReleaseNotes,
  parseSemver,
  resolveWhatsNewData,
  shouldShowWhatsNew,
} from './whatsNew';

test('parseSemver and compareSemver handle standard versions cleanly', () => {
  assert.deepEqual(parseSemver('v1.2.4'), [1, 2, 4]);
  assert.deepEqual(parseSemver('1.10.0'), [1, 10, 0]);
  assert.equal(parseSemver('1.2.4-beta.1'), null);
  assert.equal(parseSemver(''), null);
  assert.equal(compareSemver('1.2.4', '1.2.3'), 1);
  assert.equal(compareSemver('1.2.4', '1.2.4'), 0);
  assert.equal(compareSemver('1.2.3', '1.2.4'), -1);
  assert.equal(isVersionNewer('1.3.0', '1.2.9'), true);
  assert.equal(isVersionNewer('1.2.4', '1.2.4'), false);
});

test('shouldShowWhatsNew gates correctly across install, upgrade, and seen states', () => {
  // Brand-new install should see onboarding, never What's New
  assert.equal(
    shouldShowWhatsNew({
      currentVersion: '1.2.4',
      lastSeenVersion: '',
      onboardingSeen: false,
    }),
    false,
  );

  // Returning user upgrading from 1.2.3 -> 1.2.4 should see What's New
  assert.equal(
    shouldShowWhatsNew({
      currentVersion: '1.2.4',
      lastSeenVersion: '1.2.3',
      onboardingSeen: true,
    }),
    true,
  );

  // Legacy returning user (onboardingSeen true, lastSeenVersion empty) should see What's New once
  assert.equal(
    shouldShowWhatsNew({
      currentVersion: '1.2.4',
      lastSeenVersion: '',
      onboardingSeen: true,
    }),
    true,
  );

  // Already seen current version -> do not repeat
  assert.equal(
    shouldShowWhatsNew({
      currentVersion: '1.2.4',
      lastSeenVersion: '1.2.4',
      onboardingSeen: true,
    }),
    false,
  );

  // Already on a newer version or downgraded -> do not nag
  assert.equal(
    shouldShowWhatsNew({
      currentVersion: '1.2.4',
      lastSeenVersion: '1.2.5',
      onboardingSeen: true,
    }),
    false,
  );

  // Explicit tab jump or dismissed this session -> do not interrupt
  assert.equal(
    shouldShowWhatsNew({
      currentVersion: '1.2.4',
      lastSeenVersion: '1.2.3',
      onboardingSeen: true,
      hasPendingTab: true,
    }),
    false,
  );
  assert.equal(
    shouldShowWhatsNew({
      currentVersion: '1.2.4',
      lastSeenVersion: '1.2.3',
      onboardingSeen: true,
      dismissedThisSession: true,
    }),
    false,
  );
});

test('parseMarkdownReleaseNotes extracts clean highlights and infers categories', () => {
  const raw = `
## What's New
- **摸鱼钓鱼**：新增工位钓鱼小游戏，摸鱼也能集图鉴
- 修复圣诞帽提示气泡无法关闭的问题
- 优化内存占用与窗口拖拽流畅度
SHA256: abcdef123456
`;
  const items = parseMarkdownReleaseNotes(raw);
  assert.equal(items.length, 3);
  assert.equal(items[0].category, 'new');
  assert.equal(items[0].title, '摸鱼钓鱼');
  assert.equal(items[0].detail, '新增工位钓鱼小游戏，摸鱼也能集图鉴');
  assert.equal(items[1].category, 'fix');
  assert.equal(items[2].category, 'improve');
});

test('resolveWhatsNewData supports curated current version, dynamic future updates, and history', () => {
  const zhData = resolveWhatsNewData('1.2.4', 'zh-CN');
  assert.equal(zhData.current.version, '1.2.4');
  assert.equal(zhData.current.source, 'curated');
  assert.ok(zhData.current.highlights.length >= 3);
  assert.ok(zhData.history.length >= 3);
  assert.equal(
    zhData.history.some((r) => r.version === '1.2.4'),
    false,
  );

  const dynamicFuture = resolveWhatsNewData('1.3.0', 'zh-CN', {
    version: '1.3.0',
    pubDate: '2026-12-20T08:00:00Z',
    notes: '- 新增桌面天气挂件：自动同步晴雨氛围\n- 修复多屏切换时的缩放抖动',
    releaseUrl: 'https://github.com/example/releases/v1.3.0',
  });
  assert.equal(dynamicFuture.current.version, '1.3.0');
  assert.equal(dynamicFuture.current.source, 'dynamic');
  assert.equal(dynamicFuture.current.date, '2026.12.20');
  assert.equal(dynamicFuture.current.highlights.length, 2);
  assert.equal(dynamicFuture.releaseUrl, 'https://github.com/example/releases/v1.3.0');

  const enData = resolveWhatsNewData('1.2.4', 'en-US');
  assert.equal(enData.current.source, 'curated');
  assert.match(enData.current.headline, /Fresh desk play/i);
});
