import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type KeyboardEvent,
} from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Replace,
  ReplaceAll,
  Search,
  X,
} from 'lucide-react';

export interface FindReplaceBarHandle {
  focusQuery: () => void;
  focusReplace: () => void;
}

interface FindReplaceBarProps {
  query: string;
  replaceValue: string;
  showReplace: boolean;
  caseSensitive: boolean;
  currentMatch: number;
  totalMatches: number;
  readOnly?: boolean;
  onQueryChange: (next: string) => void;
  onReplaceChange: (next: string) => void;
  onToggleReplace: () => void;
  onToggleCaseSensitive: () => void;
  onFindNext: () => void;
  onFindPrev: () => void;
  onReplaceCurrent: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
}

export const FindReplaceBar = forwardRef<FindReplaceBarHandle, FindReplaceBarProps>(
  function FindReplaceBar(
    {
      query,
      replaceValue,
      showReplace,
      caseSensitive,
      currentMatch,
      totalMatches,
      readOnly = false,
      onQueryChange,
      onReplaceChange,
      onToggleReplace,
      onToggleCaseSensitive,
      onFindNext,
      onFindPrev,
      onReplaceCurrent,
      onReplaceAll,
      onClose,
    },
    ref
  ) {
    const queryInputRef = useRef<HTMLInputElement | null>(null);
    const replaceInputRef = useRef<HTMLInputElement | null>(null);

    useImperativeHandle(ref, () => ({
      focusQuery() {
        const el = queryInputRef.current;
        if (!el) return;
        el.focus({ preventScroll: true });
        el.select();
      },
      focusReplace() {
        const el = replaceInputRef.current;
        if (!el) return;
        el.focus({ preventScroll: true });
        el.select();
      },
    }));

    useEffect(() => {
      const el = queryInputRef.current;
      if (el) {
        el.focus({ preventScroll: true });
        el.select();
      }
    }, []);

    useEffect(() => {
      const handleGlobalEscape = (e: globalThis.KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener('keydown', handleGlobalEscape);
      return () => window.removeEventListener('keydown', handleGlobalEscape);
    }, [onClose]);

    const handleQueryKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (e.shiftKey) {
          onFindPrev();
        } else {
          onFindNext();
        }
      }
    };

    const handleReplaceKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        onReplaceCurrent();
      }
    };

    const matchLabel =
      query.length === 0
        ? ''
        : totalMatches === 0
          ? '0 / 0'
          : `${Math.max(1, currentMatch)} / ${totalMatches}`;

    const hasMatches = query.length > 0 && totalMatches > 0;

    return (
      <div
        role="region"
        aria-label="Поиск и замена"
        data-testid="find-replace-bar"
        className="@container shrink-0 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-2 py-1.5"
      >
        {/* Row 1: Find */}
        <div className="flex flex-wrap items-center gap-1">
          {!readOnly && (
            <button
              type="button"
              data-testid="find-toggle-replace"
              aria-label={showReplace ? 'Скрыть панель замены' : 'Показать панель замены'}
              aria-expanded={showReplace}
              title={showReplace ? 'Скрыть замену' : 'Замена (⌘H)'}
              onClick={onToggleReplace}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
            >
              {showReplace ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          )}

          <div className="flex min-h-[44px] min-w-[140px] flex-1 items-center gap-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-inset)] px-2.5 focus-within:border-[var(--app-accent)]">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
            <input
              ref={queryInputRef}
              type="text"
              data-testid="find-input"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={handleQueryKeyDown}
              aria-label="Найти в коде"
              placeholder="Найти..."
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              autoComplete="off"
              data-gramm="false"
              className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] outline-none"
            />
            {matchLabel && (
              <span
                data-testid="find-match-counter"
                className={`shrink-0 font-mono text-[11px] tabular-nums ${
                  totalMatches === 0
                    ? 'font-medium text-rose-500 dark:text-rose-400'
                    : 'text-[var(--app-text-secondary)]'
                }`}
              >
                {matchLabel}
              </span>
            )}
          </div>

          <button
            type="button"
            data-testid="find-case-toggle"
            aria-label="Учитывать регистр"
            aria-pressed={caseSensitive}
            title="Учитывать регистр (Aa)"
            onClick={onToggleCaseSensitive}
            className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold transition-colors ${
              caseSensitive
                ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
            }`}
          >
            Aa
          </button>

          <button
            type="button"
            data-testid="find-prev-button"
            disabled={!hasMatches}
            aria-label="Предыдущее совпадение"
            title="Предыдущее совпадение (Shift+Enter)"
            onClick={onFindPrev}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronUp className="h-4 w-4" />
          </button>

          <button
            type="button"
            data-testid="find-next-button"
            disabled={!hasMatches}
            aria-label="Следующее совпадение"
            title="Следующее совпадение (Enter)"
            onClick={onFindNext}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronDown className="h-4 w-4" />
          </button>

          <button
            type="button"
            data-testid="find-close-button"
            aria-label="Закрыть поиск"
            title="Закрыть (Esc)"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-md text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Row 2: Replace (when expanded & editable) */}
        {showReplace && !readOnly && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-0 @[400px]:pl-[48px]">
            <div className="flex min-h-[44px] min-w-[140px] flex-1 items-center gap-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-inset)] px-2.5 focus-within:border-[var(--app-accent)]">
              <Replace className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
              <input
                ref={replaceInputRef}
                type="text"
                data-testid="replace-input"
                value={replaceValue}
                onChange={(e) => onReplaceChange(e.target.value)}
                onKeyDown={handleReplaceKeyDown}
                aria-label="Заменить на"
                placeholder="Заменить на..."
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                autoComplete="off"
                data-gramm="false"
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] outline-none"
              />
            </div>

            <button
              type="button"
              data-testid="replace-current-button"
              disabled={!hasMatches}
              onClick={onReplaceCurrent}
              title="Заменить текущее совпадение"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-3 text-xs font-medium text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              <Replace className="h-3.5 w-3.5 shrink-0" />
              <span>Заменить</span>
            </button>

            <button
              type="button"
              data-testid="replace-all-button"
              disabled={!hasMatches}
              onClick={onReplaceAll}
              title="Заменить все совпадения"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-3 text-xs font-medium text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
            >
              <ReplaceAll className="h-3.5 w-3.5 shrink-0" />
              <span>Заменить все</span>
            </button>
          </div>
        )}
      </div>
    );
  }
);
