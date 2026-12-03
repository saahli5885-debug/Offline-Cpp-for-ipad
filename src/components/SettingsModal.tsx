import { useEffect } from 'react';
import { BellOff, BookMarked, MessageSquareText, Settings, Smartphone, X } from 'lucide-react';
import { BETTER_COMMENT_TAGS } from '../themes/betterComments';
import {
  COMMENT_STYLE_PRESETS,
  getThemeById,
  resolveCommentStyle,
  type AppTheme,
  type CommentStylePreset,
  type ThemeId,
} from '../themes/themes';
import { MAX_TOP_EDGE_OFFSET, MIN_TOP_EDGE_OFFSET } from '../utils/layout';

interface SettingsModalProps {
  open: boolean;
  activeTheme: AppTheme;
  onSelectTheme: (themeId: ThemeId) => void;
  topEdgeOffset: number;
  onChangeTopEdgeOffset: (offsetPx: number) => void;
  showFileChangeBadges: boolean;
  onChangeShowFileChangeBadges: (enabled: boolean) => void;
  commentStylePreset: CommentStylePreset;
  onChangeCommentStylePreset: (preset: CommentStylePreset) => void;
  commentItalic: boolean;
  onChangeCommentItalic: (italic: boolean) => void;
  betterCommentsEnabled: boolean;
  onChangeBetterCommentsEnabled: (enabled: boolean) => void;
  onClose: () => void;
}

const TOP_OFFSET_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: '0 px — Как было' },
  { value: 24, label: '24 px' },
  { value: 36, label: '36 px' },
  { value: 48, label: '48 px' },
];

const NOTES_THEME_IDS: ThemeId[] = ['notes-dark', 'notes-light'];

export function SettingsModal({
  open,
  activeTheme,
  onSelectTheme,
  topEdgeOffset,
  onChangeTopEdgeOffset,
  showFileChangeBadges,
  onChangeShowFileChangeBadges,
  commentStylePreset,
  onChangeCommentStylePreset,
  commentItalic,
  onChangeCommentItalic,
  betterCommentsEnabled,
  onChangeBetterCommentsEnabled,
  onClose,
}: SettingsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const previewCommentStyle = resolveCommentStyle(activeTheme, commentStylePreset, commentItalic);
  const s = activeTheme.syntax;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      data-testid="settings-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] shadow-xl"
      >
        {/* Sticky modal header */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--app-border)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
            <h2 id="settings-modal-title" className="text-sm font-semibold text-[var(--app-text)]">
              Настройки
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable settings body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4">
          {/* 1. Dedicated Study Notes Themes + Better Comments + Comment Colors */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <BookMarked className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
              <span className="text-xs font-semibold text-[var(--app-text)]">
                Режим конспектов и цветные комментарии
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
              Включите отдельную разноцветную тему для конспектов или настройте яркие комментарии
              поверх текущей темы ({activeTheme.name}).
            </p>

            {/* Quick buttons for dedicated Notes themes */}
            <div className="grid grid-cols-2 gap-1.5">
              {NOTES_THEME_IDS.map((id) => {
                const themeOpt = getThemeById(id);
                const isSelected = activeTheme.id === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`settings-theme-${id}`}
                    aria-pressed={isSelected}
                    onClick={() => onSelectTheme(id)}
                    className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-2.5 text-left text-xs font-medium transition-colors ${
                      isSelected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-text)]'
                        : 'border-[var(--app-border-strong)] bg-[var(--app-elevated)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-8 shrink-0 items-center justify-center gap-0.5 rounded border px-0.5 ${
                        themeOpt.mode === 'dark' ? 'border-white/15' : 'border-black/15'
                      }`}
                      style={{ backgroundColor: themeOpt.swatches[0] }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: themeOpt.swatches[1] }}
                      />
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: themeOpt.swatches[2] }}
                      />
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: themeOpt.syntax.fn }}
                      />
                    </span>
                    <span className="truncate">{themeOpt.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Live multi-color syntax + comment preview */}
            <div
              data-testid="comment-style-preview"
              style={{ backgroundColor: activeTheme.ui.bgApp }}
              className="overflow-x-auto rounded-lg border border-[var(--app-border)] px-3 py-2.5 font-mono text-xs leading-relaxed"
            >
              <div
                style={{
                  color: previewCommentStyle.color,
                  fontStyle: previewCommentStyle.fontStyle,
                }}
              >
                {'// *(rr + i) + j — адрес ячейки [i][j]'}
              </div>
              <div>
                <span style={{ color: s.type }}>int</span>{' '}
                <span style={{ color: s.fn }}>main</span>
                <span style={{ color: s.punctuation ?? s.operator }}>{'() {'}</span>{' '}
                <span style={{ color: s.controlKeyword ?? s.keyword }}>if</span>{' '}
                <span style={{ color: s.punctuation ?? s.operator }}>{'('}</span>
                <span style={{ color: s.variable }}>x</span>{' '}
                <span style={{ color: s.operator }}>{'>'}</span>{' '}
                <span style={{ color: s.number }}>0</span>
                <span style={{ color: s.punctuation ?? s.operator }}>{')'}</span>{' '}
                <span style={{ color: s.controlKeyword ?? s.keyword }}>return</span>{' '}
                <span style={{ color: s.number }}>0</span>
                <span style={{ color: s.punctuation ?? s.operator }}>{'; }'}</span>
              </div>
            </div>

            {/* Better Comments smart tags toggle + legend */}
            <button
              type="button"
              role="switch"
              aria-checked={betterCommentsEnabled}
              data-testid="better-comments-toggle"
              onClick={() => onChangeBetterCommentsEnabled(!betterCommentsEnabled)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-inset)] px-3 py-2 text-left transition-colors hover:bg-[var(--app-hover)]"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--app-text)]">
                  Умные теги в комментариях (Better Comments)
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--app-text-secondary)]">
                  Разные цвета для <code className="font-mono">// !</code>,{' '}
                  <code className="font-mono">// ?</code>,{' '}
                  <code className="font-mono">// *</code>,{' '}
                  <code className="font-mono">// TODO</code>,{' '}
                  <code className="font-mono">// #</code> и{' '}
                  <code className="font-mono">// //</code>
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  betterCommentsEnabled ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    betterCommentsEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>

            {betterCommentsEnabled && (
              <div
                style={{ backgroundColor: activeTheme.ui.bgApp }}
                className="grid grid-cols-1 gap-1 rounded-lg border border-[var(--app-border)] px-3 py-2 font-mono text-[11px]"
              >
                {BETTER_COMMENT_TAGS.map((tag) => {
                  const color = activeTheme.mode === 'dark' ? tag.darkColor : tag.lightColor;
                  return (
                    <div
                      key={tag.kind}
                      className="flex items-center justify-between gap-2"
                      style={{
                        color,
                        textDecoration: tag.kind === 'strikethrough' ? 'line-through' : undefined,
                        fontWeight:
                          tag.kind === 'heading'
                            ? 700
                            : tag.kind === 'alert' || tag.kind === 'todo'
                              ? 600
                              : undefined,
                      }}
                    >
                      <span className="truncate">{tag.example}</span>
                      <span className="shrink-0 font-sans text-[10px] opacity-80">{tag.label}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Base // comment color override presets (>= 44px touch targets) */}
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-text-secondary)]">
                <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
                <span>Базовый цвет обычных комментариев //</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {COMMENT_STYLE_PRESETS.map((preset) => {
                  const isSelected = commentStylePreset === preset.id;
                  const swatchColor = resolveCommentStyle(activeTheme, preset.id, false).color;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`comment-preset-${preset.id}`}
                      aria-pressed={isSelected}
                      title={preset.description}
                      onClick={() => onChangeCommentStylePreset(preset.id)}
                      className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        isSelected
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-text)]'
                          : 'border-[var(--app-border-strong)] bg-[var(--app-elevated)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: swatchColor }}
                        className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/20 dark:ring-white/25"
                      />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Upright (non-italic) toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={!commentItalic}
              data-testid="comment-upright-toggle"
              onClick={() => onChangeCommentItalic(!commentItalic)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-inset)] px-3 py-2 text-left transition-colors hover:bg-[var(--app-hover)]"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--app-text)]">
                  Прямой шрифт комментариев (без курсива)
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--app-text-secondary)]">
                  Удобнее для длинных русскоязычных конспектов и формул
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  !commentItalic ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    !commentItalic ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </section>

          <hr className="border-[var(--app-border)]" />

          {/* 2. Top Edge Offset (iPadOS) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 shrink-0 text-[var(--app-text-secondary)]" />
                <span className="text-xs font-semibold text-[var(--app-text)]">
                  Верхний отступ (iPadOS)
                </span>
              </div>
              <span
                data-testid="top-offset-value"
                className="rounded-md border border-[var(--app-border)] bg-[var(--app-inset)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--app-text)] tabular-nums"
              >
                {topEdgeOffset} px
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
              Сдвигает верхнюю панель вниз, чтобы строка состояния и системное размытие iPadOS не
              перекрывали кнопки в режиме приложения на экране «Домой».
            </p>

            {/* Quick preset buttons (>= 44px touch targets) */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              {TOP_OFFSET_PRESETS.map((preset) => {
                const isSelected = topEdgeOffset === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    data-testid={`top-offset-preset-${preset.value}`}
                    aria-pressed={isSelected}
                    onClick={() => onChangeTopEdgeOffset(preset.value)}
                    className={`flex min-h-[44px] items-center justify-center rounded-lg border px-2.5 text-xs font-medium transition-colors tabular-nums ${
                      isSelected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] font-semibold text-[var(--app-text)]'
                        : 'border-[var(--app-border-strong)] bg-[var(--app-elevated)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Fine-tune range slider (0 to 64 px) */}
            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-inset)] px-3 py-2.5">
              <label
                htmlFor="top-edge-offset-slider"
                className="flex items-center justify-between text-[11px] font-medium text-[var(--app-text-secondary)]"
              >
                <span>Точная настройка</span>
                <span className="font-mono tabular-nums text-[var(--app-text)]">
                  {topEdgeOffset} px
                </span>
              </label>
              <input
                id="top-edge-offset-slider"
                data-testid="top-offset-slider"
                type="range"
                min={MIN_TOP_EDGE_OFFSET}
                max={MAX_TOP_EDGE_OFFSET}
                step={1}
                value={topEdgeOffset}
                onChange={(e) => onChangeTopEdgeOffset(Number(e.target.value))}
                aria-label="Верхний отступ (iPadOS) в пикселях"
                className="mt-2 h-8 w-full cursor-pointer accent-[var(--app-accent)]"
              />
              <div className="flex items-center justify-between font-mono text-[10px] text-[var(--app-text-muted)] tabular-nums">
                <span>0 px</span>
                <span>32 px</span>
                <span>64 px</span>
              </div>
            </div>
          </section>

          <hr className="border-[var(--app-border)]" />

          {/* 3. File Change Indicators Toggle */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <BellOff className="h-4 w-4 shrink-0 text-[var(--app-text-secondary)]" />
              <span className="text-xs font-semibold text-[var(--app-text)]">
                Значки изменений файлов
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={showFileChangeBadges}
              data-testid="file-change-badges-toggle"
              onClick={() => onChangeShowFileChangeBadges(!showFileChangeBadges)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-inset)] px-3 py-2 text-left transition-colors hover:bg-[var(--app-hover)]"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--app-text)]">
                  Показывать значки изменений
                </div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--app-text-secondary)]">
                  Счётчик на кнопке «Файлы» и метки «создан» / «обновлён» в списке после запуска
                  программы
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  showFileChangeBadges ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    showFileChangeBadges ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
