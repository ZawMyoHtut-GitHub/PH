import React, { useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Switch,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { calculateArrears, evaluateBreakdown } from '@/utils/calculationEngine';
import type { CalculationResult, PenRateChange, BreakdownItem, MiscItem } from '@/utils/calculationEngine';
import { ALLOWANCE_RATES_STORAGE_KEY } from '@/utils/allowanceRates';
import type { AllowanceRate } from '@/utils/allowanceRates';
import { generateAndSharePdf } from '@/utils/pdfGenerator';
import { saveCalculationRecord } from '@/utils/calculationRecords';

export default function CalculatorScreen() {
  const [startDate, setStartDate] = useState('ရက်အစ');
  const [endDate, setEndDate] = useState('ရက်အဆုံး');
  const [penRate, setPenRate] = useState('');

  // Additional PDF information
  const [rankAndName, setRankAndName] = useState('');

  // Picker states
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [isPdfActionRunning, setIsPdfActionRunning] = useState(false);
  const pdfActionLock = useRef(false);

  const parseDateToObj = (dateStr: string): Date => {
    try {
      const parts = dateStr.trim().split(/[-/]/);
      if (parts.length === 3) {
        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        let year = parseInt(parts[2], 10);
        if (year < 100) year += 2000;
        return new Date(year, month, day);
      }
    } catch {}
    return new Date(2026, 1, 1);
  };

  const formatDateToString = (date: Date,startDayOne:boolean=false): string => {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = String(date.getFullYear()).slice(-2);
    return startDayOne ? `01-${month}-${year}` : `${day}-${month}-${year}`;
  };

  const [startDateObj, setStartDateObj] = useState<Date>(() => parseDateToObj('01-02-26'));
  const [endDateObj, setEndDateObj] = useState<Date>(() => parseDateToObj('22-08-26'));
  const [previousSalaries, setPreviousSalaries] = useState<PenRateChange[]>([]);
  const [isAddingPenRate, setIsAddingPenRate] = useState(false);
  const [newPreviousSalaryRate, setNewPreviousSalaryRate] = useState('');
  const [newPreviousSalaryIncludeAllowance, setNewPreviousSalaryIncludeAllowance] = useState(true);
  const [newPreviousSalaryEndDate, setNewPreviousSalaryEndDate] = useState<Date>(() => parseDateToObj('01-02-26'));
  const [showPreviousSalaryDatePicker, setShowPreviousSalaryDatePicker] = useState(false);

  // Miscellaneous items (ဆုငွေ / ထပ်ဆောင်းငွေများ)
  const [miscItems, setMiscItems] = useState<MiscItem[]>([]);
  const [isAddingMisc, setIsAddingMisc] = useState(false);
  const [miscLabel, setMiscLabel] = useState('');
  const [miscAmount, setMiscAmount] = useState('');
  const [miscOperator, setMiscOperator] = useState<'+' | '-' | '*' | '/'>(
    '+',
  );

  // Previous salary breakdown states
  const [showBreakdownEditor, setShowBreakdownEditor] = useState(false);
  const [breakdownItems, setBreakdownItems] = useState<BreakdownItem[]>([]);
  const [breakdownLabel, setBreakdownLabel] = useState('');
  const [breakdownAmount, setBreakdownAmount] = useState('');
  const [breakdownOperator, setBreakdownOperator] = useState<'+' | '-' | '*' | '/'>(
    '+',
  );

  const [result, setResult] = useState<CalculationResult | null>(null);
  const [calculatedAllowanceRates, setCalculatedAllowanceRates] = useState<AllowanceRate[]>([]);
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addBreakdownItem = () => {
    const amt = Number(breakdownAmount.replace(/,/g, '').trim());
    if (!breakdownLabel.trim() || !Number.isFinite(amt) || amt < 0) {
      Alert.alert('အချက်အလက် စစ်ဆေးပါ', 'အမျိုးအမည်နှင့် ငွေပမာဏကို မှန်ကန်စွာထည့်ပါ။');
      return;
    }
    const newItem: BreakdownItem = {
      id: Date.now().toString(),
      label: breakdownLabel.trim(),
      amount: amt,
      operator: breakdownOperator,
    };
    const updated = [...breakdownItems, newItem];
    setBreakdownItems(updated);
    setBreakdownLabel('');
    setBreakdownAmount('');
    const evaluated = evaluateBreakdown(updated, 0);
    setNewPreviousSalaryRate(String(evaluated));
  };

  const removeBreakdownItem = (id: string) => {
    const updated = breakdownItems.filter((item) => item.id !== id);
    setBreakdownItems(updated);
    const evaluated = evaluateBreakdown(updated, 0);
    setNewPreviousSalaryRate(String(evaluated));
  };

  const addMiscItem = () => {
    const amt = Number(miscAmount.replace(/,/g, '').trim());
    if (!miscLabel.trim() || !Number.isFinite(amt) || amt < 0) {
      Alert.alert('အချက်အလက် စစ်ဆေးပါ', 'အမျိုးအမည်နှင့် ငွေပမာဏကို မှန်ကန်စွာထည့်ပါ။');
      return;
    }
    const newItem: MiscItem = {
      id: Date.now().toString(),
      label: miscLabel.trim(),
      amount: amt,
      operator: miscOperator,
    };
    setMiscItems([...miscItems, newItem]);
    setMiscLabel('');
    setMiscAmount('');
    setIsAddingMisc(false);
    setResult(null);
  };

  const removeMiscItem = (id: string) => {
    setMiscItems(miscItems.filter((item) => item.id !== id));
    setResult(null);
  };

  const handleCalculate = async () => {
    setError(null);
    try {
      if (!penRate.trim()) throw new Error('ပင်စင် / လစာနှုန်းထားကို ထည့်ပါ။');
      const pRate = Number(penRate.replace(/,/g, '').trim());
      const storedRates = await AsyncStorage.getItem(ALLOWANCE_RATES_STORAGE_KEY);
      const allowanceRates: AllowanceRate[] = storedRates ? JSON.parse(storedRates) : [];
      const calcResult = calculateArrears(startDate, endDate, pRate, allowanceRates, previousSalaries, miscItems);
      setCalculatedAllowanceRates(allowanceRates);
      setResult(calcResult);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'တွက်ချက်မှုတွင် အမှားရှိနေပါသည်။');
      setResult(null);
      setCalculatedAllowanceRates([]);
    }
  };

  const runPdfAction = async (mode: 'share' | 'print') => {
    if (!result) {
      Alert.alert('သတိပေးချက်', 'ကျေးဇူးပြု၍ ဦးစွာ တွက်ချက်ပါ။');
      return;
    }
    if (pdfActionLock.current) return;

    pdfActionLock.current = true;
    setIsPdfActionRunning(true);
    const safetyTimer = setTimeout(() => {
      pdfActionLock.current = false;
      setIsPdfActionRunning(false);
    }, 25000);

    try {
      await generateAndSharePdf(
        { startDate, endDate, rankAndName, result },
        mode,
      );
    } catch (e: any) {
      const action = mode === 'share' ? 'PDF မျှဝေရာတွင်' : 'ပုံနှိပ်ရာတွင်';
      Alert.alert('မှားယွင်းမှု', `${action} အမှားရှိပါသည်: ${e.message}`);
    } finally {
      clearTimeout(safetyTimer);
      pdfActionLock.current = false;
      setIsPdfActionRunning(false);
    }
  };

  const handleExportPdf = () => runPdfAction('share');
  const handlePrintPdf = () => runPdfAction('print');

  const handleSaveRecord = async () => {
    if (!result) return;
    setIsSavingRecord(true);
    try {
      await saveCalculationRecord({
        rankAndName: rankAndName.trim(),
        startDate,
        endDate,
        monthlyPenRate: Number(penRate.replace(/,/g, '').trim()),
        previousSalaries,
        allowanceRates: calculatedAllowanceRates,
        miscItems,
        result,
      });
      Alert.alert('မှတ်တမ်းသိမ်းပြီးပါပြီ', 'မှတ်တမ်း tab မှာ ရွေးပြီး PDF သို့မဟုတ် Print ထုတ်နိုင်ပါပြီ။');
    } catch {
      Alert.alert('အမှား', 'တွက်ချက်မှုမှတ်တမ်းကို သိမ်း၍မရပါ။');
    } finally {
      setIsSavingRecord(false);
    }
  };

  const openPenRateForm = () => {
    if (startDate === 'ရက်အစ' || endDate === 'ရက်အဆုံး') {
      Alert.alert('ရက်စွဲရွေးပါ', 'ယခင်လစာမထည့်မီ တွက်မည့်ကာလအစနှင့် အဆုံးရက်ကို ရွေးပါ။');
      return;
    }

    const periodStart = parseDateToObj(startDate);
    const latestPreviousEnd = previousSalaries.length
      ? parseDateToObj(previousSalaries[previousSalaries.length - 1].endDate)
      : periodStart;
    const periodEnd = parseDateToObj(endDate);
    const nextDefaultDate = new Date(
      latestPreviousEnd.getFullYear(),
      latestPreviousEnd.getMonth(),
      latestPreviousEnd.getDate() + (previousSalaries.length ? 1 : 0),
    );
    setNewPreviousSalaryEndDate(nextDefaultDate > periodEnd ? periodEnd : nextDefaultDate);
    setIsAddingPenRate(true);
  };

  const onPreviousSalaryDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowPreviousSalaryDatePicker(Platform.OS === 'ios');
    if (selectedDate) setNewPreviousSalaryEndDate(selectedDate);
  };

  const addPreviousSalary = () => {
    const cleanedRate = newPreviousSalaryRate.replace(/,/g, '').trim();
    const monthlyRate = Number(cleanedRate);
    if (!cleanedRate || !Number.isFinite(monthlyRate) || monthlyRate < 0) {
      Alert.alert('အချက်အလက် စစ်ဆေးပါ', 'ယခင်လစာနှုန်းကို မှန်ကန်စွာထည့်ပါ။');
      return;
    }

    const previousSalaryEndDate = formatDateToString(newPreviousSalaryEndDate);
    const endDateValue = new Date(
      newPreviousSalaryEndDate.getFullYear(),
      newPreviousSalaryEndDate.getMonth(),
      newPreviousSalaryEndDate.getDate(),
    ).getTime();
    const periodStart = parseDateToObj(startDate).getTime();
    const periodEnd = parseDateToObj(endDate).getTime();

    if (endDateValue < periodStart || endDateValue > periodEnd) {
      Alert.alert('ရက်စွဲ စစ်ဆေးပါ', 'ယခင်လစာ၏ အဆုံးရက်ကို တွက်မည့်ကာလအတွင်း ရွေးပါ။');
      return;
    }
    if (previousSalaries.some((salary) => salary.endDate === previousSalaryEndDate)) {
      Alert.alert('ရက်စွဲ စစ်ဆေးပါ', 'ဤအဆုံးရက်တွင် ယခင်လစာတစ်ခု ထည့်ပြီးပါပြီ။');
      return;
    }

    const updated = [...previousSalaries, {
      id: Date.now().toString(),
      endDate: previousSalaryEndDate,
      monthlyRate,
      includeAllowance: newPreviousSalaryIncludeAllowance,
      breakdown: breakdownItems.length ? breakdownItems : undefined,
    }].sort((left, right) =>
      parseDateToObj(left.endDate).getTime() - parseDateToObj(right.endDate).getTime(),
    );
    setPreviousSalaries(updated);
    setNewPreviousSalaryRate('');
    setNewPreviousSalaryIncludeAllowance(true);
    setBreakdownItems([]);
    setShowBreakdownEditor(false);
    setIsAddingPenRate(false);
    setResult(null);
  };

  const removePreviousSalary = (id: string) => {
    setPreviousSalaries((current) => current.filter((salary) => salary.id !== id));
    setResult(null);
  };

  const onStartDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowStartPicker(Platform.OS === 'ios');
    if (selectedDate) {
      setStartDateObj(selectedDate);
      const formatted = formatDateToString(selectedDate);
      setStartDate(formatted);
      setResult(null);
    }
  };

  const onEndDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowEndPicker(Platform.OS === 'ios');
    if (selectedDate) {
      setEndDateObj(selectedDate);
      const formatted = formatDateToString(selectedDate);
      setEndDate(formatted);
      setResult(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>ပင်စင်လစာ တွက်ချက်ရန်</Text>
          <Text style={styles.headerSubtitle}>ပင်စင်အထောက်အကူ (Pension Helper)</Text>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Input Card */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>တွက်ချက်မည့် ရက်စွဲနှင့်နှုန်းထားများ</Text>
            <Text style={styles.rateHint}>ထောက်ပံ့ကြေးနှုန်းထားကို Settings တွင်ထည့်ထားသော ရက်အလိုက်တွက်မည်ဖြစ်သည်။</Text>



            <View style={styles.inputGroup}>
              <Text style={styles.label}>အဆင့် / အမည်</Text>
              <TextInput
                style={styles.input}
                value={rankAndName}
                onChangeText={setRankAndName}
                placeholder="အဆင့်နှင့်အမည်"
              />
            </View>

            <View style={styles.rowInputs}>
                          {/* Start Date Picker Button */}
                          <View style={[styles.inputGroup, { flex: 1, marginRight: 6 }]}>
                            <Text style={styles.label}>ရက်အစ</Text>
                            <TouchableOpacity
                              style={styles.datePickerButton}
                              onPress={() => setShowStartPicker(true)}
                              accessibilityRole="button"
                              accessibilityLabel="ရက်အစ ရွေးရန်"
                            >
                              <View style={styles.iconContainer}>
                                <Ionicons name="calendar-outline" size={20} color="#1565C0" />
                              </View>
                              <Text style={styles.datePickerButtonText}>{startDate}</Text>
                            </TouchableOpacity>
                          </View>

                          {/* End Date Picker Button */}
                          <View style={[styles.inputGroup, { flex: 1, marginLeft: 6 }]}>
                            <Text style={styles.label}>ရက်အဆုံး</Text>
                            <TouchableOpacity
                              style={styles.datePickerButton}
                              onPress={() => setShowEndPicker(true)}
                              accessibilityRole="button"
                              accessibilityLabel="ရက်အဆုံး ရွေးရန်"
                            >
                              <View style={styles.iconContainer}>
                                <Ionicons name="calendar-outline" size={20} color="#1565C0" />
                              </View>
                              <Text style={styles.datePickerButtonText}>{endDate}</Text>
                            </TouchableOpacity>
                          </View>
                        </View>

                        {showStartPicker && (
                          <DateTimePicker
                            value={startDateObj}
                            mode="date"
                            display="default"
                            onChange={onStartDateChange}
                          />
                        )}

                        {showEndPicker && (
                          <DateTimePicker
                            value={endDateObj}
                            mode="date"
                            display="default"
                            onChange={onEndDateChange}
                          />
                        )}

            {previousSalaries.map((salary, index) => (
              <View key={salary.id} style={styles.previousSalaryItem}>
                <View style={styles.previousSalaryDetails}>
                  <Text style={styles.previousSalaryTitle} numberOfLines={1}>ယခင်လစာ {index + 1}</Text>
                  <Text style={styles.previousSalaryEndDate}>
                    {salary.monthlyRate.toLocaleString('en-US')}/- · {salary.endDate} အထိ {salary.includeAllowance === false ? '(ထောက်ပံ့ကြေး မပါ)' : ''}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.removePreviousSalaryButton}
                  onPress={() => removePreviousSalary(salary.id)}
                  accessibilityRole="button"
                  accessibilityLabel="ယခင်လစာ ဖယ်ရှားရန်"
                >
                  <Ionicons name="trash-outline" size={20} color="#B3261E" />
                </TouchableOpacity>
              </View>
            ))}

            <Modal
              visible={isAddingPenRate}
              transparent={true}
              animationType="fade"
              onRequestClose={() => setIsAddingPenRate(false)}
            >
              <View style={styles.modalOverlay}>
                <View style={styles.modalDialogBox}>
                  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScrollContent} keyboardShouldPersistTaps="handled">
                    <Text style={styles.modalHeaderTitle}>ယခင်လစာ ထည့်သွင်းရန်</Text>
                    <Text style={styles.label}>ယခင်လစာနှုန်း</Text>
                    <TextInput
                      style={styles.input}
                      value={newPreviousSalaryRate}
                      onChangeText={setNewPreviousSalaryRate}
                      keyboardType="numeric"
                      placeholder="0"
                    />

                    <TouchableOpacity
                      style={styles.breakdownToggleButton}
                      onPress={() => setShowBreakdownEditor(!showBreakdownEditor)}
                    >
                      <Ionicons name={showBreakdownEditor ? 'chevron-up-outline' : 'calculator-outline'} size={16} color="#1565C0" style={{ marginRight: 6 }} />
                      <Text style={styles.breakdownToggleText}>
                        {showBreakdownEditor ? 'ရှင်းလင်းချက် ဖျောက်ရန်' : '± ရှင်းလင်းချက် (Breakdown) ဖြင့် တွက်မည်'}
                      </Text>
                    </TouchableOpacity>

                    {showBreakdownEditor && (
                      <View style={styles.breakdownContainer}>
                        <Text style={styles.breakdownSubheading}>ရှင်းလင်းချက် အတန်းများ</Text>
                        <Text style={styles.breakdownHelper}>
                          အတန်းထည့်လိုက်တိုင်း ယခင်လစာနှုန်းကို အလိုအလျောက် တွက်ပေးမည်။
                        </Text>
                        {breakdownItems.map((item) => (
                          <View key={item.id} style={styles.breakdownItemRow}>
                            <Text style={styles.breakdownItemLabel} numberOfLines={1}>
                              {item.label}
                            </Text>
                            <Text style={styles.breakdownItemAmount} numberOfLines={1}>
                              {item.operator === '-' ? '−' : item.operator === '*' ? '×' : item.operator === '/' ? '÷' : '+'}{' '}
                              {item.amount.toLocaleString()}
                            </Text>
                            <TouchableOpacity
                              style={styles.removeBreakdownButton}
                              onPress={() => removeBreakdownItem(item.id)}
                              accessibilityRole="button"
                              accessibilityLabel="ရှင်းလင်းချက် ဖယ်ရှားရန်"
                            >
                              <Ionicons name="trash-outline" size={20} color="#B3261E" />
                            </TouchableOpacity>
                          </View>
                        ))}
                        {breakdownItems.length > 0 && (
                          <View style={styles.breakdownSummaryRow}>
                            <Text style={styles.breakdownSummaryLabel}>တွက်ရရှိသော နှုန်း</Text>
                            <Text style={styles.breakdownSummaryValue} numberOfLines={1}>
                              {Number(newPreviousSalaryRate.replace(/,/g, '') || 0).toLocaleString('en-US')}/-
                            </Text>
                          </View>
                        )}
                        <TextInput
                          style={[styles.input, styles.breakdownField]}
                          value={breakdownLabel}
                          onChangeText={setBreakdownLabel}
                          placeholder="အမျိုးအမည် (ဥပမာ တိုးလစာ)"
                        />
                        <View style={styles.operatorRow}>
                          {(['+', '-', '*', '/'] as const).map((op) => (
                            <TouchableOpacity
                              key={op}
                              style={[
                                styles.operatorSegment,
                                breakdownOperator === op && styles.operatorSegmentSelected,
                              ]}
                              onPress={() => setBreakdownOperator(op)}
                              accessibilityRole="button"
                              accessibilityLabel={`သင်္ချာသင်္ကေတ ${op}`}
                              accessibilityState={{ selected: breakdownOperator === op }}
                            >
                              <Text
                                style={[
                                  styles.operatorSegmentText,
                                  breakdownOperator === op && styles.operatorSegmentTextSelected,
                                ]}
                              >
                                {op === '-' ? '−' : op === '*' ? '×' : op === '/' ? '÷' : '+'}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <TextInput
                          style={[styles.input, styles.breakdownField]}
                          value={breakdownAmount}
                          onChangeText={setBreakdownAmount}
                          keyboardType="numeric"
                          placeholder="ပမာဏ"
                        />
                        <TouchableOpacity
                          style={styles.addBreakdownButton}
                          onPress={addBreakdownItem}
                        >
                          <Text style={styles.addBreakdownText}>အတန်း ထည့်မည်</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    <Text style={[styles.label, styles.penRateAmountLabel, { marginTop: 10 }]}>ယခင်လစာ၏ အဆုံးရက်</Text>
                    <TouchableOpacity
                      style={styles.datePickerButton}
                      onPress={() => setShowPreviousSalaryDatePicker(true)}
                      accessibilityRole="button"
                    >
                      <View style={styles.iconContainer}>
                        <Ionicons name="calendar-outline" size={20} color="#1565C0" />
                      </View>
                      <Text style={styles.datePickerButtonText}>{formatDateToString(newPreviousSalaryEndDate)}</Text>
                    </TouchableOpacity>
                    {showPreviousSalaryDatePicker && (
                      <DateTimePicker
                        value={newPreviousSalaryEndDate}
                        mode="date"
                        display="default"
                        onChange={onPreviousSalaryDateChange}
                      />
                    )}
                    <View style={styles.switchRow}>
                      <Text style={[styles.label, styles.switchLabel]}>ဤကာလအတွက် ထောက်ပံ့ကြေး ထည့်တွက်ရန်</Text>
                      <Switch
                        value={newPreviousSalaryIncludeAllowance}
                        onValueChange={setNewPreviousSalaryIncludeAllowance}
                        trackColor={{ false: '#CCCCCC', true: '#90CAF9' }}
                        thumbColor={newPreviousSalaryIncludeAllowance ? '#1565C0' : '#f4f3f4'}
                      />
                    </View>
                    <View style={styles.previousSalaryFormActions}>
                      <TouchableOpacity
                        style={styles.cancelPreviousSalaryButton}
                        onPress={() => setIsAddingPenRate(false)}
                      >
                        <Text style={styles.cancelPreviousSalaryText}>မထည့်တော့ပါ</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.addPenRateConfirmButton}
                        onPress={addPreviousSalary}
                      >
                        <Text style={styles.addPenRateConfirmText}>ယခင်လစာ ထည့်မည်</Text>
                      </TouchableOpacity>
                    </View>
                  </ScrollView>
                </View>
              </View>
            </Modal>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>ယခု ပင်စင် / လစာနှုန်း</Text>
              <TextInput
                style={styles.input}
                value={penRate}
                onChangeText={(value) => {
                  setPenRate(value);
                  setResult(null);
                }}
                keyboardType="numeric"
                placeholder="0"
              />
              <TouchableOpacity
                style={styles.addOutlinedButton}
                onPress={isAddingPenRate ? () => setIsAddingPenRate(false) : openPenRateForm}
                accessibilityRole="button"
                accessibilityLabel="ယခင်လစာ ထည့်ရန်"
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isAddingPenRate ? 'close-circle-outline' : 'add-circle-outline'}
                  size={22}
                  color="#1565C0"
                />
                <Text style={styles.addOutlinedButtonText}>ယခင်လစာ ထည့်ရန်</Text>
              </TouchableOpacity>
            </View>

            {/* Misc Items Input Section */}
            <View style={{ marginTop: 4, marginBottom: 8, borderTopWidth: 1, borderTopColor: '#E1E4E8', paddingTop: 16 }}>
              <Text style={styles.label}>အခြားသောပေးငွေများ (ရှိလျှင်)</Text>

              {miscItems.map((item) => (
                <View key={item.id} style={styles.previousSalaryItem}>
                  <View style={styles.previousSalaryDetails}>
                    <Text style={styles.previousSalaryTitle} numberOfLines={1}>{item.label}</Text>
                    <Text style={styles.previousSalaryEndDate}>{item.operator} {item.amount.toLocaleString()}/-</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.removePreviousSalaryButton}
                    onPress={() => removeMiscItem(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel="ထပ်ဆောင်းငွေ ဖယ်ရှားရန်"
                  >
                    <Ionicons name="trash-outline" size={20} color="#B3261E" />
                  </TouchableOpacity>
                </View>
              ))}

              <TouchableOpacity
                style={styles.addOutlinedButton}
                onPress={() => setIsAddingMisc(!isAddingMisc)}
                accessibilityRole="button"
                accessibilityLabel="ထပ်ဆောင်းငွေ ထည့်ရန်"
                activeOpacity={0.7}
              >
                <Ionicons
                  name={isAddingMisc ? 'close-circle-outline' : 'add-circle-outline'}
                  size={22}
                  color="#1565C0"
                />
                <Text style={styles.addOutlinedButtonText}>ထပ်ဆောင်းငွေ ထည့်ရန်</Text>
              </TouchableOpacity>

              <Modal
                visible={isAddingMisc}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setIsAddingMisc(false)}
              >
                <View style={styles.modalOverlay}>
                  <View style={styles.modalDialogBox}>
                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScrollContent} keyboardShouldPersistTaps="handled">
                      <Text style={styles.modalHeaderTitle}>အခြားသောပေးငွေ / ဆုငွေ ထည့်ရန်</Text>
                      <Text style={styles.label}>အမျိုးအမည် (ဥပမာ - ဆုငွေ / အခြားသောငွေ)</Text>
                      <TextInput
                        style={styles.input}
                        value={miscLabel}
                        onChangeText={setMiscLabel}
                        placeholder="ဆုငွေ"
                      />
                      <Text style={[styles.label, { marginTop: 8 }]}>ငွေပမာဏ (ပေါင်းမည်ဆိုလျှင် + နှုတ်မည်ဆိုလျှင် -)</Text>
                      <View style={styles.operatorRow}>
                        {(['+', '-', '*', '/'] as const).map((op) => (
                          <TouchableOpacity
                            key={op}
                            style={[
                              styles.operatorSegment,
                              miscOperator === op && styles.operatorSegmentSelected,
                            ]}
                            onPress={() => setMiscOperator(op)}
                            accessibilityRole="button"
                            accessibilityLabel={`သင်္ချာသင်္ကေတ ${op}`}
                            accessibilityState={{ selected: miscOperator === op }}
                          >
                            <Text
                              style={[
                                styles.operatorSegmentText,
                                miscOperator === op && styles.operatorSegmentTextSelected,
                              ]}
                            >
                              {op === '-' ? '−' : op === '*' ? '×' : op === '/' ? '÷' : '+'}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TextInput
                        style={[styles.input, styles.breakdownField]}
                        value={miscAmount}
                        onChangeText={setMiscAmount}
                        keyboardType="numeric"
                        placeholder="0"
                      />
                      <View style={styles.previousSalaryFormActions}>
                        <TouchableOpacity
                          style={styles.cancelPreviousSalaryButton}
                          onPress={() => setIsAddingMisc(false)}
                        >
                          <Text style={styles.cancelPreviousSalaryText}>မထည့်တော့ပါ</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.addPenRateConfirmButton}
                          onPress={addMiscItem}
                        >
                          <Text style={styles.addPenRateConfirmText}>ထည့်မည်</Text>
                        </TouchableOpacity>
                      </View>
                    </ScrollView>
                  </View>
                </View>
              </Modal>
            </View>

            <TouchableOpacity style={styles.button} onPress={handleCalculate}>
              <Text style={styles.buttonText}>တွက်ချက်မည်</Text>
            </TouchableOpacity>

            {error && <Text style={styles.errorText}>{error}</Text>}
          </View>

          {/* Clean Official Calculation Sheet Preview */}
          {result && (
            <View style={styles.sheetContainer}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>တွက်ချက်စာရင်း</Text>
                <Text style={styles.periodText}>
                  {startDate} မှ {endDate} အထိ
                </Text>
              </View>

              {/* Salary / Pension Section */}
              <View style={styles.sectionBox}>
                <Text style={styles.sectionHeaderTitle}>၁။ ပင်စင် / လစာ</Text>
                {result.penLines.map((line, idx) => (
                  <View key={idx} style={styles.calcRow}>
                    <View style={styles.calcRowLeft}>
                      <Text style={styles.dateRangeText}>{line.startDate} မှ {line.endDate} ထိ</Text>
                      <Text style={styles.formulaText}>
                        {line.isFullMonth
                          ? `${line.description} × ${line.rate.toLocaleString()}`
                          : `${line.description} × ${line.rate.toLocaleString()} ÷ ${line.divisor}`}
                      </Text>
                      {line.breakdownItems && line.breakdownItems.length > 0 ? (
                        <Text style={[styles.formulaText, { color: '#0D47A1', fontStyle: 'italic' }]}>
                          ({line.breakdownItems.map((item) => `${item.label} ${item.operator} ${item.amount.toLocaleString()}`).join(' ')})
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.calcRowAmount}>{line.formattedAmount}</Text>
                  </View>
                ))}
                <View style={styles.subtotalRow}>
                  <Text style={styles.subtotalLabel}>ပင်စင် စုစုပေါင်း</Text>
                  <Text style={styles.subtotalValue}>{result.penSubtotal}</Text>
                </View>
              </View>

              {/* Allowance Section */}
              <View style={styles.sectionBox}>
                <Text style={styles.sectionHeaderTitle}>၂။ ထောက်ပံ့ကြေး</Text>
                {result.allowanceLines.map((line, idx) => (
                  <View key={idx} style={styles.calcRow}>
                    <View style={styles.calcRowLeft}>
                      <Text style={styles.dateRangeText}>{line.startDate} မှ {line.endDate} ထိ</Text>
                      <Text style={styles.formulaText}>
                        {line.isFullMonth
                          ? `${line.description} × ${line.rate.toLocaleString()}`
                          : `${line.description} × ${line.rate.toLocaleString()} ÷ ${line.divisor}`}
                      </Text>
                    </View>
                    <Text style={styles.calcRowAmount}>{line.formattedAmount}</Text>
                  </View>
                ))}
                <View style={styles.subtotalRow}>
                  <Text style={styles.subtotalLabel}>ထောက်ပံ့ကြေး စုစုပေါင်း</Text>
                  <Text style={styles.subtotalValue}>{result.allowanceSubtotal}</Text>
                </View>
              </View>

              {/* Misc Items Section */}
            {result.miscItems && result.miscItems.length > 0 && (
              <View style={styles.sectionBox}>
                <Text style={styles.sectionHeaderTitle}>၃။ ထပ်ဆောင်းချီးမြှင့်ငွေ / ဆုငွေ</Text>
                {result.miscItems.map((item, idx) => (
                  <View key={idx} style={styles.calcRow}>
                    <View style={styles.calcRowLeft}>
                      <Text style={styles.dateRangeText}>• {item.label}</Text>
                    </View>
                    <Text style={styles.calcRowAmount}>{item.amount.toLocaleString()}</Text>
                  </View>
                ))}
                <View style={styles.subtotalRow}>
                  <Text style={styles.subtotalLabel}>ထပ်ဆောင်းငွေ စုစုပေါင်း</Text>
                  <Text style={styles.subtotalValue}>{result.miscSubtotal}</Text>
                </View>
              </View>
            )}

              {/* Grand Total Box */}
              <View style={styles.grandTotalBox}>
                <Text style={styles.grandTotalLabel}>စုစုပေါင်း</Text>
                <Text style={styles.grandTotalValue}>{result.grandTotal}</Text>
              </View>

              <View style={styles.actionButtonGroup}>
                <TouchableOpacity
                  style={[styles.actionButton, styles.actionButtonSave]}
                  onPress={handleSaveRecord}
                  disabled={isSavingRecord}
                  accessibilityRole="button"
                  accessibilityLabel="မှတ်တမ်းသိမ်းမည်"
                >
                  <Ionicons name="save-outline" size={20} color="#1565C0" />
                  <Text style={styles.actionButtonTextSave} numberOfLines={1}>
                    {isSavingRecord ? 'သိမ်းနေသည်…' : 'သိမ်းမည်'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionButton, styles.actionButtonPdf]}
                  onPress={handleExportPdf}
                  disabled={isPdfActionRunning}
                  accessibilityRole="button"
                  accessibilityLabel="PDF ထုတ်ပြီး မျှဝေရန်"
                >
                  <Ionicons name="share-social-outline" size={20} color="#FFFFFF" />
                  <Text style={styles.actionButtonTextPdf} numberOfLines={1}>
                    {isPdfActionRunning ? '...' : 'မျှဝေရန်'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionButton, styles.actionButtonPrint]}
                  onPress={handlePrintPdf}
                  disabled={isPdfActionRunning}
                  accessibilityRole="button"
                  accessibilityLabel="ပုံနှိပ်ရန်"
                >
                  <Ionicons name="print-outline" size={20} color="#1565C0" />
                  <Text style={styles.actionButtonTextPrint} numberOfLines={1}>
                    ပုံနှိပ်ရန်
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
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
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1565C0',
    marginBottom: 8,
  },
  rateHint: {
    fontSize: 14,
    lineHeight: 20,
    color: '#455A64',
    marginBottom: 16,
  },
  rowInputs: {
    flexDirection: 'row',
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#263238',
    marginBottom: 6,
    flexShrink: 1,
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
  addOutlinedButton: {
    minHeight: 52,
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: '#1565C0',
    borderRadius: 10,
    backgroundColor: '#F5F9FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addOutlinedButtonText: {
    color: '#1565C0',
    fontSize: 16,
    fontWeight: 'bold',
  },
  previousSalaryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 56,
    marginBottom: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  previousSalaryDetails: {
    flex: 1,
    minWidth: 0,
  },
  previousSalaryTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333333',
  },
  previousSalaryEndDate: {
    fontSize: 14,
    color: '#1565C0',
    marginTop: 3,
  },
  removePreviousSalaryButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  penRateForm: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 10,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 4,
    minHeight: 52,
    gap: 12,
  },
  switchLabel: {
    flex: 1,
    minWidth: 0,
    marginBottom: 0,
  },
  breakdownToggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    minHeight: 52,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#E3F2FD',
    borderRadius: 10,
    alignSelf: 'stretch',
  },
  breakdownToggleText: {
    color: '#1565C0',
    fontSize: 15,
    fontWeight: 'bold',
    flex: 1,
    minWidth: 0,
    textAlign: 'center',
  },
  breakdownContainer: {
    marginTop: 12,
    padding: 14,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE9F7',
  },
  breakdownSubheading: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
  },
  breakdownHelper: {
    fontSize: 13,
    lineHeight: 19,
    color: '#607D8B',
    marginTop: 4,
    marginBottom: 12,
  },
  breakdownItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 6,
    marginBottom: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  breakdownItemLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    color: '#263238',
    marginRight: 10,
  },
  breakdownItemAmount: {
    flexShrink: 0,
    fontSize: 15,
    fontWeight: '600',
    color: '#1565C0',
    textAlign: 'right',
  },
  removeBreakdownButton: {
    width: 48,
    minHeight: 48,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breakdownSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 4,
    borderRadius: 10,
    backgroundColor: '#E3F2FD',
  },
  breakdownSummaryLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '600',
    color: '#263238',
  },
  breakdownSummaryValue: {
    flexShrink: 0,
    fontSize: 17,
    fontWeight: 'bold',
    color: '#1565C0',
    textAlign: 'right',
  },
  breakdownField: {
    width: '100%',
    marginTop: 12,
  },
  operatorRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  operatorSegment: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: '#90CAF9',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  operatorSegmentSelected: {
    backgroundColor: '#1565C0',
    borderColor: '#1565C0',
  },
  operatorSegmentText: {
    color: '#1565C0',
    fontSize: 20,
    fontWeight: 'bold',
  },
  operatorSegmentTextSelected: {
    color: '#FFFFFF',
  },
  addBreakdownButton: {
    marginTop: 12,
    backgroundColor: '#1565C0',
    borderRadius: 10,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  addBreakdownText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  penRateAmountLabel: {
    marginTop: 10,
  },
  previousSalaryFormActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  cancelPreviousSalaryButton: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: '#F0F1F0',
  },
  cancelPreviousSalaryText: {
    color: '#455A64',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  addPenRateConfirmButton: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
  },
  addPenRateConfirmText: {
    color: '#1565C0',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#1565C0',
    borderRadius: 12,
    minHeight: 58,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  errorText: {
    color: '#D32F2F',
    marginTop: 10,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#D0D7DE',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  sheetHeader: {
    alignItems: 'center',
    borderBottomWidth: 1.5,
    borderBottomColor: '#1565C0',
    paddingBottom: 10,
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#1565C0',
  },
  periodText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#444444',
    marginTop: 4,
  },
  sectionBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
    marginBottom: 10,
  },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  calcRowLeft: {
    flex: 1,
    paddingRight: 8,
  },
  dateRangeText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#222222',
  },
  formulaText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#455A64',
    marginTop: 3,
  },
  calcRowAmount: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
    textAlign: 'right',
  },
  subtotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 6,
  },
  subtotalLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333333',
  },
  subtotalValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
  },
  grandTotalBox: {
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 18,
    minHeight: 72,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#90CAF9',
    marginTop: 12,
  },
  grandTotalLabel: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#1565C0',
  },
  grandTotalValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1565C0',
  },
  actionButtonGroup: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
  },
  actionButton: {
    flex: 1,
    borderRadius: 10,
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonSave: {
    backgroundColor: '#F5F9FF',
    borderColor: '#90CAF9',
    borderWidth: 1,
  },
  actionButtonPdf: {
    backgroundColor: '#0D47A1',
  },
  actionButtonPrint: {
    backgroundColor: '#E3F2FD',
    borderColor: '#90CAF9',
    borderWidth: 1,
  },
  actionButtonTextSave: {
    color: '#1565C0',
    fontSize: 15,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  actionButtonTextPdf: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  actionButtonTextPrint: {
    color: '#1565C0',
    fontSize: 15,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalDialogBox: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 5,
  },
  modalScrollContent: {
    padding: 20,
  },
  modalHeaderTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#1565C0',
    marginBottom: 14,
    textAlign: 'center',
  }
});
