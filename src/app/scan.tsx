import React, { useCallback, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import {
  FlatList,
  Modal,
  SafeAreaView as NativeSafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppFeedbackHost, useAppFeedback } from '@/components/AppFeedback';
import {
  deleteCalculationRecords,
  getCalculationRecords,
  type CalculationRecord,
} from '@/utils/calculationRecords';
import { generateAndSharePdf } from '@/utils/pdfGenerator';

export default function RecordsScreen() {
  const { showAlert, showToast } = useAppFeedback();
  const [records, setRecords] = useState<CalculationRecord[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [activeRecord, setActiveRecord] = useState<CalculationRecord | null>(null);
  const [isActionRunning, setIsActionRunning] = useState(false);
  const actionLock = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      getCalculationRecords()
        .then((savedRecords) => {
          if (isActive) setRecords(savedRecords);
        })
        .catch(() => {
          if (isActive) showAlert('အမှား', 'မှတ်တမ်းများကို ဖတ်၍မရပါ။');
        });
      return () => {
        isActive = false;
      };
    }, []),
  );

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return records;
    return records.filter((record) =>
      record.rankAndName.toLocaleLowerCase().includes(query),
    );
  }, [records, search]);

  const selectedRecords = useMemo(
    () => records.filter((record) => selectedIds.includes(record.id)),
    [records, selectedIds],
  );

  const toggleSelection = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id],
    );
  };

  const runPdfAction = async (mode: 'share' | 'print', selected: CalculationRecord[]) => {
    if (selected.length === 0) {
      showAlert('မှတ်တမ်းရွေးပါ', 'PDF/Print ထုတ်ရန် အနည်းဆုံးမှတ်တမ်းတစ်ခု ရွေးပါ။');
      return;
    }
    if (actionLock.current) return;

    actionLock.current = true;
    setIsActionRunning(true);
    const safetyTimer = setTimeout(() => {
      actionLock.current = false;
      setIsActionRunning(false);
    }, 5000);

    try {
      await generateAndSharePdf(
        selected.map(({ startDate, endDate, rankAndName, result }) => ({
          startDate,
          endDate,
          rankAndName,
          result,
        })),
        mode,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'အမှားဖြစ်ပွားပါသည်။';
      showAlert(mode === 'share' ? 'PDF ထုတ်မရပါ' : 'Print မဖွင့်နိုင်ပါ', message);
    } finally {
      clearTimeout(safetyTimer);
      actionLock.current = false;
      setIsActionRunning(false);
    }
  };

  const removeRecords = async (ids: string[]) => {
    try {
      const remaining = await deleteCalculationRecords(ids);
      setRecords(remaining);
      setSelectedIds((current) => current.filter((id) => !ids.includes(id)));
      if (activeRecord && ids.includes(activeRecord.id)) setActiveRecord(null);
      showToast('မှတ်တမ်း ဖျက်ပြီးပါပြီ');
    } catch {
      showAlert('အမှား', 'ရွေးထားသော မှတ်တမ်းကို ဖျက်၍မရပါ။');
    }
  };

  const confirmDelete = (record: CalculationRecord) => {
    showAlert(
      'မှတ်တမ်းဖျက်ရန်',
      `${record.rankAndName || 'အမည်မသိ'} ၏ မှတ်တမ်းကို ဖျက်မှာ သေချာပါသလား။`,
      [
        { text: 'မဖျက်ပါ', style: 'cancel' },
        { text: 'ဖျက်မည်', style: 'destructive', onPress: () => void removeRecords([record.id]) },
      ],
    );
  };

  const confirmDeleteSelected = () => {
    if (!selectedRecords.length) return;
    showAlert(
      'မှတ်တမ်းများဖျက်ရန်',
      `ရွေးထားသော ${selectedRecords.length} ခုကို ဖျက်မှာ သေချာပါသလား။`,
      [
        { text: 'မဖျက်ပါ', style: 'cancel' },
        { text: 'ဖျက်မည်', style: 'destructive', onPress: () => void removeRecords(selectedIds) },
      ],
    );
  };

  const editRecord = (record: CalculationRecord) => {
    setActiveRecord(null);
    router.navigate({
      pathname: '/',
      params: { editRecordId: record.id, editNonce: String(Date.now()) },
    });
  };

  const renderRecord = ({ item }: { item: CalculationRecord }) => {
    const isSelected = selectedIds.includes(item.id);
    return (
      <View style={[styles.recordCard, isSelected && styles.recordCardSelected]}>
        <TouchableOpacity
          style={styles.recordSelect}
          onPress={() => toggleSelection(item.id)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isSelected }}
          accessibilityLabel={`${item.rankAndName || 'အမည်မသိ'} မှတ်တမ်းရွေးရန်`}
        >
          <Ionicons
            name={isSelected ? 'checkbox' : 'square-outline'}
            size={23}
            color={isSelected ? '#1565C0' : '#718078'}
          />
          <View style={styles.recordInfo}>
            <Text style={styles.recordName} numberOfLines={1}>
              {item.rankAndName.trim() || 'အမည်မသိ'}
            </Text>
            <Text style={styles.recordPeriod}>{item.startDate} မှ {item.endDate} အထိ</Text>
            <View style={styles.recordTotalRow}>
              <Text style={styles.recordTotalLabel}>စုစုပေါင်း</Text>
              <Text style={styles.recordTotal} numberOfLines={1}>{item.result.grandTotal}</Text>
            </View>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.recordAction}
          onPress={() => editRecord(item)}
          accessibilityRole="button"
          accessibilityLabel="မှတ်တမ်း ပြင်ဆင်ရန်"
        >
          <Ionicons name="create-outline" size={20} color="#1565C0" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.recordAction}
          onPress={() => setActiveRecord(item)}
          accessibilityRole="button"
          accessibilityLabel="မှတ်တမ်းအသေးစိတ်ကြည့်ရန်"
        >
          <Ionicons name="eye-outline" size={20} color="#1565C0" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.recordAction}
          onPress={() => confirmDelete(item)}
          accessibilityRole="button"
          accessibilityLabel="မှတ်တမ်းဖျက်ရန်"
        >
          <Ionicons name="trash-outline" size={19} color="#B3261E" />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>တွက်ချက်မှုမှတ်တမ်းများ</Text>
        <Text style={styles.headerSubtitle}>သိမ်းထားသောစာရင်းများကို အတွဲလိုက် PDF/Print ထုတ်နိုင်သည်</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={19} color="#68756C" />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="အမည်ဖြင့် ရှာရန်"
            placeholderTextColor="#858E88"
            returnKeyType="search"
          />
          {!!search && (
            <TouchableOpacity onPress={() => setSearch('')} accessibilityLabel="ရှာဖွေမှုရှင်းရန်">
              <Ionicons name="close-circle" size={19} color="#858E88" />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.selectionToolbar}>
          <Text style={styles.selectionCount}>ရွေးထားသည် ({selectedIds.length})</Text>
          <TouchableOpacity
            onPress={() =>
              setSelectedIds(
                selectedIds.length === filteredRecords.length
                  ? []
                  : filteredRecords.map((record) => record.id),
              )
            }
            disabled={filteredRecords.length === 0}
          >
            <Text style={[styles.toolbarAction, filteredRecords.length === 0 && styles.disabledText]}>
              {selectedIds.length === filteredRecords.length && filteredRecords.length > 0
                ? 'အားလုံးဖြုတ်ရန်'
                : 'အားလုံးရွေးရန်'}
            </Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={filteredRecords}
          keyExtractor={(record) => record.id}
          renderItem={renderRecord}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="documents-outline" size={42} color="#94A39A" />
              <Text style={styles.emptyTitle}>
                {search ? 'ကိုက်ညီသောမှတ်တမ်း မတွေ့ပါ။' : 'မှတ်တမ်း မရှိသေးပါ။'}
              </Text>
              <Text style={styles.emptyHint}>
                {search ? 'အခြားအမည်ဖြင့် ရှာကြည့်ပါ။' : 'တွက်ချက်စာမျက်နှာမှာ တွက်ပြီး “မှတ်တမ်းသိမ်းမည်” ကိုနှိပ်ပါ။'}
              </Text>
            </View>
          }
        />
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.batchButton, styles.batchShareButton, !selectedIds.length && styles.buttonDisabled]}
          onPress={() => void runPdfAction('share', selectedRecords)}
          disabled={!selectedIds.length || isActionRunning}
          accessibilityRole="button"
        >
          <Ionicons name="share-outline" size={19} color="#FFFFFF" />
          <Text style={styles.batchShareText}>
            {isActionRunning ? 'စာရွက်ပြင်ဆင်နေသည်…' : `PDF ထုတ်ရန် (${selectedIds.length})`}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.batchButton, styles.batchPrintButton, !selectedIds.length && styles.buttonDisabled]}
          onPress={() => void runPdfAction('print', selectedRecords)}
          disabled={!selectedIds.length || isActionRunning}
          accessibilityRole="button"
        >
          <Ionicons name="print-outline" size={19} color="#1565C0" />
          <Text style={styles.batchPrintText}>Print ထုတ်ရန်</Text>
        </TouchableOpacity>
        {selectedIds.length > 0 && (
          <TouchableOpacity
            style={styles.deleteSelectedButton}
            onPress={confirmDeleteSelected}
            disabled={isActionRunning}
            accessibilityRole="button"
          >
            <Ionicons name="trash-outline" size={18} color="#B3261E" />
            <Text style={styles.deleteSelectedText}>ရွေးထားသည်ကို ဖျက်ရန်</Text>
          </TouchableOpacity>
        )}
      </View>

      <Modal
        visible={!!activeRecord}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setActiveRecord(null)}
      >
        <AppFeedbackHost />
        <NativeSafeAreaView style={styles.modalSafeArea}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>တွက်ချက်မှုအသေးစိတ်</Text>
            <TouchableOpacity onPress={() => setActiveRecord(null)}>
              <Text style={styles.closeModalText}>ပိတ်ရန်</Text>
            </TouchableOpacity>
          </View>
          {activeRecord && (
            <ScrollView contentContainerStyle={styles.modalContent}>
              <View style={styles.detailCard}>
                <Text style={styles.detailName}>{activeRecord.rankAndName.trim() || 'အမည်မသိ'}</Text>
                <Text style={styles.detailPeriod}>{activeRecord.startDate} မှ {activeRecord.endDate} အထိ</Text>
              </View>
              <View style={styles.detailCard}>
                <Text style={styles.detailSectionTitle}>၁။ ပင်စင် / လစာ</Text>
                {activeRecord.result.penLines.map((line, index) => (
                  <View key={`pen-${index}`} style={styles.detailCalcRow}>
                    <View style={styles.detailCalcLeft}>
                      <Text style={styles.detailDateRange}>{line.startDate} မှ {line.endDate} ထိ</Text>
                      <Text style={styles.detailFormula}>
                        {line.isFullMonth
                          ? `${line.description} × ${line.rate.toLocaleString()}`
                          : `${line.description} × ${line.rate.toLocaleString()} ÷ ${line.divisor}`}
                      </Text>
                      {line.breakdownItems && line.breakdownItems.length > 0 ? (
                        <Text style={styles.detailBreakdown}>
                          ({line.breakdownItems.map((item) => `${item.label} ${item.operator} ${item.amount.toLocaleString()}`).join(' ')})
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.detailAmount} numberOfLines={1}>{line.formattedAmount}</Text>
                  </View>
                ))}
                <View style={styles.detailSubtotalRow}>
                  <Text style={styles.detailSubtotalLabel}>ပင်စင် စုစုပေါင်း</Text>
                  <Text style={styles.detailSubtotalValue} numberOfLines={1}>{activeRecord.result.penSubtotal}</Text>
                </View>
              </View>
              {activeRecord.result.allowanceLines.length > 0 && Number(String(activeRecord.result.allowanceSubtotal).replace(/,/g, '')) !== 0 ? (
              <View style={styles.detailCard}>
                <Text style={styles.detailSectionTitle}>၂။ ထောက်ပံ့ကြေး</Text>
                {activeRecord.result.allowanceLines.map((line, index) => (
                  <View key={`allowance-${index}`} style={styles.detailCalcRow}>
                    <View style={styles.detailCalcLeft}>
                      <Text style={styles.detailDateRange}>{line.startDate} မှ {line.endDate} ထိ</Text>
                      <Text style={styles.detailFormula}>
                        {line.isFullMonth
                          ? `${line.description} × ${line.rate.toLocaleString()}`
                          : `${line.description} × ${line.rate.toLocaleString()} ÷ ${line.divisor}`}
                      </Text>
                    </View>
                    <Text style={styles.detailAmount} numberOfLines={1}>{line.formattedAmount}</Text>
                  </View>
                ))}
                <View style={styles.detailSubtotalRow}>
                  <Text style={styles.detailSubtotalLabel}>ထောက်ပံ့ကြေး စုစုပေါင်း</Text>
                  <Text style={styles.detailSubtotalValue} numberOfLines={1}>{activeRecord.result.allowanceSubtotal}</Text>
                </View>
              </View>
              ) : null}
              {activeRecord.result.miscItems && activeRecord.result.miscItems.length > 0 ? (
                <View style={styles.detailCard}>
                  <Text style={styles.detailSectionTitle}>{activeRecord.result.allowanceLines.length > 0 && Number(String(activeRecord.result.allowanceSubtotal).replace(/,/g, '')) !== 0 ? '၃' : '၂'}။ ထပ်ဆောင်းချီးမြှင့်ငွေ / ဆုငွေ</Text>
                  {activeRecord.result.miscItems.map((item, index) => (
                    <View key={`misc-${index}`} style={styles.detailCalcRow}>
                      <View style={styles.detailCalcLeft}>
                        <Text style={styles.detailDateRange}>• {item.label}</Text>
                      </View>
                      <Text style={styles.detailAmount} numberOfLines={1}>
                        {item.operator === '*' ? '×' : item.operator === '/' ? '÷' : item.operator === '-' ? '−' : '+'} {item.amount.toLocaleString()}
                      </Text>
                    </View>
                  ))}
                  <View style={styles.detailSubtotalRow}>
                    <Text style={styles.detailSubtotalLabel}>ထပ်ဆောင်းငွေ စုစုပေါင်း</Text>
                    <Text style={styles.detailSubtotalValue} numberOfLines={1}>{activeRecord.result.miscSubtotal}</Text>
                  </View>
                </View>
              ) : null}
              <View style={styles.detailTotal}>
                <Text style={styles.detailTotalLabel}>စုစုပေါင်း</Text>
                <Text style={styles.detailTotalValue} numberOfLines={1}>{activeRecord.result.grandTotal}</Text>
              </View>
              <View style={styles.detailActions}>
                <TouchableOpacity
                  style={[styles.batchButton, styles.batchPrintButton]}
                  onPress={() => editRecord(activeRecord)}
                  accessibilityRole="button"
                  accessibilityLabel="မှတ်တမ်း ပြင်ဆင်ရန်"
                >
                  <Ionicons name="create-outline" size={19} color="#1565C0" />
                  <Text style={styles.batchPrintText}>ဤမှတ်တမ်းကို ပြင်ဆင်ရန်</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.batchButton, styles.batchShareButton]}
                  onPress={() => void runPdfAction('share', [activeRecord])}
                  disabled={isActionRunning}
                >
                  <Ionicons name="share-outline" size={19} color="#FFFFFF" />
                  <Text style={styles.batchShareText}>ဤစာရွက်ကို PDF ထုတ်ရန်</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.batchButton, styles.batchPrintButton]}
                  onPress={() => void runPdfAction('print', [activeRecord])}
                  disabled={isActionRunning}
                >
                  <Ionicons name="print-outline" size={19} color="#1565C0" />
                  <Text style={styles.batchPrintText}>ဤစာရွက်ကို Print ထုတ်ရန်</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}
        </NativeSafeAreaView>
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
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitle: {
    color: '#FFFFFF',
    textAlign: 'left',
    alignSelf: 'flex-start',
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    textAlign: 'left',
    alignSelf: 'flex-start',
    color: '#BBDEFB',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 3,
  },
  content: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    backgroundColor: '#F8FAFC',
  },
  searchBox: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#B0BEC5',
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: '#111111',
    fontSize: 16,
    paddingVertical: 8,
  },
  selectionToolbar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectionCount: {
    color: '#37474F',
    fontSize: 15,
    fontWeight: '600',
  },
  toolbarAction: {
    color: '#1565C0',
    fontSize: 15,
    fontWeight: '700',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  disabledText: {
    color: '#9AA49D',
  },
  listContent: {
    paddingBottom: 14,
    flexGrow: 1,
  },
  recordCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    marginBottom: 10,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  recordCardSelected: {
    borderColor: '#1565C0',
    backgroundColor: '#E3F2FD',
  },
  recordSelect: {
    flex: 1,
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 5,
  },
  recordInfo: {
    flex: 1,
    paddingVertical: 8,
  },
  recordName: {
    color: '#263238',
    fontSize: 16,
    fontWeight: '700',
  },
  recordPeriod: {
    color: '#455A64',
    fontSize: 14,
    marginTop: 3,
  },
  recordTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
  },
  recordTotalLabel: {
    color: '#455A64',
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  recordTotal: {
    color: '#1565C0',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'right',
    flexShrink: 0,
  },
  recordAction: {
    width: 44,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  emptyTitle: {
    color: '#37474F',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 12,
  },
  emptyHint: {
    color: '#455A64',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
  },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  batchButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  batchShareButton: {
    backgroundColor: '#1565C0',
  },
  batchShareText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  batchPrintButton: {
    backgroundColor: '#E3F2FD',
    borderColor: '#90CAF9',
    borderWidth: 1,
  },
  batchPrintText: {
    color: '#1565C0',
    fontSize: 15,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  deleteSelectedButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  deleteSelectedText: {
    color: '#B3261E',
    fontSize: 15,
    fontWeight: '600',
  },
  modalSafeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1565C0',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '700',
  },
  closeModalText: {
    color: '#BBDEFB',
    fontSize: 15,
    fontWeight: '700',
  },
  modalContent: {
    padding: 14,
    paddingBottom: 28,
  },
  detailCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  detailName: {
    color: '#1565C0',
    fontSize: 17,
    fontWeight: '700',
  },
  detailPeriod: {
    color: '#455A64',
    fontSize: 14,
    marginTop: 4,
  },
  detailSectionTitle: {
    color: '#1565C0',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  detailCalcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  detailCalcLeft: {
    flex: 1,
    minWidth: 0,
    paddingRight: 4,
  },
  detailDateRange: {
    color: '#222222',
    fontSize: 15,
    fontWeight: '600',
  },
  detailFormula: {
    color: '#455A64',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 3,
  },
  detailBreakdown: {
    color: '#0D47A1',
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
    marginTop: 3,
  },
  detailAmount: {
    color: '#1565C0',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'right',
    minWidth: 104,
    flexShrink: 0,
  },
  detailSubtotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingTop: 6,
  },
  detailSubtotalLabel: {
    color: '#333333',
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    minWidth: 0,
  },
  detailSubtotalValue: {
    color: '#1565C0',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'right',
    minWidth: 104,
    flexShrink: 0,
  },
  detailTotal: {
    backgroundColor: '#E3F2FD',
    borderColor: '#90CAF9',
    borderWidth: 1,
    borderRadius: 12,
    padding: 18,
    minHeight: 72,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  detailTotalLabel: {
    color: '#1565C0',
    fontWeight: '700',
    fontSize: 17,
    flex: 1,
    minWidth: 0,
  },
  detailTotalValue: {
    color: '#1565C0',
    fontWeight: '700',
    fontSize: 24,
    textAlign: 'right',
    flexShrink: 0,
  },
  detailActions: {
    marginTop: 2,
  },
});
