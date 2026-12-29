import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Platform,
  Switch,
  Linking,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { AppFeedbackHost, useAppFeedback } from '@/components/AppFeedback';
import {
  ALLOWANCE_RATES_STORAGE_KEY,
  formatAllowanceEffectiveDate,
} from '@/utils/allowanceRates';
import type { AllowanceRate } from '@/utils/allowanceRates';
import {
  DEFAULT_LIFE_RISK_RATES,
  LIFE_RISK_RATES_STORAGE_KEY,
} from '@/utils/pensionType';
import type { DatedRate } from '@/utils/pensionType';
import FormulaBuilderScreen from '@/components/FormulaBuilderScreen';
import { checkForAppUpdate, startAppUpdate } from '@/utils/appUpdate';
import {
  applyFormulaBackup,
  exportFormulaBackup,
  pickFormulaBackup,
} from '@/utils/formulaBackup';

export interface Signatory {
  id: string;
  name: string;
}

const STORAGE_KEY = 'PENSION_HELPER_SIGNATORIES';
const HANDWRITING_FONT_KEY = 'PENSION_HELPER_USE_HANDWRITING_FONT';

const DEFAULT_SIGNATORIES: Signatory[] = [
  { id: '1', name: 'ဦးစိစစ်' },
  { id: '2', name: 'ဦးစစ်ဆေး' },
  { id: '3', name: 'ဦးအတည်ပြု' },
];

export default function SettingsScreen() {
  const { showAlert, showToast } = useAppFeedback();
  const [signatories, setSignatories] = useState<Signatory[]>(DEFAULT_SIGNATORIES);
  const [newName, setNewName] = useState('');
  const [isSignatoryModalVisible, setIsSignatoryModalVisible] = useState(false);
  const [isAllowanceModalVisible, setIsAllowanceModalVisible] = useState(false);
  const [allowanceRates, setAllowanceRates] = useState<AllowanceRate[]>([]);
  const [effectiveDate, setEffectiveDate] = useState(() => new Date());
  const [showEffectiveDatePicker, setShowEffectiveDatePicker] = useState(false);
  const [allowanceAmountInput, setAllowanceAmountInput] = useState('');
  const [useHandwritingFont, setUseHandwritingFont] = useState(false);
  const [isLifeRiskModalVisible, setIsLifeRiskModalVisible] = useState(false);
  const [lifeRiskRates, setLifeRiskRates] = useState<DatedRate[]>([]);
  const [lifeRiskEffectiveDate, setLifeRiskEffectiveDate] = useState(() => new Date());
  const [showLifeRiskDatePicker, setShowLifeRiskDatePicker] = useState(false);
  const [lifeRiskAmountInput, setLifeRiskAmountInput] = useState('');
  const [isFormulaBuilderVisible, setIsFormulaBuilderVisible] = useState(false);

  const loadSignatories = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        setSignatories(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to load signatories', e);
    }
  };

  const loadAllowanceRates = async () => {
    try {
      const stored = await AsyncStorage.getItem(ALLOWANCE_RATES_STORAGE_KEY);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setAllowanceRates(
            (parsed as AllowanceRate[]).sort((left, right) =>
              left.effectiveDate.localeCompare(right.effectiveDate),
            ),
          );
        }
      }
    } catch (e) {
      console.error('Failed to load allowance rates', e);
    }
  };

  const loadLifeRiskRates = async () => {
    try {
      const stored = await AsyncStorage.getItem(LIFE_RISK_RATES_STORAGE_KEY);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setLifeRiskRates(
            (parsed as DatedRate[]).sort((left, right) =>
              left.effectiveDate.localeCompare(right.effectiveDate),
            ),
          );
        }
      }
    } catch (e) {
      console.error('Failed to load life-risk rates', e);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSignatories();
    loadAllowanceRates();
    loadLifeRiskRates();
    AsyncStorage.getItem(HANDWRITING_FONT_KEY)
      .then((stored) => {
        if (stored !== null) setUseHandwritingFont(stored === 'true');
      })
      .catch(() => {});
  }, []);

  const saveSignatories = async (newSignatories: Signatory[]) => {
    try {
      setSignatories(newSignatories);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newSignatories));
    } catch {
      showAlert('အမှား', 'သိမ်းဆည်း၍ မရပါ။');
    }
  };

  const toggleHandwritingFont = async (value: boolean) => {
    setUseHandwritingFont(value);
    try {
      await AsyncStorage.setItem(HANDWRITING_FONT_KEY, value ? 'true' : 'false');
    } catch {
      showAlert('အမှား', 'သိမ်းဆည်း၍ မရပါ။');
    }
  };

  const onEffectiveDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowEffectiveDatePicker(Platform.OS === 'ios');
    if (selectedDate) setEffectiveDate(selectedDate);
  };

  const closeAllowanceModal = () => {
    setShowEffectiveDatePicker(false);
    setIsAllowanceModalVisible(false);
  };

  const getEffectiveDateIso = (date: Date) =>
    [
      String(date.getFullYear()).padStart(4, '0'),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');

  const addAllowanceRate = async () => {
    try {
      const effectiveDateIso = getEffectiveDateIso(effectiveDate);
      if (!allowanceAmountInput.trim()) {
        throw new Error('လစဉ်ထောက်ပံ့ကြေးငွေကို ထည့်ပါ။');
      }
      const monthlyRate = Number(allowanceAmountInput.replace(/,/g, '').trim());
      if (!Number.isFinite(monthlyRate) || monthlyRate < 0) {
        throw new Error('ထောက်ပံ့ကြေးငွေကို သုည သို့မဟုတ် အပေါင်းကိန်းဖြင့် ထည့်ပါ။');
      }
      if (allowanceRates.some((rate) => rate.effectiveDate === effectiveDateIso)) {
        throw new Error('ဤရက်စွဲအတွက် ထောက်ပံ့ကြေးနှုန်းထား ရှိပြီးပါပြီ။');
      }

      const updated = [...allowanceRates, {
        id: Date.now().toString(),
        effectiveDate: effectiveDateIso,
        monthlyRate,
      }].sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
      await AsyncStorage.setItem(ALLOWANCE_RATES_STORAGE_KEY, JSON.stringify(updated));
      setAllowanceRates(updated);
      setAllowanceAmountInput('');
      showToast('ထောက်ပံ့ကြေးနှုန်း သိမ်းပြီးပါပြီ');
    } catch (error) {
      showAlert('အချက်အလက် စစ်ဆေးပါ', error instanceof Error ? error.message : 'သိမ်းဆည်း၍ မရပါ။');
    }
  };

  const removeAllowanceRate = async (id: string) => {
    const updated = allowanceRates.filter((rate) => rate.id !== id);
    try {
      await AsyncStorage.setItem(ALLOWANCE_RATES_STORAGE_KEY, JSON.stringify(updated));
      setAllowanceRates(updated);
    } catch {
      showAlert('အမှား', 'ထောက်ပံ့ကြေးနှုန်းထားကို ဖျက်၍မရပါ။');
    }
  };

  const onLifeRiskEffectiveDateChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date,
  ) => {
    setShowLifeRiskDatePicker(Platform.OS === 'ios');
    if (selectedDate) setLifeRiskEffectiveDate(selectedDate);
  };

  const closeLifeRiskModal = () => {
    setShowLifeRiskDatePicker(false);
    setIsLifeRiskModalVisible(false);
  };

  // When nothing is stored yet the Excel defaults apply; editing starts
  // from those defaults so the displayed list is what actually gets used.
  const effectiveLifeRiskRates =
    lifeRiskRates.length > 0 ? lifeRiskRates : DEFAULT_LIFE_RISK_RATES;

  const addLifeRiskRate = async () => {
    try {
      const effectiveDateIso = getEffectiveDateIso(lifeRiskEffectiveDate);
      if (!lifeRiskAmountInput.trim()) {
        throw new Error('လစဉ်သက်စွန့်စရိတ်ငွေကို ထည့်ပါ။');
      }
      const monthlyRate = Number(lifeRiskAmountInput.replace(/,/g, '').trim());
      if (!Number.isFinite(monthlyRate) || monthlyRate < 0) {
        throw new Error('သက်စွန့်စရိတ်ငွေကို သုည သို့မဟုတ် အပေါင်းကိန်းဖြင့် ထည့်ပါ။');
      }
      if (effectiveLifeRiskRates.some((rate) => rate.effectiveDate === effectiveDateIso)) {
        throw new Error('ဤရက်စွဲအတွက် သက်စွန့်စရိတ်နှုန်းထား ရှိပြီးပါပြီ။');
      }
      const updated = [...effectiveLifeRiskRates, {
        id: Date.now().toString(),
        effectiveDate: effectiveDateIso,
        monthlyRate,
      }].sort((left, right) => left.effectiveDate.localeCompare(right.effectiveDate));
      await AsyncStorage.setItem(LIFE_RISK_RATES_STORAGE_KEY, JSON.stringify(updated));
      setLifeRiskRates(updated);
      setLifeRiskAmountInput('');
      showToast('သက်စွန့်စရိတ်နှုန်း သိမ်းပြီးပါပြီ');
    } catch (error) {
      showAlert('အချက်အလက် စစ်ဆေးပါ', error instanceof Error ? error.message : 'သိမ်းဆည်း၍ မရပါ။');
    }
  };

  const removeLifeRiskRate = async (id: string) => {
    const updated = effectiveLifeRiskRates.filter((rate) => rate.id !== id);
    try {
      await AsyncStorage.setItem(LIFE_RISK_RATES_STORAGE_KEY, JSON.stringify(updated));
      setLifeRiskRates(updated);
    } catch {
      showAlert('အမှား', 'သက်စွန့်စရိတ်နှုန်းထားကို ဖျက်၍မရပါ။');
    }
  };

  const addSignatory = () => {
    if (!newName.trim()) {
      showAlert('သတိပေးချက်', 'ကျေးဇူးပြု၍ အမည်ထည့်ပါ။');
      return;
    }
    const newSig: Signatory = {
      id: Date.now().toString(),
      name: newName.trim(),
    };
    const updated = [...signatories, newSig];
    saveSignatories(updated);
    setNewName('');
  };

  const removeSignatory = (id: string) => {
    const updated = signatories.filter((s) => s.id !== id);
    saveSignatories(updated);
  };

  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);

  const handleCheckForUpdates = async () => {
    if (isCheckingUpdate) return;
    setIsCheckingUpdate(true);
    try {
      const result = await checkForAppUpdate();
      if (result.status === 'available') {
        showAlert(
          'Update ရှိပါသည်',
          'ဗားရှင်းအသစ် ရရှိနိုင်ပါပြီ။ နောက်ဆုံးပြင်ဆင်ချက်များ ရရန် အခု update လုပ်ပါ။',
          [
            { text: 'နောက်မှ', style: 'cancel' },
            {
              text: 'Update လုပ်မည်',
              onPress: async () => {
                const started = await startAppUpdate();
                if (!started) {
                  showToast('Play Store ကနေ update လုပ်ပေးပါ', 'info');
                }
              },
            },
          ],
        );
      } else if (result.status === 'up-to-date') {
        showAlert('Update စစ်ပြီးပါပြီ', 'နောက်ဆုံးဗားရှင်း သုံးနေပါသည်။');
      } else {
        showAlert(
          'စစ်၍မရပါ',
          'Update စစ်၍မရပါ။ Play Store ကနေ သွင်းထားသော app တွင်သာ စစ်နိုင်ပါသည်။',
        );
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };


  const [isFormulaBackupBusy, setIsFormulaBackupBusy] = useState(false);

  const handleExportFormulas = async () => {
    if (isFormulaBackupBusy) return;
    setIsFormulaBackupBusy(true);
    try {
      await exportFormulaBackup();
    } catch (error) {
      showAlert(
        'ထုတ်၍မရပါ',
        error instanceof Error ? error.message : 'တွက်နည်း backup ဖိုင် ထုတ်၍မရပါ။',
      );
    } finally {
      setIsFormulaBackupBusy(false);
    }
  };

  const handleImportFormulas = async () => {
    if (isFormulaBackupBusy) return;
    setIsFormulaBackupBusy(true);
    try {
      const result = await pickFormulaBackup();
      if (result.status === 'cancelled') return;
      if (result.status === 'error') {
        showAlert('ပြန်သွင်း၍မရပါ', result.message);
        return;
      }
      const { store } = result;
      showAlert(
        'တွက်နည်းများ ပြန်သွင်းရန်',
        `အုပ်စု ${store.groups.length} ခု၊ တွက်နည်း ${store.formulas.length} ခု၊ မသိကိန်း ${store.variables.length} ခု ပါဝင်ပါသည်။\n\nအခု app ထဲမှာရှိတဲ့ တွက်နည်းတွေအကုန် ဒီဖိုင်ထဲကဟာတွေနဲ့ အစားထိုးသွားမယ်။ ဆက်လုပ်မလား။`,
        [
          { text: 'မလုပ်တော့ပါ', style: 'cancel' },
          {
            text: 'အစားထိုးမည်',
            style: 'destructive',
            onPress: async () => {
              try {
                await applyFormulaBackup(store);
                showToast('တွက်နည်းများ ပြန်သွင်းပြီးပါပြီ', 'success');
              } catch {
                showAlert('ပြန်သွင်း၍မရပါ', 'တွက်နည်းများ သိမ်း၍မရပါ။');
              }
            },
          },
        ],
      );
    } catch {
      showAlert('ပြန်သွင်း၍မရပါ', 'ဖိုင်ကို ဖတ်မရပါ။');
    } finally {
      setIsFormulaBackupBusy(false);
    }
  };

  const openContact = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      showAlert('ဖွင့်၍မရပါ', 'သက်ဆိုင်ရာ app ကို ဖွင့်၍မရပါ။');
    }
  };

  const moveSignatory = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= signatories.length) return;

    const updated = [...signatories];
    const [movedItem] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, movedItem);
    saveSignatories(updated);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>ဆက်တင်များ (Settings)</Text>
        <Text style={styles.headerSubtitle}>အထွေထွေ ဆက်တင်များ</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* App Settings Hub Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}><Ionicons name="settings-outline" size={18} color="#1B5E20" /> ဆက်တင်များ</Text>
          <Text style={styles.noticeText}>
            အက်ပ်အသုံးပြုမှုဆိုင်ရာ အချက်အလက်များကို ဤနေရာတွင် စီစဉ်နိုင်ပါသည်။
          </Text>

          {/* Signatory Feature Button */}
          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setIsSignatoryModalVisible(true)}
          >
            <View style={styles.menuButtonLeft}>
              <View style={styles.menuIconBox}>
                <Ionicons name="people-outline" size={20} color="#1B5E20" />
              </View>
              <View>
                <Text style={styles.menuButtonTitle}>လက်မှတ်ထိုးမည့်သူများ စီစဉ်ရန်</Text>
                <Text style={styles.menuButtonSubtitle}>လက်ရှိ စာရင်း ({signatories.length} ဦး)</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#666666" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setIsAllowanceModalVisible(true)}
            accessibilityRole="button"
          >
            <View style={styles.menuButtonLeft}>
              <View style={styles.menuIconBox}>
                <Ionicons name="cash-outline" size={20} color="#1B5E20" />
              </View>
              <View>
                <Text style={styles.menuButtonTitle}>ထောက်ပံ့ကြေးနှုန်းထား စီမံရန်</Text>
                <Text style={styles.menuButtonSubtitle}>နှုန်းထားစာရင်း ({allowanceRates.length} ခု)</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#666666" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setIsLifeRiskModalVisible(true)}
            accessibilityRole="button"
          >
            <View style={styles.menuButtonLeft}>
              <View style={styles.menuIconBox}>
                <Ionicons name="shield-checkmark-outline" size={20} color="#1565C0" />
              </View>
              <View>
                <Text style={styles.menuButtonTitle}>သက်စွန့်စရိတ် နှုန်းထားများ</Text>
                <Text style={styles.menuButtonSubtitle}>
                  နှုန်းထားစာရင်း ({effectiveLifeRiskRates.length} ခု)
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#666666" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setIsFormulaBuilderVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="တွက်နည်းများ ဖွင့်ရန်"
          >
            <View style={[styles.menuButtonLeft, styles.switchRowText]}>
              <View style={styles.menuIconBox}>
                <Ionicons name="apps-outline" size={20} color="#1565C0" />
              </View>
              <View style={styles.switchRowText}>
                <Text style={styles.menuButtonTitle}>တွက်နည်းများ</Text>
                <Text style={styles.menuButtonSubtitle}>
                  တွက်နည်းများ ဖန်တီးရန် / ပြင်ရန် / စမ်းရန်
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#666666" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={handleExportFormulas}
            accessibilityRole="button"
            accessibilityLabel="တွက်နည်းများ ထုတ်သိမ်းရန်"
            accessibilityState={{ disabled: isFormulaBackupBusy }}
            disabled={isFormulaBackupBusy}
          >
            <View style={[styles.menuButtonLeft, styles.switchRowText]}>
              <View style={styles.menuIconBox}>
                <Ionicons name="share-outline" size={20} color="#1565C0" />
              </View>
              <View style={styles.switchRowText}>
                <Text style={styles.menuButtonTitle}>တွက်နည်း Backup ထုတ်သိမ်းရန်</Text>
                <Text style={styles.menuButtonSubtitle}>
                  တွက်နည်းများကို ဖိုင်အဖြစ် ထုတ်ပြီး သိမ်းထားရန်
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#666666" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={handleImportFormulas}
            accessibilityRole="button"
            accessibilityLabel="တွက်နည်းများ ပြန်သွင်းရန်"
            accessibilityState={{ disabled: isFormulaBackupBusy }}
            disabled={isFormulaBackupBusy}
          >
            <View style={[styles.menuButtonLeft, styles.switchRowText]}>
              <View style={styles.menuIconBox}>
                <Ionicons name="download-outline" size={20} color="#1565C0" />
              </View>
              <View style={styles.switchRowText}>
                <Text style={styles.menuButtonTitle}>တွက်နည်း Backup ပြန်သွင်းရန်</Text>
                <Text style={styles.menuButtonSubtitle}>
                  သိမ်းထားတဲ့ backup ဖိုင်ကနေ ပြန်သွင်းရန်
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#666666" />
          </TouchableOpacity>

          <View style={styles.menuButton}>
            <View style={[styles.menuButtonLeft, styles.switchRowText]}>
              <View style={styles.menuIconBox}>
                <Ionicons name="create-outline" size={20} color="#1565C0" />
              </View>
              <View style={styles.switchRowText}>
                <Text style={styles.menuButtonTitle}>လက်ရေးဖောင့် သုံးမည်</Text>
                <Text style={styles.menuButtonSubtitle}>Print / PDF ထုတ်ရာတွင်သာ သုံးမည်</Text>
              </View>
            </View>
            <Switch
              value={useHandwritingFont}
              onValueChange={toggleHandwritingFont}
              trackColor={{ false: '#B0BEC5', true: '#90CAF9' }}
              thumbColor={useHandwritingFont ? '#1565C0' : '#ECEFF1'}
              accessibilityLabel="လက်ရေးဖောင့် သုံးမည်"
            />
          </View>
          <TouchableOpacity
            style={styles.menuButton}
            onPress={handleCheckForUpdates}
            accessibilityRole="button"
            accessibilityLabel="Update စစ်ရန်"
            accessibilityState={{ disabled: isCheckingUpdate }}
            disabled={isCheckingUpdate}
          >
            <View style={[styles.menuButtonLeft, styles.switchRowText]}>
              <View style={styles.menuIconBox}>
                <Ionicons name="cloud-download-outline" size={20} color="#1565C0" />
              </View>
              <View style={styles.switchRowText}>
                <Text style={styles.menuButtonTitle}>Update စစ်ရန်</Text>
                <Text style={styles.menuButtonSubtitle}>
                  {isCheckingUpdate
                    ? 'စစ်နေပါသည်…'
                    : 'Play Store မှာ ဗားရှင်းအသစ် ရှိမရှိ စစ်ရန်'}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#666666" />
          </TouchableOpacity>
        </View>

        {/* About App Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}><Ionicons name="information-circle-outline" size={18} color="#1B5E20" /> အကြောင်းအရာ</Text>
          <Text style={styles.aboutText}>ပင်စင်အထောက်အကူ (Pension Helper)</Text>
          <Text style={styles.aboutVersion}>ဗားရှင်း 1.3.0 (Offline Mode)</Text>
          <Text style={styles.aboutDesc}>
            ပင်စင်နှင့်ပတ်သက်သော တွက်ချက်မှုပိုင်းဆိုင်ရာများအား တိကျမြန်ဆန်စွာ တွက်ချက်ပေးရန် ရည်ရွယ်ပြီးရေးဆွဲထားသော အပလီကေးရှင်း ဖြစ်ပါသည်။ ယခုအသုံးပြုနေသော အချက်အလက်များအား မည်သည့်ဆာဗာကိုမှပေးပို့သုံးဆွဲထားခြင်းမရှိပါ offline သက်သက်သာဖြစ်ပါသည်။
          </Text>
        </View>

        {/* Developer Information Card */}
        <View style={[styles.card, styles.developerCard]}>
          <Text style={styles.developerSectionTitle}>Developer Information</Text>
          <View style={styles.developerProfile}>
            <Text style={styles.developerName}>Zaw Myo Htut</Text>
            <Text style={styles.developerRole}>Full Stack Developer</Text>
          </View>
          <TouchableOpacity
            style={styles.developerAction}
            onPress={() => openContact('tel:+959797920662')}
            accessibilityRole="link"
            accessibilityLabel="ဖုန်းခေါ်ရန် +959797920662"
            activeOpacity={0.7}
          >
            <Ionicons name="call-outline" size={17} color="#1B5E20" />
            <Text style={styles.developerActionText}>+959797920662</Text>
            <Ionicons name="chevron-forward" size={16} color="#7A867B" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.developerAction}
            onPress={() => openContact('mailto:dev.zawmyohtut@gmail.com')}
            accessibilityRole="link"
            accessibilityLabel="Email ပို့ရန် dev.zawmyohtut@gmail.com"
            activeOpacity={0.7}
          >
            <Ionicons name="mail-outline" size={17} color="#1B5E20" />
            <Text style={styles.developerActionText}>dev.zawmyohtut@gmail.com</Text>
            <Ionicons name="chevron-forward" size={16} color="#7A867B" />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Formula Builder (full-screen page) */}
      <Modal
        visible={isFormulaBuilderVisible}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setIsFormulaBuilderVisible(false)}
      >
        <AppFeedbackHost />
        {isFormulaBuilderVisible && (
          <FormulaBuilderScreen onClose={() => setIsFormulaBuilderVisible(false)} />
        )}
      </Modal>

      {/* Signatory Management Modal / Sheet */}
      <Modal
        visible={isSignatoryModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setIsSignatoryModalVisible(false)}
      >
        <AppFeedbackHost />
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>လက်မှတ်ထိုးမည့်သူများ စီစဉ်ရန်</Text>
            <TouchableOpacity onPress={() => setIsSignatoryModalVisible(false)}>
              <Text style={styles.closeText}>ပြီးပြီ</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>
            {/* Add Signatory Input Card */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}><Ionicons name="person-add-outline" size={18} color="#1B5E20" /> လက်မှတ်ထိုးမည့်သူ အသစ်ထည့်ရန်</Text>
              <Text style={styles.noticeText}>
                အမည်ကို ရိုက်ထည့်ပြီး “ထည့်မည်” ကို နှိပ်ပါက စာရင်းထဲသို့ ချက်ချင်းသိမ်းဆည်းသွားပါမည်။
              </Text>

              <View style={styles.addRow}>
                <TextInput
                  style={styles.addInput}
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="အမည် (ဥပမာ - ဦးကျော်ကျော်)"
                />
                <TouchableOpacity style={styles.addButton} onPress={addSignatory}>
                  <Ionicons name="add" size={20} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.addButtonText}>ထည့်မည်</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Signatories List Card */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}><Ionicons name="list-outline" size={18} color="#1B5E20" /> လက်မှတ်ထိုးမည့်သူများ စာရင်း ({signatories.length} ဦး)</Text>
              <Text style={styles.noticeText}>
                အပေါ်အောက် နေရာရွှေ့ရန် မြားခလုတ်များကို သုံးပါ၊ မလိုအပ်ပါက ဖျက်ပစ်နိုင်ပါသည်။
              </Text>

              {signatories.length === 0 ? (
                <Text style={styles.emptyText}>လက်မှတ်ထိုးမည့်သူ မရှိသေးပါ။</Text>
              ) : (
                signatories.map((sig, index) => (
                  <View key={sig.id} style={styles.signatoryItemBox}>
                    <View style={styles.itemInfo}>
                      <Text style={styles.itemIndex}>#{index + 1}</Text>
                      <Text style={styles.itemName}>{sig.name}</Text>
                    </View>

                    <View style={styles.itemActions}>
                      {index > 0 && (
                        <TouchableOpacity style={styles.actionIconButton} onPress={() => moveSignatory(index, 'up')}>
                          <Ionicons name="arrow-up" size={16} color="#1B5E20" />
                        </TouchableOpacity>
                      )}
                      {index < signatories.length - 1 && (
                        <TouchableOpacity style={styles.actionIconButton} onPress={() => moveSignatory(index, 'down')}>
                          <Ionicons name="arrow-down" size={16} color="#1B5E20" />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity style={[styles.actionIconButton, { backgroundColor: '#FFEBEE' }]} onPress={() => removeSignatory(sig.id)}>
                        <Ionicons name="trash-outline" size={16} color="#D32F2F" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={isAllowanceModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeAllowanceModal}
      >
        <AppFeedbackHost />
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>ထောက်ပံ့ကြေးနှုန်းထားများ</Text>
            <TouchableOpacity onPress={closeAllowanceModal}>
              <Text style={styles.closeText}>ပြီးပြီ</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.card}>
              <Text style={styles.noticeText}>
                စတင်ရက်မှစ၍ နောက်နှုန်းထားအသစ်မတိုင်မီအထိ အကျုံးဝင်ပါသည်။ တွက်မည့်ကာလအစရက်ကို လွှမ်းခြုံနိုင်မည့် အစောဆုံးနှုန်းထားကို ထည့်ပါ။
              </Text>
              <View style={styles.rateInputGroup}>
                <Text style={styles.label}>အကျုံးဝင်စတင်ရက်</Text>
                <TouchableOpacity
                  style={styles.datePickerButton}
                  onPress={() => setShowEffectiveDatePicker(true)}
                  accessibilityRole="button"
                >
                  <Ionicons name="calendar-outline" size={18} color="#1B5E20" style={{ marginRight: 8 }} />
                  <Text style={styles.datePickerButtonText}>
                    {formatAllowanceEffectiveDate(getEffectiveDateIso(effectiveDate))}
                  </Text>
                </TouchableOpacity>
                {showEffectiveDatePicker && (
                  <DateTimePicker
                    value={effectiveDate}
                    mode="date"
                    display="default"
                    onChange={onEffectiveDateChange}
                  />
                )}
              </View>
              <View style={styles.rateInputGroup}>
                <Text style={styles.label}>လစဉ်ထောက်ပံ့ကြေး</Text>
                <TextInput
                  style={styles.addInput}
                  value={allowanceAmountInput}
                  onChangeText={setAllowanceAmountInput}
                  placeholder="30000"
                  keyboardType="numeric"
                />
              </View>
              <TouchableOpacity style={styles.rateAddButton} onPress={addAllowanceRate}>
                <Ionicons name="add" size={20} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.addButtonText}>နှုန်းထားထည့်မည်</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>ထည့်သွင်းထားသောနှုန်းထားများ ({allowanceRates.length} ခု)</Text>
              {allowanceRates.length === 0 ? (
                <Text style={styles.emptyText}>ထောက်ပံ့ကြေးနှုန်းထား မထည့်ရသေးပါ။</Text>
              ) : (
                allowanceRates.map((rate, index) => (
                  <View key={rate.id} style={styles.rateRecord}>
                    <View style={styles.rateRecordInfo}>
                      <Text style={styles.rateRecordDate}>
                        {formatAllowanceEffectiveDate(rate.effectiveDate)} မှစ၍
                      </Text>
                      <Text style={styles.rateRecordAmount}>
                        {rate.monthlyRate.toLocaleString('en-US')} / လ
                      </Text>
                      <Text style={styles.rateRecordRange}>
                        {index < allowanceRates.length - 1
                          ? `${formatAllowanceEffectiveDate(allowanceRates[index + 1].effectiveDate)} မတိုင်မီအထိ`
                          : 'နောက်ထပ်နှုန်းထား မပြောင်းမချင်း'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.actionIconButton, styles.deleteRateButton]}
                      onPress={() => removeAllowanceRate(rate.id)}
                      accessibilityRole="button"
                      accessibilityLabel="ထောက်ပံ့ကြေးနှုန်းထား ဖျက်ရန်"
                    >
                      <Ionicons name="trash-outline" size={18} color="#D32F2F" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={isLifeRiskModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeLifeRiskModal}
      >
        <AppFeedbackHost />
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>သက်စွန့်စရိတ် နှုန်းထားများ</Text>
            <TouchableOpacity onPress={closeLifeRiskModal}>
              <Text style={styles.closeText}>ပြီးပြီ</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.card}>
              <Text style={styles.noticeText}>
                စတင်ရက်မှစ၍ နောက်နှုန်းထားအသစ်မတိုင်မီအထိ အကျုံးဝင်ပါသည်။
                ပင်စင်တွက်ရာတွင် တွက်ချက်မည့်ရက်စွဲအလိုက် နှုန်းထားကို ရွေးပါမည်။
                {lifeRiskRates.length === 0
                  ? ' လက်ရှိ မူရင်းနှုန်းထားများကို ပြထားပါသည်။'
                  : ''}
              </Text>
              <View style={styles.rateInputGroup}>
                <Text style={styles.label}>အကျုံးဝင်စတင်ရက်</Text>
                <TouchableOpacity
                  style={styles.datePickerButton}
                  onPress={() => setShowLifeRiskDatePicker(true)}
                  accessibilityRole="button"
                >
                  <Ionicons name="calendar-outline" size={18} color="#1565C0" style={{ marginRight: 8 }} />
                  <Text style={styles.datePickerButtonText}>
                    {formatAllowanceEffectiveDate(getEffectiveDateIso(lifeRiskEffectiveDate))}
                  </Text>
                </TouchableOpacity>
                {showLifeRiskDatePicker && (
                  <DateTimePicker
                    value={lifeRiskEffectiveDate}
                    mode="date"
                    display="default"
                    onChange={onLifeRiskEffectiveDateChange}
                  />
                )}
              </View>
              <View style={styles.rateInputGroup}>
                <Text style={styles.label}>လစဉ်သက်စွန့်စရိတ်</Text>
                <TextInput
                  style={styles.addInput}
                  value={lifeRiskAmountInput}
                  onChangeText={setLifeRiskAmountInput}
                  placeholder="50000"
                  keyboardType="numeric"
                />
              </View>
              <TouchableOpacity style={styles.rateAddButton} onPress={addLifeRiskRate}>
                <Ionicons name="add" size={20} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.addButtonText}>နှုန်းထားထည့်မည်</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                ထည့်သွင်းထားသောနှုန်းထားများ ({effectiveLifeRiskRates.length} ခု)
              </Text>
              {effectiveLifeRiskRates.length === 0 ? (
                <Text style={styles.emptyText}>သက်စွန့်စရိတ်နှုန်းထား မထည့်ရသေးပါ။</Text>
              ) : (
                effectiveLifeRiskRates.map((rate, index) => (
                  <View key={rate.id} style={styles.rateRecord}>
                    <View style={styles.rateRecordInfo}>
                      <Text style={styles.rateRecordDate}>
                        {formatAllowanceEffectiveDate(rate.effectiveDate)} မှစ၍
                      </Text>
                      <Text style={styles.rateRecordAmount}>
                        {rate.monthlyRate.toLocaleString('en-US')} / လ
                      </Text>
                      <Text style={styles.rateRecordRange}>
                        {index < effectiveLifeRiskRates.length - 1
                          ? `${formatAllowanceEffectiveDate(effectiveLifeRiskRates[index + 1].effectiveDate)} မတိုင်မီအထိ`
                          : 'နောက်ထပ်နှုန်းထား မပြောင်းမချင်း'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.actionIconButton, styles.deleteRateButton]}
                      onPress={() => removeLifeRiskRate(rate.id)}
                      accessibilityRole="button"
                      accessibilityLabel="သက်စွန့်စရိတ်နှုန်းထား ဖျက်ရန်"
                    >
                      <Ionicons name="trash-outline" size={18} color="#D32F2F" />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#1565C0',
  },
  header: {
    backgroundColor: '#1565C0',
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    color: '#BBDEFB',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    backgroundColor: '#F8FAFC',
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
    marginBottom: 6,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#263238',
    marginBottom: 6,
  },
  noticeText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#455A64',
    marginBottom: 12,
  },
  menuButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8F9FA',
    borderRadius: 10,
    padding: 14,
    minHeight: 64,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 8,
  },
  switchRowText: {
    flex: 1,
    minWidth: 0,
  },
  menuButtonLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuIconBox: {
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
    padding: 8,
    marginRight: 12,
  },
  menuButtonTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#222222',
  },
  menuButtonSubtitle: {
    fontSize: 14,
    color: '#455A64',
    marginTop: 2,
  },
  aboutText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1565C0',
    marginTop: 4,
  },
  aboutVersion: {
    fontSize: 14,
    color: '#455A64',
    marginTop: 2,
  },
  aboutDesc: {
    fontSize: 14,
    color: '#455A64',
    marginTop: 8,
    lineHeight: 20,
  },
  developerCard: {
    padding: 14,
  },
  developerSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1565C0',
    marginBottom: 7,
  },
  developerProfile: {
    marginBottom: 6,
  },
  developerName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#222222',
  },
  developerRole: {
    fontSize: 14,
    color: '#455A64',
    marginTop: 1,
  },
  developerAction: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderTopWidth: 1,
    borderTopColor: '#EEF1EE',
  },
  developerActionText: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontWeight: '600',
    color: '#1565C0',
  },
  modalSafe: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1565C0',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: 'bold',
  },
  closeText: {
    color: '#BBDEFB',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalScroll: {
    padding: 16,
    paddingBottom: 40,
  },
  rateInputGroup: {
    marginBottom: 10,
  },
  datePickerButton: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#90CAF9',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#F5F9FF',
    flexDirection: 'row',
    alignItems: 'center',
  },
  datePickerButtonText: {
    color: '#1565C0',
    fontSize: 16,
    fontWeight: 'bold',
  },
  rateAddButton: {
    minHeight: 52,
    backgroundColor: '#1565C0',
    borderRadius: 10,
    paddingHorizontal: 16,
    marginTop: 4,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateRecord: {
    backgroundColor: '#FAFAFA',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rateRecordInfo: {
    flex: 1,
    paddingRight: 8,
  },
  rateRecordDate: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#222222',
  },
  rateRecordAmount: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1565C0',
    marginTop: 2,
  },
  rateRecordRange: {
    fontSize: 14,
    color: '#455A64',
    marginTop: 2,
  },
  deleteRateButton: {
    backgroundColor: '#FFEBEE',
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
  },
  addInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#B0BEC5',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    backgroundColor: '#FFFFFF',
    color: '#111111',
  },
  addButton: {
    backgroundColor: '#1565C0',
    borderRadius: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 15,
    color: '#455A64',
    paddingVertical: 16,
  },
  signatoryItemBox: {
    backgroundColor: '#FAFAFA',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  itemInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  itemIndex: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1565C0',
    marginRight: 10,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#222222',
  },
  itemActions: {
    flexDirection: 'row',
    gap: 6,
  },
  actionIconButton: {
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
