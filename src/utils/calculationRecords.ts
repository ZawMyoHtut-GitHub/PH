import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AllowanceRate } from './allowanceRates';
import type { CalculationResult, PenRateChange, MiscItem } from './calculationEngine';

const STORAGE_KEY = 'PENSION_HELPER_CALCULATION_RECORDS';

export interface CalculationRecord {
  id: string;
  savedAt: string;
  rankAndName: string;
  startDate: string;
  endDate: string;
  monthlyPenRate: number;
  previousSalaries: PenRateChange[];
  allowanceRates: AllowanceRate[];
  miscItems?: MiscItem[];
  result: CalculationResult;
}

export type NewCalculationRecord = Omit<CalculationRecord, 'id' | 'savedAt'>;

export async function getCalculationRecords(): Promise<CalculationRecord[]> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) return [];

  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed)) return [];

  return (parsed as CalculationRecord[]).sort(
    (left, right) => right.savedAt.localeCompare(left.savedAt),
  );
}

export async function saveCalculationRecord(
  record: NewCalculationRecord,
): Promise<CalculationRecord> {
  const existing = await getCalculationRecords();
  const savedRecord: CalculationRecord = {
    ...record,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([savedRecord, ...existing]),
  );
  return savedRecord;
}

export async function deleteCalculationRecords(ids: string[]): Promise<CalculationRecord[]> {
  const selectedIds = new Set(ids);
  const remaining = (await getCalculationRecords()).filter(
    (record) => !selectedIds.has(record.id),
  );
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
  return remaining;
}
