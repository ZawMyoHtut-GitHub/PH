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
type SheetTab = 'variable' | 'operator' | 'constant' | 'formula';

interface EditorState {
  formulaId: string | null;
  name: string;
  groupId: string;
  blocks: Block[];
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

const OPERATOR_BLOCKS: { label: string; block: Block }[] = [
  { label: '+', block: { kind: 'operator', op: '+' } },
  { label: '−', block: { kind: 'operator', op: '-' } },
  { label: '×', block: { kind: 'operator', op: '*' } },
  { label: '÷', block: { kind: 'operator', op: '/' } },
  { label: '%', block: { kind: 'percent' } },
  { label: '(', block: { kind: 'openParen' } },
  { label: ')', block: { kind: 'closeParen' } },
];

const STEP_LABELS = ['နာမည်', 'တွက်နည်း', 'စမ်းတွက်'];

function parseNumberInput(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim();
  if (cleaned === '') return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export default function FormulaBuilderScreen({ onClose }: { onClose: () => void }) {
  const { showAlert, showToast } = useAppFeedback();
  const [store, setStore] = useState<FormulaStore | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('use');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selection, setSelection] = useState<Selection>(null);
  const [inputTexts, setInputTexts] = useState<Record<string, string>>({});
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [editorStep, setEditorStep] = useState(1);
  const [selectedBlock, setSelectedBlock] = useState<number | null>(null);
  const [insertIndex, setInsertIndex] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetTab, setSheetTab] = useState<SheetTab>('variable');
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

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (namePrompt !== null) setNamePrompt(null);
      else if (sheetOpen) setSheetOpen(false);
      else if (editor !== null && editorStep > 1) setEditorStep(editorStep - 1);
      else if (editor !== null) setEditor(null);
      else if (mode === 'use' && selection !== null) setSelection(null);
      else onClose();
      return true;
    });
    return () => subscription.remove();
  }, [namePrompt, sheetOpen, editor, editorStep, mode, selection, onClose]);

  const persist = useCallback(
    async (next: FormulaStore) => {
      setStore(next);
      try {
        await saveFormulaStore(next);
      } catch {
        showAlert('သိမ်းမရပါ', 'တွက်နည်းများ သိမ်းရာတွင် အမှားဖြစ်ပါသည်။');
      }
    },
    [showAlert],
  );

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

  const useSections = useMemo<ResultSection[] | null>(() => {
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
    // Group results are always headed by subgroup path, never one dump.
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
            <Text style={styles.headerTitle}>တွက်နည်းများ</Text>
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

  const selectionTitle = !selection
    ? ''
    : selection.kind === 'group'
      ? groupPath(store, selection.id)
      : (() => {
          const formula = formulaById(store, selection.id);
          return formula ? `${groupPath(store, formula.groupId)} > ${formula.name}` : '';
        })();
  const selectionCount = !selection
    ? 0
    : selection.kind === 'group'
      ? subtreeFormulas(store, selection.id).length
      : 1;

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

  const createVariable = (afterCreate?: (variableId: string) => void) => {
    setNamePrompt({
      title: 'မသိကိန်း အသစ်',
      value: '',
      onSave: (name) => {
        if (store.variables.some((item) => item.name === name)) {
          showAlert('ရှိနှင့်ပြီးသား', `"${name}" မသိကိန်း ရှိနှင့်ပြီးသား ဖြစ်ပါသည်။`);
          return;
        }
        const id = newId('var');
        void persist({ ...store, variables: [...store.variables, { id, name }] });
        showToast('မသိကိန်း ဖန်တီးပြီးပါပြီ');
        afterCreate?.(id);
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

  const openEditor = (formula: FormulaDef | null, groupId: string, duplicate = false) => {
    setSelectedBlock(null);
    setConstantText('');
    setSheetOpen(false);
    setEditorStep(1);
    if (formula && duplicate) {
      setEditor({
        formulaId: null,
        name: `${formula.name} မိတ္တူ`,
        groupId: formula.groupId,
        blocks: [...formula.blocks],
      });
      setInsertIndex(formula.blocks.length);
    } else if (formula) {
      setEditor({
        formulaId: formula.id,
        name: formula.name,
        groupId: formula.groupId,
        blocks: [...formula.blocks],
      });
      setInsertIndex(formula.blocks.length);
    } else {
      setEditor({ formulaId: null, name: '', groupId, blocks: [] });
      setInsertIndex(0);
    }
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

  const validateStep = (step: number): boolean => {
    if (!editor) return false;
    if (step === 1 && !editor.name.trim()) {
      showAlert('နာမည် လိုအပ်ပါသည်', 'တွက်နည်းအတွက် နာမည် ပေးပါ။');
      return false;
    }
    if (step === 2 && editorError) {
      showAlert('တွက်နည်း စစ်ဆေးပါ', editorError);
      return false;
    }
    return true;
  };

  const goToStep = (step: number) => {
    if (!editor) return;
    // Editing an existing formula may jump freely; new formulas validate
    // each step they pass through going forward.
    if (step > editorStep && !editor.formulaId) {
      for (let s = editorStep; s < step; s += 1) {
        if (!validateStep(s)) return;
      }
    }
    setEditorStep(step);
  };

  const saveEditor = () => {
    if (!editor) return;
    if (!validateStep(1)) {
      setEditorStep(1);
      return;
    }
    if (editorError) {
      showAlert('တွက်နည်း စစ်ဆေးပါ', editorError);
      setEditorStep(2);
      return;
    }
    const name = editor.name.trim();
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
    setSheetOpen(false);
    showToast('တွက်နည်း သိမ်းပြီးပါပြီ');
  };

  // ----- block editing -------------------------------------------------------
  const insertBlock = (block: Block) => {
    if (!editor) return;
    const at = Math.min(insertIndex, editor.blocks.length);
    const blocks = [...editor.blocks];
    blocks.splice(at, 0, block);
    setEditor({ ...editor, blocks });
    setSelectedBlock(at);
    setInsertIndex(at + 1);
    setSheetOpen(false);
  };

  const openSheet = (at: number) => {
    setInsertIndex(at);
    setSheetOpen(true);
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
    setInsertIndex(target + 1);
  };

  const removeSelected = () => {
    if (!editor || selectedBlock === null) return;
    setEditor({ ...editor, blocks: editor.blocks.filter((_, i) => i !== selectedBlock) });
    setInsertIndex(selectedBlock);
    setSelectedBlock(null);
  };

  const tokenStyle = (block: Block, selected: boolean) => {
    const base =
      block.kind === 'variable'
        ? styles.tokenVariable
        : block.kind === 'formulaRef'
          ? styles.tokenFormulaRef
          : block.kind === 'constant'
            ? styles.tokenConstant
            : styles.tokenOperator;
    return [styles.token, base, selected && styles.tokenSelected];
  };

  // ----- tree rendering ------------------------------------------------------
  const renderGroup = (group: GroupDef, depth: number): React.ReactNode => {
    const openGroup = isExpanded(group.id);
    const formulas = groupFormulas(store, group.id);
    const children = childGroups(store, group.id);
    const selected = selection?.kind === 'group' && selection.id === group.id;
    // "သုံးရန်" only where formulas live directly. Big parent groups that
    // only hold subgroups (၂၀၁၄ မတိုင်မီ / နောက်ပိုင်း) expand/collapse only,
    // so tapping them can never dump every result underneath at once.
    const canUseGroup = mode === 'use' && formulas.length > 0;
    return (
      <View key={group.id} style={{ marginLeft: depth * 12 }}>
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
            <View style={styles.treeFormulaTextBox}>
              <Text style={styles.treeGroupText} numberOfLines={2}>
                {group.name}
              </Text>
              {mode === 'use' && formulas.length === 0 && children.length > 0 && (
                <Text style={styles.treeFormulaSub}>အဖွဲ့ခွဲများ ဖွင့်ပြီး ရွေးပါ</Text>
              )}
            </View>
          </TouchableOpacity>
          {canUseGroup && (
            <TouchableOpacity
              style={styles.smallButton}
              onPress={() => setSelection({ kind: 'group', id: group.id })}
              accessibilityRole="button"
              accessibilityLabel={`${group.name} အဖွဲ့ကို သုံးရန်`}
            >
              <Text style={styles.smallButtonText}>သုံးရန်</Text>
            </TouchableOpacity>
          )}
          {mode === 'create' && (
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
                  {mode === 'use' && (
                    <TouchableOpacity
                      style={styles.smallButton}
                      onPress={() => setSelection({ kind: 'formula', id: formula.id })}
                      accessibilityRole="button"
                      accessibilityLabel={`${formula.name} တွက်နည်းကို သုံးရန်`}
                    >
                      <Text style={styles.smallButtonText}>သုံးရန်</Text>
                    </TouchableOpacity>
                  )}
                  {mode === 'create' && (
                    <View style={styles.rowActions}>
                      <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => openEditor(formula, formula.groupId, true)}
                        accessibilityRole="button"
                        accessibilityLabel="မိတ္တူကူးပြီး ပြင်ရန်"
                      >
                        <Ionicons name="copy-outline" size={20} color="#1565C0" />
                      </TouchableOpacity>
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

  const renderSheetContent = () => {
    if (!editor) return null;
    if (sheetTab === 'variable') {
      return (
        <View>
          <View style={styles.chipWrap}>
            {store.variables.map((variable) => (
              <TouchableOpacity
                key={variable.id}
                style={[styles.blockChip, styles.blockVariable]}
                onPress={() => insertBlock({ kind: 'variable', variableId: variable.id })}
                accessibilityRole="button"
                accessibilityLabel={`${variable.name} ထည့်ရန်`}
              >
                <Text style={styles.blockChipText}>{variable.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity
            style={[styles.outlineButton, styles.sheetAction]}
            onPress={() =>
              createVariable((variableId) => insertBlock({ kind: 'variable', variableId }))
            }
            accessibilityRole="button"
            accessibilityLabel="မသိကိန်း အသစ် ဖန်တီးပြီး ထည့်ရန်"
          >
            <Ionicons name="add-circle-outline" size={20} color="#1565C0" />
            <Text style={styles.outlineButtonText}>မသိကိန်း အသစ်</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (sheetTab === 'operator') {
      return (
        <View style={styles.chipWrap}>
          {OPERATOR_BLOCKS.map((item) => (
            <TouchableOpacity
              key={item.label}
              style={[styles.blockChip, styles.blockOperator, styles.operatorChip]}
              onPress={() => insertBlock(item.block)}
              accessibilityRole="button"
              accessibilityLabel={`${item.label} ထည့်ရန်`}
            >
              <Text style={styles.operatorChipText}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      );
    }
    if (sheetTab === 'constant') {
      return (
        <View style={styles.constantRow}>
          <TextInput
            style={[styles.input, styles.constantInput]}
            value={constantText}
            onChangeText={setConstantText}
            keyboardType="decimal-pad"
            placeholder="ဥပမာ 60"
            placeholderTextColor="#90A4AE"
            accessibilityLabel="ကိန်းသေ တန်ဖိုး"
            autoFocus
          />
          <TouchableOpacity
            style={styles.smallButton}
            onPress={() => {
              const parsed = parseNumberInput(constantText);
              if (parsed === null) {
                showAlert('ကိန်းသေ စစ်ဆေးပါ', 'ကိန်းသေ တန်ဖိုး မှန်ကန်စွာ ထည့်ပါ။');
                return;
              }
              insertBlock({ kind: 'constant', value: parsed });
              setConstantText('');
            }}
            accessibilityRole="button"
            accessibilityLabel="ကိန်းသေထည့်ရန်"
          >
            <Text style={styles.smallButtonText}>ထည့်ရန်</Text>
          </TouchableOpacity>
        </View>
      );
    }
    const refs = store.formulas.filter(
      (formula) =>
        formula.id !== editor.formulaId &&
        !(editor.formulaId && wouldCycle(store, editor.formulaId, formula.id)),
    );
    return (
      <View>
        <Text style={styles.helperText}>
          သိမ်းထားသော တွက်နည်းရလဒ်ကို ယူသုံးနိုင်ပါသည်။
        </Text>
        <View style={[styles.chipWrap, styles.paletteSpaced]}>
          {refs.map((formula) => (
            <TouchableOpacity
              key={formula.id}
              style={[styles.blockChip, styles.blockFormulaRef]}
              onPress={() => insertBlock({ kind: 'formulaRef', formulaId: formula.id })}
              accessibilityRole="button"
              accessibilityLabel={`${groupPath(store, formula.groupId)} ${formula.name} ထည့်ရန်`}
            >
              <Text style={styles.blockChipText}>
                [{groupPath(store, formula.groupId)} &gt; {formula.name}]
              </Text>
            </TouchableOpacity>
          ))}
          {refs.length === 0 && <Text style={styles.emptyText}>ချိတ်သုံးရန် တွက်နည်း မရှိပါ။</Text>}
        </View>
      </View>
    );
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
          <Text style={styles.headerTitle}>တွက်နည်းများ</Text>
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
                ? 'အဖွဲ့ကြီးကို ဖွင့်ပြီး အဖွဲ့ခွဲ သို့မဟုတ် တွက်နည်းတစ်ခု ရွေးပါ။ လိုအပ်သော အချက်များ အလိုအလျောက် ပေါ်လာပါမည်။'
                : 'အဖွဲ့များ၊ တွက်နည်းများ၊ မသိကိန်းများကို ဖန်တီး၊ ပြင်၊ ဖျက် နိုင်ပါသည်။'}
            </Text>
          </View>

          {(mode === 'create' || !selection) && (
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIconBox}>
                  <Ionicons name="git-branch-outline" size={20} color="#1565C0" />
                </View>
                <Text style={[styles.sectionTitle, styles.sectionTitleFlex]}>
                  အဖွဲ့များနှင့် တွက်နည်းများ
                </Text>
                <TouchableOpacity
                  style={styles.collapseAllButton}
                  onPress={() =>
                    setExpanded(
                      Object.fromEntries(store.groups.map((group) => [group.id, false])),
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel="အဖွဲ့အားလုံး ပြန်စုရန်"
                >
                  <Ionicons name="contract-outline" size={18} color="#1565C0" />
                  <Text style={styles.collapseAllText}>အားလုံးစုရန်</Text>
                </TouchableOpacity>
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
                    onPress={() => createVariable()}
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
          )}

          {mode === 'use' && selection && (
            <>
              <View style={styles.selectedCard}>
                <View style={styles.selectedTextBox}>
                  <Text style={styles.selectedLabel}>ရွေးထားသည်</Text>
                  <Text style={styles.selectedTitle}>{selectionTitle}</Text>
                  <Text style={styles.selectedSub}>တွက်နည်း {selectionCount} ခု</Text>
                </View>
                <TouchableOpacity
                  style={styles.outlineButton}
                  onPress={() => setSelection(null)}
                  accessibilityRole="button"
                  accessibilityLabel="အဖွဲ့စာရင်းသို့ ပြန်ရန်"
                >
                  <Ionicons name="arrow-back" size={20} color="#1565C0" />
                  <Text style={styles.outlineButtonText}>စာရင်းသို့ ပြန်ရန်</Text>
                </TouchableOpacity>
              </View>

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

              <View style={styles.card}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionIconBox}>
                    <Ionicons name="cash-outline" size={20} color="#1565C0" />
                  </View>
                  <Text style={styles.sectionTitle}>ရလဒ် ({selectionCount} ခု)</Text>
                </View>
                {!allInputsFilled && (
                  <Text style={styles.emptyText}>
                    လိုအပ်သော အချက်များ အားလုံး ဖြည့်ပါက ရလဒ် ပြပါမည်။
                  </Text>
                )}
                {useSections?.map((section) => {
                  const collapsed = collapsedSections[section.key] ?? false;
                  return (
                    <View key={section.key}>
                      <TouchableOpacity
                        style={styles.resultSectionHeader}
                        onPress={() =>
                          setCollapsedSections((prev) => ({
                            ...prev,
                            [section.key]: !collapsed,
                          }))
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`${section.heading} ${collapsed ? 'ဖွင့်ရန်' : 'ပိတ်ရန်'}`}
                      >
                        <Ionicons
                          name={collapsed ? 'chevron-forward' : 'chevron-down'}
                          size={18}
                          color="#1565C0"
                        />
                        <Text style={styles.resultSectionTitle}>
                          {section.heading} ({section.lines.length} ခု)
                        </Text>
                      </TouchableOpacity>
                      {!collapsed &&
                        section.lines.map((line) => (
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
                  );
                })}
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Formula editor wizard (overlay, not a nested Modal) */}
      {editor !== null && (
        <View style={styles.overlay}>
          <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
            <View style={styles.header}>
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => {
                  setSheetOpen(false);
                  setEditor(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="ပိတ်ရန်"
              >
                <Ionicons name="close" size={26} color="#FFFFFF" />
              </TouchableOpacity>
              <View style={styles.headerTextBox}>
                <Text style={styles.headerTitle}>
                  {editor.formulaId ? 'တွက်နည်း ပြင်ရန်' : 'တွက်နည်း အသစ်'}
                </Text>
                <Text style={styles.headerSubtitle}>
                  အဆင့် {editorStep}/3 — {STEP_LABELS[editorStep - 1]}
                </Text>
              </View>
            </View>

            <View style={styles.stepBar}>
              {STEP_LABELS.map((label, index) => {
                const step = index + 1;
                const active = editorStep === step;
                const done = editorStep > step;
                return (
                  <TouchableOpacity
                    key={label}
                    style={[styles.stepItem, active && styles.stepItemActive]}
                    onPress={() => goToStep(step)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`အဆင့် ${step} ${label}`}
                  >
                    <View style={[styles.stepDot, (active || done) && styles.stepDotActive]}>
                      <Text style={[styles.stepDotText, (active || done) && styles.stepDotTextActive]}>
                        {done ? '✓' : step}
                      </Text>
                    </View>
                    <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <KeyboardAvoidingView
              style={styles.container}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <ScrollView
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {editorStep === 1 && (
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
                      <View style={[styles.chip, styles.chipSelected]}>
                        <Text style={[styles.chipText, styles.chipTextSelected]}>
                          {groupPath(store, editor.groupId)}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {editorStep === 2 && (
                  <View style={styles.card}>
                    <View style={styles.sectionHeader}>
                      <View style={styles.sectionIconBox}>
                        <Ionicons name="apps-outline" size={20} color="#1565C0" />
                      </View>
                      <Text style={styles.sectionTitle}>ပုံသေနည်း</Text>
                    </View>

                    {/* Sentence-style formula: small compact tokens, big tap area */}
                    <View style={styles.sentenceBox}>
                      {editor.blocks.length === 0 ? (
                        <Text style={styles.emptyText}>
                          အောက်က + ခလုတ်နှိပ်ပြီး တွက်နည်းလေးတွေ ထည့်ပါ။
                        </Text>
                      ) : (
                        <View style={styles.sentenceWrap}>
                          {editor.blocks.map((block, index) => (
                            <TouchableOpacity
                              key={`${index}-${block.kind}`}
                              style={tokenStyle(block, selectedBlock === index)}
                              onPress={() => {
                                setSelectedBlock(index);
                                setInsertIndex(index + 1);
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={`${blockText(store, block)}`}
                            >
                              <Text style={styles.tokenText}>{blockText(store, block)}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>
                    <Text style={styles.helperText}>
                      တွက်နည်းကို နှိပ်ပြီး ရွေးပါ။ ထည့်မည့်နေရာ:{' '}
                      {insertIndex >= editor.blocks.length
                        ? 'အဆုံး'
                        : insertIndex === 0
                          ? 'အစ'
                          : `${blockText(store, editor.blocks[insertIndex - 1])} နောက်`}
                    </Text>

                    <TouchableOpacity
                      style={styles.addBlockButton}
                      onPress={() => openSheet(insertIndex)}
                      accessibilityRole="button"
                      accessibilityLabel="ထည့်ရန်"
                    >
                      <Ionicons name="add" size={24} color="#FFFFFF" />
                      <Text style={styles.saveButtonText}>ထည့်ရန်</Text>
                    </TouchableOpacity>

                    {selectedBlock !== null && editor.blocks[selectedBlock] && (
                      <View>
                        <Text style={[styles.label, styles.labelSpaced]}>
                          ရွေးထားသည်: {blockText(store, editor.blocks[selectedBlock])}
                        </Text>
                        <View style={styles.blockToolbar}>
                          <TouchableOpacity
                            style={styles.toolbarButton}
                            onPress={() => openSheet(selectedBlock)}
                            accessibilityRole="button"
                            accessibilityLabel="ရှေ့မှာ ထည့်ရန်"
                          >
                            <Text style={styles.toolbarText}>+ ရှေ့</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.toolbarButton}
                            onPress={() => openSheet(selectedBlock + 1)}
                            accessibilityRole="button"
                            accessibilityLabel="နောက်မှာ ထည့်ရန်"
                          >
                            <Text style={styles.toolbarText}>+ နောက်</Text>
                          </TouchableOpacity>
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
                            accessibilityLabel="ရွေးထားတာ ဖျက်ရန်"
                          >
                            <Ionicons name="trash-outline" size={22} color="#C62828" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    {/* Live preview, always visible while arranging */}
                    <View style={styles.previewBar}>
                      {editor.blocks.length === 0 ? (
                        <Text style={styles.previewText}>စထည့်ပါ။</Text>
                      ) : editorError ? (
                        <Text style={styles.previewError}>{editorError}</Text>
                      ) : (
                        <Text style={styles.previewText}>
                          {formulaText(store, editor.blocks)}
                          {editorPreview !== null
                            ? `\nရလဒ်: ${formatFormulaMoney(editorPreview)}`
                            : '\nအဆင့် ၃ မှာ စမ်းတွက်နိုင်ပါသည်။'}
                        </Text>
                      )}
                    </View>
                  </View>
                )}

                {editorStep === 3 && (
                  <View style={styles.card}>
                    <View style={styles.sectionHeader}>
                      <View style={styles.sectionIconBox}>
                        <Ionicons name="flask-outline" size={20} color="#1565C0" />
                      </View>
                      <Text style={styles.sectionTitle}>စမ်းတွက်ပြီး သိမ်းရန်</Text>
                    </View>
                    <Text style={styles.resultLineLabel}>
                      {editor.name.trim() || 'နာမည် မပေးရသေးပါ'}
                    </Text>
                    <Text style={styles.resultLineFormula}>
                      {groupPath(store, editor.groupId)}
                    </Text>
                    <View style={styles.previewBar}>
                      {editorError ? (
                        <Text style={styles.previewError}>{editorError}</Text>
                      ) : (
                        <Text style={styles.previewText}>
                          {formulaText(store, editor.blocks)}
                          {editorPreview !== null
                            ? `\nစမ်းတွက်ရလဒ်: ${formatFormulaMoney(editorPreview)}`
                            : '\nစမ်းတွက်ရန် အောက်က အချက်များ ဖြည့်ပါ။'}
                        </Text>
                      )}
                    </View>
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
                )}
              </ScrollView>

              <View style={styles.wizardFooter}>
                <TouchableOpacity
                  style={[styles.outlineButton, styles.footerButton]}
                  onPress={() =>
                    editorStep > 1 ? setEditorStep(editorStep - 1) : setEditor(null)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={editorStep > 1 ? 'နောက်သို့' : 'မလုပ်ပါ'}
                >
                  <Text style={styles.outlineButtonText}>
                    {editorStep > 1 ? 'နောက်သို့' : 'မလုပ်ပါ'}
                  </Text>
                </TouchableOpacity>
                {editorStep < 3 ? (
                  <TouchableOpacity
                    style={[styles.saveButton, styles.footerButton]}
                    onPress={() => goToStep(editorStep + 1)}
                    accessibilityRole="button"
                    accessibilityLabel="ရှေ့သို့"
                  >
                    <Text style={styles.saveButtonText}>ရှေ့သို့</Text>
                    <Ionicons name="arrow-forward" size={22} color="#FFFFFF" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.saveButton, styles.footerButton]}
                    onPress={saveEditor}
                    accessibilityRole="button"
                    accessibilityLabel="တွက်နည်း သိမ်းရန်"
                  >
                    <Ionicons name="save-outline" size={22} color="#FFFFFF" />
                    <Text style={styles.saveButtonText}>သိမ်းရန်</Text>
                  </TouchableOpacity>
                )}
              </View>
            </KeyboardAvoidingView>

            {/* Bottom-sheet block picker (overlay inside editor overlay) */}
            {sheetOpen && (
              <View style={styles.sheetBackdrop}>
                <TouchableOpacity
                  style={styles.sheetScrim}
                  onPress={() => setSheetOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel="ရွေးတာ ပိတ်ရန်"
                />
                <View style={styles.sheet}>
                  <View style={styles.sheetHandle} />
                  <View style={styles.sheetHeader}>
                    <Text style={styles.sheetTitle}>ရွေးပါ</Text>
                    <TouchableOpacity
                      style={styles.iconButton}
                      onPress={() => setSheetOpen(false)}
                      accessibilityRole="button"
                      accessibilityLabel="ပိတ်ရန်"
                    >
                      <Ionicons name="close" size={24} color="#455A64" />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.segmented}>
                    {(
                      [
                        { id: 'variable', label: 'မသိကိန်း' },
                        { id: 'operator', label: 'သင်္ကေတ' },
                        { id: 'constant', label: 'ကိန်းသေ' },
                        { id: 'formula', label: 'တွက်နည်း' },
                      ] as { id: SheetTab; label: string }[]
                    ).map((item) => {
                      const selected = sheetTab === item.id;
                      return (
                        <TouchableOpacity
                          key={item.id}
                          style={[styles.segment, selected && styles.segmentSelected]}
                          onPress={() => setSheetTab(item.id)}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          accessibilityLabel={item.label}
                        >
                          <Text
                            style={[styles.sheetTabText, selected && styles.segmentTextSelected]}
                          >
                            {item.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <ScrollView
                    style={styles.sheetScroll}
                    contentContainerStyle={styles.sheetContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                  >
                    {renderSheetContent()}
                  </ScrollView>
                </View>
              </View>
            )}
          </SafeAreaView>
        </View>
      )}

      {/* Name prompt (overlay, not a nested Modal) */}
      {namePrompt !== null && (
        <View style={[styles.promptBackdrop, styles.promptOverlay]}>
          <View style={styles.promptCard}>
            <Text style={styles.promptTitle}>{namePrompt.title}</Text>
            <TextInput
              style={styles.input}
              value={namePrompt.value}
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
                style={[styles.outlineButton, styles.footerButton]}
                onPress={() => setNamePrompt(null)}
                accessibilityRole="button"
                accessibilityLabel="မလုပ်ပါ"
              >
                <Text style={styles.outlineButtonText}>မလုပ်ပါ</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.smallButton, styles.footerButton]}
                onPress={() => {
                  const name = namePrompt.value.trim();
                  if (!name) {
                    showAlert('နာမည် လိုအပ်ပါသည်', 'နာမည် ထည့်ပေးပါ။');
                    return;
                  }
                  const onSave = namePrompt.onSave;
                  setNamePrompt(null);
                  onSave(name);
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
    zIndex: 30,
    elevation: 30,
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
  backButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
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
  noticeCard: { backgroundColor: '#FFF8E1', borderRadius: 12, padding: 14, marginBottom: 16 },
  noticeText: { fontSize: 14, lineHeight: 20, color: '#5D4037' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  sectionIconBox: { backgroundColor: '#E3F2FD', borderRadius: 8, padding: 7 },
  sectionTitle: { flex: 1, minWidth: 0, fontSize: 18, fontWeight: 'bold', color: '#1565C0' },
  sectionTitleFlex: {
    flex: 1,
  },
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
  collapseAllText: {
    color: '#1565C0',
    fontSize: 14,
    fontWeight: 'bold',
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
    paddingHorizontal: 6,
  },
  segmentSelected: { backgroundColor: '#1565C0' },
  segmentText: { fontSize: 16, fontWeight: '600', color: '#1565C0', textAlign: 'center' },
  sheetTabText: { fontSize: 14, fontWeight: '600', color: '#1565C0', textAlign: 'center' },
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
  treeFormulaRow: { marginLeft: 24 },
  treeMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  treeGroupText: { fontSize: 16, fontWeight: '700', color: '#263238' },
  treeFormulaTextBox: { flex: 1, minWidth: 0 },
  treeFormulaText: { fontSize: 15, fontWeight: '600', color: '#263238' },
  // Calculation-area text is deliberately compact (13) so more fits.
  treeFormulaSub: { fontSize: 13, lineHeight: 18, color: '#607D8B', marginTop: 2 },
  emptyGroupText: { fontSize: 14, color: '#90A4AE', marginLeft: 52, paddingVertical: 6 },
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
  selectedCard: {
    backgroundColor: '#E3F2FD',
    borderWidth: 1.5,
    borderColor: '#90CAF9',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    gap: 12,
  },
  selectedTextBox: { minWidth: 0 },
  selectedLabel: { fontSize: 14, fontWeight: '700', color: '#1565C0' },
  selectedTitle: { fontSize: 18, fontWeight: 'bold', color: '#0D47A1', marginTop: 3 },
  selectedSub: { fontSize: 14, color: '#455A64', marginTop: 3 },
  resultSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    marginTop: 8,
    paddingVertical: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: '#BBDEFB',
  },
  resultSectionTitle: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '700', color: '#1565C0' },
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
  // Compact formula line (13) under a prominent label/amount.
  resultLineFormula: { fontSize: 13, lineHeight: 18, color: '#607D8B', marginTop: 3 },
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
  // Wizard step indicator
  stepBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  stepItem: {
    flex: 1,
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 6,
  },
  stepItemActive: { backgroundColor: '#E3F2FD' },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ECEFF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: '#1565C0' },
  stepDotText: { fontSize: 14, fontWeight: '700', color: '#607D8B' },
  stepDotTextActive: { color: '#FFFFFF' },
  stepLabel: { fontSize: 14, fontWeight: '600', color: '#607D8B' },
  stepLabelActive: { color: '#1565C0' },
  wizardFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#ECEFF1',
  },
  footerButton: { flex: 1, marginBottom: 0 },
  // Sentence-style formula box: compact 13pt tokens, >=48 tap height.
  sentenceBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#90CAF9',
    borderRadius: 14,
    backgroundColor: '#F5F9FF',
    padding: 10,
    minHeight: 72,
  },
  sentenceWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  token: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1.5,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  tokenVariable: { backgroundColor: '#E3F2FD', borderColor: '#64B5F6' },
  tokenOperator: { backgroundColor: '#FFFFFF', borderColor: '#CFD8DC', paddingHorizontal: 7 },
  tokenConstant: { backgroundColor: '#FFFFFF', borderColor: '#1565C0' },
  tokenFormulaRef: { backgroundColor: '#E8F5E9', borderColor: '#66BB6A' },
  tokenSelected: { borderColor: '#0D47A1', borderWidth: 3, backgroundColor: '#BBDEFB' },
  tokenText: { fontSize: 13, lineHeight: 17, fontWeight: '700', color: '#263238' },
  addBlockButton: {
    minHeight: 56,
    borderRadius: 14,
    backgroundColor: '#1565C0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
  },
  blockToolbar: { flexDirection: 'row', gap: 8, marginTop: 10 },
  toolbarButton: {
    flex: 1,
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: '#90CAF9',
    borderRadius: 12,
    backgroundColor: '#F5F9FF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  toolbarText: { fontSize: 14, fontWeight: '700', color: '#1565C0' },
  previewBar: {
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: '#F1F8E9',
    borderWidth: 1,
    borderColor: '#C5E1A5',
    padding: 12,
  },
  // Compact preview (14) in the calculation area.
  previewText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: '#33691E' },
  previewError: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: '#C62828' },
  // Bottom sheet
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    elevation: 20,
    justifyContent: 'flex-end',
  },
  sheetScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 18,
    maxHeight: '72%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#B0BEC5',
    marginBottom: 8,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  sheetTitle: { flex: 1, fontSize: 17, fontWeight: 'bold', color: '#1565C0' },
  sheetScroll: { marginTop: 12 },
  sheetContent: { paddingBottom: 8 },
  sheetAction: { marginTop: 14 },
  blockChip: {
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  blockVariable: { backgroundColor: '#E3F2FD', borderColor: '#64B5F6' },
  blockOperator: { backgroundColor: '#ECEFF1', borderColor: '#B0BEC5' },
  blockConstant: { backgroundColor: '#FFFFFF', borderColor: '#1565C0' },
  blockFormulaRef: { backgroundColor: '#E8F5E9', borderColor: '#66BB6A' },
  blockChipText: { fontSize: 14, fontWeight: '700', color: '#263238' },
  operatorChip: { minWidth: 54, alignItems: 'center' },
  operatorChipText: { fontSize: 19, fontWeight: '700', color: '#263238' },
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
