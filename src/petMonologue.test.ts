import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUILTIN_WEB_CATS } from './builtinCats';
import { SHIPPED_LOCALES } from './i18n';
import {
  MONOLOGUE_HISTORY_STORAGE_KEY,
  PetMonologueDirector,
  computeMonologueDurationSec,
  getTimeOfDayScenario,
  normalizePetMonologueMode,
  type PetMonologueStorage,
} from './petMonologue';
import {
  MONOLOGUE_CORPORA,
  SCENARIO_META,
  normalizeBreedMonologueKey,
  type BuiltinBreedMonologueKey,
  type MonologueScenario,
} from './petMonologueCorpus';

const ALL_SCENARIOS = Object.keys(SCENARIO_META) as MonologueScenario[];
const ALL_BREEDS = BUILTIN_WEB_CATS.map((c) => c.id as BuiltinBreedMonologueKey);

class MemoryStorage implements PetMonologueStorage {
  private readonly data = new Map<string, string>();
  public getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  public setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

test('corpus covers every shipped locale, all 13 scenarios, and all 9 built-in breeds without duplicate lines', () => {
  assert.equal(ALL_SCENARIOS.length, 13);
  assert.equal(ALL_BREEDS.length, 9);

  for (const locale of SHIPPED_LOCALES) {
    const corpus = MONOLOGUE_CORPORA[locale];
    assert.ok(corpus, `Missing corpus for locale ${locale}`);

    for (const scenario of ALL_SCENARIOS) {
      const list = corpus.scenarios[scenario];
      assert.ok(Array.isArray(list) && list.length >= 2, `${locale}.${scenario} too small`);
      const trimmed = list.map((s) => s.trim());
      assert.ok(trimmed.every((s) => s.length > 0), `${locale}.${scenario} has empty line`);
      const unique = new Set(trimmed);
      assert.equal(
        unique.size,
        trimmed.length,
        `${locale}.${scenario} contains duplicate strings`,
      );
    }

    for (const breed of ALL_BREEDS) {
      assert.equal(normalizeBreedMonologueKey(breed), breed);
      const list = corpus.breeds[breed];
      assert.ok(Array.isArray(list) && list.length >= 2, `${locale}.breed.${breed} too small`);
      const trimmed = list.map((s) => s.trim());
      assert.ok(trimmed.every((s) => s.length > 0), `${locale}.breed.${breed} has empty line`);
      const unique = new Set(trimmed);
      assert.equal(
        unique.size,
        trimmed.length,
        `${locale}.breed.${breed} contains duplicate strings`,
      );
    }
  }
});

test('shuffle-bag draws every line in a scenario once before repeating and avoids boundary repeat', () => {
  const storage = new MemoryStorage();
  const director = new PetMonologueDirector({
    locale: 'zh-CN',
    storage,
    random: () => 0.37,
  });

  const poolSize = MONOLOGUE_CORPORA['zh-CN'].scenarios.boop.length;
  const firstPassIds: string[] = [];
  for (let i = 0; i < poolSize; i += 1) {
    const item = director.draw('boop', { allowBlend: false });
    firstPassIds.push(item.id);
    assert.equal(item.mood, 'spicy');
    assert.equal(item.icon, '💢');
  }
  assert.equal(new Set(firstPassIds).size, poolSize);

  const nextAfterExhaustion = director.draw('boop', { allowBlend: false });
  assert.notEqual(
    nextAfterExhaustion.id,
    firstPassIds[firstPassIds.length - 1],
    'Reshuffled deck must not repeat the immediately preceding line',
  );
});

test('persisted history across instances deprioritizes recently spoken lines', () => {
  const storage = new MemoryStorage();
  const directorA = new PetMonologueDirector({
    locale: 'en-US',
    storage,
    random: () => 0.12,
  });

  const spokenFirst = new Set<string>();
  const morningCount = MONOLOGUE_CORPORA['en-US'].scenarios.morning.length;
  // Speak half of the morning bucket
  const headCount = Math.floor(morningCount / 2);
  for (let i = 0; i < headCount; i += 1) {
    spokenFirst.add(directorA.draw('morning', { allowBlend: false }).id);
  }
  const rawStored = storage.getItem(MONOLOGUE_HISTORY_STORAGE_KEY);
  assert.ok(rawStored && JSON.parse(rawStored).length === headCount);

  // New session / window reload with shared storage should serve all unseen lines before repeating
  const directorB = new PetMonologueDirector({
    locale: 'en-US',
    storage,
    random: () => 0.88,
  });
  const remainingCount = morningCount - headCount;
  for (let i = 0; i < remainingCount; i += 1) {
    const pick = directorB.draw('morning', { allowBlend: false });
    assert.equal(
      spokenFirst.has(pick.id),
      false,
      `Reloaded director repeated recent ID ${pick.id} before exhausting unseen lines`,
    );
  }
});

test('spontaneous idle blends time-of-day and breed flavor without back-to-back bucket repeats', () => {
  const storage = new MemoryStorage();
  const director = new PetMonologueDirector({
    locale: 'zh-CN',
    breedId: 'capybara',
    petName: '橘子酱',
    storage,
    getHour: () => 9, // morning
  });

  const seenTypes = new Set<string>();
  let prevPrefix = '';
  for (let i = 0; i < 18; i += 1) {
    const out = director.draw('idle', { allowBlend: true });
    seenTypes.add(out.scenario);
    const prefix = out.id.split(':')[0] === 'breed' ? `breed:${out.id.split(':')[1]}` : out.id.split(':')[0];
    assert.notEqual(prefix, prevPrefix, 'Consecutive spontaneous draws should vary category');
    prevPrefix = prefix;
    assert.equal(out.text.includes('{name}'), false);
  }
  assert.ok(seenTypes.has('idle'));
  assert.ok(seenTypes.has('morning'));
  assert.ok(seenTypes.has('breed'));
});

test('interpolates {name} with user petName or localized fallback', () => {
  const storage = new MemoryStorage();
  const named = new PetMonologueDirector({
    locale: 'en-US',
    petName: 'Whiskers',
    storage,
  });
  const poolSize = MONOLOGUE_CORPORA['en-US'].scenarios.pet.length;
  const lines = Array.from({ length: poolSize }, () => named.draw('pet', { allowBlend: false }).text);
  assert.ok(lines.some((line) => line.includes('Whiskers')));
  assert.ok(lines.every((line) => !line.includes('{name}')));

  const unnamed = new PetMonologueDirector({
    locale: 'zh-CN',
    petName: '   ',
    storage: new MemoryStorage(),
  });
  const zhLines = Array.from(
    { length: MONOLOGUE_CORPORA['zh-CN'].scenarios.pet.length },
    () => unnamed.draw('pet', { allowBlend: false }).text,
  );
  assert.ok(zhLines.some((line) => line.includes('摸鱼喵')));
  assert.ok(zhLines.every((line) => !line.includes('{name}')));
});

test('time-of-day mapping, duration bounds, cooldown gating, and immediate suppression', () => {
  assert.equal(getTimeOfDayScenario(8), 'morning');
  assert.equal(getTimeOfDayScenario(12), 'lunch');
  assert.equal(getTimeOfDayScenario(16), 'afternoon');
  assert.equal(getTimeOfDayScenario(23), 'night');
  assert.equal(getTimeOfDayScenario(2), 'night');
  assert.equal(getTimeOfDayScenario(19), null);

  assert.equal(computeMonologueDurationSec('hi'), 3.6);
  assert.equal(computeMonologueDurationSec('x'.repeat(200)), 5.4);

  const director = new PetMonologueDirector({
    locale: 'zh-CN',
    fast: true,
    storage: new MemoryStorage(),
  });

  const first = director.trigger('boop');
  assert.ok(first);
  assert.equal(first.mood, 'spicy');

  // Cooldown suppresses duplicate spam within 2.4s in fast mode
  const spam = director.trigger('boop');
  assert.equal(spam, null);

  // Different reactive category or force=true can interrupt cleanly
  const todoDone = director.trigger('todo', { force: true });
  assert.ok(todoDone);
  assert.equal(todoDone.mood, 'cheer');

  // Suppression clears immediately
  const suppressed = director.update(0.1, {
    suppressed: true,
    sleeping: false,
    typingActive: false,
    idleSec: 0,
  });
  assert.equal(suppressed.changed, true);
  assert.equal(suppressed.payload, null);
  assert.equal(director.getActivePayload(), null);

  // Fast-forward spontaneous idle trigger when awake & unsuppressed
  let triggeredPayload = null;
  for (let i = 0; i < 40; i += 1) {
    const res = director.update(0.5, {
      suppressed: false,
      sleeping: false,
      typingActive: false,
      idleSec: 5.0,
    });
    if (res.payload) {
      triggeredPayload = res.payload;
      break;
    }
  }
  assert.ok(triggeredPayload, 'Spontaneous idle monologue should fire within ~15s in fast mode');
});

test('monologue frequency tiers: quiet blocks spontaneous/skit chatter, chatty shortens cooldowns', () => {
  assert.equal(normalizePetMonologueMode('quiet'), 'quiet');
  assert.equal(normalizePetMonologueMode(' CHATTY '), 'chatty');
  assert.equal(normalizePetMonologueMode('bogus'), 'normal');

  const quietDirector = new PetMonologueDirector({
    locale: 'zh-CN',
    mode: 'quiet',
    fast: true,
    storage: new MemoryStorage(),
  });
  assert.equal(quietDirector.getMode(), 'quiet');

  // Spontaneous idle & typing updates never emit in quiet mode
  for (let i = 0; i < 60; i += 1) {
    const idleRes = quietDirector.update(1.0, {
      suppressed: false,
      sleeping: false,
      typingActive: i % 2 === 0,
      idleSec: 10,
    });
    assert.equal(idleRes.payload, null);
  }
  // Automatic skit bubbles are also muted in quiet mode
  assert.equal(quietDirector.trigger('peek'), null);
  assert.equal(quietDirector.trigger('sip'), null);
  assert.equal(quietDirector.trigger('dream'), null);

  // Direct user/milestone reactions still speak and expire normally in quiet mode
  const petLine = quietDirector.trigger('pet');
  assert.ok(petLine);
  assert.equal(petLine.mood, 'affection');
  const cleared = quietDirector.update(petLine.durationSec + 0.5, {
    suppressed: false,
    sleeping: false,
    typingActive: false,
    idleSec: 10,
  });
  assert.equal(cleared.changed, true);
  assert.equal(cleared.payload, null);

  // Switching to quiet clears active spontaneous chatter immediately
  const chattyDirector = new PetMonologueDirector({
    locale: 'zh-CN',
    mode: 'chatty',
    fast: false,
    storage: new MemoryStorage(),
    random: () => 0.5,
  });
  // Chatty initial delay is 4.0 + 0.5 * 2.5 = 5.25s (< normal min 8.5s)
  let chattyFiredAt = -1;
  for (let i = 1; i <= 16; i += 1) {
    const res = chattyDirector.update(0.5, {
      suppressed: false,
      sleeping: false,
      typingActive: false,
      idleSec: 5.0,
    });
    if (res.payload) {
      chattyFiredAt = i * 0.5;
      break;
    }
  }
  assert.ok(chattyFiredAt > 0 && chattyFiredAt <= 6.5, `Expected chatty idle within 6.5s, got ${chattyFiredAt}s`);
  // Chatty boop cooldown is 2.75s (half of normal 5.5s)
  assert.ok(chattyDirector.trigger('boop'));
  chattyDirector.update(3.0, {
    suppressed: false,
    sleeping: false,
    typingActive: false,
    idleSec: 0,
  });
  assert.ok(chattyDirector.trigger('boop'), 'Chatty mode should halve scenario cooldown');

  // Let active boop finish, then verify switching to quiet clears active spontaneous chatter immediately
  chattyDirector.update(6.0, {
    suppressed: false,
    sleeping: false,
    typingActive: false,
    idleSec: 0,
  });
  assert.ok(chattyDirector.trigger('idle', { bypassCooldown: true }));
  chattyDirector.setMode('quiet');
  assert.equal(chattyDirector.getActivePayload(), null);
});
