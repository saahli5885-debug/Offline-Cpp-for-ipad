import { useEffect } from 'react';
import { BellOff, MessageSquareText, Settings, Smartphone, X } from 'lucide-react';
import {
  COMMENT_STYLE_PRESETS,
  resolveCommentStyle,
  type AppTheme,
  type CommentStylePreset,
} from '../themes/themes';
import { MAX_TOP_EDGE_OFFSET, MIN_TOP_EDGE_OFFSET } from '../utils/layout';

interface SettingsModalProps {
  open: boolean;
  activeTheme: AppTheme;
  topEdgeOffset: number;
  onChangeTopEdgeOffset: (offsetPx: number) => void;
  showFileChangeBadges: boolean;
  onChangeShowFileChangeBadges: (enabled: boolean) => void;
  commentStylePreset: CommentStylePreset;
  onChangeCommentStylePreset: (preset: CommentStylePreset) => void;
  commentItalic: boolean;
  onChangeCommentItalic: (italic: boolean) => void;
  onClose: () => void;
}

const TOP_OFFSET_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: '0 px — Как было' },
  { value: 24, label: '24 px' },
  { value: 36, label: '36 px' },
  { value: 48, label: '48 px' },
];

export function SettingsModal({
  open,
  activeTheme,
  topEdgeOffset,
  onChangeTopEdgeOffset,
  showFileChangeBadges,
  onChangeShowFileChangeBadges,
  commentStylePreset,
  onChangeCommentStylePreset,
  commentItalic,
  onChangeCommentItalic,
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
          {/* 1. Top Edge Offset (iPadOS) */}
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

          {/* 2. Comment Contrast & Style for Notes */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 shrink-0 text-[var(--app-text-secondary)]" />
              <span className="text-xs font-semibold text-[var(--app-text)]">
                Комментарии (// и /* */) для конспектов
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
              Повышает контрастность комментариев поверх текущей темы ({activeTheme.name}), чтобы
              пояснения и конспекты по программированию читались чётко.
            </p>

            {/* Live comment preview matching active editor theme */}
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
                <span style={{ color: activeTheme.syntax.keyword }}>int</span>{' '}
                <span style={{ color: activeTheme.syntax.variable }}>val = *(arr + i);</span>{' '}
                <span
                  style={{
                    color: previewCommentStyle.color,
                    fontStyle: previewCommentStyle.fontStyle,
                  }}
                >
                  {'// чтение'}
                </span>
              </div>
            </div>

            {/* Preset buttons (>= 44px touch targets) */}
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
