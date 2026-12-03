export type ThemeId =
  | 'notes-dark'
  | 'notes-light'
  | 'catppuccin-mocha'
  | 'tokyo-night'
  | 'gruvbox-dark'
  | 'github-dark'
  | 'dracula'
  | 'nord'
  | 'monokai'
  | 'github-light'
  | 'solarized-light';

export type ThemeCategory = 'notes' | 'dark' | 'light';

export interface ThemeUIPalette {
  bgApp: string;
  bgSurface: string;
  bgElevated: string;
  bgConsole: string;
  bgInset: string;
  bgHover: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  themeColorMeta: string;
}

export interface ThemeSyntaxPalette {
  keyword: string;
  controlKeyword?: string;
  type: string;
  fn: string;
  namespace?: string;
  string: string;
  number: string;
  bool?: string;
  comment: string;
  meta: string;
  operator: string;
  punctuation?: string;
  variable: string;
  gutterBg: string;
  gutterText: string;
  gutterBorder: string;
  activeLine: string;
  activeGutter: string;
  activeGutterText: string;
  cursor: string;
  selection: string;
  bracketBg: string;
  bracketOutline: string;
  searchMatch: string;
}

export interface AppTheme {
  id: ThemeId;
  name: string;
  description: string;
  mode: 'dark' | 'light';
  category: ThemeCategory;
  preferUprightComments?: boolean;
  swatches: [string, string, string];
  ui: ThemeUIPalette;
  syntax: ThemeSyntaxPalette;
}

export const APP_THEMES: AppTheme[] = [
  {
    id: 'notes-dark',
    name: 'Конспект Dark',
    description: 'Разноцветный код и яркие заметки //',
    mode: 'dark',
    category: 'notes',
    preferUprightComments: true,
    swatches: ['#121521', '#FF6B9D', '#FDE68A'],
    ui: {
      bgApp: '#121521',
      bgSurface: '#181C2B',
      bgElevated: '#1F2538',
      bgConsole: '#10131E',
      bgInset: '#0E111B',
      bgHover: '#283047',
      border: '#272F45',
      borderStrong: '#384361',
      textPrimary: '#F1F5F9',
      textSecondary: '#9CA8C2',
      textMuted: '#6F7C99',
      accent: '#38BDF8',
      accentHover: '#0EA5E9',
      accentSoft: 'rgba(56, 189, 248, 0.16)',
      themeColorMeta: '#181C2B',
    },
    syntax: {
      keyword: '#C084FC',
      controlKeyword: '#FF6B9D',
      type: '#FBBF24',
      fn: '#38BDF8',
      namespace: '#2DD4BF',
      string: '#4ADE80',
      number: '#FB923C',
      bool: '#F472B6',
      comment: '#FDE68A',
      meta: '#818CF8',
      operator: '#22D3EE',
      punctuation: '#94A3B8',
      variable: '#F1F5F9',
      gutterBg: '#121521',
      gutterText: '#556280',
      gutterBorder: '#232B40',
      activeLine: 'rgba(56, 189, 248, 0.08)',
      activeGutter: 'rgba(56, 189, 248, 0.11)',
      activeGutterText: '#E2E8F0',
      cursor: '#38BDF8',
      selection: 'rgba(56, 189, 248, 0.25)',
      bracketBg: 'rgba(251, 191, 36, 0.22)',
      bracketOutline: 'rgba(251, 191, 36, 0.55)',
      searchMatch: 'rgba(253, 230, 138, 0.28)',
    },
  },
  {
    id: 'notes-light',
    name: 'Конспект Light',
    description: 'Светлая тетрадь с цветным синтаксисом',
    mode: 'light',
    category: 'notes',
    preferUprightComments: true,
    swatches: ['#FCFBF7', '#BE123C', '#0F766E'],
    ui: {
      bgApp: '#FCFBF7',
      bgSurface: '#F3EFE6',
      bgElevated: '#FFFFFF',
      bgConsole: '#F8F5EE',
      bgInset: '#EBE5D8',
      bgHover: '#EAE3D4',
      border: '#DFD7C6',
      borderStrong: '#CCC1AC',
      textPrimary: '#1E2430',
      textSecondary: '#555F70',
      textMuted: '#737D8F',
      accent: '#2563EB',
      accentHover: '#1D4ED8',
      accentSoft: 'rgba(37, 99, 235, 0.12)',
      themeColorMeta: '#F3EFE6',
    },
    syntax: {
      keyword: '#7C3AED',
      controlKeyword: '#BE123C',
      type: '#0F766E',
      fn: '#1D4ED8',
      namespace: '#0369A1',
      string: '#15803D',
      number: '#C2410C',
      bool: '#A21CAF',
      comment: '#854D0E',
      meta: '#6D28D9',
      operator: '#0284C7',
      punctuation: '#475569',
      variable: '#1E293B',
      gutterBg: '#FCFBF7',
      gutterText: '#948B7B',
      gutterBorder: '#E7E0D1',
      activeLine: 'rgba(37, 99, 235, 0.06)',
      activeGutter: 'rgba(37, 99, 235, 0.08)',
      activeGutterText: '#1E293B',
      cursor: '#2563EB',
      selection: 'rgba(37, 99, 235, 0.16)',
      bracketBg: 'rgba(15, 118, 110, 0.16)',
      bracketOutline: 'rgba(15, 118, 110, 0.45)',
      searchMatch: 'rgba(217, 119, 6, 0.25)',
    },
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    description: 'Топ Reddit: пастельная многоцветная',
    mode: 'dark',
    category: 'dark',
    swatches: ['#1E1E2E', '#CBA6F7', '#F9E2AF'],
    ui: {
      bgApp: '#1E1E2E',
      bgSurface: '#181825',
      bgElevated: '#26263A',
      bgConsole: '#1B1B29',
      bgInset: '#141420',
      bgHover: '#313244',
      border: '#313244',
      borderStrong: '#45475A',
      textPrimary: '#CDD6F4',
      textSecondary: '#A6ADC8',
      textMuted: '#7F849C',
      accent: '#89B4FA',
      accentHover: '#74A5F7',
      accentSoft: 'rgba(137, 180, 250, 0.18)',
      themeColorMeta: '#181825',
    },
    syntax: {
      keyword: '#F5C2E7',
      controlKeyword: '#CBA6F7',
      type: '#F9E2AF',
      fn: '#89B4FA',
      namespace: '#94E2D5',
      string: '#A6E3A1',
      number: '#FAB387',
      bool: '#F38BA8',
      comment: '#9399B2',
      meta: '#F38BA8',
      operator: '#89DCEB',
      punctuation: '#9399B2',
      variable: '#CDD6F4',
      gutterBg: '#1E1E2E',
      gutterText: '#6C7086',
      gutterBorder: '#2C2D40',
      activeLine: 'rgba(137, 180, 250, 0.08)',
      activeGutter: 'rgba(137, 180, 250, 0.11)',
      activeGutterText: '#CDD6F4',
      cursor: '#F5E0DC',
      selection: 'rgba(137, 180, 250, 0.26)',
      bracketBg: 'rgba(203, 166, 247, 0.22)',
      bracketOutline: 'rgba(203, 166, 247, 0.5)',
      searchMatch: 'rgba(249, 226, 175, 0.28)',
    },
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    description: 'Топ Reddit: неоново-чёткие токены',
    mode: 'dark',
    category: 'dark',
    swatches: ['#1A1B26', '#BB9AF7', '#7AA2F7'],
    ui: {
      bgApp: '#1A1B26',
      bgSurface: '#16161E',
      bgElevated: '#24283B',
      bgConsole: '#171822',
      bgInset: '#13141C',
      bgHover: '#292E42',
      border: '#292E42',
      borderStrong: '#3B4261',
      textPrimary: '#C0CAF5',
      textSecondary: '#9AA5CE',
      textMuted: '#6D769C',
      accent: '#7AA2F7',
      accentHover: '#5F8FF5',
      accentSoft: 'rgba(122, 162, 247, 0.18)',
      themeColorMeta: '#16161E',
    },
    syntax: {
      keyword: '#F7768E',
      controlKeyword: '#BB9AF7',
      type: '#2AC3DE',
      fn: '#7AA2F7',
      namespace: '#73DACA',
      string: '#9ECE6A',
      number: '#FF9E64',
      bool: '#FF9E64',
      comment: '#7982A9',
      meta: '#7DCFFF',
      operator: '#89DDFF',
      punctuation: '#89DDFF',
      variable: '#C0CAF5',
      gutterBg: '#1A1B26',
      gutterText: '#565F89',
      gutterBorder: '#24283B',
      activeLine: 'rgba(122, 162, 247, 0.08)',
      activeGutter: 'rgba(122, 162, 247, 0.12)',
      activeGutterText: '#C0CAF5',
      cursor: '#C0CAF5',
      selection: 'rgba(122, 162, 247, 0.26)',
      bracketBg: 'rgba(42, 195, 222, 0.22)',
      bracketOutline: 'rgba(42, 195, 222, 0.55)',
      searchMatch: 'rgba(224, 175, 104, 0.3)',
    },
  },
  {
    id: 'gruvbox-dark',
    name: 'Gruvbox Dark',
    description: 'Тёплая ретро-палитра с ярким кодом',
    mode: 'dark',
    category: 'dark',
    swatches: ['#282828', '#FABD2F', '#FB4934'],
    ui: {
      bgApp: '#282828',
      bgSurface: '#1D2021',
      bgElevated: '#32302F',
      bgConsole: '#242424',
      bgInset: '#1B1D1E',
      bgHover: '#3C3836',
      border: '#3C3836',
      borderStrong: '#504945',
      textPrimary: '#EBDBB2',
      textSecondary: '#BDAE93',
      textMuted: '#928374',
      accent: '#D79921',
      accentHover: '#B57614',
      accentSoft: 'rgba(250, 189, 47, 0.18)',
      themeColorMeta: '#1D2021',
    },
    syntax: {
      keyword: '#FE8019',
      controlKeyword: '#FB4934',
      type: '#FABD2F',
      fn: '#83A598',
      namespace: '#8EC07C',
      string: '#B8BB26',
      number: '#D3869B',
      bool: '#D3869B',
      comment: '#A89984',
      meta: '#8EC07C',
      operator: '#FE8019',
      punctuation: '#D5C4A1',
      variable: '#EBDBB2',
      gutterBg: '#282828',
      gutterText: '#7C6F64',
      gutterBorder: '#3C3836',
      activeLine: 'rgba(250, 189, 47, 0.08)',
      activeGutter: 'rgba(250, 189, 47, 0.12)',
      activeGutterText: '#EBDBB2',
      cursor: '#EBDBB2',
      selection: 'rgba(215, 153, 33, 0.28)',
      bracketBg: 'rgba(142, 192, 124, 0.24)',
      bracketOutline: 'rgba(142, 192, 124, 0.55)',
      searchMatch: 'rgba(250, 189, 47, 0.3)',
    },
  },
  {
    id: 'github-dark',
    name: 'GitHub Dark',
    description: 'Классическая тёмная',
    mode: 'dark',
    category: 'dark',
    swatches: ['#0D1117', '#3B82F6', '#FF7B72'],
    ui: {
      bgApp: '#0D1117',
      bgSurface: '#141922',
      bgElevated: '#181F2B',
      bgConsole: '#0D1117',
      bgInset: '#0D1117',
      bgHover: '#202938',
      border: '#232B38',
      borderStrong: '#2D3748',
      textPrimary: '#E6EDF3',
      textSecondary: '#8B95A5',
      textMuted: '#6E7A8A',
      accent: '#2563EB',
      accentHover: '#1D4ED8',
      accentSoft: 'rgba(59, 130, 246, 0.16)',
      themeColorMeta: '#0D1117',
    },
    syntax: {
      keyword: '#FF7B72',
      controlKeyword: '#F47067',
      type: '#FFA657',
      fn: '#D2A8FF',
      namespace: '#79C0FF',
      string: '#A5D6FF',
      number: '#79C0FF',
      bool: '#56D364',
      comment: '#7D8590',
      meta: '#79C0FF',
      operator: '#58A6FF',
      punctuation: '#C9D1D9',
      variable: '#E6EDF3',
      gutterBg: '#0D1117',
      gutterText: '#4B5565',
      gutterBorder: '#1E2530',
      activeLine: 'rgba(56, 139, 253, 0.07)',
      activeGutter: 'rgba(56, 139, 253, 0.09)',
      activeGutterText: '#C9D1D9',
      cursor: '#60A5FA',
      selection: 'rgba(59, 130, 246, 0.28)',
      bracketBg: 'rgba(59, 130, 246, 0.24)',
      bracketOutline: 'rgba(96, 165, 250, 0.5)',
      searchMatch: 'rgba(245, 158, 11, 0.28)',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    description: 'Насыщенная фиолетовая',
    mode: 'dark',
    category: 'dark',
    swatches: ['#282A36', '#BD93F9', '#FF79C6'],
    ui: {
      bgApp: '#282A36',
      bgSurface: '#21222C',
      bgElevated: '#2D303E',
      bgConsole: '#242632',
      bgInset: '#1E1F29',
      bgHover: '#383B4D',
      border: '#383B4E',
      borderStrong: '#4A4E69',
      textPrimary: '#F8F8F2',
      textSecondary: '#A8B0C8',
      textMuted: '#7E87A3',
      accent: '#8B5CF6',
      accentHover: '#7C3AED',
      accentSoft: 'rgba(189, 147, 249, 0.18)',
      themeColorMeta: '#21222C',
    },
    syntax: {
      keyword: '#FF79C6',
      controlKeyword: '#FF79C6',
      type: '#8BE9FD',
      fn: '#50FA7B',
      namespace: '#FFB86C',
      string: '#F1FA8C',
      number: '#BD93F9',
      bool: '#BD93F9',
      comment: '#6272A4',
      meta: '#FF79C6',
      operator: '#FF79C6',
      punctuation: '#F8F8F2',
      variable: '#F8F8F2',
      gutterBg: '#282A36',
      gutterText: '#6272A4',
      gutterBorder: '#343746',
      activeLine: 'rgba(68, 71, 90, 0.45)',
      activeGutter: 'rgba(68, 71, 90, 0.55)',
      activeGutterText: '#F8F8F2',
      cursor: '#F8F8F2',
      selection: 'rgba(189, 147, 249, 0.28)',
      bracketBg: 'rgba(139, 233, 253, 0.2)',
      bracketOutline: 'rgba(139, 233, 253, 0.55)',
      searchMatch: 'rgba(255, 184, 108, 0.3)',
    },
  },
  {
    id: 'monokai',
    name: 'Monokai',
    description: 'Сочная контрастная классика',
    mode: 'dark',
    category: 'dark',
    swatches: ['#272822', '#A6E22E', '#F92672'],
    ui: {
      bgApp: '#272822',
      bgSurface: '#1F201B',
      bgElevated: '#2E2F28',
      bgConsole: '#23241E',
      bgInset: '#1B1C17',
      bgHover: '#3A3B32',
      border: '#3B3C32',
      borderStrong: '#4D4E42',
      textPrimary: '#F8F8F2',
      textSecondary: '#B3B1A1',
      textMuted: '#888676',
      accent: '#E07A1F',
      accentHover: '#C86814',
      accentSoft: 'rgba(253, 151, 31, 0.18)',
      themeColorMeta: '#1F201B',
    },
    syntax: {
      keyword: '#FD971F',
      controlKeyword: '#F92672',
      type: '#66D9EF',
      fn: '#A6E22E',
      namespace: '#FD971F',
      string: '#E6DB74',
      number: '#AE81FF',
      bool: '#AE81FF',
      comment: '#75715E',
      meta: '#F92672',
      operator: '#F92672',
      punctuation: '#F8F8F2',
      variable: '#F8F8F2',
      gutterBg: '#272822',
      gutterText: '#75715E',
      gutterBorder: '#383930',
      activeLine: 'rgba(73, 72, 62, 0.45)',
      activeGutter: 'rgba(73, 72, 62, 0.55)',
      activeGutterText: '#E6E6DF',
      cursor: '#F8F8F0',
      selection: 'rgba(253, 151, 31, 0.26)',
      bracketBg: 'rgba(166, 226, 46, 0.2)',
      bracketOutline: 'rgba(166, 226, 46, 0.5)',
      searchMatch: 'rgba(230, 219, 116, 0.3)',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    description: 'Спокойная арктическая',
    mode: 'dark',
    category: 'dark',
    swatches: ['#2E3440', '#88C0D0', '#81A1C1'],
    ui: {
      bgApp: '#2E3440',
      bgSurface: '#272C36',
      bgElevated: '#353C4A',
      bgConsole: '#2A303B',
      bgInset: '#242933',
      bgHover: '#3E4757',
      border: '#3B4252',
      borderStrong: '#4C566A',
      textPrimary: '#ECEFF4',
      textSecondary: '#B0BACB',
      textMuted: '#818C9E',
      accent: '#5E81AC',
      accentHover: '#4F7098',
      accentSoft: 'rgba(136, 192, 208, 0.16)',
      themeColorMeta: '#272C36',
    },
    syntax: {
      keyword: '#81A1C1',
      controlKeyword: '#B48EAD',
      type: '#8FBCBB',
      fn: '#88C0D0',
      namespace: '#EBCB8B',
      string: '#A3BE8C',
      number: '#D08770',
      bool: '#B48EAD',
      comment: '#616E88',
      meta: '#5E81AC',
      operator: '#81A1C1',
      punctuation: '#D8DEE9',
      variable: '#D8DEE9',
      gutterBg: '#2E3440',
      gutterText: '#616E88',
      gutterBorder: '#3B4252',
      activeLine: 'rgba(67, 76, 94, 0.42)',
      activeGutter: 'rgba(67, 76, 94, 0.55)',
      activeGutterText: '#D8DEE9',
      cursor: '#88C0D0',
      selection: 'rgba(136, 192, 208, 0.25)',
      bracketBg: 'rgba(136, 192, 208, 0.22)',
      bracketOutline: 'rgba(136, 192, 208, 0.5)',
      searchMatch: 'rgba(235, 203, 139, 0.3)',
    },
  },
  {
    id: 'github-light',
    name: 'GitHub Light',
    description: 'Чистая светлая',
    mode: 'light',
    category: 'light',
    swatches: ['#FFFFFF', '#2563EB', '#CF222E'],
    ui: {
      bgApp: '#FFFFFF',
      bgSurface: '#F3F5F8',
      bgElevated: '#FFFFFF',
      bgConsole: '#FAFBFD',
      bgInset: '#E8ECF2',
      bgHover: '#EEF2F7',
      border: '#DFE4EC',
      borderStrong: '#CBD5E1',
      textPrimary: '#111827',
      textSecondary: '#5B6576',
      textMuted: '#64748B',
      accent: '#2563EB',
      accentHover: '#1D4ED8',
      accentSoft: 'rgba(37, 99, 235, 0.12)',
      themeColorMeta: '#F3F5F8',
    },
    syntax: {
      keyword: '#CF222E',
      controlKeyword: '#CF222E',
      type: '#953800',
      fn: '#8250DF',
      namespace: '#0550AE',
      string: '#0A3069',
      number: '#0550AE',
      bool: '#116329',
      comment: '#6E7781',
      meta: '#0550AE',
      operator: '#0550AE',
      punctuation: '#24292F',
      variable: '#1F2328',
      gutterBg: '#FFFFFF',
      gutterText: '#94A3B8',
      gutterBorder: '#E5E7EB',
      activeLine: 'rgba(37, 99, 235, 0.05)',
      activeGutter: 'rgba(37, 99, 235, 0.06)',
      activeGutterText: '#334155',
      cursor: '#2563EB',
      selection: 'rgba(37, 99, 235, 0.18)',
      bracketBg: 'rgba(37, 99, 235, 0.16)',
      bracketOutline: 'rgba(37, 99, 235, 0.4)',
      searchMatch: 'rgba(245, 158, 11, 0.3)',
    },
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    description: 'Тёплая бумага для глаз',
    mode: 'light',
    category: 'light',
    swatches: ['#FDF6E3', '#268BD2', '#859900'],
    ui: {
      bgApp: '#FDF6E3',
      bgSurface: '#EEE8D5',
      bgElevated: '#FBF3DF',
      bgConsole: '#F8F1DD',
      bgInset: '#E5DEC9',
      bgHover: '#E7E0CC',
      border: '#DCD4BE',
      borderStrong: '#C9C0A8',
      textPrimary: '#073642',
      textSecondary: '#586E75',
      textMuted: '#657B83',
      accent: '#268BD2',
      accentHover: '#1E73B0',
      accentSoft: 'rgba(38, 139, 210, 0.15)',
      themeColorMeta: '#EEE8D5',
    },
    syntax: {
      keyword: '#859900',
      controlKeyword: '#CB4B16',
      type: '#B58900',
      fn: '#268BD2',
      namespace: '#6C71C4',
      string: '#2AA198',
      number: '#D33682',
      bool: '#D33682',
      comment: '#93A1A1',
      meta: '#CB4B16',
      operator: '#586E75',
      punctuation: '#657B83',
      variable: '#073642',
      gutterBg: '#FDF6E3',
      gutterText: '#93A1A1',
      gutterBorder: '#E5DEC9',
      activeLine: 'rgba(238, 232, 213, 0.7)',
      activeGutter: 'rgba(238, 232, 213, 0.9)',
      activeGutterText: '#586E75',
      cursor: '#268BD2',
      selection: 'rgba(38, 139, 210, 0.2)',
      bracketBg: 'rgba(38, 139, 210, 0.18)',
      bracketOutline: 'rgba(38, 139, 210, 0.45)',
      searchMatch: 'rgba(181, 137, 0, 0.28)',
    },
  },
];

const THEME_MAP = new Map<ThemeId, AppTheme>(APP_THEMES.map((t) => [t.id, t]));

export function normalizeThemeId(raw: string | null | undefined): ThemeId {
  if (!raw) return 'github-dark';
  if (raw === 'dark') return 'github-dark';
  if (raw === 'light') return 'github-light';
  if (THEME_MAP.has(raw as ThemeId)) {
    return raw as ThemeId;
  }
  return 'github-dark';
}

export function getThemeById(id: ThemeId): AppTheme {
  return THEME_MAP.get(id) ?? APP_THEMES[0];
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme.mode === 'dark');
  root.setAttribute('data-theme', theme.id);

  const vars: Record<string, string> = {
    '--app-bg': theme.ui.bgApp,
    '--app-surface': theme.ui.bgSurface,
    '--app-elevated': theme.ui.bgElevated,
    '--app-console': theme.ui.bgConsole,
    '--app-inset': theme.ui.bgInset,
    '--app-hover': theme.ui.bgHover,
    '--app-border': theme.ui.border,
    '--app-border-strong': theme.ui.borderStrong,
    '--app-text': theme.ui.textPrimary,
    '--app-text-secondary': theme.ui.textSecondary,
    '--app-text-muted': theme.ui.textMuted,
    '--app-accent': theme.ui.accent,
    '--app-accent-hover': theme.ui.accentHover,
    '--app-accent-soft': theme.ui.accentSoft,
  };

  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }

  const metaTheme = document.getElementById('theme-color-meta');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme.ui.themeColorMeta);
  }
}

export type CommentStylePreset = 'theme' | 'contrast' | 'amber' | 'emerald' | 'cyan';

export interface CommentStylePresetOption {
  id: CommentStylePreset;
  label: string;
  description: string;
}

export const COMMENT_STYLE_PRESETS: CommentStylePresetOption[] = [
  { id: 'theme', label: 'По теме', description: 'Стандартный цвет темы' },
  { id: 'contrast', label: 'Контрастный', description: 'Высокая читаемость' },
  { id: 'amber', label: 'Янтарный', description: 'Тёплый для формул' },
  { id: 'emerald', label: 'Изумрудный', description: 'Спокойный для конспекта' },
  { id: 'cyan', label: 'Голубой', description: 'Чёткий акцентный' },
];

const COMMENT_PRESET_COLORS: Record<
  Exclude<CommentStylePreset, 'theme'>,
  { dark: string; light: string }
> = {
  contrast: { dark: '#CBD5E1', light: '#334155' },
  amber: { dark: '#FCD34D', light: '#92400E' },
  emerald: { dark: '#6EE7B7', light: '#047857' },
  cyan: { dark: '#67E8F9', light: '#0369A1' },
};

export function normalizeCommentStylePreset(raw: string | null | undefined): CommentStylePreset {
  if (
    raw === 'theme' ||
    raw === 'contrast' ||
    raw === 'amber' ||
    raw === 'emerald' ||
    raw === 'cyan'
  ) {
    return raw;
  }
  return 'theme';
}

export function resolveCommentStyle(
  theme: AppTheme,
  preset: CommentStylePreset,
  italic: boolean
): { color: string; fontStyle: 'italic' | 'normal' } {
  const color =
    preset === 'theme'
      ? theme.syntax.comment
      : COMMENT_PRESET_COLORS[preset][theme.mode];
  const effectiveItalic = preset === 'theme' && theme.preferUprightComments ? false : italic;
  return {
    color,
    fontStyle: effectiveItalic ? 'italic' : 'normal',
  };
}
