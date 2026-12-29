import React, { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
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
  groupById,
  groupFormulas,
  groupPath,
  requiredVariablesForFormula,
  requiredVariablesForGroup,
  subtreeFormulas,
} from '@/utils/formulaBuilder';
import type { FormulaDef, FormulaStore } from '@/utils/formulaBuilder';
import { loadFormulaStore } from '@/utils/formulaStorage';

/**
 * One cascading-dropdown choice. 'group' drills one level deeper;
 * 'all' calculates every formula under that group; 'formula' calculates
 * a single formula. The calculable selection is the last choice when it
 * is 'all' or 'formula'.
 */
type Choice =
  | { kind: 'group'; id: string }
  | { kind: 'all'; id: string }
  | { kind: 'formula'; id: string };

interface DropdownOption {
  choice: Choice;
  label: string;
  sub?: string;
  icon: 'folder-open-outline' | 'calculator-outline' | 'list-outline';
}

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

function sameChoice(a: Choice | undefined, b: Choice): boolean {
  return !!a && a.kind === b.kind && a.id === b.id;
}

/**
 * Options for the dropdown under `parentGroupId` (null = top level).
 * Subgroups drill deeper; when the parent group directly contains
 * formulas, "အားလုံး တွက်ရန်" and each single formula are choices too.
 */
function optionsForLevel(store: FormulaStore, parentGroupId: string | null): DropdownOption[] {
  const options: DropdownOption[] = [];
  if (parentGroupId) {
    const direct = groupFormulas(store, parentGroupId);
    if (direct.length > 0) {
      options.push({
        choice: { kind: 'all', id: parentGroupId },
        label: 'အားလုံး တွက်ရန်',
        sub: `တွက်နည်း ${subtreeFormulas(store, parentGroupId).length} ခု`,
        icon: 'list-outline',
      });
      for (const formula of direct) {
        options.push({
          choice: { kind: 'formula', id: formula.id },
          label: formula.name,
          sub: formulaText(store, formula.blocks),
          icon: 'calculator-outline',
        });
      }
    }
  }
  for (const group of childGroups(store, parentGroupId)) {
    const count = subtreeFormulas(store, group.id).length;
    options.push({
      choice: { kind: 'group', id: group.id },
      label: group.name,
      sub: count > 0 ? `တွက်နည်း ${count} ခု` : 'တွက်နည်း မရှိသေးပါ',
      icon: 'folder-open-outline',
    });
  }
  return options;
}

/** Drop choices that no longer form a valid chain in the reloaded store. */
function validChoiceChain(store: FormulaStore, choices: Choice[]): Choice[] {
  const valid: Choice[] = [];
  let parentGroupId: string | null = null;
  for (const choice of choices) {
    const options = optionsForLevel(store, parentGroupId);
    if (!options.some((option) => sameChoice(option.choice, choice))) break;
    valid.push(choice);
    if (choice.kind !== 'group') break;
    parentGroupId = choice.id;
  }
  return valid;
}

/**
 * ပင်စင်တွက်ရန် — calculation page for saved formulas.
 * Part 1 (top): cascading dropdowns — choose a group, then the next
 * dropdown appears below, level by level, until a calculable choice
 * (whole group or single formula) is made. Part 2 (below): required
 * inputs for the selection and live results. Creating/editing/testing
 * formulas stays in Settings; this screen only calculates. All
 * evaluation logic lives in src/utils/formulaBuilder.ts.
 */
export default function PensionCalculatorScreen() {
  const [store, setStore] = useState<FormulaStore | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [inputTexts, setInputTexts] = useState<Record<string, string>>({});
  const [openLevel, setOpenLevel] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        const loaded = await loadFormulaStore();
        if (!active) return;
        setStore(loaded.store);
        setNotice(loaded.notice);
        setChoices((prev) => validChoiceChain(loaded.store, prev));
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  // Dropdown levels: level 0 is top-level groups; each 'group' choice
  // opens one more level beneath it (when that group has anything in it).
  const levels = useMemo(() => {
    if (!store) return [];
    const result: { parentGroupId: string | null; options: DropdownOption[] }[] = [];
    let parentGroupId: string | null = null;
    for (let level = 0; ; level += 1) {
      const options = optionsForLevel(store, parentGroupId);
      if (options.length === 0) break;
      result.push({ parentGroupId, options });
      const choice = choices[level];
      if (!choice || choice.kind !== 'group') break;
      parentGroupId = choice.id;
    }
    return result;
  }, [store, choices]);

  const lastChoice = choices[choices.length - 1];
  const selection: Choice | null =
    lastChoice && lastChoice.kind !== 'group' ? lastChoice : null;
  const deepestGroup =
    lastChoice?.kind === 'group' && store ? groupById(store, lastChoice.id) : undefined;
  const deepestGroupEmpty =
    !!store &&
    !!deepestGroup &&
    optionsForLevel(store, deepestGroup.id).length === 0;

  const chooseAtLevel = (level: number, choice: Choice) => {
    // Changing an upper dropdown resets every lower selection; results
    // derive from the selection, so no stale result can remain.
    setChoices((prev) => [...prev.slice(0, level), choice]);
    setOpenLevel(null);
  };

  const choiceLabel = (choice: Choice): string => {
    if (!store) return '';
    if (choice.kind === 'group') return groupById(store, choice.id)?.name ?? '';
    if (choice.kind === 'all') return 'အားလုံး တွက်ရန်';
    return formulaById(store, choice.id)?.name ?? '';
  };

  const levelLabel = (level: number): string =>
    level === 0 ? 'အုပ်စု ရွေးပါ' : 'ဆက်ရွေးပါ';

  const requiredVariables = useMemo(() => {
    if (!store || !selection) return [];
    return selection.kind === 'all'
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
      : selection.kind === 'all'
        ? groupPath(store, selection.id)
        : (() => {
            const formula = formulaById(store, selection.id);
            return formula ? `${groupPath(store, formula.groupId)} > ${formula.name}` : '';
          })();

  const selectionCount =
    !store || !selection
      ? 0
      : selection.kind === 'all'
        ? subtreeFormulas(store, selection.id).length
        : 1;

  const openSheetLevel =
    openLevel !== null && levels[openLevel] ? openLevel : null;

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
              <Text style={styles.sectionTitle}>အုပ်စုအလိုက် ရွေးရန်</Text>
            </View>
            {!store ? (
              <Text style={styles.emptyText}>ဖွင့်နေပါသည်…</Text>
            ) : store.formulas.length === 0 ? (
              <Text style={styles.emptyText}>
                တွက်နည်း မရှိသေးပါ။ ဆက်တင်ထဲက တွက်နည်းများမှာ အရင် ဖန်တီးပါ။
              </Text>
            ) : (
              <View>
                {levels.map((level, index) => {
                  const chosen = choices[index];
                  return (
                    <View key={index}>
                      <Text
                        style={[
                          styles.label,
                          index === 0 ? styles.labelFirst : styles.labelSpaced,
                        ]}
                      >
                        {levelLabel(index)}
                      </Text>
                      <TouchableOpacity
                        style={styles.dropdownField}
                        onPress={() => setOpenLevel(index)}
                        accessibilityRole="button"
                        accessibilityLabel={`${levelLabel(index)}${chosen ? `၊ ရွေးထားသည် ${choiceLabel(chosen)}` : ''}`}
                      >
                        <Text
                          style={[
                            styles.dropdownValue,
                            !chosen && styles.dropdownPlaceholder,
                          ]}
                          numberOfLines={1}
                        >
                          {chosen ? choiceLabel(chosen) : 'ရွေးပါ'}
                        </Text>
                        <Ionicons name="chevron-down" size={22} color="#1565C0" />
                      </TouchableOpacity>
                    </View>
                  );
                })}
                {deepestGroupEmpty && (
                  <Text style={styles.emptyGroupText}>
                    ဒီအုပ်စုမှာ တွက်နည်း မရှိသေးပါ။ အပေါ်က တခြားအုပ်စု ရွေးပါ။
                  </Text>
                )}
              </View>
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
                အပေါ်က dropdown တွေမှာ အုပ်စုကို အဆင့်ဆင့် ရွေးပြီး
                အားလုံး တွက်ရန် သို့မဟုတ် တွက်နည်းတစ်ခု ရွေးပါ။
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

      {/* Dropdown option list (bottom sheet) */}
      <Modal
        visible={openSheetLevel !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setOpenLevel(null)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setOpenLevel(null)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>
              {openSheetLevel !== null ? levelLabel(openSheetLevel) : ''}
            </Text>
            <ScrollView
              style={styles.sheetList}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {openSheetLevel !== null &&
                levels[openSheetLevel].options.map((option) => {
                  const selected = sameChoice(choices[openSheetLevel], option.choice);
                  return (
                    <TouchableOpacity
                      key={`${option.choice.kind}-${option.choice.id}`}
                      style={[styles.sheetOption, selected && styles.sheetOptionSelected]}
                      onPress={() => chooseAtLevel(openSheetLevel, option.choice)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={option.label}
                    >
                      <Ionicons name={option.icon} size={20} color="#1565C0" />
                      <View style={styles.sheetOptionTextBox}>
                        <Text style={styles.sheetOptionText}>{option.label}</Text>
                        {!!option.sub && (
                          <Text style={styles.sheetOptionSub} numberOfLines={2}>
                            {option.sub}
                          </Text>
                        )}
                      </View>
                      {selected && (
                        <Ionicons name="checkmark" size={22} color="#1565C0" />
                      )}
                    </TouchableOpacity>
                  );
                })}
            </ScrollView>
            <TouchableOpacity
              style={styles.sheetCancelButton}
              onPress={() => setOpenLevel(null)}
              accessibilityRole="button"
              accessibilityLabel="ပိတ်ရန်"
            >
              <Text style={styles.sheetCancelText}>ပိတ်ရန်</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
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
  label: { color: '#37474F', fontSize: 15, fontWeight: 'bold' },
  labelFirst: { marginBottom: 6 },
  labelSpaced: { marginTop: 14, marginBottom: 6 },
  dropdownField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderColor: '#1565C0',
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 52,
    backgroundColor: '#FFFFFF',
  },
  dropdownValue: { flex: 1, color: '#263238', fontSize: 16, fontWeight: 'bold' },
  dropdownPlaceholder: { color: '#90A4AE', fontWeight: 'normal' },
  emptyText: { color: '#607D8B', fontSize: 14, lineHeight: 20 },
  emptyGroupText: { color: '#90A4AE', fontSize: 14, lineHeight: 20, marginTop: 12 },
  selectedBox: {
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: 14,
    marginBottom: 6,
  },
  selectedLabel: { color: '#1565C0', fontSize: 14, fontWeight: 'bold' },
  selectedTitle: { color: '#263238', fontSize: 16, fontWeight: 'bold', marginTop: 2 },
  selectedSub: { color: '#455A64', fontSize: 14, marginTop: 2 },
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
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    maxHeight: '80%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#CFD8DC',
    marginBottom: 12,
  },
  sheetTitle: {
    color: '#263238',
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  sheetList: { flexGrow: 0 },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  sheetOptionSelected: { backgroundColor: '#E3F2FD' },
  sheetOptionTextBox: { flex: 1 },
  sheetOptionText: { color: '#263238', fontSize: 16, fontWeight: 'bold' },
  sheetOptionSub: { color: '#607D8B', fontSize: 13, lineHeight: 18, marginTop: 2 },
  sheetCancelButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1565C0',
    borderRadius: 10,
    marginTop: 12,
  },
  sheetCancelText: { color: '#1565C0', fontSize: 15, fontWeight: 'bold' },
});
