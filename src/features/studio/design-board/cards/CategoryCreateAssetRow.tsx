import { useMemo, useState } from 'react';
import {
  AppWindow,
  ChevronDown,
  Gamepad2,
  Gauge,
  Plus,
  Type,
} from 'lucide-react';
import {
  GAME_UI_FOLDER_IDS,
  INTERFACE_FONT_MAP,
  getGameUiFolderRole,
  type AssetCategoryId,
  type AssetItem,
} from '../../asset-library/assetLibraryModel';
import type { Language } from '../../../../shared/i18n';

export function getAssetCategoryAddLabel(
  categoryId: AssetCategoryId,
  lang: Language,
): string {
  const isZh = lang === 'zh';
  switch (categoryId) {
    case 'characters':
      return isZh ? '新增角色' : 'New Character';
    case 'objects':
      return isZh ? '新增物品' : 'New Object';
    case 'backgrounds':
      return isZh ? '新增场景' : 'New Scene';
    case 'interface':
      return isZh ? '新增界面' : 'New Game UI';
    case 'effects':
      return isZh ? '新增特效' : 'New Effect';
  }
}

export function getAssetItemSubtitle(asset: AssetItem, lang: Language): string {
  const isZh = lang === 'zh';
  if (asset.categoryId === 'interface') {
    if (asset.interfaceMode === 'text' && asset.typography) {
      const fontInfo = INTERFACE_FONT_MAP[asset.typography.fontId];
      const fontLabel = fontInfo ? (isZh ? fontInfo.labelZh : fontInfo.labelEn) : '';
      return fontLabel
        ? `${fontLabel} · ${asset.typography.fontSize}px`
        : `${asset.typography.fontSize}px`;
    }
    const role = getGameUiFolderRole(asset.folderId);
    if (role === 'panels') return isZh ? '面板与窗口' : 'Panels & Windows';
    if (role === 'indicators') return isZh ? '数值指示器' : 'Indicator';
    if (role === 'controls') return isZh ? '交互控件' : 'Control';
    return isZh ? '游戏界面' : 'Game UI';
  }
  const count = asset.states.length;
  if (count > 1) {
    return isZh ? `${count} 个状态` : `${count} states`;
  }
  const activeState =
    asset.states.find((s) => s.id === asset.activeStateId) ?? asset.states[0];
  return activeState?.name || (isZh ? '默认状态' : 'Default');
}

interface CategoryCreateAssetRowProps {
  lang: Language;
  categoryId: AssetCategoryId;
  onCreate: (categoryId: AssetCategoryId, folderId?: string) => void;
  withBottomBorder?: boolean;
}

export function CategoryCreateAssetRow({
  lang,
  categoryId,
  onCreate,
  withBottomBorder = true,
}: CategoryCreateAssetRowProps) {
  const isZh = lang === 'zh';
  const [uiSubtypeOpen, setUiSubtypeOpen] = useState(false);

  const gameUiSubtypes = useMemo(
    () => [
      {
        folderId: GAME_UI_FOLDER_IDS.text,
        label: isZh ? '文本' : 'Text',
        hint: isZh ? '标题、得分、对话文字' : 'Titles, scores, labels',
        Icon: Type,
      },
      {
        folderId: GAME_UI_FOLDER_IDS.indicators,
        label: isZh ? '指示器' : 'Indicators',
        hint: isZh ? '血条、能量条、心形计数' : 'Bars, hearts, counters',
        Icon: Gauge,
      },
      {
        folderId: GAME_UI_FOLDER_IDS.controls,
        label: isZh ? '控件' : 'Controls',
        hint: isZh ? '按钮、摇杆、交互键' : 'Buttons, switches, pads',
        Icon: Gamepad2,
      },
      {
        folderId: GAME_UI_FOLDER_IDS.panels,
        label: isZh ? '面板与窗口' : 'Panels & Windows',
        hint: isZh ? '弹窗、对话框、信息板' : 'Popups, dialogs, HUD boxes',
        Icon: AppWindow,
      },
    ],
    [isZh],
  );

  const addLabel = getAssetCategoryAddLabel(categoryId, lang);

  return (
    <div
      className={`pt-0.5 pb-1 ${
        withBottomBorder ? 'border-b border-[#F1F5F9] last:border-b-0' : ''
      }`}
    >
      {categoryId === 'interface' ? (
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setUiSubtypeOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{addLabel}</span>
            </span>
            <ChevronDown
              className={`w-3 h-3 text-[#2563EB] transition-transform ${
                uiSubtypeOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>
          {uiSubtypeOpen && (
            <div className="mx-1 p-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-0.5">
              <div className="px-2 py-0.5 text-[9.5px] font-semibold text-[#64748B]">
                {isZh ? '选择界面类型' : 'Choose Game UI type'}
              </div>
              {gameUiSubtypes.map(({ folderId, label, hint, Icon }) => (
                <button
                  key={folderId}
                  type="button"
                  onClick={() => {
                    setUiSubtypeOpen(false);
                    onCreate('interface', folderId);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left hover:bg-[#F0F7FF] transition-colors cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-md bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0 text-[#475569]">
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                      {label}
                    </span>
                    <span className="block text-[9.5px] text-[#64748B] truncate">
                      {hint}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onCreate(categoryId)}
          className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{addLabel}</span>
        </button>
      )}
    </div>
  );
}
