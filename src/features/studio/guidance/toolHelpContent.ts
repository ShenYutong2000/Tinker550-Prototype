import type { Language } from '../../../shared/i18n';

export type ToolHelpTopicId =
  | 'assets'
  | 'directory'
  | 'play'
  | 'edit-stage';

export interface ToolHelpTooltip {
  id: ToolHelpTopicId;
  title: string;
  desc: string;
}

const TOOL_HELP_TOOLTIPS: Record<Language, Record<ToolHelpTopicId, ToolHelpTooltip>> = {
  zh: {
    assets: {
      id: 'assets',
      title: '我的素材 (My Game Assets)',
      desc: '存放游戏里的所有角色、物品、背景、界面与特效。点上方按钮新建或添加内置素材，绑定到卡片或直接拖进右侧舞台即可使用。',
    },
    directory: {
      id: 'directory',
      title: '目录 (Directory)',
      desc: '集中查看并管理画板上的分组机制和游戏属性（如分数、生命值、计时器），支持在试玩时实时调参并一键应用回初始值。',
    },
    play: {
      id: 'play',
      title: '试玩 (Play)',
      desc: '实时预览并运行你的游戏设计。点击 Play 即可按画板规则试玩，随时暂停点选舞台物体排查条件，或在上方实时调整属性。',
    },
    'edit-stage': {
      id: 'edit-stage',
      title: '编辑舞台 (Edit Stage)',
      desc: '在 2D 关卡画布上直观摆放与调整场景。从左侧拖入素材，直接移动、缩放、旋转、调整碰撞盒，或编辑多层背景与地图大小。',
    },
  },
  en: {
    assets: {
      id: 'assets',
      title: 'My Game Assets',
      desc: 'Your library for characters, objects, backgrounds, UI, and effects. Create or add built-in assets above, then bind them to cards or drag them onto the stage.',
    },
    directory: {
      id: 'directory',
      title: 'Directory',
      desc: 'View and manage all board Groups and dynamic game Properties (Score, HP, timers, switches) in one place, and tweak values live during Play.',
    },
    play: {
      id: 'play',
      title: 'Play',
      desc: 'Preview and run your game rules live. Hit Play to test your board, pause anytime to click objects and inspect conditions, or adjust properties above.',
    },
    'edit-stage': {
      id: 'edit-stage',
      title: 'Edit Stage',
      desc: 'Arrange your 2D level directly on canvas. Drag assets in from the left to move, resize, rotate, adjust collision bounds, or layer backgrounds.',
    },
  },
};

export function getToolHelpTooltip(topic: ToolHelpTopicId, lang: Language): ToolHelpTooltip {
  return TOOL_HELP_TOOLTIPS[lang][topic];
}
