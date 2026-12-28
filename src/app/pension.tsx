import React, { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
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
import { useFocusEffect } from 'expo-router';
import {
  childGroups,
  evaluateFormula,
  formulaById,
  formulaText,
  formatFormulaMoney,
  FormulaError,
  groupFormulas,
  groupPath,
  requiredVariablesForFormula,
  requiredVariablesForGroup,
  subtreeFormulas,
} from '@/utils/formulaBuilder';
import type { FormulaDef, FormulaStore, GroupDef } from '@/utils/formulaBuilder';
import { loadFormulaStore } from '@/utils/formulaStorage';

type Selection = { kind: 'group' | 'formula'; id: string } | null;

interface ResultLine {
  key: string;
  title: string;
  formula: string;
  amount: number | null;
}

interface ResultSection {
  key: string;
  heading: string;
  lines: ResultLine[];
}

function parseNumberInput(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim();
  if (cleaned === '') return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

/**
 * ပင်စင်တွက်ရန် — calculation page for saved formulas.
 * Part 1 (top): choose by group dropdown. Part 2 (below): required inputs
 * for the selection and live results. Creating/editing/testing formulas
 * stays in Settings; this screen only calculates. All evaluation logic
 * lives in src/utils/formulaBuilder.ts — nothing is duplicated here.
 */
export default function PensionCalculatorScreen() {
  const [store, setStore] = useState<FormulaStore | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selection, setSelection] = useState<Selection>(null);
  const [inputTexts, setInputTexts] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const loaded = await loadFormulaStore();
        if (!active) return;
        setStore(loaded.store);
        setNotice(loaded.notice);
        setSelection((prev) => {
          if (!prev) return prev;
          const exists =
            prev.kind === 'group'
              ? loaded.store.groups.some((group) => group.id === prev.id)
              : loaded.store.formulas.some((formula) => formula.id === prev.id);
          return exists ? prev : null;
        });
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  const isExpanded = (groupId: string) => expanded[groupId] ?? true;
  const toggleExpanded = (groupId: string) =>
    setExpanded((prev) => ({ ...prev, [groupId]: !(prev[groupId] ?? true) }));

  const requiredVariables = useMemo(() => {
    if (!store || !selection) return [];
    return selection.kind === 'group'
      ? requiredVariablesForGroup(store, selection.id)
      : requiredVariablesForFormula(store, selection.id);
  }, [store, selection]);

  const values = useMemo(() => {
    const result: Record<string, number> = {};
    for (const variable of requiredVariables) {
      const parsed = parseNumberInput(inputTexts[variable.id] ?? '');
      if (parsed !== null) result[variable.id] = parsed;
    }
    return result;
  }, [requiredVariables, inputTexts]);

  const allInputsFilled =
    selection !== null &&
    requiredVariables.every((variable) => values[variable.id] !== undefined);

  const resultSections = useMemo<ResultSection[] | null>(() => {
    if (!store || !selection || !allInputsFilled) return null;
    const lineFor = (formula: FormulaDef): ResultLine => {
      try {
        return {
          key: formula.id,
          title: formula.name,
          formula: formulaText(store, formula.blocks),
          amount: evaluateFormula(store, formula.id, values),
        };
      } catch (error) {
        return {
          key: formula.id,
          title: formula.name,
          formula:
            error instanceof FormulaError ? error.message : 'တွက်နည်း စစ်ဆေးပေးပါ။',
          amount: null,
        };
      }
    };
    if (selection.kind === 'formula') {
      const formula = formulaById(store, selection.id);
      if (!formula) return null;
      return [
        {
          key: formula.groupId,
          heading: groupPath(store, formula.groupId),
          lines: [lineFor(formula)],
        },
      ];
    }
    const sections: ResultSection[] = [];
    const visit = (groupId: string, seen: Set<string>) => {
      if (seen.has(groupId)) return;
      seen.add(groupId);
      const direct = groupFormulas(store, groupId);
      if (direct.length > 0) {
        sections.push({
          key: groupId,
          heading: groupPath(store, groupId),
          lines: direct.map(lineFor),
        });
      }
      for (const child of childGroups(store, groupId)) visit(child.id, seen);
    };
    visit(selection.id, new Set());
    return sections;
  }, [store, selection, allInputsFilled, values]);

  const selectionTitle =
    !store || !selection
      ? ''
      : selection.kind === 'group'
        ? groupPath(store, selection.id)
        : (() => {
            const formula = formulaById(store, selection.id);
            return formula ? `${groupPath(store, formula.groupId)} > ${formula.name}` : '';
          })();

  const selectionCount =
    !store || !selection
      ? 0
      : selection.kind === 'group'
        ? subtreeFormulas(store, selection.id).length
        : 1;

  const renderGroup = (group: GroupDef, depth: number): React.ReactNode => {
    if (!store) return null;
    const open = isExpanded(group.id);
    const formulas = groupFormulas(store, group.id);
    const children = childGroups(store, group.id);
    const selected = selection?.kind === 'group' && selection.id === group.id;
    const canUseGroup = formulas.length > 0;
    return (
      <View key={group.id} style={{ marginLeft: depth * 12 }}>
        <View style={[styles.treeRow, selected && styles.treeRowSelected]}>
          <TouchableOpacity
            style={styles.treeMain}
            onPress={() => toggleExpanded(group.id)}
            accessibilityRole="button"
            accessibilityLabel={`${group.name} အုပ်စု ${open ? 'ပိတ်ရန်' : 'ဖွင့်ရန်'}`}
          >
            <Ionicons
              name={open ? 'chevron-down' : 'chevron-forward'}
              size={20}
              color="#1565C0"
            />
            <Ionicons name="folder-open-outline" size={20} color="#1565C0" />
            <View style={styles.treeTextBox}>
              <Text style={styles.treeGroupText} numberOfLines={2}>
                {group.name}
              </Text>
              {formulas.length === 0 && children.length > 0 && (
                <Text style={styles.treeSub}>အုပ်စုခွဲများ ဖွင့်ပြီး ရွေးပါ</Text>
              )}
            </View>
          </TouchableOpacity>
          {canUseGroup && (
            <TouchableOpacity
              style={styles.smallButton}
              onPress={() => setSelection({ kind: 'group', id: group.id })}
              accessibilityRole="button"
              accessibilityLabel={`${group.name} အုပ်စုကို သုံးရန်`}
            >
              <Text style={styles.smallButtonText}>သုံးရန်</Text>
            </TouchableOpacity>
          )}
        </View>
        {open && (
          <View>
            {formulas.map((formula) => {
              const formulaSelected =
                selection?.kind === 'formula' && selection.id === formula.id;
              return (
                <View
                  key={formula.id}
                  style={[
                    styles.treeRow,
                    styles.treeFormulaRow,
                    formulaSelected && styles.treeRowSelected,
                  ]}
                >
                  <TouchableOpacity
                    style={styles.treeMain}
                    onPress={() => setSelection({ kind: 'formula', id: formula.id })}
                    accessibilityRole="button"
                    accessibilityLabel={`${formula.name} တွက်နည်း ရွေးရန်`}
                  >
                    <Ionicons name="calculator-outline" size={19} color="#455A64" />
                    <View style={styles.treeTextBox}>
                      <Text style={styles.treeFormulaText}>{formula.name}</Text>
                      <Text style={styles.treeSub} numberOfLines={2}>
                        {formulaText(store, formula.blocks)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.smallButton}
                    onPress={() => setSelection({ kind: 'formula', id: formula.id })}
                    accessibilityRole="button"
                    accessibilityLabel={`${formula.name} တွက်နည်းကို သုံးရန်`}
                  >
                    <Text style={styles.smallButtonText}>သုံးရန်</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
            {formulas.length === 0 && children.length === 0 && (
              <Text style={styles.emptyGroupText}>တွက်နည်း မရှိသေးပါ</Text>
            )}
            {children.map((child) => renderGroup(child, depth + 1))}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>ပင်စင်တွက်ရန်</Text>
        <Text style={styles.headerSubtitle}>အုပ်စုအလိုက် ရွေးပြီး တွက်ချက်ရန်</Text>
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
          {notice && (
            <View style={styles.noticeCard}>
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          )}
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconBox}>
                <Ionicons name="git-branch-outline" size={20} color="#1565C0" />
              </View>
              <Text style={[styles.sectionTitle, styles.sectionTitleFlex]}>
                အုပ်စုအလိုက် ရွေးရန်
              </Text>
              {store && store.groups.length > 0 && (
                <TouchableOpacity
                  style={styles.collapseAllButton}
                  onPress={() =>
                    setExpanded(
                      Object.fromEntries(store.groups.map((group) => [group.id, false])),
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel="အုပ်စုအားလုံး ပြန်စုရန်"
                >
                  <Ionicons name="contract-outline" size={18} color="#1565C0" />
                  <Text style={styles.collapseAllText}>အားလုံးစုရန်</Text>
                </TouchableOpacity>
              )}
            </View>
            {!store ? (
              <Text style={styles.emptyText}>ဖွင့်နေပါသည်…</Text>
            ) : store.formulas.length === 0 ? (
              <Text style={styles.emptyText}>
                တွက်နည်း မရှိသေးပါ။ ဆက်တင်ထဲက တွက်နည်းများမှာ အရင် ဖန်တီးပါ။
              </Text>
            ) : (
              childGroups(store, null).map((group) => renderGroup(group, 0))
            )}
          </View>
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconBox}>
                <Ionicons name="create-outline" size={20} color="#1565C0" />
              </View>
              <Text style={styles.sectionTitle}>လိုအပ်ချက်များ ဖြည့်ရန်</Text>
            </View>
            {!selection ? (
              <Text style={styles.emptyText}>
                အပေါ်က အုပ်စု သို့မဟုတ် တွက်နည်းတစ်ခု အရင် ရွေးပါ။
              </Text>
            ) : (
              <View>
                <View style={styles.selectedBox}>
                  <Text style={styles.selectedLabel}>ရွေးထားသည်</Text>
                  <Text style={styles.selectedTitle}>{selectionTitle}</Text>
                  <Text style={styles.selectedSub}>တွက်နည်း {selectionCount} ခု</Text>
                </View>
                {requiredVariables.length === 0 && (
                  <Text style={styles.emptyText}>ဖြည့်ရန် အချက် မလိုပါ။</Text>
                )}
                {requiredVariables.map((variable) => (
                  <View key={variable.id}>
                    <Text style={[styles.label, styles.labelSpaced]}>{variable.name}</Text>
                    <TextInput
                      style={styles.input}
                      value={inputTexts[variable.id] ?? ''}
                      onChangeText={(text) =>
                        setInputTexts((prev) => ({ ...prev, [variable.id]: text }))
                      }
                      keyboardType="decimal-pad"
                      placeholder={`${variable.name} ထည့်ပါ`}
                      placeholderTextColor="#90A4AE"
                      accessibilityLabel={variable.name}
                    />
                  </View>
                ))}
                <View style={styles.resultHeader}>
                  <View style={styles.sectionIconBox}>
                    <Ionicons name="cash-outline" size={20} color="#1565C0" />
                  </View>
                  <Text style={styles.sectionTitle}>ရလဒ် ({selectionCount} ခု)</Text>
                </View>
                {!allInputsFilled ? (
                  <Text style={styles.emptyText}>
                    လိုအပ်သော အချက်များ အားလုံး ဖြည့်ပါက ရလဒ် ပြပါမည်။
                  </Text>
                ) : (
                  resultSections?.map((section) => (
                    <View key={section.key}>
                      <Text style={styles.resultSectionTitle}>
                        {section.heading} ({section.lines.length} ခု)
                      </Text>
                      {section.lines.map((line) => (
                        <View key={line.key} style={styles.resultLine}>
                          <View style={styles.resultLineText}>
                            <Text style={styles.resultLineLabel}>{line.title}</Text>
                            <Text style={styles.resultLineFormula}>{line.formula}</Text>
                          </View>
                          <Text style={styles.resultLineAmount}>
                            {line.amount === null ? '—' : formatFormulaMoney(line.amount)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F7FA' },
  container: { flex: 1 },
  header: { backgroundColor: '#1565C0', paddingHorizontal: 16, paddingVertical: 14 },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'left',
    alignSelf: 'flex-start',
  },
  headerSubtitle: {
    color: '#BBDEFB',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
    textAlign: 'left',
    alignSelf: 'flex-start',
  },
  scrollContent: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    elevation: 1,
  },
  noticeCard: {
    backgroundColor: '#FFF3E0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  noticeText: { color: '#6D4C00', fontSize: 14, lineHeight: 20 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  sectionIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#E3F2FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { color: '#263238', fontSize: 17, fontWeight: 'bold' },
  sectionTitleFlex: { flex: 1 },
  collapseAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 48,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#1565C0',
    borderRadius: 10,
  },
  collapseAllText: { color: '#1565C0', fontSize: 14, fontWeight: 'bold' },
  treeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 4,
    borderRadius: 10,
  },
  treeRowSelected: { backgroundColor: '#E3F2FD' },
  treeFormulaRow: { marginLeft: 24 },
  treeMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 6,
  },
  treeTextBox: { flex: 1 },
  treeGroupText: { color: '#263238', fontSize: 16, fontWeight: 'bold' },
  treeFormulaText: { color: '#263238', fontSize: 15 },
  treeSub: { color: '#607D8B', fontSize: 13, lineHeight: 18 },
  smallButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#1565C0',
    borderRadius: 10,
    marginLeft: 6,
  },
  smallButtonText: { color: '#1565C0', fontSize: 14, fontWeight: 'bold' },
  emptyText: { color: '#607D8B', fontSize: 14, lineHeight: 20 },
  emptyGroupText: { color: '#90A4AE', fontSize: 14, marginLeft: 36, paddingVertical: 8 },
  selectedBox: {
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 14,
    marginBottom: 6,
  },
  selectedLabel: { color: '#1565C0', fontSize: 14, fontWeight: 'bold' },
  selectedTitle: { color: '#263238', fontSize: 16, fontWeight: 'bold', marginTop: 2 },
  selectedSub: { color: '#455A64', fontSize: 14, marginTop: 2 },
  label: { color: '#37474F', fontSize: 15, fontWeight: 'bold' },
  labelSpaced: { marginTop: 14, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#B0BEC5',
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 52,
    fontSize: 16,
    color: '#263238',
    backgroundColor: '#FFFFFF',
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
    marginBottom: 8,
  },
  resultSectionTitle: {
    color: '#1565C0',
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 4,
  },
  resultLine: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ECEFF1',
  },
  resultLineText: { flex: 1, paddingRight: 10 },
  resultLineLabel: { color: '#263238', fontSize: 15, fontWeight: 'bold' },
  resultLineFormula: { color: '#607D8B', fontSize: 13, lineHeight: 18, marginTop: 2 },
  resultLineAmount: {
    color: '#263238',
    fontSize: 17,
    fontWeight: 'bold',
    textAlign: 'right',
  },
});
