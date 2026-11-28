import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { COPY, type Language } from '../../../../shared/i18n';
import {
  evaluateNumberFormula,
  type NumericFormulaSymbol,
  type ScopedStateVariable,
} from '../../properties/stateModel';
import { CardDropdownPortal } from './CardDropdownPortal';

const NUMBER_OPS = ['+', '-', '*', '/', '(', ')'] as const;

interface NumericFormulaInputProps {
  lang: Language;
  formula: string;
  formulaVariableIds?: string[];
  scopedVariables: ScopedStateVariable[];
  numericParameters: NumericFormulaSymbol[];
  unit?: string;
  onChange: (patch: {
    formula?: string;
    formulaVariableIds?: string[];
    evaluatedValue?: number;
  }) => void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
}

/**
 * Unified 2-step numeric `fx` formula builder (matches Outcome Properties & Arrow Conditions):
 * Step 1: Searchable multi-select Properties & Parameters picker with clickable insert chips
 * Step 2: Left `fx ▾` operator menu + monospace formula input + live evaluated preview
 */
export function NumericFormulaInput({
  lang,
  formula,
  formulaVariableIds,
  scopedVariables,
  numericParameters,
  unit,
  onChange,
  onOpenNewPropertyModal,
}: NumericFormulaInputProps) {
  const b = COPY[lang].studio.board;
  const s = COPY[lang].studio.states;
  const [varsOpen, setVarsOpen] = useState(false);
  const [pickerTab, setPickerTab] = useState<'property' | 'parameter'>('property');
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
      scopedVariables.filter(
        (v) => v.variable.type === 'number' || v.variable.type === 'timer',
      ),
    [scopedVariables],
  );

  const paramKeySet = useMemo(
    () => new Set(numericParameters.map((p) => p.key.toLowerCase())),
    [numericParameters],
  );

  const selectedKeys = useMemo(() => {
    if (formulaVariableIds !== undefined) {
      return formulaVariableIds;
    }
    const expr = (formula ?? '').toLowerCase();
    const matched: string[] = [];
    for (const v of eligibleVariables) {
      if (expr.includes(v.fullKey.toLowerCase())) matched.push(v.fullKey);
    }
    for (const p of numericParameters) {
      if (expr.includes(p.key.toLowerCase())) matched.push(p.key);
    }
    return matched;
  }, [eligibleVariables, formula, formulaVariableIds, numericParameters]);

  const propertyGroups = useMemo(() => {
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
        badge: entry.variable.type === 'timer' ? s.typeTimer : s.typeNumber,
      });
    }

    return defs.filter((g) => g.items.length > 0);
  }, [eligibleVariables, s, varQuery]);

  const filteredParamItems = useMemo(() => {
    const q = varQuery.trim().toLowerCase();
    return numericParameters
      .filter((p) => !q || p.key.toLowerCase().includes(q))
      .map((p) => ({
        key: p.key,
        label: p.key,
        badge: String(p.value),
      }));
  }, [numericParameters, varQuery]);

  const emitFormulaUpdate = (nextExpr: string, nextKeys?: string[]) => {
    const res = evaluateNumberFormula(nextExpr, scopedVariables, numericParameters);
    onChange({
      formula: nextExpr,
      ...(nextKeys !== undefined ? { formulaVariableIds: nextKeys } : {}),
      ...(res.ok && typeof res.value === 'number' && Number.isFinite(res.value)
        ? { evaluatedValue: Math.round(res.value * 1000) / 1000 }
        : {}),
    });
  };

  const toggleSelectedKey = (key: string) => {
    const exists = selectedKeys.includes(key);
    const nextKeys = exists
      ? selectedKeys.filter((k) => k !== key)
      : [...selectedKeys, key];
    const currentFormula = (formula ?? '').trim();
    if (!exists && !currentFormula) {
      emitFormulaUpdate(key, nextKeys);
    } else {
      onChange({ formulaVariableIds: nextKeys });
    }
  };

  const insertToken = (token: string) => {
    const input = formulaInputRef.current;
    const raw = formula ?? '';
    if (
      input &&
      typeof input.selectionStart === 'number' &&
      typeof input.selectionEnd === 'number'
    ) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const before = raw.slice(0, start);
      const after = raw.slice(end);
      const padLeft = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
      const padRight = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
      const nextExpr = `${before}${padLeft}${token}${padRight}${after}`;
      emitFormulaUpdate(nextExpr);
      requestAnimationFrame(() => {
        const nextPos = before.length + padLeft.length + token.length + padRight.length;
        input.focus();
        input.setSelectionRange(nextPos, nextPos);
      });
      return;
    }
    const trimmedEnd = raw.trimEnd();
    emitFormulaUpdate(trimmedEnd ? `${trimmedEnd} ${token}` : token);
  };

  const evalResult = evaluateNumberFormula(
    formula ?? '',
    scopedVariables,
    numericParameters,
  );

  return (
    <div className="p-2 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] space-y-2">
      {/* Step 1: Pick Properties / Parameters */}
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
            minWidth={236}
            estimatedHeight={280}
            onClose={() => setVarsOpen(false)}
          >
            {/* Separated Property vs Parameter top tabs */}
            <div className="p-1.5 border-b border-[#F1F5F9] space-y-1.5 shrink-0">
              <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setPickerTab('property')}
                  className={`py-1 px-2 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    pickerTab === 'property'
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-[#64748B] hover:text-[#14244B]'
                  }`}
                >
                  <span>{lang === 'zh' ? 'Property 属性' : 'Property'}</span>
                  <span className="font-mono text-[9.5px] opacity-75">
                    {eligibleVariables.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTab('parameter')}
                  className={`py-1 px-2 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    pickerTab === 'parameter'
                      ? 'bg-white text-[#4338CA] shadow-xs'
                      : 'text-[#64748B] hover:text-[#14244B]'
                  }`}
                >
                  <span>{lang === 'zh' ? 'Parameter 参数' : 'Parameter'}</span>
                  <span className="font-mono text-[9.5px] opacity-75">
                    {numericParameters.length}
                  </span>
                </button>
              </div>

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
                  placeholder={
                    pickerTab === 'property'
                      ? b.propSearchPh
                      : lang === 'zh'
                        ? '搜索关联卡片参数...'
                        : 'Search connected parameters...'
                  }
                  className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#4E9AE3]"
                />
              </div>
            </div>

            <div className="max-h-48 overflow-y-auto p-1 space-y-0.5">
              {pickerTab === 'property' ? (
                propertyGroups.length === 0 ? (
                  <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8]">
                    {b.assetNoMatch}
                  </div>
                ) : (
                  propertyGroups.map((group) => (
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
                              <Check
                                className="w-3.5 h-3.5 text-[#2563EB] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))
                )
              ) : filteredParamItems.length === 0 ? (
                <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8] leading-snug">
                  {numericParameters.length === 0
                    ? lang === 'zh'
                      ? '当前 Group 或相连卡片暂无可用参数'
                      : 'No parameters in current group or connected cards'
                    : b.assetNoMatch}
                </div>
              ) : (
                filteredParamItems.map((item) => {
                  const checked = selectedKeys.includes(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleSelectedKey(item.key)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                        checked ? 'bg-[#EEF2FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold font-mono text-[#312E81] truncate">
                          {item.label}
                        </span>
                        <span className="block text-[10px] text-[#64748B] truncate">
                          = {item.badge}
                        </span>
                      </span>
                      {checked && (
                        <Check
                          className="w-3.5 h-3.5 text-[#4338CA] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {pickerTab === 'property' && onOpenNewPropertyModal && (
              <div className="border-t border-[#E2E8F0] p-1 bg-[#F8FAFC] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setVarsOpen(false);
                    onOpenNewPropertyModal((entry) => {
                      if (
                        (entry.variable.type === 'number' ||
                          entry.variable.type === 'timer') &&
                        !selectedKeys.includes(entry.fullKey)
                      ) {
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

        {selectedKeys.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {selectedKeys.map((key) => {
              const isParam =
                paramKeySet.has(key.toLowerCase()) &&
                !eligibleVariables.some(
                  (v) => v.fullKey.toLowerCase() === key.toLowerCase(),
                );
              return (
                <span
                  key={key}
                  className={`inline-flex items-center rounded border text-[10px] font-mono overflow-hidden ${
                    isParam
                      ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#312E81]'
                      : 'bg-white border-[#CBD5E1] text-[#14244B]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => insertToken(key)}
                    title={lang === 'zh' ? '点击插入公式' : 'Click to insert'}
                    className={`px-1.5 py-0.5 transition-colors cursor-pointer ${
                      isParam
                        ? 'hover:bg-[#E0E7FF] hover:text-[#4338CA]'
                        : 'hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                    }`}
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
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2: Unified `fx ▾` Formula Input + Live Preview */}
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
            value={formula}
            onChange={(e) => emitFormulaUpdate(e.target.value)}
            placeholder={b.propFormulaPh}
            className="flex-1 min-w-0 px-2 py-1 font-mono text-[11px] font-medium text-[#14244B] bg-white border border-[#CBD5E1] rounded-r-md focus:outline-none focus:border-[#4E9AE3]"
          />

          <CardDropdownPortal
            open={fxOpen}
            anchorRef={fxRef}
            width={200}
            estimatedHeight={110}
            className="p-2 space-y-1.5"
            onClose={() => setFxOpen(false)}
          >
            <div className="text-[10px] font-semibold text-[#64748B]">
              {b.propFormulaOps}
            </div>
            <div className="flex flex-wrap gap-1">
              {NUMBER_OPS.map((opTok) => (
                <button
                  key={opTok}
                  type="button"
                  onClick={() => {
                    insertToken(opTok);
                    setFxOpen(false);
                  }}
                  className="px-2 py-1 rounded-md bg-[#F8FAFC] hover:bg-[#14244B] hover:text-white border border-[#E2E8F0] font-mono text-[11px] font-bold text-[#14244B] transition-colors cursor-pointer"
                >
                  {opTok}
                </button>
              ))}
            </div>
          </CardDropdownPortal>
        </div>

        {(formula ?? '').trim() && (
          <div
            className={`text-[10px] font-mono px-2 py-0.5 rounded flex items-center justify-between gap-2 ${
              evalResult.ok
                ? 'bg-[#ECFDF5] text-[#047857]'
                : 'bg-[#FEF2F2] text-[#DC2626]'
            }`}
          >
            <span>{evalResult.ok ? b.propFormulaValid : b.propFormulaInvalid}</span>
            {evalResult.ok && typeof evalResult.value === 'number' && (
              <span className="font-bold tabular-nums">
                = {Math.round(evalResult.value * 100) / 100}
                {unit ? ` ${unit}` : ''}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
