export interface AllowanceRate {
  id: string;
  /** Inclusive effective date in YYYY-MM-DD format. */
  effectiveDate: string;
  monthlyRate: number;
}

export const ALLOWANCE_RATES_STORAGE_KEY = 'PENSION_HELPER_ALLOWANCE_RATES';

export function normalizeAllowanceEffectiveDate(input: string): string {
  const match = input.trim().match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (!match) {
    throw new Error('ရက်စွဲကို ရက်-လ-နှစ် (ဥပမာ 1-5-2023) ပုံစံဖြင့် ထည့်ပါ။');
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error('အကျုံးဝင်ရက်စွဲ မမှန်ပါ။');
  }

  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ].join('-');
}

export function formatAllowanceEffectiveDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}-${month}-${year}`;
}
