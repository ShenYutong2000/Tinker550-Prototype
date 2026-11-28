import { Plus, Trash2 } from 'lucide-react';
import { COPY, type Language } from '../../../../shared/i18n';
import {
  evaluateNumberFormula,
  type NumericFormulaSymbol,
  type ScopedStateVariable,
} from '../../properties/stateModel';
import { createParameterId, type CardParameterItem } from '../studioModel';
import { NumericFormulaInput } from './NumericFormulaInput';

interface RelatedParametersEditorProps {
  lang: Language;
  parameters: CardParameterItem[];
  isOptional?: boolean;
  addLabel?: string;
  defaultParamName?: string;
  /** Optional predicate: returns true when a parameter still holds its unmodified original value (renders muted gray) */
  isParamUnchanged?: (param: CardParameterItem) => boolean;
  scopedVariables?: ScopedStateVariable[];
  numericParameters?: NumericFormulaSymbol[];
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
  onChange: (next: CardParameterItem[]) => void;
}

export function RelatedParametersEditor({
  lang,
  parameters,
  isOptional = false,
  addLabel,
  defaultParamName,
  isParamUnchanged,
  scopedVariables = [],
  numericParameters = [],
  onOpenNewPropertyModal,
  onChange,
}: RelatedParametersEditorProps) {
  const b = COPY[lang].studio.board;

  const updateParam = (id: string, patch: Partial<CardParameterItem>) => {
    onChange(parameters.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removeParam = (id: string) => {
    onChange(parameters.filter((p) => p.id !== id));
  };

  const addParam = () => {
    const newItem: CardParameterItem = {
      id: createParameterId(),
      name: defaultParamName ?? (lang === 'zh' ? '新参数' : 'Parameter'),
      value: 1,
      valueMode: 'value',
      unit: '',
      min: 0,
      max: 100,
      step: 1,
    };
    onChange([...parameters, newItem]);
  };

  return (
    <div onPointerDown={(e) => e.stopPropagation()} className="space-y-2">
      {parameters.length === 0 ? (
        <p className="text-[11px] text-[#64748B] leading-snug">
          {isOptional ? b.paramEmptyOptional : b.waitingForText}
        </p>
      ) : (
        <div className="space-y-2">
          {parameters.map((param) => {
            const isFormula = param.valueMode === 'formula';
            const min = typeof param.min === 'number' ? param.min : 0;
            const max = typeof param.max === 'number' ? param.max : Math.max(20, param.value * 2);
            const step = typeof param.step === 'number' && param.step > 0 ? param.step : 1;
            const sliderVal = Math.max(
              min,
              Math.min(max, Number.isFinite(param.value) ? param.value : 0),
            );
            const unchanged = !isFormula && isParamUnchanged ? isParamUnchanged(param) : false;

            const formulaPreview = isFormula
              ? evaluateNumberFormula(
                  param.formula ?? '',
                  scopedVariables,
                  numericParameters,
                )
              : null;

            return (
              <div
                key={param.id}
                className="space-y-1.5 pb-1.5 border-b border-black/5 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={param.name}
                    onChange={(e) => updateParam(param.id, { name: e.target.value })}
                    placeholder={b.paramNamePh}
                    aria-label={b.paramNamePh}
                    className={`flex-1 min-w-0 px-2 py-1 text-[11px] font-medium bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#4E9AE3] ${
                      unchanged ? 'text-[#94A3B8]' : 'text-[#14244B]'
                    }`}
                  />
                  <label className="inline-flex items-center gap-1 text-[10px] text-slate-600" title={lang === "zh" ? "允许在舞台为单个实例设置数值" : "Allow per-instance values on the stage"}>
                    <input type="checkbox" checked={Boolean(param.exposeOnStage)} onChange={event => updateParam(param.id, { exposeOnStage: event.target.checked })} />
                    {lang === "zh" ? "舞台可调" : "Expose on stage"}
                  </label>

                  {/* Unified `fx` Formula Mode Toggle — placed on the LEFT of the value input */}
                  <div className="inline-flex items-stretch shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (isFormula) {
                          const resolvedVal =
                            formulaPreview?.ok && typeof formulaPreview.value === 'number'
                              ? Math.round(formulaPreview.value * 1000) / 1000
                              : param.value;
                          updateParam(param.id, {
                            valueMode: 'value',
                            value: resolvedVal,
                          });
                        } else {
                          updateParam(param.id, {
                            valueMode: 'formula',
                            formula:
                              param.formula?.trim() ||
                              String(Number.isFinite(param.value) ? param.value : 0),
                          });
                        }
                      }}
                      title={
                        lang === 'zh'
                          ? isFormula
                            ? '切回直接输入数值'
                            : '使用 fx 公式（可引用属性与参数）'
                          : isFormula
                            ? 'Switch to plain number'
                            : 'Use fx formula (properties & parameters)'
                      }
                      aria-pressed={isFormula}
                      className={`px-1.5 py-1 rounded-l-md border border-r-0 font-serif italic text-[11px] font-bold leading-none transition-colors shrink-0 cursor-pointer ${
                        isFormula
                          ? 'bg-[#14244B] border-[#14244B] text-white'
                          : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569] hover:text-[#14244B] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      fx
                    </button>

                    {!isFormula ? (
                      <input
                        type="number"
                        step="any"
                        value={Number.isFinite(param.value) ? param.value : 0}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          updateParam(param.id, { value: Number.isFinite(v) ? v : 0 });
                        }}
                        aria-label={param.name}
                        className={`w-16 px-1.5 py-1 text-right font-mono tabular-nums text-[11px] font-semibold bg-white border border-[#CBD5E1] rounded-r-md focus:outline-none focus:border-[#4E9AE3] ${
                          unchanged ? 'text-[#94A3B8]' : 'text-[#14244B]'
                        }`}
                      />
                    ) : (
                      <span className="w-16 px-1.5 py-1 text-right font-mono tabular-nums text-[11px] font-semibold bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE] rounded-r-md truncate">
                        {formulaPreview?.ok && typeof formulaPreview.value === 'number'
                          ? Math.round(formulaPreview.value * 100) / 100
                          : 'fx'}
                      </span>
                    )}
                  </div>

                  <input
                    type="text"
                    value={param.unit ?? ''}
                    onChange={(e) => updateParam(param.id, { unit: e.target.value })}
                    placeholder={b.paramUnitPh}
                    aria-label={b.paramUnitPh}
                    className={`w-12 px-1.5 py-1 text-[10px] bg-white border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#4E9AE3] ${
                      unchanged ? 'text-[#94A3B8]' : 'text-[#64748B]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => removeParam(param.id)}
                    aria-label={`Remove ${param.name}`}
                    className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>

                {isFormula ? (
                  <NumericFormulaInput
                    lang={lang}
                    formula={param.formula ?? ''}
                    formulaVariableIds={param.formulaVariableIds}
                    scopedVariables={scopedVariables}
                    numericParameters={numericParameters}
                    unit={param.unit}
                    onChange={(patch) =>
                      updateParam(param.id, {
                        ...(patch.formula !== undefined ? { formula: patch.formula } : {}),
                        ...(patch.formulaVariableIds !== undefined
                          ? { formulaVariableIds: patch.formulaVariableIds }
                          : {}),
                        ...(patch.evaluatedValue !== undefined
                          ? { value: patch.evaluatedValue }
                          : {}),
                      })
                    }
                    onOpenNewPropertyModal={onOpenNewPropertyModal}
                  />
                ) : (
                  /* Tactile range slider synced with number input */
                  <div className="flex items-center gap-2 px-0.5">
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={sliderVal}
                      onChange={(e) => updateParam(param.id, { value: Number(e.target.value) })}
                      aria-label={`${param.name} slider`}
                      className={`flex-1 h-1.5 cursor-pointer ${
                        unchanged ? 'accent-[#94A3B8]' : 'accent-[#14244B]'
                      }`}
                    />
                    <span
                      className={`font-mono tabular-nums text-[10px] shrink-0 ${
                        unchanged ? 'text-[#94A3B8]' : 'text-[#64748B]'
                      }`}
                    >
                      {param.value}
                      {param.unit ? ` ${param.unit}` : ''}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={addParam}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-[#334155] hover:text-[#14244B] hover:bg-black/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Plus className="w-3 h-3" aria-hidden="true" />
        <span>{addLabel ?? b.paramAdd}</span>
      </button>
    </div>
  );
}
