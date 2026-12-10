import type { ShippedLocale } from './i18n';
import {
  BREED_MONOLOGUE_ICON,
  getMonologueCorpusForLocale,
  normalizeBreedMonologueKey,
  SCENARIO_META,
  type BuiltinBreedMonologueKey,
  type MonologueMood,
  type MonologueScenario,
} from './petMonologueCorpus';

export const MONOLOGUE_HISTORY_STORAGE_KEY = 'moyubox_monologue_history_v1';
const RECENT_HISTORY_LIMIT = 36;

export interface PetMonologueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PetMonologuePayload {
  id: string;
  scenario: MonologueScenario | 'breed';
  mood: MonologueMood;
  icon: string;
  text: string;
  durationSec: number;
}

export type PetMonologueMode = 'quiet' | 'normal' | 'chatty';

export function normalizePetMonologueMode(raw: unknown): PetMonologueMode {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (clean === 'quiet' || clean === 'chatty') return clean;
  }
  return 'normal';
}

export interface PetMonologueOptions {
  fast?: boolean;
  mode?: PetMonologueMode;
  locale?: ShippedLocale;
  breedId?: string | null;
  petName?: string | null;
  storage?: PetMonologueStorage | null;
  getHour?: () => number;
  random?: () => number;
}

export interface PetMonologueUpdateContext {
  suppressed: boolean;
  sleeping: boolean;
  typingActive: boolean;
  idleSec: number;
}

export interface PetMonologueTriggerOptions {
  suppressed?: boolean;
  force?: boolean;
  bypassCooldown?: boolean;
}

type BucketSpec =
  | { key: MonologueScenario; kind: 'scenario'; scenario: MonologueScenario }
  | { key: `breed:${BuiltinBreedMonologueKey}`; kind: 'breed'; breed: BuiltinBreedMonologueKey };

const REACTIVE_SCENARIOS = new Set<MonologueScenario>([
  'boop',
  'pet',
  'todo',
  'payday',
  'peek',
  'sip',
  'dream',
]);

/** Direct user/milestone reactions kept active even in 'quiet' mode. */
const INTERACTIVE_SCENARIOS = new Set<MonologueScenario>([
  'boop',
  'pet',
  'todo',
  'payday',
]);

function getDefaultPetName(locale: ShippedLocale): string {
  switch (locale) {
    case 'zh-CN':
      return '摸鱼喵';
    case 'zh-TW':
      return '摸魚喵';
    case 'ja-JP':
      return 'モユ';
    case 'ko-KR':
      return '모유';
    default:
      return 'Moyu';
  }
}

export function getTimeOfDayScenario(
  hour: number,
): 'morning' | 'lunch' | 'afternoon' | 'night' | null {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 6 && h < 10) return 'morning';
  if (h >= 11 && h < 14) return 'lunch';
  if (h >= 14 && h < 18) return 'afternoon';
  if (h >= 21 || h < 5) return 'night';
  return null;
}

export function computeMonologueDurationSec(text: string): number {
  const len = text.trim().length;
  const raw = 3.2 + len * 0.082;
  return Math.max(3.6, Math.min(5.4, Math.round(raw * 100) / 100));
}

function getDefaultStorage(): PetMonologueStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in private/restricted sandboxes.
  }
  return null;
}

export class PetMonologueDirector {
  private readonly fast: boolean;
  private readonly storage: PetMonologueStorage | null;
  private readonly getHour: () => number;
  private readonly rng: () => number;

  private mode: PetMonologueMode;
  private locale: ShippedLocale;
  private breedId: string | null;
  private petName: string;

  /** Per-`(locale, bucket)` remaining shuffled line indices. */
  private readonly decks = new Map<string, number[]>();
  /** Global cross-bucket & cross-session history (`bucket:index` or `locale:bucket:index`). */
  private recentIds: string[] = [];
  private lastBucketKey: string | null = null;
  private lastSpontaneousBucketKey: string | null = null;

  private activePayload: PetMonologuePayload | null = null;
  private activeRemainingSec = 0;
  private suppressed = false;
  private spontaneousCooldownSec: number;
  private readonly scenarioCooldownUntil = new Map<MonologueScenario, number>();
  private clockSec = 0;

  constructor(options: PetMonologueOptions = {}) {
    this.fast = Boolean(options.fast);
    this.mode = normalizePetMonologueMode(options.mode);
    this.locale = options.locale ?? 'zh-CN';
    this.breedId = options.breedId ?? null;
    this.petName = (options.petName ?? '').trim();
    this.storage = options.storage === undefined ? getDefaultStorage() : options.storage;
    this.getHour = options.getHour ?? (() => new Date().getHours());
    this.rng = options.random ?? Math.random;
    this.spontaneousCooldownSec = this.initialSpontaneousDelay();
    this.loadHistory();
  }

  public getMode(): PetMonologueMode {
    return this.mode;
  }

  public setMode(mode: PetMonologueMode): void {
    const next = normalizePetMonologueMode(mode);
    if (this.mode === next) return;
    this.mode = next;
    if (next === 'quiet') {
      if (
        this.activePayload &&
        (this.activePayload.scenario === 'breed' || !INTERACTIVE_SCENARIOS.has(this.activePayload.scenario))
      ) {
        this.clearActive();
      }
      return;
    }
    const maxDelay = this.nextSpontaneousDelay();
    if (this.spontaneousCooldownSec > maxDelay) {
      this.spontaneousCooldownSec = maxDelay;
    }
  }

  public setLocale(locale: ShippedLocale): void {
    if (this.locale === locale) return;
    this.locale = locale;
  }

  public setBreed(breedId: string | null | undefined): void {
    this.breedId = breedId ?? null;
  }

  public setPetName(petName: string | null | undefined): void {
    this.petName = (petName ?? '').trim();
  }

  public setSuppressed(suppressed: boolean): PetMonologuePayload | null {
    this.suppressed = suppressed;
    if (suppressed && this.activePayload) {
      this.activePayload = null;
      this.activeRemainingSec = 0;
    }
    return this.activePayload;
  }

  public getActivePayload(): PetMonologuePayload | null {
    return this.activePayload;
  }

  public getRecentHistory(): readonly string[] {
    return this.recentIds;
  }

  public clearActive(): void {
    this.activePayload = null;
    this.activeRemainingSec = 0;
  }

  public resetCooldowns(): void {
    this.scenarioCooldownUntil.clear();
    this.spontaneousCooldownSec = this.nextSpontaneousDelay();
  }

  /**
   * Draw a non-repeating utterance from a scenario (optionally blending time-of-day
   * and current breed personality pools for awake spontaneous contexts).
   */
  public draw(
    scenario: MonologueScenario,
    options?: { allowBlend?: boolean },
  ): PetMonologuePayload {
    const allowBlend = options?.allowBlend ?? true;
    const spec = this.pickBucketSpec(scenario, allowBlend);
    const corpus = getMonologueCorpusForLocale(this.locale);

    const rawList =
      spec.kind === 'breed' ? corpus.breeds[spec.breed] : corpus.scenarios[spec.scenario];
    const deckKey = `${this.locale}:${spec.key}`;

    let deck = this.decks.get(deckKey);
    if (!deck || deck.length === 0) {
      deck = this.buildShuffledDeck(spec.key, rawList.length);
      this.decks.set(deckKey, deck);
    }

    const idx = deck.shift()!;
    const itemId = `${spec.key}:${idx}`;
    this.recordRecentId(itemId);
    this.lastBucketKey = spec.key;

    if (scenario === 'idle') {
      this.lastSpontaneousBucketKey = spec.key;
    }

    const meta =
      spec.kind === 'breed'
        ? {
            mood: 'cozy' as MonologueMood,
            icon: BREED_MONOLOGUE_ICON[spec.breed] ?? '🐾',
          }
        : SCENARIO_META[spec.scenario];

    const text = this.interpolateText(rawList[idx] ?? '');
    return {
      id: itemId,
      scenario: spec.kind === 'breed' ? 'breed' : spec.scenario,
      mood: meta.mood,
      icon: meta.icon,
      text,
      durationSec: computeMonologueDurationSec(text),
    };
  }

  /**
   * Convenience helper for MoyuSkitDirector's `'dream'` skit: draws strictly from the
   * anti-repeat `'dream'` bag and respects global recent history.
   */
  public drawDreamLine(): string {
    return this.draw('dream', { allowBlend: false }).text;
  }

  public trigger(
    scenario: MonologueScenario,
    options: PetMonologueTriggerOptions = {},
  ): PetMonologuePayload | null {
    if (options.suppressed ?? this.suppressed) {
      this.clearActive();
      return null;
    }

    if (this.mode === 'quiet' && !options.force && !INTERACTIVE_SCENARIOS.has(scenario)) {
      return null;
    }

    const cdUntil = this.scenarioCooldownUntil.get(scenario) ?? -Infinity;
    if (!options.force && !options.bypassCooldown && this.clockSec < cdUntil) {
      return null;
    }

    const isReactive = REACTIVE_SCENARIOS.has(scenario);
    if (this.activePayload && !options.force && !isReactive) {
      return null;
    }

    const payload = this.draw(scenario, { allowBlend: true });
    this.activePayload = payload;
    this.activeRemainingSec = payload.durationSec;

    const cooldown = this.getScenarioCooldownSec(scenario);
    this.scenarioCooldownUntil.set(scenario, this.clockSec + cooldown);

    if (scenario === 'idle' || scenario === 'typing') {
      this.spontaneousCooldownSec = this.nextSpontaneousDelay();
    }

    return payload;
  }

  public update(
    dt: number,
    context: PetMonologueUpdateContext,
  ): { changed: boolean; payload: PetMonologuePayload | null } {
    const safeDt = Math.max(0, dt);
    this.clockSec += safeDt;

    if (context.suppressed) {
      const hadActive = this.activePayload !== null;
      this.suppressed = true;
      this.clearActive();
      return { changed: hadActive, payload: null };
    }
    this.suppressed = false;

    let changed = false;
    if (this.activePayload) {
      this.activeRemainingSec -= safeDt;
      if (this.activeRemainingSec <= 0) {
        this.clearActive();
        this.spontaneousCooldownSec = this.nextSpontaneousDelay();
        changed = true;
      }
      return { changed, payload: this.activePayload };
    }

    if (context.sleeping || this.mode === 'quiet') {
      return { changed: false, payload: null };
    }

    const retryDelay = this.mode === 'chatty' ? (this.fast ? 2.5 : 4.5) : (this.fast ? 4.5 : 8.5);
    this.spontaneousCooldownSec -= safeDt;
    if (this.spontaneousCooldownSec <= 0) {
      if (context.typingActive) {
        const emitted = this.trigger('typing', { suppressed: false });
        if (emitted) return { changed: true, payload: emitted };
        this.spontaneousCooldownSec = retryDelay;
      } else if (context.idleSec >= 2.0) {
        const emitted = this.trigger('idle', { suppressed: false });
        if (emitted) return { changed: true, payload: emitted };
        this.spontaneousCooldownSec = retryDelay;
      } else {
        this.spontaneousCooldownSec = 2.0;
      }
    }

    return { changed: false, payload: null };
  }

  private getScenarioCooldownSec(scenario: MonologueScenario): number {
    const base = this.getBaseScenarioCooldownSec(scenario);
    return this.mode === 'chatty' ? Math.round(base * 0.5 * 100) / 100 : base;
  }

  private getBaseScenarioCooldownSec(scenario: MonologueScenario): number {
    switch (scenario) {
      case 'boop':
        return this.fast ? 2.4 : 5.5;
      case 'pet':
        return this.fast ? 3.5 : 8.0;
      case 'todo':
        return this.fast ? 2.0 : 4.5;
      case 'payday':
        return this.fast ? 3.2 : 8.0;
      case 'peek':
      case 'sip':
        return this.fast ? 2.5 : 4.2;
      case 'dream':
        return this.fast ? 3.0 : 6.0;
      case 'typing':
        return this.fast ? 8.0 : 18.0;
      case 'idle':
      case 'morning':
      case 'lunch':
      case 'afternoon':
      case 'night':
        return this.fast ? 6.0 : 14.0;
    }
  }

  private initialSpontaneousDelay(): number {
    const r = this.rng();
    if (this.mode === 'chatty') {
      return this.fast ? 2.0 + r * 1.5 : 4.0 + r * 2.5;
    }
    return this.fast ? 4.5 + r * 3.0 : 8.5 + r * 5.5;
  }

  private nextSpontaneousDelay(): number {
    const r = this.rng();
    if (this.mode === 'chatty') {
      return this.fast ? 3.5 + r * 2.0 : 6.5 + r * 4.5;
    }
    return this.fast ? 7.5 + r * 4.5 : 15.0 + r * 10.0;
  }

  private pickBucketSpec(scenario: MonologueScenario, allowBlend: boolean): BucketSpec {
    if (!allowBlend) {
      return { key: scenario, kind: 'scenario', scenario };
    }

    const breedKey = normalizeBreedMonologueKey(this.breedId);
    const timeScenario = getTimeOfDayScenario(this.getHour());

    if (scenario === 'idle') {
      const candidates: Array<{ spec: BucketSpec; weight: number }> = [
        { spec: { key: 'idle', kind: 'scenario', scenario: 'idle' }, weight: 0.48 },
      ];
      if (breedKey) {
        candidates.push({
          spec: { key: `breed:${breedKey}`, kind: 'breed', breed: breedKey },
          weight: 0.28,
        });
      }
      if (timeScenario) {
        candidates.push({
          spec: { key: timeScenario, kind: 'scenario', scenario: timeScenario },
          weight: 0.24,
        });
      }

      // Avoid picking the exact same bucket two spontaneous turns in a row when alternatives exist.
      const filtered =
        candidates.length > 1 && this.lastSpontaneousBucketKey
          ? candidates.filter((c) => c.spec.key !== this.lastSpontaneousBucketKey)
          : candidates;
      return this.pickWeighted(filtered);
    }

    if (scenario === 'typing') {
      const candidates: Array<{ spec: BucketSpec; weight: number }> = [
        { spec: { key: 'typing', kind: 'scenario', scenario: 'typing' }, weight: 0.72 },
      ];
      if (breedKey) {
        candidates.push({
          spec: { key: `breed:${breedKey}`, kind: 'breed', breed: breedKey },
          weight: 0.18,
        });
      }
      if (timeScenario) {
        candidates.push({
          spec: { key: timeScenario, kind: 'scenario', scenario: timeScenario },
          weight: 0.10,
        });
      }
      if (candidates.length > 1 && this.lastBucketKey && this.lastBucketKey !== 'typing') {
        return candidates[0].spec;
      }
      return this.pickWeighted(candidates);
    }

    return { key: scenario, kind: 'scenario', scenario };
  }

  private pickWeighted(candidates: ReadonlyArray<{ spec: BucketSpec; weight: number }>): BucketSpec {
    let total = 0;
    for (const c of candidates) total += c.weight;
    let roll = this.rng() * total;
    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) return c.spec;
    }
    return candidates[candidates.length - 1].spec;
  }

  private buildShuffledDeck(bucketKey: string, count: number): number[] {
    const indices: number[] = [];
    for (let i = 0; i < count; i += 1) indices.push(i);

    // Fisher-Yates shuffle
    for (let i = indices.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }

    // Partition into unseen vs recently spoken; place oldest-recent before newest-recent at tail
    const recentPos = new Map<string, number>();
    for (let i = 0; i < this.recentIds.length; i += 1) {
      recentPos.set(this.recentIds[i], i);
    }

    const fresh: number[] = [];
    const recent: number[] = [];
    for (const idx of indices) {
      const id = `${bucketKey}:${idx}`;
      if (recentPos.has(id)) recent.push(idx);
      else fresh.push(idx);
    }
    recent.sort((a, b) => (recentPos.get(`${bucketKey}:${a}`) ?? 0) - (recentPos.get(`${bucketKey}:${b}`) ?? 0));

    const deck = [...fresh, ...recent];
    // Guard immediate boundary repeat if bucket was just exhausted and rebuilt
    if (deck.length > 1 && this.recentIds.length > 0) {
      const lastSpoken = this.recentIds[this.recentIds.length - 1];
      if (`${bucketKey}:${deck[0]}` === lastSpoken) {
        const swapIdx = Math.min(deck.length - 1, Math.max(1, Math.floor(deck.length / 2)));
        const first = deck[0];
        deck[0] = deck[swapIdx];
        deck[swapIdx] = first;
      }
    }
    return deck;
  }

  private recordRecentId(id: string): void {
    const existingIdx = this.recentIds.indexOf(id);
    if (existingIdx !== -1) {
      this.recentIds.splice(existingIdx, 1);
    }
    this.recentIds.push(id);
    if (this.recentIds.length > RECENT_HISTORY_LIMIT) {
      this.recentIds.splice(0, this.recentIds.length - RECENT_HISTORY_LIMIT);
    }
    this.saveHistory();
  }

  private loadHistory(): void {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(MONOLOGUE_HISTORY_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.recentIds = parsed
          .filter((item): item is string => typeof item === 'string' && item.includes(':'))
          .slice(-RECENT_HISTORY_LIMIT);
      }
    } catch {
      this.recentIds = [];
    }
  }

  private saveHistory(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(MONOLOGUE_HISTORY_STORAGE_KEY, JSON.stringify(this.recentIds));
    } catch {
      // Ignore quota / sandbox write errors.
    }
  }

  private interpolateText(raw: string): string {
    const resolvedName = this.petName || getDefaultPetName(this.locale);
    return raw.replace(/\{name\}/g, resolvedName);
  }
}
