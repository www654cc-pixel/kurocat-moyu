import type { CatSkinConfig } from './catSkins';
import type { AccessoryLoadout, PlazaAdoptPackage } from './wardrobeTypes';
import { PLAZA_SEED_PRESETS } from './plazaSeedPresets';

/** A cat entry that may carry plaza accessories (headTop / face / neck loadout) on top of a plain skin. */
export type PlazaCatSkin = CatSkinConfig & { accessories?: AccessoryLoadout };

/** Friendly picker emojis for the baked-in plaza presets (they ship without emoji in the package). */
const PLAZA_CAT_EMOJI: Record<string, string> = {
  'midnight-witch-kuro': '🧙',
  'scholar-ragdoll-beret': '📚',
  'angel-hetero-white': '👼',
  'sprout-cow-cat': '🌱',
  'cyber-gamer-kuro': '🕶️',
  'chef-siamese-coal': '👨‍🍳',
  'calico-winter-scarf': '🧣',
  'tabby-fish-clip': '🐟',
  'floppy-silver-beret': '🎀',
};

/** The 9 official Skin Plaza presets, shipped offline so codes work without the plaza web server. */
export const PLAZA_BUILTIN_CATS: readonly PlazaCatSkin[] = PLAZA_SEED_PRESETS.map((pkg) => ({
  ...pkg.skin,
  builtin: true,
  emoji: pkg.skin.emoji ?? PLAZA_CAT_EMOJI[pkg.id],
  accessories: pkg.accessories,
}));

const IMPORTED_KEY = 'moyubox_plaza_imported_v1';

export function loadImportedPlazaPackages(): PlazaAdoptPackage[] {
  try {
    const raw = window.localStorage.getItem(IMPORTED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is PlazaAdoptPackage => {
      if (!item || typeof item !== 'object') return false;
      const rec = item as Partial<PlazaAdoptPackage>;
      return (
        typeof rec.id === 'string' &&
        rec.id.trim().length > 0 &&
        Boolean(rec.skin) &&
        typeof rec.skin === 'object' &&
        typeof rec.skin.id === 'string' &&
        rec.skin.id.trim().length > 0 &&
        typeof rec.skin.furColor === 'string'
      );
    });
  } catch {
    return [];
  }
}

function saveImportedPlazaPackages(list: PlazaAdoptPackage[]): void {
  try {
    window.localStorage.setItem(IMPORTED_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function loadImportedPlazaCats(): PlazaCatSkin[] {
  return loadImportedPlazaPackages().map((pkg) => ({ ...pkg.skin, accessories: pkg.accessories }));
}

/** Store a decoded adopt package; returns false when the id is already imported. */
export function addImportedPlazaPackage(pkg: PlazaAdoptPackage): boolean {
  const list = loadImportedPlazaPackages();
  if (list.some((p) => p.id === pkg.id)) return false;
  list.push(pkg);
  saveImportedPlazaPackages(list);
  return true;
}

export function removeImportedPlazaCat(id: string): void {
  saveImportedPlazaPackages(loadImportedPlazaPackages().filter((p) => p.id !== id));
}

/**
 * Merge plaza preset cats and user-imported cats onto a backend cat list.
 * Backend ids win; plaza entries are appended so both windows render them.
 */
export function withPlazaCats(list: CatSkinConfig[]): PlazaCatSkin[] {
  const out: PlazaCatSkin[] = list.map((cat) => cat as PlazaCatSkin);
  const seen = new Set(out.map((cat) => cat.id));
  for (const cat of [...PLAZA_BUILTIN_CATS, ...loadImportedPlazaCats()]) {
    if (seen.has(cat.id)) continue;
    seen.add(cat.id);
    out.push(cat);
  }
  return out;
}