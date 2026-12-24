import { AllowanceRate } from './allowanceRates';

export interface CalculationLine {
  startDate: string; // DD-MM-YY
  endDate: string; // DD-MM-YY
  description: string;
  isFullMonth: boolean;
  daysCount?: number;
  fullMonthsCount?: number;
  rate: number;
  divisor?: number;
  calculatedAmount: number;
  formattedAmount: string;
  breakdownItems?: BreakdownItem[];
}

export interface BreakdownItem {
  id: string;
  label: string;
  amount: number;
  operator: '+' | '-' | '*' | '/';
}

export interface MiscItem {
  id: string;
  label: string;
  amount: number;
  operator: '+' | '-' | '*' | '/';
}

export interface CalculationResult {
  penLines: CalculationLine[];
  penSubtotal: string;
  allowanceLines: CalculationLine[];
  allowanceSubtotal: string;
  miscItems?: MiscItem[];
  miscSubtotal?: string;
  grandTotal: string;
}

export interface PenRateChange {
  id: string;
  endDate: string;
  monthlyRate: number;
  includeAllowance?: boolean;
  breakdown?: BreakdownItem[];
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function parseDate(dateStr: string): Date {
  const parts = dateStr.trim().split(/[-/]/);
  if (parts.length !== 3) throw new Error('ရက်စွဲပုံစံ မမှန်ပါ။');

  let year: number;
  let month: number;
  let day: number;

  if (parts[0].length === 4) {
    year = Number(parts[0]);
    month = Number(parts[1]);
    day = Number(parts[2]);
  } else {
    day = Number(parts[0]);
    month = Number(parts[1]);
    year = Number(parts[2]);
    if (year < 100) year += 2000;
  }

  const date = new Date(year, month - 1, day);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw new Error('ရက်စွဲ မမှန်ပါ။');
  }
  return date;
}

function parseEffectiveDate(isoDate: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    throw new Error('Settings ထဲရှိ ထောက်ပံ့ကြေးအကျုံးဝင်ရက်စွဲ မမှန်ပါ။');
  }
  return parseDate(isoDate);
}

function formatDateShort(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).slice(-2);
  return `${day}-${month}-${year}`;
}

function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function formatAmount(amount: number): string {
  return roundMoney(amount).toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
}

function daysInclusive(startDate: Date, endDate: Date): number {
  const startUtc = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const endUtc = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  return Math.round((endUtc - startUtc) / 86_400_000) + 1;
}

function addDays(date: Date, count: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + count);
  return result;
}

function dateOnlyCompare(left: Date, right: Date): number {
  return left.getTime() - right.getTime();
}

export function evaluateBreakdown(items: BreakdownItem[], baseRate: number): number {
  let total = baseRate;
  for (const item of items) {
    if (!Number.isFinite(item.amount) || item.amount < 0) continue;
    switch (item.operator) {
      case '+':
        total += item.amount;
        break;
      case '-':
        total -= item.amount;
        break;
      case '*':
        total *= item.amount;
        break;
      case '/':
        if (item.amount !== 0) total /= item.amount;
        break;
    }
  }
  return roundMoney(total);
}

export function calculateArrears(
  startDateStr: string,
  endDateStr: string,
  monthlyPenRate: number,
  allowanceRates: AllowanceRate[],
  penRateChanges: PenRateChange[] = [],
  miscItems: MiscItem[] = [],
): CalculationResult {
  const startDate = parseDate(startDateStr);
  const endDate = parseDate(endDateStr);

  if (endDate < startDate) {
    throw new Error('အဆုံးရက်စွဲသည် စတင်ရက်စွဲထက် စောနေပါသည်။');
  }
  if (!Number.isFinite(monthlyPenRate) || monthlyPenRate < 0) {
    throw new Error('ပင်စင် / လစာနှုန်းထား မမှန်ပါ။');
  }

  const sortedSalaries = penRateChanges
    .map((salary) => ({
      ...salary,
      endDateValue: parseDate(salary.endDate),
      includeAllowance: salary.includeAllowance ?? true,
    }))
    .sort((left, right) => dateOnlyCompare(left.endDateValue, right.endDateValue));

  for (let index = 0; index < sortedSalaries.length; index += 1) {
    const salary = sortedSalaries[index];
    if (!Number.isFinite(salary.monthlyRate) || salary.monthlyRate < 0) {
      throw new Error('ယခင်လစာနှုန်းထား မမှန်ပါ။');
    }
    if (salary.endDateValue < startDate || salary.endDateValue > endDate) {
      throw new Error('ယခင်လစာ၏ အဆုံးရက်သည် တွက်မည့်ကာလအတွင်း ဖြစ်ရပါမည်။');
    }
    if (
      index > 0 &&
      dateOnlyCompare(sortedSalaries[index - 1].endDateValue, salary.endDateValue) === 0
    ) {
      throw new Error('ယခင်လစာများ၏ အဆုံးရက် ထပ်နေပါသည်။');
    }
  }

  const penLines: CalculationLine[] = [];
  const allowanceLines: CalculationLine[] = [];
  let segmentStart = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

  for (const previousSalary of sortedSalaries) {
    const segEnd = previousSalary.endDateValue;
    const bItems = previousSalary.breakdown && previousSalary.breakdown.length
      ? previousSalary.breakdown
      : undefined;
    penLines.push(...calculateLinesForRate(segmentStart, segEnd, previousSalary.monthlyRate, bItems));
    if (previousSalary.includeAllowance) {
      allowanceLines.push(...calculateAllowanceLinesForSegment(segmentStart, segEnd, allowanceRates));
    }
    segmentStart = addDays(segEnd, 1);
  }

  if (segmentStart <= endDate) {
    penLines.push(...calculateLinesForRate(segmentStart, endDate, monthlyPenRate));
    allowanceLines.push(...calculateAllowanceLinesForSegment(segmentStart, endDate, allowanceRates));
  }

  const penSubtotalNum = roundMoney(penLines.reduce((sum, line) => sum + line.calculatedAmount, 0));
  const allowanceSubtotalNum = roundMoney(allowanceLines.reduce((sum, line) => sum + line.calculatedAmount, 0));
  const miscSubtotalNum = evaluateBreakdown(miscItems, 0);
  const grandTotalNum = roundMoney(penSubtotalNum + allowanceSubtotalNum + miscSubtotalNum);

  return {
    penLines,
    penSubtotal: formatAmount(penSubtotalNum),
    allowanceLines,
    allowanceSubtotal: formatAmount(allowanceSubtotalNum),
    miscItems: miscItems.length ? miscItems : undefined,
    miscSubtotal: miscItems.length ? formatAmount(miscSubtotalNum) : undefined,
    grandTotal: formatAmount(grandTotalNum),
  };
}



function calculateAllowanceLinesForSegment(
  startDate: Date,
  endDate: Date,
  allowanceRates: AllowanceRate[],
): CalculationLine[] {
  // No allowance configured in Settings: no allowance for any part.
  if (!allowanceRates.length) return [];

  const sortedRates = allowanceRates
    .map((rate) => ({
      ...rate,
      effectiveDateValue: parseEffectiveDate(rate.effectiveDate),
    }))
    .sort((left, right) => dateOnlyCompare(left.effectiveDateValue, right.effectiveDateValue));

  for (let index = 0; index < sortedRates.length; index += 1) {
    if (!Number.isFinite(sortedRates[index].monthlyRate) || sortedRates[index].monthlyRate < 0) {
      throw new Error('Settings ထဲရှိ ထောက်ပံ့ကြေးနှုန်းထား မမှန်ပါ။');
    }
    if (
      index > 0 &&
      dateOnlyCompare(sortedRates[index - 1].effectiveDateValue, sortedRates[index].effectiveDateValue) === 0
    ) {
      throw new Error('ထောက်ပံ့ကြေးအတွက် အကျုံးဝင်ရက်စွဲ ထပ်နေပါသည်။ Settings တွင် စစ်ဆေးပါ။');
    }
  }

  let activeIndex = -1;
  sortedRates.forEach((rate, index) => {
    if (dateOnlyCompare(rate.effectiveDateValue, startDate) <= 0) activeIndex = index;
  });
  const lines: CalculationLine[] = [];
  let segmentStart = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

  if (activeIndex < 0) {
    // The segment starts before the first allowance effective date.
    // Allowance did not exist for that earlier part, so it is simply not
    // calculated there; allowance starts at the first effective date.
    const firstEffectiveDate = sortedRates[0].effectiveDateValue;
    if (dateOnlyCompare(firstEffectiveDate, endDate) > 0) return [];
    activeIndex = 0;
    segmentStart = new Date(
      firstEffectiveDate.getFullYear(),
      firstEffectiveDate.getMonth(),
      firstEffectiveDate.getDate(),
    );
  }

  while (segmentStart <= endDate) {
    const activeRate = sortedRates[activeIndex];
    const nextRate = sortedRates[activeIndex + 1];
    const segmentEnd =
      nextRate && nextRate.effectiveDateValue <= endDate
        ? addDays(nextRate.effectiveDateValue, -1)
        : endDate;

    lines.push(
      ...calculateLinesForRate(segmentStart, segmentEnd, activeRate.monthlyRate),
    );

    if (!nextRate || nextRate.effectiveDateValue > endDate) break;
    activeIndex += 1;
    segmentStart = new Date(
      nextRate.effectiveDateValue.getFullYear(),
      nextRate.effectiveDateValue.getMonth(),
      nextRate.effectiveDateValue.getDate(),
    );
  }

  return lines;
}

function calculateLinesForRate(
  startDate: Date,
  endDate: Date,
  monthlyRate: number,
  breakdownItems?: BreakdownItem[],
): CalculationLine[] {
  const lines: CalculationLine[] = [];
  let current = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

  const addPartialLine = (lineStart: Date, lineEnd: Date) => {
    const daysCount = daysInclusive(lineStart, lineEnd);
    const divisor = getDaysInMonth(lineStart.getFullYear(), lineStart.getMonth());
    const amount = roundMoney((daysCount * monthlyRate) / divisor);
    lines.push({
      startDate: formatDateShort(lineStart),
      endDate: formatDateShort(lineEnd),
      description: `${daysCount} ရက်`,
      isFullMonth: false,
      daysCount,
      rate: monthlyRate,
      divisor,
      calculatedAmount: amount,
      formattedAmount: formatAmount(amount),
      breakdownItems,
    });
  };

  if (current.getDate() > 1) {
    const monthEnd = new Date(
      current.getFullYear(),
      current.getMonth(),
      getDaysInMonth(current.getFullYear(), current.getMonth()),
    );
    const partialEnd = monthEnd < endDate ? monthEnd : endDate;
    addPartialLine(current, partialEnd);
    current = addDays(partialEnd, 1);
  }

  const fullMonthStart = new Date(current.getFullYear(), current.getMonth(), current.getDate());
  let fullMonthCount = 0;
  while (current <= endDate) {
    const monthEnd = new Date(
      current.getFullYear(),
      current.getMonth(),
      getDaysInMonth(current.getFullYear(), current.getMonth()),
    );
    if (current.getDate() !== 1 || monthEnd > endDate) break;
    fullMonthCount += 1;
    current = new Date(current.getFullYear(), current.getMonth() + 1, 1);
  }

  if (fullMonthCount > 0) {
    const fullMonthEnd = new Date(current.getFullYear(), current.getMonth(), 0);
    const amount = roundMoney(fullMonthCount * monthlyRate);
    lines.push({
      startDate: formatDateShort(fullMonthStart),
      endDate: formatDateShort(fullMonthEnd),
      description: `${fullMonthCount} လ`,
      isFullMonth: true,
      fullMonthsCount: fullMonthCount,
      rate: monthlyRate,
      calculatedAmount: amount,
      formattedAmount: formatAmount(amount),
      breakdownItems,
    });
  }

  if (current <= endDate) addPartialLine(current, endDate);
  return lines;
}
