import AsyncStorage from '@react-native-async-storage/async-storage';
import { buildSeedStore } from './formulaBuilder';
import type { FormulaStore } from './formulaBuilder';

/**
 * Persistence for the Formula Builder. Kept apart from the pure logic in
 * formulaBuilder.ts and from the screen, per AGENTS.md architecture rules.
 */

export const FORMULA_BUILDER_STORAGE_KEY = 'PENSION_HELPER_FORMULA_BUILDER';

export interface LoadResult {
  store: FormulaStore;
  /** Burmese notice when stored data could not be read and seed was used. */
  notice: string | null;
}

function isValidStore(value: unknown): value is FormulaStore {
  if (!value || typeof value !== 'object') return false;
  const store = value as Partial<FormulaStore>;
  return (
    Array.isArray(store.variables) &&
    Array.isArray(store.formulas) &&
    Array.isArray(store.groups) &&
    typeof store.seededVersion === 'number'
  );
}

export async function loadFormulaStore(): Promise<LoadResult> {
  try {
    const stored = await AsyncStorage.getItem(FORMULA_BUILDER_STORAGE_KEY);
    if (!stored) {
      const seed = buildSeedStore();
      await saveFormulaStore(seed);
      return { store: seed, notice: null };
    }
    const parsed: unknown = JSON.parse(stored);
    if (!isValidStore(parsed)) {
      return {
        store: buildSeedStore(),
        notice: 'သိမ်းထားသော တွက်နည်းများ ဖတ်မရသဖြင့် မူလတွက်နည်းများ ပြန်ထားလိုက်ပါသည်။',
      };
    }
    return { store: parsed, notice: null };
  } catch {
    return {
      store: buildSeedStore(),
      notice: 'သိမ်းထားသော တွက်နည်းများ ဖတ်မရသဖြင့် မူလတွက်နည်းများ ပြန်ထားလိုက်ပါသည်။',
    };
  }
}

export async function saveFormulaStore(store: FormulaStore): Promise<void> {
  await AsyncStorage.setItem(FORMULA_BUILDER_STORAGE_KEY, JSON.stringify(store));
}
