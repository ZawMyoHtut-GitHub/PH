import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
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
import { useAppFeedback } from '@/components/AppFeedback';
import {
  blockText,
  buildSeedStore,
  childGroups,
  evaluateBlocks,
  evaluateFormula,
  evaluateGroup,
  formatFormulaMoney,
  formulaById,
  formulaText,
  FormulaError,
  groupFormulas,
  groupPath,
  newId,
  requiredVariablesForBlocks,
  requiredVariablesForFormula,
  requiredVariablesForGroup,
  subtreeFormulas,
  subtreeGroupIds,
  validateBlocks,
  wouldCycle,
} from '@/utils/formulaBuilder';
import type { Block, FormulaDef, FormulaStore, GroupDef } from '@/utils/formulaBuilder';
import { loadFormulaStore, saveFormulaStore } from '@/utils/formulaStorage';

type Mode = 'use' | 'create';
type Selection = { kind: 'group'; id: string } | { kind: 'formula'; id: string } | null;

interface EditorState {
  formulaId: string | null; // null = new formula
  name: string;
  groupId: string;
  blocks: Block[];
}

const OPERATOR_BLOCKS: { label: string; block: Block }[] = [
  { label: '+', block: { kind: 'operator', op: '+' } },
  { label: '−', block: { kind: 'operator', op: '-' } },
  { label: '×', block: { kind: 'operator', op: '*' } },
  { label: '÷', block: { kind: 'operator', op: '/' } },
  { label: '%', block: { kind: 'percent' } },
  { label: '(', block: { kind: 'openParen' } },
  { label: ')', block: { kind: 'closeParen' } },
];

function parseNumberInput(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim();
  if (cleaned === '') return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

interface FormulaBuilderScreenProps {
  onClose: () => void;
}

export default function FormulaBuilderScreen({ onClose }: FormulaBuilderScreenProps) {
  const { showAlert, showToast } = useAppFeedback();
  const [store, setStore] = useState<FormulaStore | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('use');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selection, setSelection] = useState<Selection>(null);
  const [inputTexts, setInputTexts] = useState<Record<string, string>>({});
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<number | null>(null);
  const [constantText, setConstantText] = useState('');
  const [namePrompt, setNamePrompt] = useState<{
    title: string;
    value: string;
    onSave: (name: string) => void;
  } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const loaded = await loadFormulaStore();
      if (!active) return;
      setStore(loaded.store);
      setNotice(loaded.notice);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Android hardware back: close the topmost overlay first, then the page.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (namePrompt !== null) {
        setNamePrompt(null);
      } else if (editor !== null) {
        setEditor(null);
      } else {
        onClose();
      }
      return true;
    });
    return () => subscription.remove();
  }, [namePrompt, editor, onClose]);

  const persist = useCallback(async (next: FormulaStore) => {
    setStore(next);
    try {
      await saveFormulaStore(next);
    } catch {
      showAlert('သိမ်းမရပါ', 'တွက်နည်းများ သိမ်းရာတွင် အမှားဖြစ်ပါသည်။');
    }
  }, []);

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

  const useResults = useMemo(() => {
    if (!store || !selection || !allInputsFilled) return null;
    try {
      if (selection.kind === 'group') {
        return evaluateGroup(store, selection.id, values).map((line) => ({
          key: line.formulaId,
          title: line.formulaName,
          subtitle: `${line.groupPath}\n${line.formulaText}`,
          amount: line.amount,
        }));
      }
      const formula = formulaById(store, selection.id);
      if (!formula) return null;
      return [
        {
          key: formula.id,
          title: formula.name,
          subtitle: `${groupPath(store, formula.groupId)}\n${formulaText(store, formula.blocks)}`,
          amount: evaluateFormula(store, formula.id, values),
        },
      ];
    } catch (error) {
      return [
        {
          key: 'error',
          title: 'တွက်၍ မရပါ',
          subtitle: error instanceof FormulaError ? error.message : 'တွက်နည်း စစ်ဆေးပေးပါ။',
          amount: null as number | null,
        },
      ];
    }
  }, [store, selection, allInputsFilled, values]);

  if (!store) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar style="light" />
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="နောက်သို့ ပြန်ရန်"
          >
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerTextBox}>
            <Text style={styles.headerTitle}>အတုံးတွက်နည်းများ</Text>
          </View>
        </View>
        <View style={styles.container}>
          <Text style={styles.emptyText}>ဖွင့်နေပါသည်…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const toggleExpanded = (groupId: string) =>
    setExpanded((prev) => ({ ...prev, [groupId]: !(prev[groupId] ?? true) }));

  const isExpanded = (groupId: string) => expanded[groupId] ?? true;

  // ----- create-mode actions -------------------------------------------------
  const addGroup = (parentGroupId: string | null) => {
    setNamePrompt({
      title: parentGroupId ? 'အဖွဲ့ခွဲ အသစ်' : 'အဖွဲ့ အသစ်',
      value: '',
      onSave: (name) => {
        const group: GroupDef = { id: newId('group'), name, parentGroupId };
        void persist({ ...store, groups: [...store.groups, group] });
        showToast('အဖွဲ့ ဖန်တီးပြီးပါပြီ');
      },
    });
  };

  const renameGroup = (group: GroupDef) => {
    setNamePrompt({
      title: 'အဖွဲ့နာမည် ပြင်ရန်',
      value: group.name,
      onSave: (name) =>
        void persist({
          ...store,
          groups: store.groups.map((item) => (item.id === group.id ? { ...item, name } : item)),
        }),
    });
  };

  const deleteGroup = (group: GroupDef) => {
    const groupIds = subtreeGroupIds(store, group.id);
    const formulaCount = subtreeFormulas(store, group.id).length;
    showAlert(
      'အဖွဲ့ ဖျက်မည်',
      `"${group.name}" အဖွဲ့နှင့် အထဲရှိ အဖွဲ့ခွဲများ၊ တွက်နည်း ${formulaCount} ခု အားလုံး ပျက်သွားပါမည်။`,
      [
        { text: 'မဖျက်ပါ', style: 'cancel' },
        {
          text: 'ဖျက်မည်',
          style: 'destructive',
          onPress: () => {
            void persist({
              ...store,
              groups: store.groups.filter((item) => !groupIds.includes(item.id)),
              formulas: store.formulas.filter((item) => !groupIds.includes(item.groupId)),
            });
            if (selection && groupIds.includes(selection.id)) setSelection(null);
          },
        },
      ],
    );
  };

  const deleteFormula = (formula: FormulaDef) => {
    const usedBy = store.formulas.filter(
      (item) =>
        item.id !== formula.id &&
        item.blocks.some((block) => block.kind === 'formulaRef' && block.formulaId === formula.id),
    );
    showAlert(
      'တွက်နည်း ဖျက်မည်',
      usedBy.length > 0
        ? `"${formula.name}" ကို အခြားတွက်နည်း ${usedBy.length} ခုက ချိတ်သုံးနေပါသည်။ ဖျက်လိုက်ပါက ထိုတွက်နည်းများ အလုပ်မလုပ်တော့ပါ။`
        : `"${formula.name}" တွက်နည်းကို ဖျက်ပါမည်။`,
      [
        { text: 'မဖျက်ပါ', style: 'cancel' },
        {
          text: 'ဖျက်မည်',
          style: 'destructive',
          onPress: () => {
            void persist({
              ...store,
              formulas: store.formulas.filter((item) => item.id !== formula.id),
            });
            if (selection?.kind === 'formula' && selection.id === formula.id) setSelection(null);
          },
        },
      ],
    );
  };

  const addVariable = () => {
    setNamePrompt({
      title: 'မသိကိန်း အသစ်',
      value: '',
      onSave: (name) => {
        if (store.variables.some((item) => item.name === name)) {
          showAlert('ရှိနှင့်ပြီးသား', `"${name}" မသိကိန်း ရှိနှင့်ပြီးသား ဖြစ်ပါသည်။`);
          return;
        }
        void persist({
          ...store,
          variables: [...store.variables, { id: newId('var'), name }],
        });
        showToast('မသိကိန်း ဖန်တီးပြီးပါပြီ');
      },
    });
  };

  const resetToSeed = () => {
    showAlert(
      'မူလအတိုင်း ပြန်ထားမည်',
      'ကိုယ်တိုင် ဖန်တီးထားသော အဖွဲ့များ၊ တွက်နည်းများ၊ မသိကိန်းများ အားလုံး ပျက်ပြီး မူလတွက်နည်းများ ပြန်ဖြစ်သွားပါမည်။',
      [
        { text: 'မလုပ်ပါ', style: 'cancel' },
        {
          text: 'ပြန်ထားမည်',
          style: 'destructive',
          onPress: () => {
            void persist(buildSeedStore());
            setSelection(null);
          },
        },
      ],
    );
  };

  const openEditor = (formula: FormulaDef | null, groupId: string) => {
    setSelectedBlock(null);
    setConstantText('');
    setEditor(
      formula
        ? { formulaId: formula.id, name: formula.name, groupId: formula.groupId, blocks: [...formula.blocks] }
        : { formulaId: null, name: '', groupId, blocks: [] },
    );
  };

  const saveEditor = () => {
    if (!editor) return;
    const name = editor.name.trim();
    if (!name) {
      showAlert('နာမည် လိုအပ်ပါသည်', 'တွက်နည်းအတွက် နာမည် ပေးပါ။');
      return;
    }
    const error = validateBlocks(store, editor.blocks, editor.formulaId ?? undefined);
    if (error) {
      showAlert('တွက်နည်း စစ်ဆေးပါ', error);
      return;
    }
    if (editor.formulaId) {
      void persist({
        ...store,
        formulas: store.formulas.map((item) =>
          item.id === editor.formulaId
            ? { ...item, name, groupId: editor.groupId, blocks: editor.blocks }
            : item,
        ),
      });
    } else {
      void persist({
        ...store,
        formulas: [
          ...store.formulas,
          { id: newId('formula'), name, groupId: editor.groupId, blocks: editor.blocks },
        ],
      });
    }
    setEditor(null);
    showToast('တွက်နည်း သိမ်းပြီးပါပြီ');
  };

  // ----- tree rendering ------------------------------------------------------
  const renderGroup = (group: GroupDef, depth: number): React.ReactNode => {
    const openGroup = isExpanded(group.id);
    const formulas = groupFormulas(store, group.id);
    const children = childGroups(store, group.id);
    const selected = selection?.kind === 'group' && selection.id === group.id;
    return (
      <View key={group.id} style={{ marginLeft: depth * 14 }}>
        <View style={[styles.treeRow, selected && styles.treeRowSelected]}>
          <TouchableOpacity
            style={styles.treeMain}
            onPress={() => toggleExpanded(group.id)}
            accessibilityRole="button"
            accessibilityLabel={`${group.name} အဖွဲ့ ${openGroup ? 'ပိတ်ရန်' : 'ဖွင့်ရန်'}`}
          >
            <Ionicons
              name={openGroup ? 'chevron-down' : 'chevron-forward'}
              size={20}
              color="#1565C0"
            />
            <Ionicons name="folder-open-outline" size={20} color="#1565C0" />
            <Text style={styles.treeGroupText} numberOfLines={2}>
              {group.name}
            </Text>
          </TouchableOpacity>
          {mode === 'use' ? (
            <TouchableOpacity
              style={styles.smallButton}
              onPress={() => setSelection({ kind: 'group', id: group.id })}
              accessibilityRole="button"
              accessibilityLabel={`${group.name} အဖွဲ့ကို သုံးရန်`}
            >
              <Text style={styles.smallButtonText}>သုံးရန်</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.rowActions}>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => addGroup(group.id)}
                accessibilityRole="button"
                accessibilityLabel="အဖွဲ့ခွဲ ထည့်ရန်"
              >
                <Ionicons name="folder-outline" size={20} color="#1565C0" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => openEditor(null, group.id)}
                accessibilityRole="button"
                accessibilityLabel="တွက်နည်း ထည့်ရန်"
              >
                <Ionicons name="add-circle-outline" size={22} color="#1565C0" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => renameGroup(group)}
                accessibilityRole="button"
                accessibilityLabel="အဖွဲ့နာမည် ပြင်ရန်"
              >
                <Ionicons name="create-outline" size={20} color="#1565C0" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconButton}
                onPress={() => deleteGroup(group)}
                accessibilityRole="button"
                accessibilityLabel="အဖွဲ့ ဖျက်ရန်"
              >
                <Ionicons name="trash-outline" size={20} color="#C62828" />
              </TouchableOpacity>
            </View>
          )}
        </View>
        {openGroup && (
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
                    onPress={() =>
                      mode === 'use'
                        ? setSelection({ kind: 'formula', id: formula.id })
                        : openEditor(formula, formula.groupId)
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${formula.name} တွက်နည်း`}
                  >
                    <Ionicons name="calculator-outline" size={19} color="#455A64" />
                    <View style={styles.treeFormulaTextBox}>
                      <Text style={styles.treeFormulaText}>{formula.name}</Text>
                      <Text style={styles.treeFormulaSub} numberOfLines={2}>
                        {formulaText(store, formula.blocks)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  {mode === 'create' && (
                    <View style={styles.rowActions}>
                      <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => openEditor(formula, formula.groupId)}
                        accessibilityRole="button"
                        accessibilityLabel="တွက်နည်း ပြင်ရန်"
                      >
                        <Ionicons name="create-outline" size={20} color="#1565C0" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => deleteFormula(formula)}
                        accessibilityRole="button"
                        accessibilityLabel="တွက်နည်း ဖျက်ရန်"
                      >
                        <Ionicons name="trash-outline" size={20} color="#C62828" />
                      </TouchableOpacity>
                    </View>
                  )}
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

  const editorError = editor
    ? validateBlocks(store, editor.blocks, editor.formulaId ?? undefined)
    : null;
  const editorVariables = editor ? requiredVariablesForBlocks(store, editor.blocks) : [];
  const editorPreview = (() => {
    if (!editor || editorError) return null;
    const testValues: Record<string, number> = {};
    for (const variable of editorVariables) {
      const parsed = parseNumberInput(inputTexts[variable.id] ?? '');
      if (parsed === null) return null;
      testValues[variable.id] = parsed;
    }
    try {
      return evaluateBlocks(store, editor.blocks, testValues);
    } catch {
      return null;
    }
  })();

  const appendBlock = (block: Block) => {
    if (!editor) return;
    setEditor({ ...editor, blocks: [...editor.blocks, block] });
    setSelectedBlock(editor.blocks.length);
  };

  const moveSelected = (direction: -1 | 1) => {
    if (!editor || selectedBlock === null) return;
    const target = selectedBlock + direction;
    if (target < 0 || target >= editor.blocks.length) return;
    const blocks = [...editor.blocks];
    const [moved] = blocks.splice(selectedBlock, 1);
    blocks.splice(target, 0, moved);
    setEditor({ ...editor, blocks });
    setSelectedBlock(target);
  };

  const removeSelected = () => {
    if (!editor || selectedBlock === null) return;
    setEditor({ ...editor, blocks: editor.blocks.filter((_, index) => index !== selectedBlock) });
    setSelectedBlock(null);
  };

  const blockChipStyle = (block: Block, selected: boolean) => {
    const base =
      block.kind === 'variable'
        ? styles.blockVariable
        : block.kind === 'formulaRef'
          ? styles.blockFormulaRef
          : block.kind === 'constant'
            ? styles.blockConstant
            : styles.blockOperator;
    return [styles.blockChip, base, selected && styles.blockChipSelected];
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="နောက်သို့ ပြန်ရန်"
        >
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTextBox}>
          <Text style={styles.headerTitle}>အတုံးတွက်နည်းများ</Text>
          <Text style={styles.headerSubtitle}>တွက်နည်းကို ကိုယ်တိုင် ဖန်တီး၍ သုံးရန်</Text>
        </View>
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
            <View style={styles.segmented}>
              {(
                [
                  { id: 'use', label: 'သုံးရန်' },
                  { id: 'create', label: 'ဖန်တီးရန်' },
                ] as { id: Mode; label: string }[]
              ).map((item) => {
                const selected = mode === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.segment, selected && styles.segmentSelected]}
                    onPress={() => setMode(item.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={item.label}
                  >
                    <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.helperText}>
              {mode === 'use'
                ? 'အဖွဲ့ သို့မဟုတ် တွက်နည်းတစ်ခု ရွေးပါ။ လိုအပ်သော အချက်များ အလိုအလျောက် ပေါ်လာပါမည်။'
                : 'အဖွဲ့များ၊ တွက်နည်းများ၊ မသိကိန်းများကို ဖန်တီး၊ ပြင်၊ ဖျက် နိုင်ပါသည်။'}
            </Text>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionIconBox}>
                <Ionicons name="git-branch-outline" size={20} color="#1565C0" />
              </View>
              <Text style={styles.sectionTitle}>အဖွဲ့များနှင့် တွက်နည်းများ</Text>
            </View>
            {childGroups(store, null).map((group) => renderGroup(group, 0))}
            {mode === 'create' && (
              <View style={styles.createActions}>
                <TouchableOpacity
                  style={styles.outlineButton}
                  onPress={() => addGroup(null)}
                  accessibilityRole="button"
                  accessibilityLabel="အဖွဲ့ အသစ် ထည့်ရန်"
                >
                  <Ionicons name="folder-outline" size={20} color="#1565C0" />
                  <Text style={styles.outlineButtonText}>အဖွဲ့ အသစ်</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.outlineButton}
                  onPress={addVariable}
                  accessibilityRole="button"
                  accessibilityLabel="မသိကိန်း အသစ် ထည့်ရန်"
                >
                  <Ionicons name="add-circle-outline" size={20} color="#1565C0" />
                  <Text style={styles.outlineButtonText}>မသိကိန်း အသစ်</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.outlineButton}
                  onPress={resetToSeed}
                  accessibilityRole="button"
                  accessibilityLabel="မူလအတိုင်း ပြန်ထားရန်"
                >
                  <Ionicons name="refresh-outline" size={20} color="#C62828" />
                  <Text style={[styles.outlineButtonText, styles.dangerText]}>
                    မူလအတိုင်း ပြန်ထားရန်
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {mode === 'use' && selection && (
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIconBox}>
                  <Ionicons name="create-outline" size={20} color="#1565C0" />
                </View>
                <Text style={styles.sectionTitle}>လိုအပ်သော အချက်များ</Text>
              </View>
              {requiredVariables.length === 0 && (
                <Text style={styles.emptyText}>ထည့်ရန် အချက် မလိုပါ။</Text>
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
            </View>
          )}

          {mode === 'use' && (
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIconBox}>
                  <Ionicons name="cash-outline" size={20} color="#1565C0" />
                </View>
                <Text style={styles.sectionTitle}>ရလဒ်</Text>
              </View>
              {!selection && (
                <Text style={styles.emptyText}>အဖွဲ့ သို့မဟုတ် တွက်နည်းတစ်ခု အရင် ရွေးပါ။</Text>
              )}
              {selection && !allInputsFilled && (
                <Text style={styles.emptyText}>
                  လိုအပ်သော အချက်များ အားလုံး ဖြည့်ပါက ရလဒ် ပြပါမည်။
                </Text>
              )}
              {useResults?.map((line) => (
                <View key={line.key} style={styles.resultLine}>
                  <View style={styles.resultLineText}>
                    <Text style={styles.resultLineLabel}>{line.title}</Text>
                    <Text style={styles.resultLineFormula}>{line.subtitle}</Text>
                  </View>
                  <Text style={styles.resultLineAmount}>
                    {line.amount === null ? '—' : formatFormulaMoney(line.amount)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Formula editor (full-screen overlay; not a nested Modal, so it
          works inside the full-screen Modal that hosts this screen) */}
      {editor !== null && (
        <View style={styles.overlay}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => setEditor(null)}
              accessibilityRole="button"
              accessibilityLabel="ပိတ်ရန်"
            >
              <Ionicons name="close" size={26} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={styles.headerTextBox}>
              <Text style={styles.headerTitle}>
                {editor?.formulaId ? 'တွက်နည်း ပြင်ရန်' : 'တွက်နည်း အသစ်'}
              </Text>
              <Text style={styles.headerSubtitle}>အတုံးလေးတွေ စီပြီး တွက်နည်း လုပ်ပါ</Text>
            </View>
          </View>
          {editor && (
            <KeyboardAvoidingView
              style={styles.container}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <ScrollView
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.card}>
                  <Text style={styles.label}>တွက်နည်းနာမည်</Text>
                  <TextInput
                    style={styles.input}
                    value={editor.name}
                    onChangeText={(name) => setEditor({ ...editor, name })}
                    placeholder="ဥပမာ ပင်စင်လစာ"
                    placeholderTextColor="#90A4AE"
                    accessibilityLabel="တွက်နည်းနာမည်"
                  />
                  <Text style={[styles.label, styles.labelSpaced]}>ထားမည့် အဖွဲ့</Text>
                  <View style={styles.chipWrap}>
                    {store.groups.map((group) => {
                      const selected = editor.groupId === group.id;
                      return (
                        <TouchableOpacity
                          key={group.id}
                          style={[styles.chip, selected && styles.chipSelected]}
                          onPress={() => setEditor({ ...editor, groupId: group.id })}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          accessibilityLabel={groupPath(store, group.id)}
                        >
                          <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                            {groupPath(store, group.id)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.card}>
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionIconBox}>
                      <Ionicons name="apps-outline" size={20} color="#1565C0" />
                    </View>
                    <Text style={styles.sectionTitle}>တွက်နည်း ဘောက်</Text>
                  </View>
                  <View style={styles.blockBox}>
                    {editor.blocks.length === 0 && (
                      <Text style={styles.emptyText}>
                        အောက်က အတုံးလေးတွေ နှိပ်ပြီး ဒီထဲ ထည့်ပါ။
                      </Text>
                    )}
                    <View style={styles.chipWrap}>
                      {editor.blocks.map((block, index) => (
                        <TouchableOpacity
                          key={`${index}-${block.kind}`}
                          style={blockChipStyle(block, selectedBlock === index)}
                          onPress={() => setSelectedBlock(index)}
                          accessibilityRole="button"
                          accessibilityLabel={`အတုံး ${blockText(store, block)}`}
                        >
                          <Text style={styles.blockChipText}>{blockText(store, block)}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <Text style={styles.helperText}>
                    အတုံးကို နှိပ်ပြီး ရွေးပါ။ မြှားခလုတ်ဖြင့် အစဉ် ပြောင်းနိုင်ပြီး အမှိုက်ပုံးဖြင့်
                    ဖျက်နိုင်ပါသည်။
                  </Text>
                  <View style={styles.blockToolbar}>
                    <TouchableOpacity
                      style={styles.toolbarButton}
                      onPress={() => moveSelected(-1)}
                      accessibilityRole="button"
                      accessibilityLabel="ဘယ်ဘက် ရွှေ့ရန်"
                    >
                      <Ionicons name="arrow-back" size={22} color="#1565C0" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.toolbarButton}
                      onPress={() => moveSelected(1)}
                      accessibilityRole="button"
                      accessibilityLabel="ညာဘက် ရွှေ့ရန်"
                    >
                      <Ionicons name="arrow-forward" size={22} color="#1565C0" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.toolbarButton}
                      onPress={removeSelected}
                      accessibilityRole="button"
                      accessibilityLabel="ရွေးထားသော အတုံး ဖျက်ရန်"
                    >
                      <Ionicons name="trash-outline" size={22} color="#C62828" />
                    </TouchableOpacity>
                  </View>
                  {editorError ? (
                    <Text style={styles.errorText}>{editorError}</Text>
                  ) : (
                    <Text style={styles.okText}>
                      {formulaText(store, editor.blocks)}
                      {editorPreview !== null
                        ? `\nစမ်းတွက်ရလဒ်: ${formatFormulaMoney(editorPreview)}`
                        : '\nစမ်းတွက်ရန် လိုအပ်သော အချက်များ ဖြည့်ပါ။'}
                    </Text>
                  )}
                  {editorVariables.map((variable) => (
                    <View key={variable.id}>
                      <Text style={[styles.label, styles.labelSpaced]}>
                        စမ်းတွက်ရန် — {variable.name}
                      </Text>
                      <TextInput
                        style={styles.input}
                        value={inputTexts[variable.id] ?? ''}
                        onChangeText={(text) =>
                          setInputTexts((prev) => ({ ...prev, [variable.id]: text }))
                        }
                        keyboardType="decimal-pad"
                        placeholder={`${variable.name} ထည့်ပါ`}
                        placeholderTextColor="#90A4AE"
                        accessibilityLabel={`စမ်းတွက်ရန် ${variable.name}`}
                      />
                    </View>
                  ))}
                </View>

                <View style={styles.card}>
                  <Text style={styles.label}>မသိကိန်းအတုံးများ</Text>
                  <View style={styles.chipWrap}>
                    {store.variables.map((variable) => (
                      <TouchableOpacity
                        key={variable.id}
                        style={[styles.blockChip, styles.blockVariable]}
                        onPress={() => appendBlock({ kind: 'variable', variableId: variable.id })}
                        accessibilityRole="button"
                        accessibilityLabel={`${variable.name} အတုံး ထည့်ရန်`}
                      >
                        <Text style={styles.blockChipText}>{variable.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={[styles.label, styles.labelSpaced]}>သင်္ကေတအတုံးများ</Text>
                  <View style={styles.chipWrap}>
                    {OPERATOR_BLOCKS.map((item) => (
                      <TouchableOpacity
                        key={item.label}
                        style={[styles.blockChip, styles.blockOperator, styles.operatorChip]}
                        onPress={() => appendBlock(item.block)}
                        accessibilityRole="button"
                        accessibilityLabel={`${item.label} အတုံး ထည့်ရန်`}
                      >
                        <Text style={styles.operatorChipText}>{item.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={[styles.label, styles.labelSpaced]}>ကိန်းသေအတုံး</Text>
                  <View style={styles.constantRow}>
                    <TextInput
                      style={[styles.input, styles.constantInput]}
                      value={constantText}
                      onChangeText={setConstantText}
                      keyboardType="decimal-pad"
                      placeholder="ဥပမာ 60"
                      placeholderTextColor="#90A4AE"
                      accessibilityLabel="ကိန်းသေ တန်ဖိုး"
                    />
                    <TouchableOpacity
                      style={styles.smallButton}
                      onPress={() => {
                        const parsed = parseNumberInput(constantText);
                        if (parsed === null) {
                          showAlert('ကိန်းသေ စစ်ဆေးပါ', 'ကိန်းသေ တန်ဖိုး မှန်ကန်စွာ ထည့်ပါ။');
                          return;
                        }
                        appendBlock({ kind: 'constant', value: parsed });
                        setConstantText('');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="ကိန်းသေအတုံး ထည့်ရန်"
                    >
                      <Text style={styles.smallButtonText}>ထည့်ရန်</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.label, styles.labelSpaced]}>
                    အခြားတွက်နည်း အတုံးများ
                  </Text>
                  <Text style={styles.helperText}>
                    သိမ်းထားသော တွက်နည်းရလဒ်ကို အတုံးအဖြစ် ယူသုံးနိုင်ပါသည်။
                  </Text>
                  <View style={[styles.chipWrap, styles.paletteSpaced]}>
                    {store.formulas
                      .filter(
                        (formula) =>
                          formula.id !== editor.formulaId &&
                          !(editor.formulaId && wouldCycle(store, editor.formulaId, formula.id)),
                      )
                      .map((formula) => (
                        <TouchableOpacity
                          key={formula.id}
                          style={[styles.blockChip, styles.blockFormulaRef]}
                          onPress={() =>
                            appendBlock({ kind: 'formulaRef', formulaId: formula.id })
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`${groupPath(store, formula.groupId)} ${formula.name} အတုံး ထည့်ရန်`}
                        >
                          <Text style={styles.blockChipText}>
                            [{groupPath(store, formula.groupId)} &gt; {formula.name}]
                          </Text>
                        </TouchableOpacity>
                      ))}
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={saveEditor}
                  accessibilityRole="button"
                  accessibilityLabel="တွက်နည်း သိမ်းရန်"
                >
                  <Ionicons name="save-outline" size={22} color="#FFFFFF" />
                  <Text style={styles.saveButtonText}>သိမ်းရန်</Text>
                </TouchableOpacity>
              </ScrollView>
            </KeyboardAvoidingView>
          )}
        </SafeAreaView>
        </View>
      )}

      {/* Name prompt (overlay, not a nested Modal) */}
      {namePrompt !== null && (
        <View style={[styles.promptBackdrop, styles.promptOverlay]}>
          <View style={styles.promptCard}>
            <Text style={styles.promptTitle}>{namePrompt?.title}</Text>
            <TextInput
              style={styles.input}
              value={namePrompt?.value ?? ''}
              onChangeText={(value) =>
                setNamePrompt((prev) => (prev ? { ...prev, value } : prev))
              }
              placeholder="နာမည် ထည့်ပါ"
              placeholderTextColor="#90A4AE"
              accessibilityLabel="နာမည်"
              autoFocus
            />
            <View style={styles.promptActions}>
              <TouchableOpacity
                style={styles.outlineButton}
                onPress={() => setNamePrompt(null)}
                accessibilityRole="button"
                accessibilityLabel="မလုပ်ပါ"
              >
                <Text style={styles.outlineButtonText}>မလုပ်ပါ</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallButton}
                onPress={() => {
                  const name = namePrompt?.value.trim() ?? '';
                  if (!name) {
                    showAlert('နာမည် လိုအပ်ပါသည်', 'နာမည် ထည့်ပေးပါ။');
                    return;
                  }
                  const onSave = namePrompt?.onSave;
                  setNamePrompt(null);
                  onSave?.(name);
                }}
                accessibilityRole="button"
                accessibilityLabel="သိမ်းရန်"
              >
                <Text style={styles.smallButtonText}>သိမ်းရန်</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#1565C0' },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    elevation: 10,
    backgroundColor: '#1565C0',
  },
  promptOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    elevation: 20,
  },
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#1565C0',
    paddingVertical: 14,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextBox: { flex: 1, minWidth: 0, alignItems: 'center' },
  headerTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: 'bold', textAlign: 'center' },
  headerSubtitle: { color: '#BBDEFB', fontSize: 14, marginTop: 4, textAlign: 'center' },
  scrollContent: { padding: 16, paddingBottom: 40 },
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
  noticeCard: {
    backgroundColor: '#FFF8E1',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  noticeText: { fontSize: 14, lineHeight: 20, color: '#5D4037' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  sectionIconBox: { backgroundColor: '#E3F2FD', borderRadius: 8, padding: 7 },
  sectionTitle: { flex: 1, minWidth: 0, fontSize: 18, fontWeight: 'bold', color: '#1565C0' },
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
  segmentSelected: { backgroundColor: '#1565C0' },
  segmentText: { fontSize: 16, fontWeight: '600', color: '#1565C0', textAlign: 'center' },
  segmentTextSelected: { color: '#FFFFFF' },
  helperText: { fontSize: 14, lineHeight: 20, color: '#455A64', marginTop: 6 },
  emptyText: { fontSize: 15, lineHeight: 22, color: '#455A64', padding: 8 },
  treeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  treeRowSelected: { backgroundColor: '#E3F2FD' },
  treeFormulaRow: { marginLeft: 28 },
  treeMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  treeGroupText: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: '700', color: '#263238' },
  treeFormulaTextBox: { flex: 1, minWidth: 0 },
  treeFormulaText: { fontSize: 15, fontWeight: '600', color: '#263238' },
  treeFormulaSub: { fontSize: 14, color: '#607D8B', marginTop: 2 },
  emptyGroupText: { fontSize: 14, color: '#90A4AE', marginLeft: 56, paddingVertical: 6 },
  rowActions: { flexDirection: 'row', alignItems: 'center' },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  smallButton: {
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: '#1565C0',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  smallButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  createActions: { marginTop: 14, gap: 10 },
  outlineButton: {
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: '#90CAF9',
    borderRadius: 12,
    backgroundColor: '#F5F9FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  outlineButtonText: { fontSize: 15, fontWeight: '700', color: '#1565C0' },
  dangerText: { color: '#C62828' },
  label: { fontSize: 15, fontWeight: '600', color: '#263238', marginBottom: 6 },
  labelSpaced: { marginTop: 16 },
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
  resultLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEFF1',
    gap: 12,
  },
  resultLineText: { flex: 1, minWidth: 0 },
  resultLineLabel: { fontSize: 16, fontWeight: '700', color: '#263238' },
  resultLineFormula: { fontSize: 14, lineHeight: 20, color: '#607D8B', marginTop: 3 },
  resultLineAmount: {
    minWidth: 104,
    flexShrink: 0,
    textAlign: 'right',
    fontSize: 17,
    fontWeight: '700',
    color: '#1565C0',
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  chipSelected: { backgroundColor: '#1565C0', borderColor: '#1565C0' },
  chipText: { fontSize: 15, fontWeight: '600', color: '#1565C0' },
  chipTextSelected: { color: '#FFFFFF' },
  blockBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#90CAF9',
    borderRadius: 14,
    backgroundColor: '#F5F9FF',
    padding: 14,
    minHeight: 76,
  },
  blockChip: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  blockVariable: { backgroundColor: '#E3F2FD', borderColor: '#64B5F6' },
  blockOperator: { backgroundColor: '#ECEFF1', borderColor: '#B0BEC5' },
  blockConstant: { backgroundColor: '#FFFFFF', borderColor: '#1565C0' },
  blockFormulaRef: { backgroundColor: '#E8F5E9', borderColor: '#66BB6A' },
  blockChipSelected: { borderColor: '#0D47A1', borderWidth: 3 },
  blockChipText: { fontSize: 15, fontWeight: '700', color: '#263238' },
  operatorChip: { minWidth: 52, alignItems: 'center' },
  operatorChipText: { fontSize: 19, fontWeight: '700', color: '#263238' },
  blockToolbar: { flexDirection: 'row', gap: 10, marginTop: 12 },
  toolbarButton: {
    flex: 1,
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: '#90CAF9',
    borderRadius: 12,
    backgroundColor: '#F5F9FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: { fontSize: 14, lineHeight: 20, color: '#C62828', marginTop: 12 },
  okText: { fontSize: 15, lineHeight: 22, color: '#2E7D32', marginTop: 12 },
  constantRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  constantInput: { flex: 1 },
  paletteSpaced: { marginTop: 10 },
  saveButton: {
    minHeight: 58,
    borderRadius: 14,
    backgroundColor: '#1565C0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 24,
  },
  saveButtonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  promptBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  promptCard: { width: '100%', maxWidth: 440, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 },
  promptTitle: { fontSize: 18, fontWeight: 'bold', color: '#1565C0', marginBottom: 14 },
  promptActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
});
