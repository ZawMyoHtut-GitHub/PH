import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect, useRouter } from 'expo-router';
import { ALLOWANCE_RATES_STORAGE_KEY } from '@/utils/allowanceRates';
import type { AllowanceRate } from '@/utils/allowanceRates';
import {
  calculatePensionType,
  DEFAULT_ALLOWANCE_RATES,
  DEFAULT_LIFE_RISK_RATES,
  formatPensionMoney,
  LIFE_RISK_RATES_STORAGE_KEY,
  PENSION_METHODS,
  PENSION_TYPES,
  rateOnDate,
} from '@/utils/pensionType';
import type { DatedRate, PensionMethodId, PensionTypeId } from '@/utils/pensionType';

function toIsoDate(date: Date): string {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function formatDisplayDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}-${month}-${date.getFullYear()}`;
}

async function loadRates(key: string): Promise<DatedRate[] | null> {
  try {
    const stored = await AsyncStorage.getItem(key);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return null;
    return (parsed as DatedRate[]).filter(
      (rate) =>
        typeof rate?.effectiveDate === 'string' && Number.isFinite(rate?.monthlyRate),
    );
  } catch {
    return null;
  }
}

export default function PensionTypeScreen() {
  const router = useRouter();
  const [methodId, setMethodId] = useState<PensionMethodId>('post-2014');
  const [typeId, setTypeId] = useState<PensionTypeId>('superannuation');
  const [lastPayInput, setLastPayInput] = useState('');
  const [serviceYearsInput, setServiceYearsInput] = useState('');
  const [calculationDate, setCalculationDate] = useState(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [includeAllowance, setIncludeAllowance] = useState(true);
  const [includeLifeRisk, setIncludeLifeRisk] = useState(true);
  const [allowanceRates, setAllowanceRates] = useState<DatedRate[]>(DEFAULT_ALLOWANCE_RATES);
  const [lifeRiskRates, setLifeRiskRates] = useState<DatedRate[]>(DEFAULT_LIFE_RISK_RATES);

  // Reload rates whenever the tab regains focus, so Settings edits apply.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const [storedAllowance, storedLifeRisk] = await Promise.all([
          loadRates(ALLOWANCE_RATES_STORAGE_KEY),
          loadRates(LIFE_RISK_RATES_STORAGE_KEY),
        ]);
        if (!active) return;
        // Settings allowance history wins; Excel defaults only when empty,
        // and they are never written back into the arrears settings.
        setAllowanceRates(
          storedAllowance && storedAllowance.length > 0
            ? (storedAllowance as AllowanceRate[])
            : DEFAULT_ALLOWANCE_RATES,
        );
        setLifeRiskRates(
          storedLifeRisk && storedLifeRisk.length > 0
            ? storedLifeRisk
            : DEFAULT_LIFE_RISK_RATES,
        );
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  const calculationDateIso = toIsoDate(calculationDate);
  const allowanceRateForDate = rateOnDate(allowanceRates, calculationDateIso);
  const lifeRiskRateForDate = rateOnDate(lifeRiskRates, calculationDateIso);

  const lastPay = Number(lastPayInput.replace(/,/g, '').trim());
  const serviceYears = Number(serviceYearsInput.replace(/,/g, '').trim());
  const inputsValid =
    lastPayInput.trim() !== '' &&
    serviceYearsInput.trim() !== '' &&
    Number.isFinite(lastPay) &&
    lastPay > 0 &&
    Number.isFinite(serviceYears) &&
    serviceYears > 0;

  // Live recalculation: the result always matches the current inputs,
  // so it can never go stale.
  const result = useMemo(() => {
    if (!inputsValid) return null;
    try {
      return calculatePensionType({
        methodId,
        typeId,
        lastPay,
        serviceYears,
        calculationDate: calculationDateIso,
        includeAllowance,
        includeLifeRisk,
        allowanceRates,
        lifeRiskRates,
      });
    } catch {
      return null;
    }
  }, [
    inputsValid,
    methodId,
    typeId,
    lastPay,
    serviceYears,
    calculationDateIso,
    includeAllowance,
    includeLifeRisk,
    allowanceRates,
    lifeRiskRates,
  ]);

  const onCalculationDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) setCalculationDate(selectedDate);
  };

  const handleCalculate = () => {
    if (!lastPayInput.trim() || !Number.isFinite(lastPay) || lastPay <= 0) {
      Alert.alert('အချက်အလက် စစ်ဆေးပါ', 'နောက်ဆုံးထုတ်လစာကို မှန်ကန်စွာ ထည့်ပါ။');
      return;
    }
    if (!serviceYearsInput.trim() || !Number.isFinite(serviceYears) || serviceYears <= 0) {
      Alert.alert('အချက်အလက် စစ်ဆေးပါ', 'လုပ်သက် (နှစ်) ကို မှန်ကန်စွာ ထည့်ပါ။');
    }
  };

  const rateHelper = (rate: number) =>
    rate > 0 ? `လစဉ် ${formatPensionMoney(rate)}` : 'ဤရက်စွဲအတွက် နှုန်း မရှိပါ';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>ပင်စင်တွက်ရန်</Text>
        <Text style={styles.headerSubtitle}>ပင်စင်အမျိုးအစားအလိုက် တွက်ချက်ရန်</Text>
      </View>

      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Method */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconBox}>
                <Ionicons name="git-branch-outline" size={20} color="#1565C0" />
              </View>
              <Text style={styles.sectionTitle}>တွက်နည်း</Text>
            </View>
            <View style={styles.segmented}>
              {PENSION_METHODS.map((method) => {
                const selected = method.id === methodId;
                return (
                  <TouchableOpacity
                    key={method.id}
                    style={[styles.segment, selected && styles.segmentSelected]}
                    onPress={() => setMethodId(method.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={method.label}
                  >
                    <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                      {method.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Pension type */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconBox}>
                <Ionicons name="list-outline" size={20} color="#1565C0" />
              </View>
              <Text style={styles.sectionTitle}>ပင်စင်အမျိုးအစား</Text>
            </View>
            <View style={styles.chipWrap}>
              {PENSION_TYPES.map((type) => {
                const selected = type.id === typeId;
                return (
                  <TouchableOpacity
                    key={type.id}
                    style={[
                      styles.chip,
                      selected && styles.chipSelected,
                      !type.available && styles.chipDisabled,
                    ]}
                    onPress={() => type.available && setTypeId(type.id)}
                    disabled={!type.available}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled: !type.available }}
                    accessibilityLabel={
                      type.available ? type.label : `${type.label} (နောက်မှ ထည့်မည်)`
                    }
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected,
                        !type.available && styles.chipTextDisabled,
                      ]}
                    >
                      {type.label}
                      {type.available ? '' : ' (နောက်မှ ထည့်မည်)'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Inputs */}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconBox}>
                <Ionicons name="create-outline" size={20} color="#1565C0" />
              </View>
              <Text style={styles.sectionTitle}>အချက်အလက် ထည့်သွင်းရန်</Text>
            </View>

            <Text style={styles.label}>နောက်ဆုံးထုတ်လစာ</Text>
            <TextInput
              style={styles.input}
              value={lastPayInput}
              onChangeText={setLastPayInput}
              keyboardType="numeric"
              placeholder="ဥပမာ 369000"
              placeholderTextColor="#90A4AE"
              accessibilityLabel="နောက်ဆုံးထုတ်လစာ"
            />

            <Text style={[styles.label, styles.labelSpaced]}>လုပ်သက် (နှစ်)</Text>
            <TextInput
              style={styles.input}
              value={serviceYearsInput}
              onChangeText={setServiceYearsInput}
              keyboardType="decimal-pad"
              placeholder="ဥပမာ 29"
              placeholderTextColor="#90A4AE"
              accessibilityLabel="လုပ်သက် နှစ်"
            />
            <Text style={styles.helperText}>နှစ်ဖြင့်သာ ထည့်ပါ။ ဒသမလည်း ရပါသည်။</Text>

            <Text style={[styles.label, styles.labelSpaced]}>တွက်ချက်မည့်ရက်စွဲ</Text>
            <TouchableOpacity
              style={styles.datePickerButton}
              onPress={() => setShowDatePicker(true)}
              accessibilityRole="button"
              accessibilityLabel="တွက်ချက်မည့်ရက်စွဲ ရွေးရန်"
            >
              <View style={styles.iconContainer}>
                <Ionicons name="calendar-outline" size={20} color="#1565C0" />
              </View>
              <Text style={styles.datePickerButtonText}>
                {formatDisplayDate(calculationDate)}
              </Text>
            </TouchableOpacity>
            {showDatePicker && (
              <DateTimePicker
                value={calculationDate}
                mode="date"
                display="default"
                onChange={onCalculationDateChange}
              />
            )}
            <Text style={styles.helperText}>
              ထောက်ပံ့ကြေးနှင့် သက်စွန့်စရိတ် နှုန်းထားကို ဤရက်စွဲအလိုက် ရွေးပါမည်။
            </Text>

            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={styles.switchLabel}>သက်စွန့်စရိတ် ပါမည်</Text>
                <Text style={styles.helperText}>{rateHelper(lifeRiskRateForDate)}</Text>
              </View>
              <Switch
                value={includeLifeRisk}
                onValueChange={setIncludeLifeRisk}
                trackColor={{ false: '#B0BEC5', true: '#90CAF9' }}
                thumbColor={includeLifeRisk ? '#1565C0' : '#ECEFF1'}
                accessibilityLabel="သက်စွန့်စရိတ် ပါမည်"
              />
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={styles.switchLabel}>ထောက်ပံ့ကြေး ပါမည်</Text>
                <Text style={styles.helperText}>{rateHelper(allowanceRateForDate)}</Text>
              </View>
              <Switch
                value={includeAllowance}
                onValueChange={setIncludeAllowance}
                trackColor={{ false: '#B0BEC5', true: '#90CAF9' }}
                thumbColor={includeAllowance ? '#1565C0' : '#ECEFF1'}
                accessibilityLabel="ထောက်ပံ့ကြေး ပါမည်"
              />
            </View>

            <TouchableOpacity
              style={styles.calculateButton}
              onPress={handleCalculate}
              accessibilityRole="button"
              accessibilityLabel="တွက်ချက်ရန်"
            >
              <Ionicons name="calculator-outline" size={22} color="#FFFFFF" />
              <Text style={styles.calculateButtonText}>တွက်ချက်ရန်</Text>
            </TouchableOpacity>
          </View>

          {/* Result */}
          {result ? (
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIconBox}>
                  <Ionicons name="cash-outline" size={20} color="#1565C0" />
                </View>
                <Text style={styles.sectionTitle}>
                  ရလဒ် — {result.typeLabel} ({result.methodLabel})
                </Text>
              </View>

              {result.lines.map((line) => (
                <View key={line.key} style={styles.resultLine}>
                  <View style={styles.resultLineText}>
                    <Text style={styles.resultLineLabel}>{line.label}</Text>
                    <Text style={styles.resultLineFormula}>{line.formula}</Text>
                  </View>
                  <Text style={styles.resultLineAmount}>{line.formattedAmount}</Text>
                </View>
              ))}

              <View style={styles.monthlyTotalBox}>
                <Text style={styles.monthlyTotalLabel}>လစဉ် စုစုပေါင်း ရရှိငွေ</Text>
                <Text style={styles.monthlyTotalValue}>
                  {formatPensionMoney(result.monthlyTotal)}
                </Text>
              </View>
              {result.award !== null && (
                <Text style={styles.helperText}>
                  လုပ်သက်ဆုသည် တစ်ကြိမ်တည်း ရရှိငွေဖြစ်ပြီး လစဉ် စုစုပေါင်းတွင် မပါပါ။
                </Text>
              )}
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.emptyText}>
                နောက်ဆုံးထုတ်လစာနှင့် လုပ်သက် (နှစ်) ကို ထည့်ပါက ရလဒ်ကို ဤနေရာတွင်
                ပြပါမည်။
              </Text>
            </View>
          )}

          {/* Formula Builder entry */}
          <TouchableOpacity
            style={styles.formulaBuilderButton}
            onPress={() => router.push('/formula')}
            accessibilityRole="button"
            accessibilityLabel="အတုံးတွက်နည်းများ ဖွင့်ရန်"
          >
            <Ionicons name="apps-outline" size={24} color="#FFFFFF" />
            <View style={styles.formulaBuilderTextBox}>
              <Text style={styles.formulaBuilderTitle}>အတုံးတွက်နည်းများ</Text>
              <Text style={styles.formulaBuilderSubtitle}>
                တွက်နည်းကို အတုံးလေးတွေ စီပြီး ကိုယ်တိုင် ဖန်တီးရန်
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#1565C0',
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    backgroundColor: '#1565C0',
    paddingVertical: 16,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: '#BBDEFB',
    fontSize: 14,
    marginTop: 4,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  sectionIconBox: {
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
    padding: 7,
  },
  sectionTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1565C0',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 52,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  segmentSelected: {
    backgroundColor: '#1565C0',
  },
  segmentText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1565C0',
    textAlign: 'center',
  },
  segmentTextSelected: {
    color: '#FFFFFF',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 48,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#90CAF9',
    borderRadius: 24,
    backgroundColor: '#F5F9FF',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chipSelected: {
    backgroundColor: '#1565C0',
    borderColor: '#1565C0',
  },
  chipDisabled: {
    backgroundColor: '#ECEFF1',
    borderColor: '#CFD8DC',
  },
  chipText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1565C0',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  chipTextDisabled: {
    color: '#90A4AE',
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#263238',
    marginBottom: 6,
  },
  labelSpaced: {
    marginTop: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: '#B0BEC5',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 52,
    fontSize: 16,
    backgroundColor: '#FAFAFA',
    color: '#111111',
    minWidth: 0,
  },
  helperText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#455A64',
    marginTop: 6,
  },
  datePickerButton: {
    borderWidth: 1,
    borderColor: '#90CAF9',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 52,
    backgroundColor: '#F5F9FF',
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    backgroundColor: '#E3F2FD',
    borderRadius: 6,
    padding: 6,
    marginRight: 8,
  },
  datePickerButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    marginTop: 10,
    gap: 12,
  },
  switchText: {
    flex: 1,
    minWidth: 0,
  },
  switchLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#263238',
  },
  calculateButton: {
    minHeight: 58,
    marginTop: 18,
    borderRadius: 12,
    backgroundColor: '#1565C0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  calculateButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
  },
  resultLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  resultLineText: {
    flex: 1,
    minWidth: 0,
  },
  resultLineLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#263238',
  },
  resultLineFormula: {
    fontSize: 14,
    lineHeight: 20,
    color: '#607D8B',
    marginTop: 2,
  },
  resultLineAmount: {
    minWidth: 110,
    flexShrink: 0,
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
    textAlign: 'right',
  },
  monthlyTotalBox: {
    marginTop: 16,
    padding: 18,
    minHeight: 72,
    borderRadius: 12,
    backgroundColor: '#E3F2FD',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  monthlyTotalLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    fontWeight: 'bold',
    color: '#0D47A1',
  },
  monthlyTotalValue: {
    flexShrink: 0,
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0D47A1',
    textAlign: 'right',
  },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#455A64',
    textAlign: 'center',
  },

  formulaBuilderButton: {
    minHeight: 72,
    borderRadius: 16,
    backgroundColor: '#1565C0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginBottom: 16,
  },
  formulaBuilderTextBox: { flex: 1, minWidth: 0 },
  formulaBuilderTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: 'bold' },
  formulaBuilderSubtitle: { color: '#BBDEFB', fontSize: 14, marginTop: 3 },
});
