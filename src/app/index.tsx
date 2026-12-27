import React, { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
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
  Switch,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppFeedbackHost, useAppFeedback } from '@/components/AppFeedback';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { calculateArrears, evaluateBreakdown } from '@/utils/calculationEngine';
import type { CalculationResult, PenRateChange, BreakdownItem, MiscItem } from '@/utils/calculationEngine';
import { ALLOWANCE_RATES_STORAGE_KEY } from '@/utils/allowanceRates';
import type { AllowanceRate } from '@/utils/allowanceRates';
import { generateAndSharePdf } from '@/utils/pdfGenerator';
import {
  getCalculationRecords,
  saveCalculationRecord,
  updateCalculationRecord,
} from '@/utils/calculationRecords';

export default function CalculatorScreen() {
  const { showAlert, showToast } = useAppFeedback();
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
  const [editingPreviousSalaryId, setEditingPreviousSalaryId] = useState<string | null>(null);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [editingRecordName, setEditingRecordName] = useState('');
  const [newPreviousSalaryRate, setNewPreviousSalaryRate] = useState('');
  const [newPreviousSalaryIncludeAllowance, setNewPreviousSalaryIncludeAllowance] = useState(true);
  const [newPreviousSalaryEndDate, setNewPreviousSalaryEndDate] = useState<Date>(() => parseDateToObj('01-02-26'));
  const [showPreviousSalaryDatePicker, setShowPreviousSalaryDatePicker] = useState(false);

  // Miscellaneous items (ဆုငွေ / ထပ်ဆောင်းငွေများ)
  const [miscItems, setMiscItems] = useState<MiscItem[]>([]);
  const [miscDraftItems, setMiscDraftItems] = useState<MiscItem[]>([]);
  const [editingMiscDraftId, setEditingMiscDraftId] = useState<string | null>(null);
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
      showAlert('အချက်အလက် စစ်ဆေးပါ', 'အမျိုးအမည်နှင့် ငွေပမာဏကို မှန်ကန်စွာထည့်ပါ။');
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

  const openMiscForm = () => {
    setMiscDraftItems(miscItems.map((item) => ({ ...item })));
    setEditingMiscDraftId(null);
    setMiscLabel('');
    setMiscAmount('');
    setMiscOperator('+');
    setIsAddingMisc(true);
  };

  const closeMiscForm = () => {
    // Cancel: discard the draft, keep the committed miscItems untouched.
    setIsAddingMisc(false);
    setMiscDraftItems([]);
    setEditingMiscDraftId(null);
    setMiscLabel('');
    setMiscAmount('');
  };

  const buildMiscDraftItem = (): MiscItem | null => {
    const amt = Number(miscAmount.replace(/,/g, '').trim());
    if (!miscLabel.trim() || !Number.isFinite(amt) || amt < 0) {
      showAlert('အချက်အလက် စစ်ဆေးပါ', 'အမျိုးအမည်နှင့် ငွေပမာဏကို မှန်ကန်စွာထည့်ပါ။');
      return null;
    }
    return {
      id: editingMiscDraftId ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      label: miscLabel.trim(),
      amount: amt,
      operator: miscOperator,
    };
  };

  const addMiscDraftItem = () => {
    const item = buildMiscDraftItem();
    if (!item) return;
    setMiscDraftItems((current) =>
      editingMiscDraftId
        ? current.map((draft) => (draft.id === editingMiscDraftId ? item : draft))
        : [...current, item],
    );
    setEditingMiscDraftId(null);
    setMiscLabel('');
    setMiscAmount('');
    setMiscOperator('+');
  };

  const editMiscDraftItem = (item: MiscItem) => {
    setEditingMiscDraftId(item.id);
    setMiscLabel(item.label);
    setMiscAmount(String(item.amount));
    setMiscOperator(item.operator);
  };

  const removeMiscDraftItem = (id: string) => {
    setMiscDraftItems((current) => current.filter((item) => item.id !== id));
    if (editingMiscDraftId === id) {
      setEditingMiscDraftId(null);
      setMiscLabel('');
      setMiscAmount('');
    }
  };

  const commitMiscItems = () => {
    let finalDraft = miscDraftItems;
    // If a row was typed but not yet added, Done adds it first instead of losing it.
    if (miscLabel.trim() || miscAmount.trim()) {
      const item = buildMiscDraftItem();
      if (!item) return;
      finalDraft = editingMiscDraftId
        ? miscDraftItems.map((draft) => (draft.id === editingMiscDraftId ? item : draft))
        : [...miscDraftItems, item];
    }
    setMiscItems(finalDraft);
    setResult(null);
    setIsAddingMisc(false);
    setMiscDraftItems([]);
    setEditingMiscDraftId(null);
    setMiscLabel('');
    setMiscAmount('');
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
      showAlert('သတိပေးချက်', 'ကျေးဇူးပြု၍ ဦးစွာ တွက်ချက်ပါ။');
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
      showAlert('မှားယွင်းမှု', `${action} အမှားရှိပါသည်: ${e.message}`);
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
      // Always recalculate from the current inputs before saving, so a stale
      // result can never be stored against edited inputs.
      if (!penRate.trim()) throw new Error('ပင်စင် / လစာနှုန်းထားကို ထည့်ပါ။');
      const pRate = Number(penRate.replace(/,/g, '').trim());
      const storedRates = await AsyncStorage.getItem(ALLOWANCE_RATES_STORAGE_KEY);
      const allowanceRates: AllowanceRate[] = storedRates ? JSON.parse(storedRates) : [];
      const freshResult = calculateArrears(
        startDate,
        endDate,
        pRate,
        allowanceRates,
        previousSalaries,
        miscItems,
      );
      setCalculatedAllowanceRates(allowanceRates);
      setResult(freshResult);

      const recordData = {
        rankAndName: rankAndName.trim(),
        startDate,
        endDate,
        monthlyPenRate: pRate,
        previousSalaries,
        allowanceRates,
        miscItems,
        result: freshResult,
      };

      if (editingRecordId) {
        const updated = await updateCalculationRecord(editingRecordId, recordData);
        if (!updated) {
          showAlert('အမှား', 'ပြင်ဆင်နေသော မှတ်တမ်းကို မတွေ့တော့ပါ။');
          return;
        }
        setEditingRecordId(null);
        setEditingRecordName('');
        showAlert('မှတ်တမ်း ပြင်ဆင်ပြီးပါပြီ', 'မှတ်တမ်းအဟောင်းကိုပဲ update လုပ်ထားပါသည်။', [
          { text: 'စာရင်းများသို့', onPress: () => router.navigate('/scan') },
        ]);
      } else {
        await saveCalculationRecord(recordData);
        showToast('မှတ်တမ်းသိမ်းပြီးပါပြီ');
      }
    } catch (e: unknown) {
      showAlert(
        'အမှား',
        e instanceof Error ? e.message : 'တွက်ချက်မှုမှတ်တမ်းကို သိမ်း၍မရပါ။',
      );
    } finally {
      setIsSavingRecord(false);
    }
  };

  const cancelEditingRecord = () => {
    setEditingRecordId(null);
    setEditingRecordName('');
  };

  const openPenRateForm = () => {
    if (startDate === 'ရက်အစ' || endDate === 'ရက်အဆုံး') {
      showAlert('ရက်စွဲရွေးပါ', 'ယခင်လစာမထည့်မီ တွက်မည့်ကာလအစနှင့် အဆုံးရက်ကို ရွေးပါ။');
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
    setEditingPreviousSalaryId(null);
    setNewPreviousSalaryRate('');
    setNewPreviousSalaryIncludeAllowance(true);
    setBreakdownItems([]);
    setBreakdownLabel('');
    setBreakdownAmount('');
    setShowBreakdownEditor(false);
    setIsAddingPenRate(true);
  };

  const openEditPreviousSalary = (salary: PenRateChange) => {
    setEditingPreviousSalaryId(salary.id);
    setNewPreviousSalaryRate(String(salary.monthlyRate));
    setNewPreviousSalaryIncludeAllowance(salary.includeAllowance ?? true);
    setNewPreviousSalaryEndDate(parseDateToObj(salary.endDate));
    setBreakdownItems((salary.breakdown ?? []).map((item) => ({ ...item })));
    setBreakdownLabel('');
    setBreakdownAmount('');
    setShowBreakdownEditor(!!salary.breakdown?.length);
    setIsAddingPenRate(true);
  };

  const closePenRateForm = () => {
    setIsAddingPenRate(false);
    setEditingPreviousSalaryId(null);
  };

  const onPreviousSalaryDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowPreviousSalaryDatePicker(Platform.OS === 'ios');
    if (selectedDate) setNewPreviousSalaryEndDate(selectedDate);
  };

  const savePreviousSalary = () => {
    const cleanedRate = newPreviousSalaryRate.replace(/,/g, '').trim();
    const monthlyRate = Number(cleanedRate);
    if (!cleanedRate || !Number.isFinite(monthlyRate) || monthlyRate < 0) {
      showAlert('အချက်အလက် စစ်ဆေးပါ', 'ယခင်လစာနှုန်းကို မှန်ကန်စွာထည့်ပါ။');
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
      showAlert('ရက်စွဲ စစ်ဆေးပါ', 'ယခင်လစာ၏ အဆုံးရက်ကို တွက်မည့်ကာလအတွင်း ရွေးပါ။');
      return;
    }
    if (
      previousSalaries.some(
        (salary) =>
          salary.endDate === previousSalaryEndDate && salary.id !== editingPreviousSalaryId,
      )
    ) {
      showAlert('ရက်စွဲ စစ်ဆေးပါ', 'ဤအဆုံးရက်တွင် ယခင်လစာတစ်ခု ထည့်ပြီးပါပြီ။');
      return;
    }

    const savedSalary: PenRateChange = {
      id: editingPreviousSalaryId ?? Date.now().toString(),
      endDate: previousSalaryEndDate,
      monthlyRate,
      includeAllowance: newPreviousSalaryIncludeAllowance,
      breakdown: breakdownItems.length ? breakdownItems : undefined,
    };
    const updated = (
      editingPreviousSalaryId
        ? previousSalaries.map((salary) =>
            salary.id === editingPreviousSalaryId ? savedSalary : salary,
          )
        : [...previousSalaries, savedSalary]
    ).sort((left, right) =>
      parseDateToObj(left.endDate).getTime() - parseDateToObj(right.endDate).getTime(),
    );
    setPreviousSalaries(updated);
    setNewPreviousSalaryRate('');
    setNewPreviousSalaryIncludeAllowance(true);
    setBreakdownItems([]);
    setShowBreakdownEditor(false);
    setEditingPreviousSalaryId(null);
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

  const searchParams = useLocalSearchParams<{ editRecordId?: string; editNonce?: string }>();

  useEffect(() => {
    const recordId = searchParams.editRecordId;
    if (!recordId) return;
    let isActive = true;
    getCalculationRecords()
      .then((records) => {
        if (!isActive) return;
        const record = records.find((item) => item.id === recordId);
        if (!record) {
          showAlert('အမှား', 'ပြင်ဆင်ရန် မှတ်တမ်းကို မတွေ့ပါ။');
          return;
        }
        setStartDate(record.startDate);
        setEndDate(record.endDate);
        setStartDateObj(parseDateToObj(record.startDate));
        setEndDateObj(parseDateToObj(record.endDate));
        setRankAndName(record.rankAndName);
        setPenRate(String(record.monthlyPenRate));
        setPreviousSalaries(
          (record.previousSalaries ?? []).map((salary) => ({
            ...salary,
            breakdown: salary.breakdown?.map((item) => ({ ...item })),
          })),
        );
        setMiscItems((record.miscItems ?? []).map((item) => ({ ...item })));
        setCalculatedAllowanceRates(record.allowanceRates ?? []);
        setResult(record.result);
        setError(null);
        setEditingRecordId(record.id);
        setEditingRecordName(record.rankAndName.trim());
      })
      .catch(() => {
        if (isActive) showAlert('အမှား', 'မှတ်တမ်းကို ဖတ်၍မရပါ။');
      })
      .finally(() => {
        // Clear the param so returning to this tab does not reload the record.
        if (isActive) router.setParams({ editRecordId: undefined, editNonce: undefined });
      });
    return () => {
      isActive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.editRecordId, searchParams.editNonce]);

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
          {editingRecordId && (
            <View style={styles.editBanner}>
              <Ionicons name="create-outline" size={22} color="#1565C0" />
              <View style={styles.editBannerTextBox}>
                <Text style={styles.editBannerTitle}>မှတ်တမ်း ပြင်ဆင်နေသည်</Text>
                <Text style={styles.editBannerText} numberOfLines={1}>
                  {editingRecordName || 'အမည်မသိ'} — သိမ်းလျှင် မှတ်တမ်းအဟောင်းကိုပဲ update လုပ်မည်
                </Text>
              </View>
              <TouchableOpacity
                style={styles.editBannerCancel}
                onPress={cancelEditingRecord}
                accessibilityRole="button"
                accessibilityLabel="မှတ်တမ်းပြင်ဆင်ခြင်း မလုပ်တော့ပါ"
              >
                <Text style={styles.editBannerCancelText}>မပြင်တော့ပါ</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Input Card */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>တွက်ချက်မည့် ရက်စွဲနှင့်နှုန်းထားများ</Text>
            <Text style={styles.rateHint}>ထောက်ပံ့ကြေးကို Settings တွင် ထည့်ထားသော အကျုံးဝင်ရက်မှစ၍ တွက်မည်။ ထိုရက်မတိုင်မီ ကာလအတွက် ထောက်ပံ့ကြေး မတွက်ပါ။</Text>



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
                <TouchableOpacity
                  style={styles.previousSalaryDetails}
                  onPress={() => openEditPreviousSalary(salary)}
                  accessibilityRole="button"
                  accessibilityLabel="ယခင်လစာ ပြင်ဆင်ရန်"
                >
                  <Text style={styles.previousSalaryTitle} numberOfLines={1}>ယခင်လစာ {index + 1}</Text>
                  <Text style={styles.previousSalaryEndDate}>
                    {salary.monthlyRate.toLocaleString('en-US')}/- · {salary.endDate} အထိ {salary.includeAllowance === false ? '(ထောက်ပံ့ကြေး မပါ)' : ''}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.removePreviousSalaryButton}
                  onPress={() => openEditPreviousSalary(salary)}
                  accessibilityRole="button"
                  accessibilityLabel="ယခင်လစာ ပြင်ဆင်ရန်"
                >
                  <Ionicons name="create-outline" size={20} color="#1565C0" />
                </TouchableOpacity>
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
              animationType="slide"
              presentationStyle="fullScreen"
              onRequestClose={closePenRateForm}
            >
        <AppFeedbackHost />
              <SafeAreaView style={styles.fullScreenModal} edges={['top', 'left', 'right', 'bottom']}>
                <View style={styles.modalTopBar}>
                  <Text style={styles.modalTopTitle}>
                    {editingPreviousSalaryId ? 'ယခင်လစာ ပြင်ဆင်ရန်' : 'ယခင်လစာ ထည့်သွင်းရန်'}
                  </Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={closePenRateForm}
                    accessibilityRole="button"
                    accessibilityLabel="ပိတ်ရန်"
                  >
                    <Ionicons name="close" size={26} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
                <KeyboardAvoidingView
                  style={styles.modalKeyboardView}
                  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                >
                  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBodyContent} keyboardShouldPersistTaps="handled">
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
                  </ScrollView>
                  <View style={styles.modalBottomBar}>
                    <TouchableOpacity
                      style={styles.cancelPreviousSalaryButton}
                      onPress={closePenRateForm}
                    >
                      <Text style={styles.cancelPreviousSalaryText}>မလုပ်တော့ပါ</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.addPenRateConfirmButton}
                      onPress={savePreviousSalary}
                    >
                      <Text style={styles.addPenRateConfirmText}>
                        {editingPreviousSalaryId ? 'ပြင်ဆင်မှု သိမ်းမည်' : 'ယခင်လစာ ထည့်မည်'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </KeyboardAvoidingView>
              </SafeAreaView>
            </Modal>

            <TouchableOpacity
              style={[styles.addOutlinedButton, styles.addPreviousSalaryButton]}
              onPress={openPenRateForm}
              accessibilityRole="button"
              accessibilityLabel="ယခင်လစာ ထည့်ရန်"
              activeOpacity={0.7}
            >
              <Ionicons name="add-circle-outline" size={22} color="#1565C0" />
              <Text style={styles.addOutlinedButtonText}>ယခင်လစာ ထည့်ရန်</Text>
            </TouchableOpacity>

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
            </View>

            {/* Misc Items Input Section */}
            <View style={{ marginTop: 4, marginBottom: 8, borderTopWidth: 1, borderTopColor: '#E1E4E8', paddingTop: 16 }}>
              <Text style={styles.label}>အခြားသောပေးငွေများ (ရှိလျှင်)</Text>

              {miscItems.map((item) => (
                <View key={item.id} style={styles.previousSalaryItem}>
                  <TouchableOpacity
                    style={styles.previousSalaryDetails}
                    onPress={openMiscForm}
                    accessibilityRole="button"
                    accessibilityLabel="အခြားပေးငွေ ပြင်ဆင်ရန်"
                  >
                    <Text style={styles.previousSalaryTitle} numberOfLines={1}>{item.label}</Text>
                    <Text style={styles.previousSalaryEndDate}>{item.operator} {item.amount.toLocaleString()}/-</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.removePreviousSalaryButton}
                    onPress={openMiscForm}
                    accessibilityRole="button"
                    accessibilityLabel="အခြားပေးငွေ ပြင်ဆင်ရန်"
                  >
                    <Ionicons name="create-outline" size={20} color="#1565C0" />
                  </TouchableOpacity>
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
                onPress={openMiscForm}
                accessibilityRole="button"
                accessibilityLabel="ထပ်ဆောင်းငွေ ထည့်ရန်"
                activeOpacity={0.7}
              >
                <Ionicons name="add-circle-outline" size={22} color="#1565C0" />
                <Text style={styles.addOutlinedButtonText}>ထပ်ဆောင်းငွေ ထည့်ရန်</Text>
              </TouchableOpacity>

              <Modal
                visible={isAddingMisc}
                animationType="slide"
                presentationStyle="fullScreen"
                onRequestClose={closeMiscForm}
              >
        <AppFeedbackHost />
                <SafeAreaView style={styles.fullScreenModal} edges={['top', 'left', 'right', 'bottom']}>
                  <View style={styles.modalTopBar}>
                    <Text style={styles.modalTopTitle}>အခြားသောပေးငွေ / ဆုငွေ</Text>
                    <TouchableOpacity
                      style={styles.modalCloseButton}
                      onPress={closeMiscForm}
                      accessibilityRole="button"
                      accessibilityLabel="ပိတ်ရန်"
                    >
                      <Ionicons name="close" size={26} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                  <KeyboardAvoidingView
                    style={styles.modalKeyboardView}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                  >
                    <ScrollView
                      showsVerticalScrollIndicator={false}
                      contentContainerStyle={styles.modalBodyContent}
                      keyboardShouldPersistTaps="handled"
                    >
                      <Text style={styles.rateHint}>
                        ရှိသလောက် တစ်ခါတည်း ထည့်နိုင်သည်။ အတန်းတစ်ခုချင်းကို ပြင်ရန် နှိပ်ပါ၊
                        "ပြီးပါပြီ" နှိပ်မှ သိမ်းမည်။
                      </Text>

                      {miscDraftItems.map((item) => (
                        <View key={item.id} style={styles.previousSalaryItem}>
                          <TouchableOpacity
                            style={styles.previousSalaryDetails}
                            onPress={() => editMiscDraftItem(item)}
                            accessibilityRole="button"
                            accessibilityLabel="အခြားပေးငွေ အတန်း ပြင်ဆင်ရန်"
                          >
                            <Text style={styles.previousSalaryTitle} numberOfLines={1}>{item.label}</Text>
                            <Text style={styles.previousSalaryEndDate}>
                              {item.operator === '-' ? '−' : item.operator === '*' ? '×' : item.operator === '/' ? '÷' : '+'}{' '}
                              {item.amount.toLocaleString()}/-
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.removePreviousSalaryButton}
                            onPress={() => editMiscDraftItem(item)}
                            accessibilityRole="button"
                            accessibilityLabel="အခြားပေးငွေ အတန်း ပြင်ဆင်ရန်"
                          >
                            <Ionicons name="create-outline" size={20} color="#1565C0" />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.removePreviousSalaryButton}
                            onPress={() => removeMiscDraftItem(item.id)}
                            accessibilityRole="button"
                            accessibilityLabel="အခြားပေးငွေ အတန်း ဖယ်ရှားရန်"
                          >
                            <Ionicons name="trash-outline" size={20} color="#B3261E" />
                          </TouchableOpacity>
                        </View>
                      ))}

                      <Text style={[styles.label, { marginTop: 12 }]}>
                        {editingMiscDraftId ? 'အတန်း ပြင်ဆင်ရန်' : 'အတန်း အသစ် ထည့်ရန်'}
                      </Text>
                      <Text style={styles.label}>အမျိုးအမည် (ဥပမာ - ဆုငွေ / အခြားသောငွေ)</Text>
                      <TextInput
                        style={styles.input}
                        value={miscLabel}
                        onChangeText={setMiscLabel}
                        placeholder="ဆုငွေ"
                      />
                      <Text style={[styles.label, { marginTop: 12 }]}>ငွေပမာဏ (ပေါင်းမည်ဆိုလျှင် + နှုတ်မည်ဆိုလျှင် -)</Text>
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
                      <TouchableOpacity style={styles.addBreakdownButton} onPress={addMiscDraftItem}>
                        <Text style={styles.addBreakdownText}>
                          {editingMiscDraftId ? 'အတန်း ပြင်ဆင်မှု သိမ်းမည်' : 'အတန်း ထည့်မည်'}
                        </Text>
                      </TouchableOpacity>
                    </ScrollView>
                    <View style={styles.modalBottomBar}>
                      <TouchableOpacity
                        style={styles.cancelPreviousSalaryButton}
                        onPress={closeMiscForm}
                      >
                        <Text style={styles.cancelPreviousSalaryText}>မလုပ်တော့ပါ</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.addPenRateConfirmButton}
                        onPress={commitMiscItems}
                      >
                        <Text style={styles.addPenRateConfirmText}>ပြီးပါပြီ</Text>
                      </TouchableOpacity>
                    </View>
                  </KeyboardAvoidingView>
                </SafeAreaView>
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

              {/* Allowance Section (hidden when there is no allowance) */}
              {result.allowanceLines.length > 0 && Number(String(result.allowanceSubtotal).replace(/,/g, '')) !== 0 && (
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
              )}

              {/* Misc Items Section */}
            {result.miscItems && result.miscItems.length > 0 && (
              <View style={styles.sectionBox}>
                <Text style={styles.sectionHeaderTitle}>{result.allowanceLines.length > 0 && Number(String(result.allowanceSubtotal).replace(/,/g, '')) !== 0 ? '၃' : '၂'}။ ထပ်ဆောင်းချီးမြှင့်ငွေ / ဆုငွေ</Text>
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
                    {isSavingRecord ? 'သိမ်းနေသည်…' : editingRecordId ? 'ပြင်သိမ်းမည်' : 'သိမ်းမည်'}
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
    fontSize: 14,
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
  fullScreenModal: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  modalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1565C0',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 60,
  },
  modalTopTitle: {
    flex: 1,
    minWidth: 0,
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: 'bold',
  },
  modalCloseButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalKeyboardView: {
    flex: 1,
  },
  modalBodyContent: {
    padding: 18,
    paddingBottom: 24,
  },
  modalBottomBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  addPreviousSalaryButton: {
    marginTop: 4,
    marginBottom: 16,
  },
  editBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#E3F2FD',
    borderWidth: 1,
    borderColor: '#90CAF9',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  editBannerTextBox: {
    flex: 1,
    minWidth: 0,
  },
  editBannerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
  },
  editBannerText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#37474F',
    marginTop: 2,
  },
  editBannerCancel: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  editBannerCancelText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#B3261E',
  },
});
