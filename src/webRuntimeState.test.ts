import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEB_DEFAULT_MOYU_SETTINGS,
  WEB_DEMO_MOYU_SETTINGS,
  buildMoyuDailyReport,
  buildMoyuSnapshot,
  classifyMoyuRank,
  computeMoyuAmounts,
  createDefaultWebSettings,
  createMoyuDayRecord,
  createWebDemoMoyuDayRecord,
  isInPaidWindow,
  mapDomCodeToVk,
  mergeWebSettings,
  normalizeMoyuSettings,
  scheduledPaidSecondsTotal,
} from './webRuntimeState';
import { BUILTIN_WEB_CATS } from './builtinCats';
import { resolveCatContour, resolveCustomSkin } from './catSkins';
import { resolveFurPalette3D } from './furShader3d';
import { getDefaultCatTagName } from './catNameTag';
import {
  CHANGELOG_RELEASES,
  SHOWCASE_CATS,
  SITE_RELEASE_CONFIG,
  buildDefaultDownloadPackages,
  detectVisitorPlatform,
} from './websiteData';
import { invoke } from './tauriBridge';

test('mergeWebSettings clamps scale, opacity, volume, and migrates removed dafeiyu breed', () => {
  const base = createDefaultWebSettings(false);
  const next = mergeWebSettings(base, {
    scale: 4.5,
    opacity: 10,
    soundVolume: 50,
    catBreed: 'british-blue',
    tailKeyIds: ['enter', 'enter', 'space'],
  });
  assert.equal(next.scale, 1.5);
  assert.equal(next.opacity, 0.2);
  assert.equal(next.soundVolume, 0.5);
  assert.equal(next.catBreed, 'british-blue');
  assert.deepEqual(next.tailKeyIds, ['enter', 'space']);

  const clampedFractions = mergeWebSettings(base, {
    opacity: 1.5,
    soundVolume: 1.5,
  });
  assert.equal(clampedFractions.opacity, 1);
  assert.equal(clampedFractions.soundVolume, 1);

  assert.equal(base.autoCheckUpdate, false);
  assert.equal(next.autoCheckUpdate, false);
  assert.equal(mergeWebSettings(base, { autoCheckUpdate: true }).autoCheckUpdate, true);
  assert.equal(base.eyeGazeMode, 'window');
  assert.equal(base.eyeGazeModeV2, true);
  assert.equal(mergeWebSettings(base, { eyeGazeMode: 'screen' }).eyeGazeMode, 'screen');
  assert.equal(mergeWebSettings(base, { eyeGazeMode: 'screen' }).eyeGazeModeV2, true);
  assert.equal(base.monologueMode, 'normal');
  assert.equal(mergeWebSettings(base, { monologueMode: 'quiet' }).monologueMode, 'quiet');
  assert.equal(mergeWebSettings(base, { monologueMode: 'chatty' }).monologueMode, 'chatty');
  assert.equal(mergeWebSettings(base, { monologueMode: 'invalid' as never }).monologueMode, 'normal');

  const migrated = mergeWebSettings(base, { catBreed: 'dafeiyu' });
  assert.equal(migrated.catBreed, 'black');
  const migratedPom = mergeWebSettings(base, { catBreed: 'pomeranian' });
  assert.equal(migratedPom.catBreed, 'black');
});

test('paid window segments exclude lunch break accurately', () => {
  assert.equal(scheduledPaidSecondsTotal(WEB_DEFAULT_MOYU_SETTINGS), 8 * 3600);
  assert.equal(isInPaidWindow(10 * 3600, WEB_DEFAULT_MOYU_SETTINGS), true);
  assert.equal(isInPaidWindow(12 * 3600 + 30 * 60, WEB_DEFAULT_MOYU_SETTINGS), false);
  assert.equal(isInPaidWindow(19 * 3600, WEB_DEFAULT_MOYU_SETTINGS), false);
});

test('Moyu earnings, rank classification, and daily report match ledger rules', () => {
  const settings = normalizeMoyuSettings({
    annualSalaryCents: 26_100_000, // 261,000 yuan/yr -> 1000 yuan/day @ 21.75 days/mo
    monthlyPaidDaysHundredths: 2175,
    dailyStandardSeconds: 28_800,
  });
  const day = createMoyuDayRecord('2026-12-02', settings);
  day.workSeconds = 14_400; // 4h
  day.fishSeconds = 14_400; // 4h

  const amounts = computeMoyuAmounts(day);
  assert.equal(amounts.dailySalaryCents, 100_000);
  assert.equal(amounts.earnedTotalCents, 100_000);
  assert.equal(amounts.fishEarnedCents, 50_000);
  assert.equal(amounts.workEarnedCents, 50_000);

  const rank = classifyMoyuRank(day.workSeconds, day.fishSeconds);
  assert.equal(rank.rankId, 'master');
  assert.equal(rank.fishRatioPct, 50);

  const snap = buildMoyuSnapshot({
    settings,
    day,
    mode: 'fishing_manual',
    bossConcealed: false,
    secOfDay: 15 * 3600,
  });
  assert.equal(snap.isFishing, true);
  assert.equal(snap.progressWorkPct, 50);
  assert.equal(snap.progressFishPct, 50);

  const report = buildMoyuDailyReport(day, 0);
  assert.equal(report.date, '2026-12-02');
  assert.equal(report.earnedTotalCents, 100_000);
  assert.equal(report.rankId, 'master');
});

test('web demo moyu defaults seed realistic mid-day earnings and wellness rank', () => {
  assert.equal(WEB_DEMO_MOYU_SETTINGS.annualSalaryCents, 24_000_000);
  const demoDay = createWebDemoMoyuDayRecord('2026-12-03', WEB_DEMO_MOYU_SETTINGS);
  assert.equal(demoDay.workSeconds, 10_800);
  assert.equal(demoDay.fishSeconds, 2_700);
  const amounts = computeMoyuAmounts(demoDay);
  assert.ok(amounts.earnedTotalCents > 40_000);
  assert.ok(amounts.fishEarnedCents > 8_000);
  const rank = classifyMoyuRank(demoDay.workSeconds, demoDay.fishSeconds);
  assert.equal(rank.rankId, 'wellness');
});

test('mapDomCodeToVk maps standard keys and numpad enter cleanly', () => {
  assert.equal(mapDomCodeToVk('KeyA'), 0x41);
  assert.equal(mapDomCodeToVk('Space'), 0x20);
  assert.equal(mapDomCodeToVk('Enter'), 0x0d);
  assert.equal(mapDomCodeToVk('NumpadEnter'), 0x10d);
  assert.equal(mapDomCodeToVk('UnknownKey', 65), 65);
  assert.equal(mapDomCodeToVk('UnknownKey'), null);
});

test('built-in lineup has 9 pets including british-blue, capybara, and caodiniu and excludes removed breeds', () => {
  assert.equal(BUILTIN_WEB_CATS.length, 9);
  assert.equal(BUILTIN_WEB_CATS.some((c) => c.id === 'dafeiyu'), false);
  assert.equal(BUILTIN_WEB_CATS.some((c) => c.id === 'pomeranian'), false);

  const blue = BUILTIN_WEB_CATS.find((c) => c.id === 'british-blue');
  assert.ok(blue, 'british-blue should exist in BUILTIN_WEB_CATS');
  assert.equal(blue.builtin, true);
  assert.equal(blue.pattern, 'solid');
  assert.equal(blue.tailFluffy, true);

  const contour = resolveCatContour(blue);
  assert.equal(contour.faceShape, 'round');
  assert.equal(contour.earShape, 'small');
  assert.ok(contour.headWidth >= 1.04);
  assert.ok(contour.bodyChubbiness >= 1.05);

  const skin2d = resolveCustomSkin(blue);
  assert.equal(skin2d.furColor, '#768292');
  assert.equal(skin2d.noseColor, '#444b57');
  assert.equal(skin2d.eyeColorTop, '#b86310');
  assert.equal(skin2d.eyeColorBottom, '#ffcf54');

  const pal3d = resolveFurPalette3D(blue, '3d');
  assert.equal(pal3d.id, 'british-blue');
  assert.equal(pal3d.fur, '#6e7a8a');
  assert.equal(pal3d.stripes, 0);
  assert.equal(pal3d.muzzle, 0);
  assert.equal(pal3d.bib, 0);
  assert.equal(pal3d.isDarkFur, false);
  assert.equal(pal3d.nose, '#444b57');

  assert.equal(getDefaultCatTagName('british-blue', undefined, true, 'zh-CN'), '蓝胖');
  assert.equal(getDefaultCatTagName('british-blue', undefined, true, 'en-US'), 'Smoky');

  const capy = BUILTIN_WEB_CATS.find((c) => c.id === 'capybara');
  assert.ok(capy, 'capybara should exist in BUILTIN_WEB_CATS');
  const capyContour = resolveCatContour(capy);
  assert.equal(capyContour.faceShape, 'capybara');
  assert.equal(capyContour.earShape, 'capybara');
  assert.equal(capyContour.noseShape, 'capybara');
  assert.equal(capyContour.mouthShape, 'capybara');
  assert.equal(capyContour.whiskerLength, 0);
  const capyPal = resolveFurPalette3D(capy, '3d');
  assert.equal(capyPal.id, 'capybara');
  assert.equal(capyPal.capybara, 1);
  assert.equal(capyPal.bib, 0);
  assert.equal(capyPal.armColor, capyPal.fur);
  assert.equal(capyPal.whiskerOpacity, 0);
  assert.equal(getDefaultCatTagName('capybara', undefined, true, 'zh-CN'), '卡皮');
  assert.equal(getDefaultCatTagName('capybara', undefined, true, 'en-US'), 'Capy');

  const cow = BUILTIN_WEB_CATS.find((c) => c.id === 'caodiniu');
  assert.ok(cow, 'caodiniu should exist in BUILTIN_WEB_CATS');
  const cowContour = resolveCatContour(cow);
  assert.equal(cowContour.faceShape, 'caodiniu');
  assert.equal(cowContour.earShape, 'caodiniu');
  assert.equal(cowContour.noseShape, 'caodiniu');
  assert.equal(cowContour.mouthShape, 'caodiniu');
  assert.equal(cowContour.whiskerLength, 0);
  const cowPal = resolveFurPalette3D(cow, '3d');
  assert.equal(cowPal.id, 'caodiniu');
  assert.equal(cowPal.caodiniu, 1);
  assert.equal(cowPal.paw, '#201e1d');
  assert.equal(cowPal.whiskerOpacity, 0);
  assert.equal(getDefaultCatTagName('caodiniu', undefined, true, 'zh-CN'), '草地牛');
  assert.equal(getDefaultCatTagName('caodiniu', undefined, true, 'en-US'), 'Moo');
});

test('official website data exposes 9 pets, self-hosted downloads without GitHub URLs, and today-only changelog', () => {
  assert.equal(SHOWCASE_CATS.length, 9);
  assert.equal(SHOWCASE_CATS.some((c) => c.id === 'dafeiyu'), false);
  assert.equal(SHOWCASE_CATS.some((c) => c.id === 'pomeranian'), false);
  assert.equal(SHOWCASE_CATS[0].id, 'british-blue');
  assert.equal(SHOWCASE_CATS[1].id, 'capybara');
  assert.equal(SHOWCASE_CATS[2].id, 'caodiniu');
  assert.equal(SHOWCASE_CATS[3].id, 'black');

  assert.equal(detectVisitorPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), 'macos');
  assert.equal(detectVisitorPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'windows');
  assert.equal(detectVisitorPlatform('Mozilla/5.0 (X11; Linux x86_64)'), 'other');

  const pkgs = buildDefaultDownloadPackages();
  assert.equal(pkgs.length, 3);
  assert.ok(pkgs.every((p) => !p.url.includes('github.com')));
  assert.equal(SITE_RELEASE_CONFIG.version, '1.2.10');
  assert.equal(SITE_RELEASE_CONFIG.releaseDate, '2026-12-16');

  assert.equal(CHANGELOG_RELEASES.length, 12);
  assert.equal(CHANGELOG_RELEASES[0].version, 'v1.2.10');
  assert.equal(CHANGELOG_RELEASES[0].date, '2026.12.16');
  assert.equal(CHANGELOG_RELEASES[0].items.length, 4);
  assert.equal(CHANGELOG_RELEASES[1].version, 'v1.2.9');
  assert.equal(CHANGELOG_RELEASES[2].version, 'v1.2.8');
  assert.equal(CHANGELOG_RELEASES[3].version, 'v1.2.7');
  assert.equal(CHANGELOG_RELEASES[4].version, 'v1.2.6');
  assert.equal(CHANGELOG_RELEASES[5].version, 'v1.2.5');
  assert.equal(CHANGELOG_RELEASES[6].version, 'v1.2.4');
  assert.equal(CHANGELOG_RELEASES[7].version, 'v1.2.3');
  assert.equal(CHANGELOG_RELEASES[8].version, 'v1.2.2');
  assert.equal(CHANGELOG_RELEASES[9].version, 'v1.2.1');
  assert.equal(CHANGELOG_RELEASES[10].version, 'v1.2.0');
  assert.equal(CHANGELOG_RELEASES[11].version, 'v1.1.0');
});

test('normalizeMoyuSettings preserves valid prop styles and falls back to classic', () => {
  assert.equal(WEB_DEFAULT_MOYU_SETTINGS.coffeeCupStyle, 'classic');
  assert.equal(WEB_DEFAULT_MOYU_SETTINGS.piggyBankStyle, 'classic');
  assert.equal(WEB_DEFAULT_MOYU_SETTINGS.sleepMaskStyle, 'classic');
  assert.equal(WEB_DEFAULT_MOYU_SETTINGS.todoStandStyle, 'classic');
  assert.equal(WEB_DEFAULT_MOYU_SETTINGS.propTodoStand, true);

  const custom = normalizeMoyuSettings({
    coffeeCupStyle: 'matcha',
    piggyBankStyle: 'cyber',
    sleepMaskStyle: 'frog',
    todoStandStyle: 'sakura',
    propTodoStand: false,
  });
  assert.equal(custom.coffeeCupStyle, 'matcha');
  assert.equal(custom.piggyBankStyle, 'cyber');
  assert.equal(custom.sleepMaskStyle, 'frog');
  assert.equal(custom.todoStandStyle, 'sakura');
  assert.equal(custom.propTodoStand, false);

  const fallback = normalizeMoyuSettings({
    coffeeCupStyle: 'not-a-cup' as never,
    piggyBankStyle: 'not-a-piggy' as never,
    sleepMaskStyle: 'not-a-mask' as never,
    todoStandStyle: 'not-a-todo' as never,
  });
  assert.equal(fallback.coffeeCupStyle, 'classic');
  assert.equal(fallback.piggyBankStyle, 'classic');
  assert.equal(fallback.sleepMaskStyle, 'classic');
  assert.equal(fallback.todoStandStyle, 'classic');
  assert.equal(fallback.propTodoStand, true);
});

test('web fallback get_agent_hooks_config exposes /hook (singular) and WorkBuddy/CodeBuddy targets', async () => {
  const raw = await invoke<string>('get_agent_hooks_config');
  const parsed = JSON.parse(raw) as {
    http_streamable_mcp_url: string;
    http_hook_url: string;
    workbuddy_hooks: { target_file: string; codebuddy_target_file: string };
  };
  assert.ok(parsed.http_hook_url.endsWith('/hook'), `expected /hook, got ${parsed.http_hook_url}`);
  assert.ok(!parsed.http_hook_url.endsWith('/hooks'));
  assert.ok(parsed.http_streamable_mcp_url.endsWith('/mcp'));
  assert.equal(parsed.workbuddy_hooks.target_file, '~/.workbuddy/settings.json');
  assert.equal(parsed.workbuddy_hooks.codebuddy_target_file, '~/.codebuddy/settings.json');
});

test('web fallback activity_clock_out returns formatted HH:MM and activity_get_day reads valid snapshot', async () => {
  const punched = await invoke<{ date: string; clockOutAt: string | null; totalKeys: number }>(
    'activity_clock_out',
  );
  assert.match(punched.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(punched.clockOutAt ?? '', /^\d{2}:\d{2}$/);

  const queried = await invoke<{ date: string; clockOutAt: string | null }>('activity_get_day', {
    date: punched.date,
  });
  assert.equal(queried.date, punched.date);
});

