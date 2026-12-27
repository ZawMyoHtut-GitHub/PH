import type { AllowanceRate } from './allowanceRates';

/**
 * ပင်စင်အမျိုးအစားအလိုက် တွက်ချက်မှု (Pension-type calculation).
 *
 * Logic extracted from the Pension Management System side, originally from
 * the office spreadsheet `pesion_calculator.xlsx` with Zaw's confirmed rules.
 * Pure and UI-independent, mirroring calculationEngine style, so the screen
 * only holds state. Calculation methods live in a registry
 * (PENSION_METHODS) because methods differ by era and more will be added.
 */

export type PensionMethodId = 'pre-2014' | 'post-2014';

export type PensionTypeId =
  | 'superannuation' // သက်ပြည့်
  | 'retiring' // နှစ်ပြည့်
  | 'invalid' // နာမကျန်း
  | 'compensation' // လျော့ပေါ့
  | 'disability' // မသန်စွမ်း (formula not yet given)
  | 'special-disability' // အထူးမသန်စွမ်း (formula not yet given)
  | 'family' // မိသားစုပင်စင်
  | 'family-ngyein' // မိသားစုပင်စင်(ငြိမ်းကွယ်)
  | 'special-family-injured' // မိသားစုအထူးပင်စင်(ကျ)
  | 'special-family-death'; // မိသားစုအထူးပင်စင်(သေ)

export interface PensionTypeOption {
  id: PensionTypeId;
  label: string;
  /** False while Zaw has not given the formula yet; UI shows it disabled. */
  available: boolean;
}

export const PENSION_TYPES: PensionTypeOption[] = [
  { id: 'superannuation', label: 'သက်ပြည့်', available: true },
  { id: 'retiring', label: 'နှစ်ပြည့်', available: true },
  { id: 'invalid', label: 'နာမကျန်း', available: true },
  { id: 'compensation', label: 'လျော့ပေါ့', available: true },
  { id: 'disability', label: 'မသန်စွမ်း', available: false },
  { id: 'special-disability', label: 'အထူးမသန်စွမ်း', available: false },
  { id: 'family', label: 'မိသားစုပင်စင်', available: true },
  { id: 'family-ngyein', label: 'မိသားစုပင်စင်(ငြိမ်းကွယ်)', available: true },
  { id: 'special-family-injured', label: 'မိသားစုအထူးပင်စင်(ကျ)', available: true },
  { id: 'special-family-death', label: 'မိသားစုအထူးပင်စင်(သေ)', available: true },
];

export interface DatedRate {
  id: string;
  /** Inclusive effective date in YYYY-MM-DD format. */
  effectiveDate: string;
  monthlyRate: number;
}

export const LIFE_RISK_RATES_STORAGE_KEY = 'PENSION_HELPER_LIFE_RISK_RATES';

/** Excel defaults, shown/used when Settings has no life-risk rates yet. */
export const DEFAULT_LIFE_RISK_RATES: DatedRate[] = [
  { id: 'default-life-risk-2022-08-01', effectiveDate: '2022-08-01', monthlyRate: 10000 },
  { id: 'default-life-risk-2023-11-01', effectiveDate: '2023-11-01', monthlyRate: 30000 },
  { id: 'default-life-risk-2024-01-01', effectiveDate: '2024-01-01', monthlyRate: 50000 },
];

/** Excel defaults, used by this calculator only when Settings allowance history is empty. */
export const DEFAULT_ALLOWANCE_RATES: AllowanceRate[] = [
  { id: 'default-allowance-2023-10-01', effectiveDate: '2023-10-01', monthlyRate: 30000 },
  { id: 'default-allowance-2024-08-01', effectiveDate: '2024-08-01', monthlyRate: 60000 },
  { id: 'default-allowance-2025-10-01', effectiveDate: '2025-10-01', monthlyRate: 90000 },
];

/**
 * Rate in force on a date: the latest effective date on or before it.
 * Returns 0 when no rate covers the date yet — never an error.
 */
export function rateOnDate(rates: DatedRate[], dateIso: string): number {
  let applied = 0;
  let appliedDate = '';
  for (const rate of rates) {
    if (rate.effectiveDate <= dateIso && rate.effectiveDate >= appliedDate) {
      applied = rate.monthlyRate;
      appliedDate = rate.effectiveDate;
    }
  }
  return applied;
}

export interface PensionTypeInput {
  methodId: PensionMethodId;
  typeId: PensionTypeId;
  /** နောက်ဆုံးထုတ်လစာ (lpc) */
  lastPay: number;
  /** လုပ်သက် (nqs), years only; decimals accepted. */
  serviceYears: number;
  /** Calculation date, YYYY-MM-DD, used for rate lookup. */
  calculationDate: string;
  includeAllowance: boolean;
  includeLifeRisk: boolean;
  allowanceRates: DatedRate[];
  lifeRiskRates: DatedRate[];
}

export interface PensionTypeLine {
  key: 'pension' | 'award' | 'child' | 'education' | 'allowance';
  label: string;
  /** Burmese formula text shown under the label, e.g. "(369,000 + 50,000) × 29 ÷ 60". */
  formula: string;
  amount: number;
  formattedAmount: string;
  /** Monthly lines add into the monthly total; the award is one-time. */
  monthly: boolean;
}

export interface PensionTypeResult {
  methodLabel: string;
  typeLabel: string;
  pension: number;
  award: number | null;
  child: number;
  education: number;
  allowance: number;
  monthlyTotal: number;
  lifeRiskRateApplied: number;
  allowanceRateApplied: number;
  lines: PensionTypeLine[];
}

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function formatPensionMoney(amount: number): string {
  return roundMoney(amount).toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
}

function fmt(amount: number): string {
  return formatPensionMoney(amount);
}

interface MethodComputation {
  /** Base monthly pension before family ratios. */
  basePension: number;
  baseFormula: string;
  award: number;
  awardFormula: string;
}

export interface PensionMethod {
  id: PensionMethodId;
  label: string;
  computeBase: (lastPay: number, serviceYears: number, lifeRiskRate: number) => MethodComputation;
}

/**
 * Method registry — add a new era/method here without touching the screen.
 * Pre-2014 (Zaw: "၁၄ မတိုင်မီက အားလုံးအတူတူပဲ"): base = lpc×nqs÷70 with
 * no life-risk in the base, award = lpc×nqs÷2. Post-2014: life-risk joins
 * the base when its toggle is on.
 */
export const PENSION_METHODS: PensionMethod[] = [
  {
    id: 'pre-2014',
    label: '၂၀၁၄ မတိုင်မီ',
    computeBase: (lastPay, serviceYears) => ({
      basePension: (lastPay * serviceYears) / 70,
      baseFormula: `${fmt(lastPay)} × ${serviceYears} ÷ 70`,
      award: (lastPay * serviceYears) / 2,
      awardFormula: `${fmt(lastPay)} × ${serviceYears} ÷ 2`,
    }),
  },
  {
    id: 'post-2014',
    label: '၂၀၁၄ နောက်ပိုင်း',
    computeBase: (lastPay, serviceYears, lifeRiskRate) => {
      const combined = lastPay + lifeRiskRate;
      const combinedText =
        lifeRiskRate > 0 ? `(${fmt(lastPay)} + ${fmt(lifeRiskRate)})` : fmt(lastPay);
      return {
        basePension: (combined * serviceYears) / 60,
        baseFormula: `${combinedText} × ${serviceYears} ÷ 60`,
        award: combined * serviceYears * 0.75,
        awardFormula: `${combinedText} × ${serviceYears} × 75%`,
      };
    },
  },
];

export function calculatePensionType(input: PensionTypeInput): PensionTypeResult {
  const method = PENSION_METHODS.find((item) => item.id === input.methodId);
  if (!method) throw new Error('တွက်နည်းကို ရွေးပါ။');
  const type = PENSION_TYPES.find((item) => item.id === input.typeId);
  if (!type) throw new Error('ပင်စင်အမျိုးအစားကို ရွေးပါ။');
  if (!type.available) {
    throw new Error('ဤအမျိုးအစားအတွက် တွက်နည်း မထည့်ရသေးပါ။');
  }
  if (!Number.isFinite(input.lastPay) || input.lastPay <= 0) {
    throw new Error('နောက်ဆုံးထုတ်လစာကို မှန်ကန်စွာ ထည့်ပါ။');
  }
  if (!Number.isFinite(input.serviceYears) || input.serviceYears <= 0) {
    throw new Error('လုပ်သက် (နှစ်) ကို မှန်ကန်စွာ ထည့်ပါ။');
  }

  const { lastPay, serviceYears } = input;
  const lifeRiskRateApplied = input.includeLifeRisk
    ? rateOnDate(input.lifeRiskRates, input.calculationDate)
    : 0;
  const allowanceRateApplied = input.includeAllowance
    ? rateOnDate(input.allowanceRates, input.calculationDate)
    : 0;

  const { basePension, baseFormula, award, awardFormula } = method.computeBase(
    lastPay,
    serviceYears,
    lifeRiskRateApplied,
  );

  let pension: number;
  let pensionFormula: string;
  let awardAmount: number | null = award;
  let child = 0;
  let education = 0;

  switch (input.typeId) {
    case 'family':
      pension = basePension * 0.5;
      pensionFormula = `(${baseFormula}) × 50%`;
      break;
    case 'family-ngyein':
      pension = lastPay * serviceYears * 0.015 * (3 / 4);
      pensionFormula = `${fmt(lastPay)} × ${serviceYears} × 1.5% × 3/4`;
      awardAmount = null;
      break;
    case 'special-family-injured':
      pension = basePension * 0.75;
      pensionFormula = `(${baseFormula}) × 75%`;
      child = lastPay * 0.08;
      education = lastPay * 0.08;
      break;
    case 'special-family-death':
      pension = lastPay * 0.5;
      pensionFormula = `${fmt(lastPay)} × 50%`;
      child = lastPay * 0.08;
      education = lastPay * 0.08;
      break;
    default:
      pension = basePension;
      pensionFormula = baseFormula;
      break;
  }

  const allowance = allowanceRateApplied;
  const monthlyTotal = pension + child + education + allowance;

  const lines: PensionTypeLine[] = [
    {
      key: 'pension',
      label: 'ပင်စင်လစာ',
      formula: pensionFormula,
      amount: roundMoney(pension),
      formattedAmount: fmt(pension),
      monthly: true,
    },
  ];
  if (child > 0) {
    lines.push({
      key: 'child',
      label: 'ကလေးစရိတ်',
      formula: `${fmt(lastPay)} × 8%`,
      amount: roundMoney(child),
      formattedAmount: fmt(child),
      monthly: true,
    });
  }
  if (education > 0) {
    lines.push({
      key: 'education',
      label: 'ပညာသင်စရိတ်',
      formula: `${fmt(lastPay)} × 8%`,
      amount: roundMoney(education),
      formattedAmount: fmt(education),
      monthly: true,
    });
  }
  if (input.includeAllowance) {
    lines.push({
      key: 'allowance',
      label: 'ထောက်ပံ့ကြေး (ပို/ထောက်)',
      formula: allowance > 0 ? `လစဉ် ${fmt(allowance)}` : 'ဤရက်စွဲအတွက် နှုန်း မရှိပါ',
      amount: roundMoney(allowance),
      formattedAmount: fmt(allowance),
      monthly: true,
    });
  }
  if (awardAmount !== null) {
    lines.push({
      key: 'award',
      label: 'လုပ်သက်ဆု (တစ်ကြိမ်တည်း)',
      formula: awardFormula,
      amount: roundMoney(awardAmount),
      formattedAmount: fmt(awardAmount),
      monthly: false,
    });
  }

  return {
    methodLabel: method.label,
    typeLabel: type.label,
    pension: roundMoney(pension),
    award: awardAmount === null ? null : roundMoney(awardAmount),
    child: roundMoney(child),
    education: roundMoney(education),
    allowance: roundMoney(allowance),
    monthlyTotal: roundMoney(monthlyTotal),
    lifeRiskRateApplied,
    allowanceRateApplied,
    lines,
  };
}
