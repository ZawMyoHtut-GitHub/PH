/**
 * အတုံးတွက်နည်း (Formula Builder) — live, user-created calculation formulas.
 *
 * Zaw's design (2026-12-27): formulas are not fixed in code. A formula is a
 * named row of blocks (variables, operators, constants, percent, parentheses,
 * or another formula's result). Formulas live separately under groups, groups
 * nest inside groups, and a saved formula can itself be used as a block in
 * another formula. Named variable blocks become the required inputs when a
 * formula or group is used.
 *
 * This module is pure and UI-independent: data model, seed data (ordinary
 * editable data matching pensionType.ts), validation, safe evaluation
 * (recursive descent, never eval), cycle detection, and required-input
 * collection. Storage lives in formulaStorage.ts.
 */

export interface VariableDef {
  id: string;
  name: string;
}

export type Block =
  | { kind: 'variable'; variableId: string }
  | { kind: 'constant'; value: number }
  | { kind: 'operator'; op: '+' | '-' | '*' | '/' }
  | { kind: 'percent' }
  | { kind: 'openParen' }
  | { kind: 'closeParen' }
  | { kind: 'formulaRef'; formulaId: string };

export interface FormulaDef {
  id: string;
  name: string;
  groupId: string;
  blocks: Block[];
}

export interface GroupDef {
  id: string;
  name: string;
  parentGroupId: string | null;
}

export interface FormulaStore {
  variables: VariableDef[];
  formulas: FormulaDef[];
  groups: GroupDef[];
  seededVersion: number;
}

export const FORMULA_SEED_VERSION = 1;

export class FormulaError extends Error {}

// ---------------------------------------------------------------------------
// Seed data: existing pension logic as ordinary editable blocks.
// ---------------------------------------------------------------------------

const V = {
  lastPay: 'var-last-pay',
  service: 'var-service-years',
  lifeRisk: 'var-life-risk',
  allowance: 'var-allowance',
};

const v = (variableId: string): Block => ({ kind: 'variable', variableId });
const c = (value: number): Block => ({ kind: 'constant', value });
const op = (o: '+' | '-' | '*' | '/'): Block => ({ kind: 'operator', op: o });
const pct: Block = { kind: 'percent' };
const open: Block = { kind: 'openParen' };
const close: Block = { kind: 'closeParen' };

interface SeedType {
  slug: string;
  name: string;
  /** Pension formula blocks, or null while Zaw has not given the formula. */
  pension: ((era: 'pre' | 'post') => Block[]) | null;
  award: ((era: 'pre' | 'post') => Block[]) | null;
  childEducation: boolean;
}

function baseBlocks(era: 'pre' | 'post'): Block[] {
  return era === 'post'
    ? [open, v(V.lastPay), op('+'), v(V.lifeRisk), close, op('*'), v(V.service), op('/'), c(60)]
    : [v(V.lastPay), op('*'), v(V.service), op('/'), c(70)];
}

function awardBlocks(era: 'pre' | 'post'): Block[] {
  return era === 'post'
    ? [open, v(V.lastPay), op('+'), v(V.lifeRisk), close, op('*'), v(V.service), op('*'), c(75), pct]
    : [v(V.lastPay), op('*'), v(V.service), op('/'), c(2)];
}

const SEED_TYPES: SeedType[] = [
  { slug: 'superannuation', name: 'သက်ပြည့်', pension: baseBlocks, award: awardBlocks, childEducation: false },
  { slug: 'retiring', name: 'နှစ်ပြည့်', pension: baseBlocks, award: awardBlocks, childEducation: false },
  { slug: 'invalid', name: 'နာမကျန်း', pension: baseBlocks, award: awardBlocks, childEducation: false },
  { slug: 'compensation', name: 'လျော့ပေါ့', pension: baseBlocks, award: awardBlocks, childEducation: false },
  // Disability formulas not yet given by Zaw: empty groups to fill in later.
  { slug: 'disability', name: 'မသန်စွမ်း', pension: null, award: null, childEducation: false },
  { slug: 'special-disability', name: 'အထူးမသန်စွမ်း', pension: null, award: null, childEducation: false },
  {
    slug: 'family',
    name: 'မိသားစုပင်စင်',
    pension: (era) => [...baseBlocks(era), op('*'), c(50), pct],
    award: awardBlocks,
    childEducation: false,
  },
  {
    slug: 'family-ngyein',
    name: 'မိသားစုပင်စင်(ငြိမ်းကွယ်)',
    pension: () => [v(V.lastPay), op('*'), v(V.service), op('*'), c(1.5), pct, op('*'), c(3), op('/'), c(4)],
    award: null, // No award for ငြိမ်းကွယ်.
    childEducation: false,
  },
  {
    slug: 'special-family-injured',
    name: 'မိသားစုအထူးပင်စင်(ကျ)',
    pension: (era) => [...baseBlocks(era), op('*'), c(75), pct],
    award: awardBlocks,
    childEducation: true,
  },
  {
    slug: 'special-family-death',
    name: 'မိသားစုအထူးပင်စင်(သေ)',
    pension: () => [v(V.lastPay), op('*'), c(50), pct],
    award: awardBlocks,
    childEducation: true,
  },
];

export function buildSeedStore(): FormulaStore {
  const variables: VariableDef[] = [
    { id: V.lastPay, name: 'နောက်ဆုံးထုတ်လစာ' },
    { id: V.service, name: 'လုပ်သက်' },
    { id: V.lifeRisk, name: 'သက်စွန့်စရိတ်' },
    { id: V.allowance, name: 'ထောက်ပံ့ကြေး' },
  ];
  const groups: GroupDef[] = [];
  const formulas: FormulaDef[] = [];

  const eras: { era: 'pre' | 'post'; groupId: string; groupName: string }[] = [
    { era: 'pre', groupId: 'group-pre-2014', groupName: '၂၀၁၄ မတိုင်မီ' },
    { era: 'post', groupId: 'group-post-2014', groupName: '၂၀၁၄ နောက်ပိုင်း' },
  ];

  for (const { era, groupId, groupName } of eras) {
    groups.push({ id: groupId, name: groupName, parentGroupId: null });
    for (const type of SEED_TYPES) {
      const typeGroupId = `group-${era}-${type.slug}`;
      groups.push({ id: typeGroupId, name: type.name, parentGroupId: groupId });
      if (type.pension) {
        formulas.push({
          id: `formula-${era}-${type.slug}-pension`,
          name: 'ပင်စင်လစာ',
          groupId: typeGroupId,
          blocks: type.pension(era),
        });
      }
      if (type.award) {
        formulas.push({
          id: `formula-${era}-${type.slug}-award`,
          name: 'လုပ်သက်ဆု',
          groupId: typeGroupId,
          blocks: type.award(era),
        });
      }
      if (type.childEducation) {
        formulas.push({
          id: `formula-${era}-${type.slug}-child`,
          name: 'ကလေးစရိတ်',
          groupId: typeGroupId,
          blocks: [v(V.lastPay), op('*'), c(8), pct],
        });
        formulas.push({
          id: `formula-${era}-${type.slug}-education`,
          name: 'ပညာသင်စရိတ်',
          groupId: typeGroupId,
          blocks: [v(V.lastPay), op('*'), c(8), pct],
        });
      }
      if (type.pension) {
        formulas.push({
          id: `formula-${era}-${type.slug}-allowance`,
          name: 'ထောက်ပံ့ကြေး',
          groupId: typeGroupId,
          blocks: [v(V.allowance)],
        });
      }
    }
  }

  return { variables, formulas, groups, seededVersion: FORMULA_SEED_VERSION };
}

// ---------------------------------------------------------------------------
// Lookups and tree helpers
// ---------------------------------------------------------------------------

export function variableName(store: FormulaStore, variableId: string): string {
  return store.variables.find((item) => item.id === variableId)?.name ?? 'မသိကိန်း';
}

export function formulaById(store: FormulaStore, formulaId: string): FormulaDef | undefined {
  return store.formulas.find((item) => item.id === formulaId);
}

export function groupById(store: FormulaStore, groupId: string): GroupDef | undefined {
  return store.groups.find((item) => item.id === groupId);
}

export function childGroups(store: FormulaStore, parentGroupId: string | null): GroupDef[] {
  return store.groups.filter((group) => group.parentGroupId === parentGroupId);
}

export function groupFormulas(store: FormulaStore, groupId: string): FormulaDef[] {
  return store.formulas.filter((formula) => formula.groupId === groupId);
}

/** "၂၀၁၄ နောက်ပိုင်း > သက်ပြည့်" style path for a group. */
export function groupPath(store: FormulaStore, groupId: string): string {
  const names: string[] = [];
  let current = groupById(store, groupId);
  const guard = new Set<string>();
  while (current && !guard.has(current.id)) {
    guard.add(current.id);
    names.unshift(current.name);
    current = current.parentGroupId ? groupById(store, current.parentGroupId) : undefined;
  }
  return names.join(' > ');
}

/** All group ids in a subtree, including the group itself. */
export function subtreeGroupIds(store: FormulaStore, groupId: string): string[] {
  const result: string[] = [];
  const queue = [groupId];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    for (const child of childGroups(store, id)) queue.push(child.id);
  }
  return result;
}

/** Every formula in a group subtree, in tree order. */
export function subtreeFormulas(store: FormulaStore, groupId: string): FormulaDef[] {
  const ordered: FormulaDef[] = [];
  const visit = (id: string, seen: Set<string>) => {
    if (seen.has(id)) return;
    seen.add(id);
    ordered.push(...groupFormulas(store, id));
    for (const child of childGroups(store, id)) visit(child.id, seen);
  };
  visit(groupId, new Set());
  return ordered;
}

// ---------------------------------------------------------------------------
// Rendering blocks as readable Burmese formula text
// ---------------------------------------------------------------------------

const OPERATOR_TEXT: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

export function blockText(store: FormulaStore, block: Block): string {
  switch (block.kind) {
    case 'variable':
      return variableName(store, block.variableId);
    case 'constant':
      return String(block.value);
    case 'operator':
      return OPERATOR_TEXT[block.op];
    case 'percent':
      return '%';
    case 'openParen':
      return '(';
    case 'closeParen':
      return ')';
    case 'formulaRef': {
      const ref = formulaById(store, block.formulaId);
      return ref ? `[${ref.name}]` : '[တွက်နည်း]';
    }
  }
}

export function formulaText(store: FormulaStore, blocks: Block[]): string {
  return blocks.map((block) => blockText(store, block)).join(' ');
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function isValueBlock(block: Block): boolean {
  return block.kind === 'variable' || block.kind === 'constant' || block.kind === 'formulaRef';
}

/**
 * Validate a block row. Returns a Burmese error message, or null when valid.
 * `selfFormulaId` is the formula being edited, for cycle detection.
 */
export function validateBlocks(
  store: FormulaStore,
  blocks: Block[],
  selfFormulaId?: string,
): string | null {
  if (blocks.length === 0) return 'အတုံးတွေ အရင် စီပေးပါ။';

  let depth = 0;
  let expectValue = true;
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (expectValue) {
      if (block.kind === 'operator') {
        // Unary minus is allowed at the start or after an operator/open paren.
        if (block.op === '-') continue;
        return 'သင်္ကေတ နှစ်ခု ဆက်ထည့်ထားပါတယ်။ ကြားမှာ ကိန်းတစ်ခု ထည့်ပေးပါ။';
      }
      if (block.kind === 'closeParen') return 'ကွင်းပိတ် ပိုနေပါတယ်။';
      if (block.kind === 'percent') return '% ကို ကိန်းရဲ့ နောက်မှာပဲ ထားပေးပါ။';
      if (block.kind === 'openParen') {
        depth += 1;
        continue;
      }
      // A value block.
      if (block.kind === 'variable' && !store.variables.some((item) => item.id === block.variableId)) {
        return 'မသိကိန်း တစ်ခုကို ရှာမတွေ့ပါ။';
      }
      if (block.kind === 'formulaRef') {
        if (!formulaById(store, block.formulaId)) return 'ချိတ်ထားတဲ့ တွက်နည်းကို ရှာမတွေ့ပါ။';
        if (selfFormulaId && block.formulaId === selfFormulaId) {
          return 'ကိုယ့်တွက်နည်းကိုယ် ပြန်ချိတ်လို့ မရပါ။';
        }
      }
      if (block.kind === 'constant' && !Number.isFinite(block.value)) {
        return 'ကိန်းသေ တန်ဖိုး မမှန်ပါ။';
      }
      expectValue = false;
    } else {
      if (isValueBlock(block) || block.kind === 'openParen') {
        return 'ကိန်း နှစ်ခုကြားမှာ သင်္ကေတ (+ − × ÷) ထည့်ပေးပါ။';
      }
      if (block.kind === 'percent') continue;
      if (block.kind === 'closeParen') {
        depth -= 1;
        if (depth < 0) return 'ကွင်းပိတ် ပိုနေပါတယ်။';
        continue;
      }
      // Binary operator.
      expectValue = true;
    }
  }
  if (depth !== 0) return 'ကွင်း မပိတ်ရသေးပါ။';
  if (expectValue) return 'နောက်ဆုံးမှာ သင်္ကေတ ချန်ထားပါတယ်။ ကိန်းတစ်ခု ထပ်ထည့်ပေးပါ။';

  if (selfFormulaId) {
    const cycle = findCycle(store, selfFormulaId, blocks);
    if (cycle) return `တွက်နည်းတွေ ပတ်လည်ချိတ်နေပါတယ်: ${cycle}`;
  }
  return null;
}

/** Direct formula references inside a block row. */
export function referencedFormulaIds(blocks: Block[]): string[] {
  const ids: string[] = [];
  for (const block of blocks) {
    if (block.kind === 'formulaRef' && !ids.includes(block.formulaId)) ids.push(block.formulaId);
  }
  return ids;
}

/**
 * If saving `blocks` as formula `selfFormulaId` would create a reference
 * cycle, return the cycle as readable names; otherwise null.
 */
export function findCycle(
  store: FormulaStore,
  selfFormulaId: string,
  blocks: Block[],
): string | null {
  const nameOf = (id: string) => formulaById(store, id)?.name ?? id;
  const visit = (id: string, path: string[]): string | null => {
    if (id === selfFormulaId) return [...path, nameOf(id)].join(' → ');
    if (path.length > 50) return null;
    const formula = formulaById(store, id);
    if (!formula) return null;
    for (const refId of referencedFormulaIds(formula.blocks)) {
      const found = visit(refId, [...path, nameOf(id)]);
      if (found) return found;
    }
    return null;
  };
  for (const refId of referencedFormulaIds(blocks)) {
    const found = visit(refId, [nameOf(selfFormulaId)]);
    if (found) return found;
  }
  return null;
}

/** Would adding a reference to `targetId` inside `selfFormulaId` cycle? */
export function wouldCycle(store: FormulaStore, selfFormulaId: string, targetId: string): boolean {
  if (targetId === selfFormulaId) return true;
  return findCycle(store, selfFormulaId, [{ kind: 'formulaRef', formulaId: targetId }]) !== null;
}

// ---------------------------------------------------------------------------
// Required inputs (transitive variables)
// ---------------------------------------------------------------------------

export function requiredVariablesForBlocks(
  store: FormulaStore,
  blocks: Block[],
  seenFormulas: Set<string> = new Set(),
): VariableDef[] {
  const result: VariableDef[] = [];
  const add = (variableId: string) => {
    const def = store.variables.find((item) => item.id === variableId);
    if (def && !result.some((item) => item.id === def.id)) result.push(def);
  };
  for (const block of blocks) {
    if (block.kind === 'variable') add(block.variableId);
    if (block.kind === 'formulaRef' && !seenFormulas.has(block.formulaId)) {
      seenFormulas.add(block.formulaId);
      const ref = formulaById(store, block.formulaId);
      if (ref) {
        for (const def of requiredVariablesForBlocks(store, ref.blocks, seenFormulas)) {
          add(def.id);
        }
      }
    }
  }
  return result;
}

export function requiredVariablesForFormula(store: FormulaStore, formulaId: string): VariableDef[] {
  const formula = formulaById(store, formulaId);
  if (!formula) return [];
  return requiredVariablesForBlocks(store, formula.blocks, new Set([formulaId]));
}

export function requiredVariablesForGroup(store: FormulaStore, groupId: string): VariableDef[] {
  const result: VariableDef[] = [];
  for (const formula of subtreeFormulas(store, groupId)) {
    for (const def of requiredVariablesForFormula(store, formula.id)) {
      if (!result.some((item) => item.id === def.id)) result.push(def);
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Evaluation (recursive descent, deterministic, no eval)
// ---------------------------------------------------------------------------

export type VariableValues = Record<string, number>;

interface Parser {
  store: FormulaStore;
  blocks: Block[];
  pos: number;
  values: VariableValues;
  visiting: Set<string>;
}

function peek(parser: Parser): Block | undefined {
  return parser.blocks[parser.pos];
}

function parseExpression(parser: Parser): number {
  let value = parseTerm(parser);
  for (;;) {
    const block = peek(parser);
    if (block?.kind === 'operator' && (block.op === '+' || block.op === '-')) {
      parser.pos += 1;
      const rhs = parseTerm(parser);
      value = block.op === '+' ? value + rhs : value - rhs;
    } else {
      return value;
    }
  }
}

function parseTerm(parser: Parser): number {
  let value = parseFactor(parser);
  for (;;) {
    const block = peek(parser);
    if (block?.kind === 'operator' && (block.op === '*' || block.op === '/')) {
      parser.pos += 1;
      const rhs = parseFactor(parser);
      if (block.op === '/') {
        if (rhs === 0) throw new FormulaError('၀ ဖြင့် စားလို့ မရပါ။');
        value /= rhs;
      } else {
        value *= rhs;
      }
    } else {
      return value;
    }
  }
}

function parseFactor(parser: Parser): number {
  let value = parseUnary(parser);
  while (peek(parser)?.kind === 'percent') {
    parser.pos += 1;
    value /= 100;
  }
  return value;
}

function parseUnary(parser: Parser): number {
  const block = peek(parser);
  if (block?.kind === 'operator' && block.op === '-') {
    parser.pos += 1;
    return -parseUnary(parser);
  }
  return parsePrimary(parser);
}

function parsePrimary(parser: Parser): number {
  const block = peek(parser);
  if (!block) throw new FormulaError('တွက်နည်း မပြည့်စုံပါ။');
  parser.pos += 1;
  switch (block.kind) {
    case 'constant':
      return block.value;
    case 'variable': {
      const value = parser.values[block.variableId];
      if (value === undefined || !Number.isFinite(value)) {
        throw new FormulaError(`"${variableName(parser.store, block.variableId)}" တန်ဖိုး ထည့်ပေးပါ။`);
      }
      return value;
    }
    case 'formulaRef': {
      if (parser.visiting.has(block.formulaId)) {
        throw new FormulaError('တွက်နည်းတွေ ပတ်လည်ချိတ်နေပါတယ်။');
      }
      const ref = formulaById(parser.store, block.formulaId);
      if (!ref) throw new FormulaError('ချိတ်ထားတဲ့ တွက်နည်းကို ရှာမတွေ့ပါ။');
      return evaluateBlocks(parser.store, ref.blocks, parser.values, new Set(parser.visiting).add(block.formulaId));
    }
    case 'openParen': {
      const value = parseExpression(parser);
      if (peek(parser)?.kind !== 'closeParen') throw new FormulaError('ကွင်း မပိတ်ရသေးပါ။');
      parser.pos += 1;
      return value;
    }
    default:
      throw new FormulaError('တွက်နည်း ပုံစံ မမှန်ပါ။');
  }
}

export function evaluateBlocks(
  store: FormulaStore,
  blocks: Block[],
  values: VariableValues,
  visiting: Set<string> = new Set(),
): number {
  const parser: Parser = { store, blocks, pos: 0, values, visiting };
  const result = parseExpression(parser);
  if (parser.pos !== blocks.length) throw new FormulaError('တွက်နည်း ပုံစံ မမှန်ပါ။');
  if (!Number.isFinite(result)) throw new FormulaError('ရလဒ် မမှန်ပါ။');
  return result;
}

export function evaluateFormula(
  store: FormulaStore,
  formulaId: string,
  values: VariableValues,
): number {
  const formula = formulaById(store, formulaId);
  if (!formula) throw new FormulaError('တွက်နည်းကို ရှာမတွေ့ပါ။');
  return evaluateBlocks(store, formula.blocks, values, new Set([formulaId]));
}

export interface GroupResultLine {
  formulaId: string;
  formulaName: string;
  groupPath: string;
  formulaText: string;
  amount: number;
}

export function evaluateGroup(
  store: FormulaStore,
  groupId: string,
  values: VariableValues,
): GroupResultLine[] {
  return subtreeFormulas(store, groupId).map((formula) => ({
    formulaId: formula.id,
    formulaName: formula.name,
    groupPath: groupPath(store, formula.groupId),
    formulaText: formulaText(store, formula.blocks),
    amount: evaluateFormula(store, formula.id, values),
  }));
}

/** Money formatting matching PH (2 decimal places, thousands separators). */
export function formatFormulaMoney(amount: number): string {
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
