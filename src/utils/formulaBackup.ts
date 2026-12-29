import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { validateBlocks } from './formulaBuilder';
import type { Block, FormulaStore } from './formulaBuilder';
import { loadFormulaStore, saveFormulaStore } from './formulaStorage';

/**
 * Formula backup as a shareable JSON file (Zaw's choice, 2026-12-29):
 * export the whole formula store to a file he can keep anywhere
 * (Drive / Viber / files) and import it back later. Formulas only —
 * signatories and rates are deliberately not included. The file format
 * carries a version so it can grow later without breaking old backups.
 */

export const FORMULA_BACKUP_FORMAT_VERSION = 1;
const APP_VERSION = '1.3.0';

export interface FormulaBackupFile {
  app: 'Pension Helper';
  type: 'formula-backup';
  formatVersion: number;
  appVersion: string;
  exportedAt: string;
  data: { formulas: FormulaStore };
}

export function serializeFormulaBackup(store: FormulaStore, exportedAt = new Date()): string {
  const backup: FormulaBackupFile = {
    app: 'Pension Helper',
    type: 'formula-backup',
    formatVersion: FORMULA_BACKUP_FORMAT_VERSION,
    appVersion: APP_VERSION,
    exportedAt: exportedAt.toISOString(),
    data: { formulas: store },
  };
  return JSON.stringify(backup, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseBlock(value: unknown): Block | null {
  if (!isRecord(value) || typeof value.kind !== 'string') return null;
  switch (value.kind) {
    case 'variable':
      return isNonEmptyString(value.variableId)
        ? { kind: 'variable', variableId: value.variableId }
        : null;
    case 'constant':
      return typeof value.value === 'number' && Number.isFinite(value.value)
        ? { kind: 'constant', value: value.value }
        : null;
    case 'operator':
      return value.op === '+' || value.op === '-' || value.op === '*' || value.op === '/'
        ? { kind: 'operator', op: value.op }
        : null;
    case 'percent':
      return { kind: 'percent' };
    case 'openParen':
      return { kind: 'openParen' };
    case 'closeParen':
      return { kind: 'closeParen' };
    case 'formulaRef':
      return isNonEmptyString(value.formulaId)
        ? { kind: 'formulaRef', formulaId: value.formulaId }
        : null;
    default:
      return null;
  }
}

/**
 * Parse and thoroughly validate a backup file's text. Returns the store,
 * or a Burmese error message. Nothing is applied here — the caller asks
 * Zaw to confirm before replacing the current store.
 */
export function parseFormulaBackup(
  text: string,
): { store: FormulaStore } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: 'ဖိုင်ကို ဖတ်မရပါ။ Pension Helper က ထုတ်ထားတဲ့ backup ဖိုင် ဟုတ်မဟုတ် စစ်ပေးပါ။' };
  }
  if (!isRecord(parsed) || parsed.type !== 'formula-backup' || !isRecord(parsed.data)) {
    return { error: 'ဒီဖိုင်က တွက်နည်း backup ဖိုင် မဟုတ်ပါ။' };
  }
  if (typeof parsed.formatVersion !== 'number' || parsed.formatVersion > FORMULA_BACKUP_FORMAT_VERSION) {
    return { error: 'ဒီ backup ဖိုင်က app ဗားရှင်းအသစ်က ထုတ်ထားတာမို့ အရင် app ကို update လုပ်ပေးပါ။' };
  }
  const raw = parsed.data.formulas;
  if (!isRecord(raw) || !Array.isArray(raw.variables) || !Array.isArray(raw.formulas) || !Array.isArray(raw.groups)) {
    return { error: 'backup ဖိုင်ထဲမှာ တွက်နည်း အချက်အလက် မပြည့်စုံပါ။' };
  }

  const variables: FormulaStore['variables'] = [];
  const variableIds = new Set<string>();
  for (const item of raw.variables) {
    if (!isRecord(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.name)) {
      return { error: 'မသိကိန်း တစ်ခုရဲ့ အချက်အလက် မမှန်ပါ။' };
    }
    if (variableIds.has(item.id)) return { error: 'မသိကိန်း အမှတ်အသား ထပ်နေပါတယ်။' };
    variableIds.add(item.id);
    variables.push({ id: item.id, name: item.name });
  }

  const groups: FormulaStore['groups'] = [];
  const groupIds = new Set<string>();
  for (const item of raw.groups) {
    if (
      !isRecord(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.name) ||
      !(item.parentGroupId === null || isNonEmptyString(item.parentGroupId))
    ) {
      return { error: 'အုပ်စု တစ်ခုရဲ့ အချက်အလက် မမှန်ပါ။' };
    }
    if (groupIds.has(item.id)) return { error: 'အုပ်စု အမှတ်အသား ထပ်နေပါတယ်။' };
    groupIds.add(item.id);
    groups.push({ id: item.id, name: item.name, parentGroupId: item.parentGroupId });
  }
  for (const group of groups) {
    if (group.parentGroupId !== null && !groupIds.has(group.parentGroupId)) {
      return { error: `“${group.name}” အုပ်စုရဲ့ အပေါ်အုပ်စုကို ရှာမတွေ့ပါ။` };
    }
    // Group nesting must not loop.
    const seen = new Set<string>([group.id]);
    let parentId = group.parentGroupId;
    while (parentId !== null) {
      if (seen.has(parentId)) return { error: 'အုပ်စုတွေ ပတ်လည်ချိတ်နေပါတယ်။' };
      seen.add(parentId);
      parentId = groups.find((item) => item.id === parentId)?.parentGroupId ?? null;
    }
  }

  const formulas: FormulaStore['formulas'] = [];
  const formulaIds = new Set<string>();
  for (const item of raw.formulas) {
    if (
      !isRecord(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.name) ||
      !isNonEmptyString(item.groupId) ||
      !Array.isArray(item.blocks)
    ) {
      return { error: 'တွက်နည်း တစ်ခုရဲ့ အချက်အလက် မမှန်ပါ။' };
    }
    if (formulaIds.has(item.id)) return { error: 'တွက်နည်း အမှတ်အသား ထပ်နေပါတယ်။' };
    if (!groupIds.has(item.groupId)) {
      return { error: `“${item.name}” တွက်နည်းရဲ့ အုပ်စုကို ရှာမတွေ့ပါ။` };
    }
    const blocks: Block[] = [];
    for (const rawBlock of item.blocks) {
      const block = parseBlock(rawBlock);
      if (!block) return { error: `“${item.name}” တွက်နည်းထဲမှာ မမှန်တဲ့ အပိုင်း ပါနေပါတယ်။` };
      blocks.push(block);
    }
    formulaIds.add(item.id);
    formulas.push({ id: item.id, name: item.name, groupId: item.groupId, blocks });
  }

  const store: FormulaStore = {
    variables,
    formulas,
    groups,
    seededVersion: typeof raw.seededVersion === 'number' ? raw.seededVersion : 1,
  };

  // References, block order, parentheses and reference cycles.
  for (const formula of formulas) {
    const problem = validateBlocks(store, formula.blocks, formula.id);
    if (problem) {
      const readable = problem.replace('အတုံးတွေ အရင် စီပေးပါ။', 'တွက်နည်း အလွတ်ဖြစ်နေပါတယ်။');
      return { error: `“${formula.name}” တွက်နည်း မမှန်ပါ။ ${readable}` };
    }
  }

  return { store };
}

function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `pension-helper-formulas-${stamp}.json`;
}

/** Export current formulas to a JSON file and open the share sheet. */
export async function exportFormulaBackup(): Promise<void> {
  const { store } = await loadFormulaStore();
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('ဤစက်တွင် ဖိုင်မျှဝေခြင်းကို မရရှိနိုင်ပါ။');
  }
  const file = new File(Paths.cache, backupFileName());
  if (file.exists) file.delete();
  file.create();
  file.write(serializeFormulaBackup(store));
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'တွက်နည်း backup ဖိုင်ကို သိမ်းရန်',
    UTI: '.json',
  });
}

export type ImportPickResult =
  | { status: 'cancelled' }
  | { status: 'error'; message: string }
  | { status: 'ready'; store: FormulaStore };

/**
 * Let Zaw pick a backup file and validate it. Does not apply anything;
 * the caller confirms with him, then calls applyFormulaBackup.
 * expo-document-picker is lazy-loaded so Expo Go (no native module)
 * reports unavailable instead of crashing, like ExpoInAppUpdates did.
 */
export async function pickFormulaBackup(): Promise<ImportPickResult> {
  let DocumentPicker: typeof import('expo-document-picker');
  try {
    DocumentPicker = await import('expo-document-picker');
  } catch {
    return {
      status: 'error',
      message: 'ဖိုင်ရွေးတဲ့ အပိုင်း မရရှိနိုင်ပါ။ app build အသစ်မှာ စမ်းပေးပါ။',
    };
  }
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (picked.canceled || picked.assets.length === 0) return { status: 'cancelled' };
  let text: string;
  try {
    text = await new File(picked.assets[0].uri).text();
  } catch {
    return { status: 'error', message: 'ရွေးထားတဲ့ ဖိုင်ကို ဖတ်မရပါ။' };
  }
  const parsed = parseFormulaBackup(text);
  if ('error' in parsed) return { status: 'error', message: parsed.error };
  return { status: 'ready', store: parsed.store };
}

/** Replace the current formula store with an imported one (after confirmation). */
export async function applyFormulaBackup(store: FormulaStore): Promise<void> {
  await saveFormulaStore(store);
}
