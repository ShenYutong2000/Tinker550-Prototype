import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, Trash2, X } from 'lucide-react';
import { COPY, type Language } from '../../../../shared/i18n';
import {
  evaluateBooleanFormula,
  evaluateNumberFormula,
  type NumericFormulaSymbol,
  type ScopedStateVariable,
} from '../../properties/stateModel';
import {
  createOutcomeRuleId,
  type OutcomePropertyOp,
  type OutcomePropertyRule,
} from '../studioModel';
import { CardDropdownPortal } from './CardDropdownPortal';

interface RelatedPropertiesEditorProps {
  lang: Language;
  rules: OutcomePropertyRule[];
  scopedVariables: ScopedStateVariable[];
  numericParameters: NumericFormulaSymbol[];
  onChange: (next: OutcomePropertyRule[]) => void;
  onEnableChoiceOrdering?: (entry: ScopedStateVariable) => void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
}

const NUMBER_OPS = ['+', '-', '*', '/', '(', ')'] as const;
const BOOLEAN_OPS = ['AND', 'OR', 'NOT', '>', '<', '>=', '<=', '==', '!=', '(', ')'] as const;

function defaultRuleForEntry(entry: ScopedStateVariable): OutcomePropertyRule {
  const { variable } = entry;
  if (variable.type === 'number' || variable.type === 'timer') {
    return {
      id: createOutcomeRuleId(),
      variableId: variable.id,
      op: 'formula',
      formulaVariableIds: [entry.fullKey],
      formula: `${entry.fullKey} - 1`,
      numberValue: Number(variable.initialValue) || 0,
    };
  }
  if (variable.type === 'boolean') {
    return {
      id: createOutcomeRuleId(),
      variableId: variable.id,
      op: 'set',
      booleanValue: true,
      formulaVariableIds: [entry.fullKey],
      formula: entry.fullKey,
    };
  }
  if (variable.type === 'choice') {
    const first = variable.options?.[0] ?? String(variable.initialValue ?? '');
    return {
      id: createOutcomeRuleId(),
      variableId: variable.id,
      op: 'set',
      choiceValue: first,
      stepDirection: 'next',
      stepWrap: 'stay',
    };
  }
  return {
    id: createOutcomeRuleId(),
    variableId: variable.id,
    op: 'set',
    textValue: '',
  };
}

interface PropertyPickerProps {
  lang: Language;
  selectedVariableId: string;
  scopedVariables: ScopedStateVariable[];
  onSelect: (entry: ScopedStateVariable) => void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
}

function PropertyPicker({
  lang,
  selectedVariableId,
  scopedVariables,
  onSelect,
  onOpenNewPropertyModal,
}: PropertyPickerProps) {
  const b = COPY[lang].studio.board;
  const s = COPY[lang].studio.states;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
    else setQuery('');
  }, [open]);

  const selected = scopedVariables.find((v) => v.variable.id === selectedVariableId);

  const typeLabel = (t: ScopedStateVariable['variable']['type']) => {
    if (t === 'number') return s.typeNumber;
    if (t === 'timer') return s.typeTimer;
    if (t === 'boolean') return s.typeBoolean;
    if (t === 'choice') return s.typeChoice;
    return s.typeText;
  };

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const defs = [
      { key: 'global', label: s.groupGlobal },
      { key: 'group', label: s.groupGroups },
      { key: 'characters', label: s.groupCharacters },
      { key: 'objects', label: s.groupObjects },
      { key: 'backgrounds', label: s.groupBackgrounds },
    ];
    return defs
      .map((g) => {
        const matchGroup = q.length > 0 && g.label.toLowerCase().includes(q);
        const items = scopedVariables.filter((v) => {
          const belongs =
            g.key === 'global'
              ? v.scope === 'global'
              : g.key === 'group'
                ? v.scope === 'group'
                : v.scope === 'asset' && v.assetCategoryId === g.key;
          if (!belongs) return false;
          if (!q || matchGroup) return true;
          return (
            v.fullKey.toLowerCase().includes(q) ||
            v.variable.name.toLowerCase().includes(q)
          );
        });
        return { ...g, items };
      })
      .filter((g) => g.items.length > 0);
  }, [query, s, scopedVariables]);

  return (
    <div ref={rootRef} className="relative flex-1 min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-2 py-1 rounded-md bg-white border border-[#CBD5E1] hover:border-[#94A3B8] text-[11px] flex items-center justify-between gap-1.5 cursor-pointer"
      >
        <span className="truncate font-semibold text-[#14244B]">
          {selected ? selected.fullKey : b.propPickTarget}
        </span>
        {selected && (
          <span className="text-[10px] font-normal text-[#64748B] shrink-0">
            · {typeLabel(selected.variable.type)}
          </span>
        )}
        <ChevronDown className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
      </button>

      <CardDropdownPortal
        open={open}
        anchorRef={rootRef}
        minWidth={220}
        estimatedHeight={260}
        onClose={() => setOpen(false)}
      >
        <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
          <div className="relative">
            <Search
              className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={b.propSearchPh}
              className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#4E9AE3]"
            />
          </div>
        </div>

        <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
          {groups.length === 0 ? (
            <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8]">
              {b.assetNoMatch}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.key} className="mb-1 last:mb-0 space-y-0.5">
                <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                  {group.label}
                </div>
                {group.items.map((entry) => {
                  const isSelected = entry.variable.id === selectedVariableId;
                  return (
                    <button
                      key={entry.variable.id}
                      type="button"
                      onClick={() => {
                        onSelect(entry);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                          {entry.fullKey}
                        </span>
                        <span className="block text-[10px] text-[#64748B] truncate">
                          {typeLabel(entry.variable.type)}
                        </span>
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {onOpenNewPropertyModal && (
          <div className="border-t border-[#E2E8F0] p-1 bg-[#F8FAFC] shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenNewPropertyModal((entry) => {
                  onSelect(entry);
                });
              }}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'zh' ? '新增属性' : 'New Property'}</span>
            </button>
          </div>
        )}
      </CardDropdownPortal>
    </div>
  );
}

interface StyledSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  disabled?: boolean;
}

function StyledSelectDropdown({
  value,
  options,
  onChange,
}: {
  value: string;
  options: StyledSelectOption[];
  onChange: (nextValue: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const current = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={rootRef} className="relative flex-1 min-w-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#94A3B8] text-[11px] font-semibold text-[#14244B] flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="truncate">{current?.label ?? value}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <CardDropdownPortal
        open={open}
        anchorRef={rootRef}
        minWidth={170}
        estimatedHeight={220}
        onClose={() => setOpen(false)}
      >
        <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={opt.disabled}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                  opt.disabled
                    ? 'opacity-45 cursor-not-allowed'
                    : isSelected
                      ? 'bg-[#F0F7FF] cursor-pointer'
                      : 'hover:bg-[#F8FAFC] cursor-pointer'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                    {opt.label}
                  </span>
                  {opt.subtitle && (
                    <span className="block text-[10px] text-[#64748B] truncate">
                      {opt.subtitle}
                    </span>
                  )}
                </span>
                {isSelected && (
                  <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </CardDropdownPortal>
    </div>
  );
}

interface FormulaEditorProps {
  lang: Language;
  mode: 'number' | 'boolean';
  rule: OutcomePropertyRule;
  scopedVariables: ScopedStateVariable[];
  numericParameters: NumericFormulaSymbol[];
  onChangeRule: (patch: Partial<OutcomePropertyRule>) => void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
}

function FormulaEditor({
  lang,
  mode,
  rule,
  scopedVariables,
  numericParameters,
  onChangeRule,
  onOpenNewPropertyModal,
}: FormulaEditorProps) {
  const b = COPY[lang].studio.board;
  const s = COPY[lang].studio.states;
  const [varsOpen, setVarsOpen] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [varQuery, setVarQuery] = useState('');
  const varsRef = useRef<HTMLDivElement | null>(null);
  const fxRef = useRef<HTMLDivElement | null>(null);
  const varSearchRef = useRef<HTMLInputElement | null>(null);
  const formulaInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (varsOpen) {
      requestAnimationFrame(() => varSearchRef.current?.focus());
    } else {
      setVarQuery('');
    }
  }, [varsOpen]);

  const eligibleVariables = useMemo(
    () =>
      scopedVariables.filter((v) =>
        mode === 'number'
          ? v.variable.type === 'number' || v.variable.type === 'timer'
          : v.variable.type === 'boolean' ||
            v.variable.type === 'number' ||
            v.variable.type === 'timer',
      ),
    [mode, scopedVariables],
  );

  // Selected variable/parameter keys: explicit list or inferred from existing formula string
  const selectedKeys = useMemo(() => {
    if (rule.formulaVariableIds !== undefined) {
      return rule.formulaVariableIds;
    }
    const expr = (rule.formula ?? '').toLowerCase();
    const matched: string[] = [];
    for (const v of eligibleVariables) {
      if (expr.includes(v.fullKey.toLowerCase())) matched.push(v.fullKey);
    }
    if (mode === 'number') {
      for (const p of numericParameters) {
        if (expr.includes(p.key.toLowerCase())) matched.push(p.key);
      }
    }
    return matched;
  }, [eligibleVariables, mode, numericParameters, rule.formula, rule.formulaVariableIds]);

  const groupedOptions = useMemo(() => {
    const q = varQuery.trim().toLowerCase();
    const defs: {
      key: string;
      label: string;
      items: { key: string; label: string; badge: string }[];
    }[] = [
      { key: 'global', label: s.groupGlobal, items: [] },
      { key: 'group', label: s.groupGroups, items: [] },
      { key: 'characters', label: s.groupCharacters, items: [] },
      { key: 'objects', label: s.groupObjects, items: [] },
      { key: 'backgrounds', label: s.groupBackgrounds, items: [] },
      { key: 'params', label: b.propFormulaParamsGroup, items: [] },
    ];

    for (const entry of eligibleVariables) {
      const targetKey =
        entry.scope === 'global'
          ? 'global'
          : entry.scope === 'group'
            ? 'group'
            : entry.assetCategoryId ?? 'objects';
      const group = defs.find((d) => d.key === targetKey);
      if (!group) continue;
      if (
        q &&
        !group.label.toLowerCase().includes(q) &&
        !entry.fullKey.toLowerCase().includes(q) &&
        !entry.variable.name.toLowerCase().includes(q)
      ) {
        continue;
      }
      group.items.push({
        key: entry.fullKey,
        label: entry.fullKey,
        badge:
          entry.variable.type === 'boolean'
            ? s.typeBoolean
            : entry.variable.type === 'timer'
              ? s.typeTimer
              : s.typeNumber,
      });
    }

    if (mode === 'number') {
      const paramsGroup = defs.find((d) => d.key === 'params')!;
      for (const p of numericParameters) {
        if (
          q &&
          !paramsGroup.label.toLowerCase().includes(q) &&
          !p.key.toLowerCase().includes(q)
        ) {
          continue;
        }
        paramsGroup.items.push({
          key: p.key,
          label: p.key,
          badge: String(p.value),
        });
      }
    }

    return defs.filter((g) => g.items.length > 0);
  }, [b.propFormulaParamsGroup, eligibleVariables, mode, numericParameters, s, varQuery]);

  const toggleSelectedKey = (key: string) => {
    const exists = selectedKeys.includes(key);
    const nextKeys = exists
      ? selectedKeys.filter((k) => k !== key)
      : [...selectedKeys, key];
    const currentFormula = (rule.formula ?? '').trim();
    if (!exists && !currentFormula) {
      onChangeRule({ formulaVariableIds: nextKeys, formula: key });
    } else {
      onChangeRule({ formulaVariableIds: nextKeys });
    }
  };

  const insertToken = (token: string) => {
    const input = formulaInputRef.current;
    const raw = rule.formula ?? '';
    if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const before = raw.slice(0, start);
      const after = raw.slice(end);
      const padLeft = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
      const padRight = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
      const nextExpr = `${before}${padLeft}${token}${padRight}${after}`;
      onChangeRule({ formula: nextExpr });
      requestAnimationFrame(() => {
        const nextPos = before.length + padLeft.length + token.length + padRight.length;
        input.focus();
        input.setSelectionRange(nextPos, nextPos);
      });
      return;
    }
    const trimmedEnd = raw.trimEnd();
    onChangeRule({ formula: trimmedEnd ? `${trimmedEnd} ${token}` : token });
  };

  const opsList = mode === 'number' ? NUMBER_OPS : BOOLEAN_OPS;
  const evalResult =
    mode === 'number'
      ? evaluateNumberFormula(rule.formula ?? '', scopedVariables, numericParameters)
      : evaluateBooleanFormula(rule.formula ?? '', scopedVariables, numericParameters);

  return (
    <div className="space-y-2">
      {/* Step 1: Searchable Multi-Select Property & Parameter Picker */}
      <div className="space-y-1">
        <span className="text-[10px] font-medium text-[#64748B] block">
          {b.propFormulaSelectVars}
        </span>

        <div ref={varsRef} className="relative">
          <button
            type="button"
            onClick={() => setVarsOpen((v) => !v)}
            className="w-full px-2 py-1 rounded-md bg-white border border-[#CBD5E1] hover:border-[#94A3B8] text-[11px] flex items-center justify-between gap-1.5 cursor-pointer"
          >
            <span
              className={`truncate ${
                selectedKeys.length > 0
                  ? 'font-semibold text-[#14244B]'
                  : 'text-[#94A3B8]'
              }`}
            >
              {selectedKeys.length > 0
                ? `${selectedKeys.length} ${lang === 'zh' ? '项已勾选' : 'selected'}`
                : b.propFormulaSelectVarsPh}
            </span>
            <ChevronDown
              className={`w-3 h-3 text-[#64748B] shrink-0 transition-transform ${
                varsOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <CardDropdownPortal
            open={varsOpen}
            anchorRef={varsRef}
            minWidth={220}
            estimatedHeight={260}
            onClose={() => setVarsOpen(false)}
          >
            <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
              <div className="relative">
                <Search
                  className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={varSearchRef}
                  type="text"
                  value={varQuery}
                  onChange={(e) => setVarQuery(e.target.value)}
                  placeholder={b.propFormulaSearchVarsPh}
                  className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#4E9AE3]"
                />
              </div>
            </div>
            <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
              {groupedOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8]">
                  {b.assetNoMatch}
                </div>
              ) : (
                groupedOptions.map((group) => (
                  <div key={group.key} className="mb-1 last:mb-0 space-y-0.5">
                    <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const checked = selectedKeys.includes(item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => toggleSelectedKey(item.key)}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                            checked ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11px] font-semibold font-mono text-[#14244B] truncate">
                              {item.label}
                            </span>
                            <span className="block text-[10px] text-[#64748B] truncate">
                              {item.badge}
                            </span>
                          </span>
                          {checked && (
                            <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {onOpenNewPropertyModal && (
              <div className="border-t border-[#E2E8F0] p-1 bg-[#F8FAFC] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setVarsOpen(false);
                    onOpenNewPropertyModal((entry) => {
                      const eligible =
                        mode === 'number'
                          ? entry.variable.type === 'number' || entry.variable.type === 'timer'
                          : entry.variable.type === 'boolean' ||
                            entry.variable.type === 'number' ||
                            entry.variable.type === 'timer';
                      if (eligible && !selectedKeys.includes(entry.fullKey)) {
                        toggleSelectedKey(entry.fullKey);
                      }
                    });
                  }}
                  className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-white transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'zh' ? '新增属性' : 'New Property'}</span>
                </button>
              </div>
            )}
          </CardDropdownPortal>
        </div>

        {/* Checked variables/parameters chips (click chip to insert into formula) */}
        {selectedKeys.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {selectedKeys.map((key) => (
              <span
                key={key}
                className="inline-flex items-center rounded bg-white border border-[#CBD5E1] text-[10px] font-mono text-[#14244B] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => insertToken(key)}
                  title={lang === 'zh' ? '点击插入公式' : 'Click to insert'}
                  className="px-1.5 py-0.5 hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors cursor-pointer"
                >
                  {key}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSelectedKey(key)}
                  aria-label={`Remove ${key}`}
                  className="px-1 py-0.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Step 2: Formula Input with left `fx` operator menu */}
      <div className="space-y-1">
        <span className="text-[10px] font-medium text-[#64748B] block">
          {b.propFormulaWriteExpr}
        </span>

        <div ref={fxRef} className="relative flex items-stretch">
          <button
            type="button"
            onClick={() => setFxOpen((v) => !v)}
            title={b.propFormulaOps}
            className={`px-2 py-1 rounded-l-md border border-r-0 text-[11px] font-serif italic font-bold inline-flex items-center gap-0.5 shrink-0 transition-colors cursor-pointer ${
              fxOpen
                ? 'bg-[#14244B] border-[#14244B] text-white'
                : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#14244B] hover:bg-[#E2E8F0]'
            }`}
          >
            <span>fx</span>
            <ChevronDown className="w-2.5 h-2.5" aria-hidden="true" />
          </button>

          <input
            ref={formulaInputRef}
            type="text"
            value={rule.formula ?? ''}
            onChange={(e) => onChangeRule({ formula: e.target.value })}
            placeholder={mode === 'number' ? b.propFormulaPh : b.propBoolFormulaPh}
            className="flex-1 min-w-0 px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#14244B] bg-white border border-[#CBD5E1] rounded-r-md focus:outline-none focus:border-[#4E9AE3]"
          />

          <CardDropdownPortal
            open={fxOpen}
            anchorRef={fxRef}
            width={220}
            estimatedHeight={120}
            className="p-2 space-y-1.5"
            onClose={() => setFxOpen(false)}
          >
            <div className="text-[10px] font-semibold text-[#64748B]">
              {b.propFormulaOps}
            </div>
            <div className="flex flex-wrap gap-1">
              {opsList.map((opTok) => (
                <button
                  key={opTok}
                  type="button"
                  onClick={() => {
                    insertToken(opTok);
                  }}
                  className="min-w-[26px] px-1.5 py-1 rounded bg-[#F1F5F9] hover:bg-[#14244B] hover:text-white font-mono text-[11px] font-semibold text-[#14244B] flex items-center justify-center transition-colors cursor-pointer"
                >
                  {opTok}
                </button>
              ))}
            </div>
          </CardDropdownPortal>
        </div>

        <div
          className={`text-[10px] font-mono tabular-nums ${
            evalResult.ok ? 'text-[#047857]' : 'text-[#B91C1C]'
          }`}
        >
          {evalResult.ok
            ? `= ${
                typeof evalResult.value === 'boolean'
                  ? evalResult.value
                    ? s.boolTrue
                    : s.boolFalse
                  : evalResult.value
              }`
            : b.propFormulaInvalid}
        </div>
      </div>
    </div>
  );
}

export function RelatedPropertiesEditor({
  lang,
  rules,
  scopedVariables,
  numericParameters,
  onChange,
  onEnableChoiceOrdering,
  onOpenNewPropertyModal,
}: RelatedPropertiesEditorProps) {
  const b = COPY[lang].studio.board;
  const s = COPY[lang].studio.states;

  const updateRule = (id: string, patch: Partial<OutcomePropertyRule>) => {
    onChange(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const replaceRuleTarget = (ruleId: string, entry: ScopedStateVariable) => {
    const fresh = defaultRuleForEntry(entry);
    onChange(rules.map((r) => (r.id === ruleId ? { ...fresh, id: ruleId } : r)));
  };

  const removeRule = (id: string) => {
    onChange(rules.filter((r) => r.id !== id));
  };

  const addRule = () => {
    const first = scopedVariables[0];
    if (!first) return;
    onChange([...rules, defaultRuleForEntry(first)]);
  };

  if (scopedVariables.length === 0) {
    return (
      <div onPointerDown={(e) => e.stopPropagation()} className="space-y-2">
        <p className="text-[11px] text-[#64748B] leading-snug">
          {b.propNoneAvailable}
        </p>
        {onOpenNewPropertyModal && (
          <button
            type="button"
            onClick={() =>
              onOpenNewPropertyModal((entry) => {
                onChange([...rules, defaultRuleForEntry(entry)]);
              })
            }
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[11px] font-semibold text-[#2563EB] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'zh' ? '新增属性' : 'New Property'}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div onPointerDown={(e) => e.stopPropagation()} className="space-y-2.5">
      {rules.map((rule) => {
        const target = scopedVariables.find((v) => v.variable.id === rule.variableId);
        const varType = target?.variable.type;

        const opOptions: { op: OutcomePropertyOp; label: string; locked?: boolean }[] =
          varType === 'number' || varType === 'timer'
            ? [
                { op: 'set', label: b.propOpSet },
                { op: 'formula', label: b.propOpFormula },
                { op: 'reset', label: b.propOpReset },
              ]
            : varType === 'boolean'
              ? [
                  { op: 'set', label: b.propOpSet },
                  { op: 'toggle', label: b.propOpToggle },
                  { op: 'formula', label: b.propOpFormula },
                  { op: 'reset', label: b.propOpReset },
                ]
              : varType === 'choice'
                ? [
                    { op: 'set', label: b.propOpSetChoice },
                    { op: 'reset', label: b.propOpReset },
                    {
                      op: 'step',
                      label: b.propOpStep,
                      locked: !target?.variable.ordered,
                    },
                  ]
                : [
                    { op: 'set', label: b.propOpSetText },
                    { op: 'clear', label: b.propOpClear },
                    { op: 'reset', label: b.propOpReset },
                    { op: 'append', label: b.propOpAppend },
                  ];

        const effectiveOp: OutcomePropertyOp =
          rule.op === 'random' ? 'set' : rule.op;

        return (
          <div
            key={rule.id}
            className="space-y-2 pb-2.5 border-b border-black/10 last:border-b-0 last:pb-0"
          >
            {/* Row 1: Target Property Selector + Delete */}
            <div className="flex items-center gap-1.5">
              <PropertyPicker
                lang={lang}
                selectedVariableId={rule.variableId}
                scopedVariables={scopedVariables}
                onSelect={(entry) => replaceRuleTarget(rule.id, entry)}
                onOpenNewPropertyModal={onOpenNewPropertyModal}
              />
              <button
                type="button"
                onClick={() => removeRule(rule.id)}
                aria-label="Remove property rule"
                className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>

            {target && (
              <>
                {/* Row 2: Unified Change Mode Dropdown */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-medium text-[#475569] shrink-0">
                    {b.propOperationLabel}
                  </span>
                  <StyledSelectDropdown
                    value={effectiveOp}
                    options={opOptions.map((opt) => ({
                      value: opt.op,
                      label: opt.label,
                      subtitle: opt.locked
                        ? lang === 'zh'
                          ? '需先启用顺序'
                          : 'Order required'
                        : undefined,
                      disabled: opt.locked,
                    }))}
                    onChange={(nextVal) =>
                      updateRule(rule.id, { op: nextVal as OutcomePropertyOp })
                    }
                  />
                </div>

                {/* Choice ordering unlock helper */}
                {varType === 'choice' && !target.variable.ordered && (
                  <div className="flex items-center justify-between gap-2 text-[10px] text-[#64748B]">
                    <span className="leading-snug">{b.propOrderRequired}</span>
                    {onEnableChoiceOrdering && (
                      <button
                        type="button"
                        onClick={() => onEnableChoiceOrdering(target)}
                        className="text-[#0369A1] hover:underline font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {b.propEnableOrderBtn}
                      </button>
                    )}
                  </div>
                )}

                {/* Row 3: Operation-specific Input Controls */}
                {/* NUMBER / TIMER */}
                {(varType === 'number' || varType === 'timer') && effectiveOp === 'set' && (
                  <input
                    type="number"
                    step="any"
                    value={rule.numberValue ?? 0}
                    onChange={(e) =>
                      updateRule(rule.id, { numberValue: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2.5 py-1.5 font-mono tabular-nums text-xs font-semibold text-[#14244B] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#4E9AE3]"
                  />
                )}

                {(varType === 'number' || varType === 'timer') && effectiveOp === 'formula' && (
                  <FormulaEditor
                    lang={lang}
                    mode="number"
                    rule={rule}
                    scopedVariables={scopedVariables}
                    numericParameters={numericParameters}
                    onChangeRule={(patch) => updateRule(rule.id, patch)}
                    onOpenNewPropertyModal={onOpenNewPropertyModal}
                  />
                )}

                {/* BOOLEAN */}
                {varType === 'boolean' && rule.op === 'set' && (
                  <div className="grid grid-cols-2 gap-1 p-0.5 bg-white border border-[#CBD5E1] rounded-md">
                    <button
                      type="button"
                      onClick={() => updateRule(rule.id, { booleanValue: true })}
                      className={`py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        rule.booleanValue !== false
                          ? 'bg-[#047857] text-white'
                          : 'text-[#64748B] hover:text-[#14244B]'
                      }`}
                    >
                      {s.boolTrue}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateRule(rule.id, { booleanValue: false })}
                      className={`py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        rule.booleanValue === false
                          ? 'bg-[#475569] text-white'
                          : 'text-[#64748B] hover:text-[#14244B]'
                      }`}
                    >
                      {s.boolFalse}
                    </button>
                  </div>
                )}

                {varType === 'boolean' && rule.op === 'toggle' && (
                  <p className="text-[10px] text-[#64748B]">{b.propToggleHint}</p>
                )}

                {varType === 'boolean' && rule.op === 'formula' && (
                  <FormulaEditor
                    lang={lang}
                    mode="boolean"
                    rule={rule}
                    scopedVariables={scopedVariables}
                    numericParameters={numericParameters}
                    onChangeRule={(patch) => updateRule(rule.id, patch)}
                    onOpenNewPropertyModal={onOpenNewPropertyModal}
                  />
                )}

                {/* CHOICE */}
                {varType === 'choice' && effectiveOp === 'set' && (
                  <StyledSelectDropdown
                    value={rule.choiceValue ?? target.variable.options?.[0] ?? ''}
                    options={(target.variable.options ?? []).map((opt) => ({
                      value: opt,
                      label: opt,
                    }))}
                    onChange={(nextVal) => updateRule(rule.id, { choiceValue: nextVal })}
                  />
                )}

                {varType === 'choice' && effectiveOp === 'step' && target.variable.ordered && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1 p-0.5 bg-white border border-[#CBD5E1] rounded-md">
                      <button
                        type="button"
                        onClick={() => updateRule(rule.id, { stepDirection: 'previous' })}
                        className={`py-1 rounded text-[10px] font-semibold cursor-pointer ${
                          rule.stepDirection === 'previous'
                            ? 'bg-[#14244B] text-white'
                            : 'text-[#64748B] hover:text-[#14244B]'
                        }`}
                      >
                        {b.propStepPrev}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateRule(rule.id, { stepDirection: 'next' })}
                        className={`py-1 rounded text-[10px] font-semibold cursor-pointer ${
                          rule.stepDirection !== 'previous'
                            ? 'bg-[#14244B] text-white'
                            : 'text-[#64748B] hover:text-[#14244B]'
                        }`}
                      >
                        {b.propStepNext}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[#64748B] shrink-0">
                        {b.propStepEndLabel}
                      </span>
                      <div className="inline-flex items-center p-0.5 bg-white border border-[#CBD5E1] rounded-md">
                        <button
                          type="button"
                          onClick={() => updateRule(rule.id, { stepWrap: 'stay' })}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                            rule.stepWrap !== 'loop'
                              ? 'bg-[#14244B] text-white'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {b.propStepStay}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateRule(rule.id, { stepWrap: 'loop' })}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                            rule.stepWrap === 'loop'
                              ? 'bg-[#14244B] text-white'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {b.propStepLoop}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TEXT */}
                {varType === 'text' && (rule.op === 'set' || rule.op === 'append') && (
                  <input
                    type="text"
                    value={rule.textValue ?? ''}
                    onChange={(e) => updateRule(rule.id, { textValue: e.target.value })}
                    placeholder={rule.op === 'append' ? b.propAppendPh : b.propTextPh}
                    className="w-full px-2.5 py-1.5 text-[11px] font-medium text-[#14244B] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#4E9AE3]"
                  />
                )}

                {varType === 'text' && rule.op === 'clear' && (
                  <p className="text-[10px] text-[#64748B]">{b.propClearHint}</p>
                )}
              </>
            )}
          </div>
        );
      })}

      <button
        type="button"
        onClick={addRule}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-[#047857] hover:bg-[#D1FAE5]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Plus className="w-3 h-3" aria-hidden="true" />
        <span>{b.propAddRule}</span>
      </button>
    </div>
  );
}
