import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BellOff,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FlaskConical,
  Loader2,
  MessageSquareText,
  Settings,
  ShieldCheck,
  Smartphone,
  Terminal,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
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
import {
  runCompilerSelfTests,
  SELF_TEST_COUNT,
  type SelfTestResult,
  type SelfTestSuiteSummary,
} from '../utils/selfTests';
import {
  parseWorkspaceBackupJson,
  type RestoredWorkspaceData,
} from '../vfs/workspaceBackup';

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
  showConsoleCommandBar: boolean;
  onChangeShowConsoleCommandBar: (enabled: boolean) => void;
  autoFitConsoleHeight: boolean;
  onChangeAutoFitConsoleHeight: (enabled: boolean) => void;
  sanitizerEnabled: boolean;
  onChangeSanitizerEnabled: (enabled: boolean) => void;
  fileCount: number;
  folderCount: number;
  onExportWorkspaceBackup: () => Promise<{ ok: boolean; message?: string; error?: string }>;
  onRestoreWorkspaceBackup: (
    data: RestoredWorkspaceData
  ) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

const TOP_OFFSET_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: '0 px — Как было' },
  { value: 24, label: '24 px' },
  { value: 36, label: '36 px' },
  { value: 48, label: '48 px' },
];

const NOTES_THEME_IDS: ThemeId[] = ['notes-dark', 'notes-light'];

function formatBackupDateLabel(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  try {
    return new Date(parsed).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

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
  showConsoleCommandBar,
  onChangeShowConsoleCommandBar,
  autoFitConsoleHeight,
  onChangeAutoFitConsoleHeight,
  sanitizerEnabled,
  onChangeSanitizerEnabled,
  fileCount,
  folderCount,
  onExportWorkspaceBackup,
  onRestoreWorkspaceBackup,
  onClose,
}: SettingsModalProps) {
  // Compiler Self-Test Suite state
  const [testsRunning, setTestsRunning] = useState(false);
  const [testsProgress, setTestsProgress] = useState(0);
  const [testResults, setTestResults] = useState<SelfTestResult[]>([]);
  const [testSummary, setTestSummary] = useState<SelfTestSuiteSummary | null>(null);
  const [expandedTestIds, setExpandedTestIds] = useState<Record<string, boolean>>({});
  const testsRunTokenRef = useRef(0);

  // Offline Workspace Backup & Restore state
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    data: RestoredWorkspaceData;
  } | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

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

  const handleRunSelfTests = async () => {
    if (testsRunning) return;
    const runToken = testsRunTokenRef.current + 1;
    testsRunTokenRef.current = runToken;
    setTestsRunning(true);
    setTestsProgress(0);
    setTestResults([]);
    setTestSummary(null);
    setExpandedTestIds({});

    try {
      const summary = await runCompilerSelfTests((result, completed) => {
        if (testsRunTokenRef.current !== runToken) return;
        setTestsProgress(completed);
        setTestResults((prev) => [...prev, result]);
        if (!result.passed) {
          setExpandedTestIds((prev) => ({ ...prev, [result.id]: true }));
        }
      });
      if (testsRunTokenRef.current !== runToken) return;
      setTestSummary(summary);
    } finally {
      if (testsRunTokenRef.current === runToken) {
        setTestsRunning(false);
      }
    }
  };

  const toggleTestDetails = (id: string) => {
    setExpandedTestIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExportBackupClick = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const res = await onExportWorkspaceBackup();
      if (res.ok && res.message) {
        setBackupFeedback({ kind: 'success', text: res.message });
      } else if (!res.ok && res.error) {
        setBackupFeedback({ kind: 'error', text: res.error });
      }
    } catch (err) {
      setBackupFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Не удалось создать резервную копию.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupFeedback(null);
    setPendingRestore(null);

    try {
      const rawText = await file.text();
      const parsed = parseWorkspaceBackupJson(rawText);
      if (!parsed.ok) {
        setBackupFeedback({ kind: 'error', text: parsed.error });
        return;
      }
      setPendingRestore({ fileName: file.name, data: parsed.data });
    } catch (err) {
      setBackupFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Не удалось прочитать файл резервной копии.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || backupBusy) return;
    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const result = await onRestoreWorkspaceBackup(pendingRestore.data);
      if (result.ok) {
        const restoredFilesCount = pendingRestore.data.files.length;
        const restoredFoldersCount = pendingRestore.data.folders.length;
        setPendingRestore(null);
        setBackupFeedback({
          kind: 'success',
          text: `Восстановлено файлов: ${restoredFilesCount}, папок: ${restoredFoldersCount}.`,
        });
      } else {
        setBackupFeedback({
          kind: 'error',
          text: result.error ?? 'Ошибка восстановления резервной копии.',
        });
      }
    } catch (err) {
      setBackupFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Ошибка восстановления резервной копии.',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      data-testid="settings-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] shadow-xl"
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

          {/* 2. Offline Workspace Backup & Restore (.json snapshot) */}
          <section className="space-y-3" data-testid="workspace-backup-section">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Archive className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
                <span className="text-xs font-semibold text-[var(--app-text)]">
                  Резервная копия рабочей области (.json)
                </span>
              </div>
              <span className="font-mono text-[11px] text-[var(--app-text-secondary)] tabular-nums">
                {fileCount} ф. · {folderCount} п.
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
              Сохраняет все текстовые и бинарные файлы (в Base64 без потерь), пустые папки, файл
              запуска и стандарт C/C++ в один офлайн-снимок на случай очистки хранилища iPadOS Safari.
            </p>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                data-testid="backup-export-button"
                disabled={backupBusy}
                onClick={() => void handleExportBackupClick()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-3 text-xs font-semibold text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)] disabled:opacity-60"
              >
                <Download className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
                <span>Экспорт бэкапа (.json)</span>
              </button>

              <button
                type="button"
                data-testid="backup-import-button"
                disabled={backupBusy}
                onClick={() => backupFileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-3 text-xs font-semibold text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)] disabled:opacity-60"
              >
                <Upload className="h-4 w-4 shrink-0 text-[var(--app-text-secondary)]" />
                <span>Восстановить из бэкапа</span>
              </button>
            </div>

            <input
              ref={backupFileInputRef}
              type="file"
              accept=".json,application/json"
              data-testid="backup-file-input"
              onChange={(e) => void handleBackupFileSelected(e)}
              className="hidden"
              aria-hidden="true"
            />

            {pendingRestore && (
              <div
                data-testid="backup-restore-confirm"
                className="space-y-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold text-[var(--app-text)]">
                      Текущие файлы будут заменены. Продолжить?
                    </div>
                    <div className="text-[11px] text-[var(--app-text-secondary)]">
                      Снимок: <span className="font-mono">{pendingRestore.fileName}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--app-text-secondary)] tabular-nums">
                      Файлов: {pendingRestore.data.files.length} · Папок:{' '}
                      {pendingRestore.data.folders.length} · Запуск:{' '}
                      {pendingRestore.data.entryFile}
                    </div>
                    <div className="text-[11px] text-[var(--app-text-muted)]">
                      Создан: {formatBackupDateLabel(pendingRestore.data.exportedAt)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="backup-cancel-restore"
                    disabled={backupBusy}
                    onClick={() => setPendingRestore(null)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-3 text-xs font-medium text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)]"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    data-testid="backup-confirm-restore"
                    disabled={backupBusy}
                    onClick={() => void handleConfirmRestore()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
                  >
                    {backupBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Заменить и восстановить</span>
                  </button>
                </div>
              </div>
            )}

            {backupFeedback && (
              <div
                data-testid="backup-feedback"
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs ${
                  backupFeedback.kind === 'success'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                }`}
              >
                {backupFeedback.text}
              </div>
            )}
          </section>

          <hr className="border-[var(--app-border)]" />

          {/* 3. Built-in Compiler Self-Test Suite (Isolated Sandbox) */}
          <section className="space-y-3" data-testid="self-tests-section">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
                <span className="text-xs font-semibold text-[var(--app-text)]">
                  Самодиагностика компилятора
                </span>
              </div>
              {testSummary && (
                <span
                  data-testid="self-tests-summary"
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    testSummary.failed === 0
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {testSummary.passed} / {testSummary.total} пройдено · {testSummary.totalDurationMs} мс
                </span>
              )}
            </div>

            <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
              Запускает {SELF_TEST_COUNT} регрессионных тестов (C++, C, потоки, бинарные структуры,
              указатели и сторожевой таймер) в изолированной песочнице без изменения ваших файлов.
            </p>

            <button
              type="button"
              data-testid="run-self-tests-button"
              disabled={testsRunning}
              onClick={() => void handleRunSelfTests()}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--app-accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--app-accent-hover)] disabled:opacity-65 tabular-nums"
            >
              {testsRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    Выполнение {testsProgress} / {SELF_TEST_COUNT}...
                  </span>
                </>
              ) : (
                <>
                  <FlaskConical className="h-4 w-4" />
                  <span>{testSummary ? 'Запустить тесты снова' : 'Запустить тесты'}</span>
                </>
              )}
            </button>

            {testResults.length > 0 && (
              <div
                data-testid="self-tests-list"
                className="max-h-64 overflow-y-auto overflow-x-auto overscroll-contain rounded-lg border border-[var(--app-border)] bg-[var(--app-inset)] divide-y divide-[var(--app-border)]"
              >
                {testResults.map((res) => {
                  const isExpanded = Boolean(expandedTestIds[res.id]);
                  const hasExpandable = Boolean(res.details || res.expected || res.actual);
                  return (
                    <div key={res.id} data-testid={`self-test-row-${res.id}`} className="text-xs">
                      <button
                        type="button"
                        onClick={() => hasExpandable && toggleTestDetails(res.id)}
                        className="flex min-h-[44px] w-full items-center gap-2 px-2.5 py-2 text-left transition-colors hover:bg-[var(--app-hover)]"
                      >
                        <span className="shrink-0 text-[var(--app-text-muted)]">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            res.passed
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {res.passed ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {res.passed ? 'PASS' : 'FAIL'}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-medium text-[var(--app-text)]">
                          <span className="mr-1 font-mono text-[11px] text-[var(--app-text-muted)] tabular-nums">
                            {res.index}.
                          </span>
                          {res.name}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-[var(--app-text-secondary)] tabular-nums">
                          {res.durationMs} мс
                        </span>
                      </button>

                      {isExpanded && hasExpandable && (
                        <div className="space-y-1 border-t border-[var(--app-border)]/70 bg-[var(--app-surface)]/70 px-3 py-2 font-mono text-[11px] text-[var(--app-text-secondary)]">
                          {res.details && <div className="break-words">{res.details}</div>}
                          {res.expected !== undefined && (
                            <div className="break-all">
                              <span className="text-[var(--app-text-muted)]">Ожидалось: </span>
                              <span className="text-emerald-600 dark:text-emerald-400">
                                {res.expected}
                              </span>
                            </div>
                          )}
                          {res.actual !== undefined && (
                            <div className="break-all">
                              <span className="text-[var(--app-text-muted)]">Получено:  </span>
                              <span
                                className={
                                  res.passed
                                    ? 'text-[var(--app-text)]'
                                    : 'text-rose-600 dark:text-rose-400'
                                }
                              >
                                {res.actual}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <hr className="border-[var(--app-border)]" />

          {/* 4. Console Productivity & iPadOS Controls */}
          <section className="space-y-2.5" data-testid="console-settings-section">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 shrink-0 text-[var(--app-accent)]" />
              <span className="text-xs font-semibold text-[var(--app-text)]">
                Консоль и ввод (iPadOS)
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={autoFitConsoleHeight}
              data-testid="settings-autofit-console-toggle"
              onClick={() => onChangeAutoFitConsoleHeight(!autoFitConsoleHeight)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-inset)] px-3 py-2 text-left transition-colors hover:bg-[var(--app-hover)]"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--app-text)]">
                  Авторазмер консоли
                </div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--app-text-secondary)]">
                  Автоматически раскрывает консоль точно под высоту вывода в вертикальном режиме и
                  сворачивает её при возврате курсора в редактор
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  autoFitConsoleHeight ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    autoFitConsoleHeight ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={showConsoleCommandBar}
              data-testid="settings-command-bar-toggle"
              onClick={() => onChangeShowConsoleCommandBar(!showConsoleCommandBar)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-inset)] px-3 py-2 text-left transition-colors hover:bg-[var(--app-hover)]"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--app-text)]">
                  Командная строка консоли (hexdump / run)
                </div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--app-text-secondary)]">
                  Скрывает нижнее поле команд в простое (убирает стрелки ^ v на iPadOS). При запросе
                  std::cin / scanf поле ввода появляется автоматически
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  showConsoleCommandBar ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    showConsoleCommandBar ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={sanitizerEnabled}
              data-testid="settings-sanitizer-toggle"
              onClick={() => onChangeSanitizerEnabled(!sanitizerEnabled)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-inset)] px-3 py-2 text-left transition-colors hover:bg-[var(--app-hover)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--app-text)]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent)]" />
                  <span>Санитайзер памяти</span>
                </div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-[var(--app-text-secondary)]">
                  Проверяет выход за границы массивов, разыменование NULL, double-free, утечки
                  malloc/new и предупреждает о частых ошибках (if (a = 5), scanf без &amp;)
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  sanitizerEnabled ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    sanitizerEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </section>

          <hr className="border-[var(--app-border)]" />

          {/* 5. Top Edge Offset (iPadOS) */}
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

          {/* 5. File Change Indicators Toggle */}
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
