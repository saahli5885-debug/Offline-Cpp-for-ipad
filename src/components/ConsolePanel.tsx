import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  Binary,
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Copy,
  CornerDownLeft,
  FileBox,
  FileCode2,
  FileText,
  FlaskConical,
  Info,
  Loader2,
  Terminal,
  Trash2,
} from 'lucide-react';
import type {
  BottomPanelTab,
  CompilerDiagnostic,
  ConsoleChunk,
  RunStatus,
} from '../types/compiler';
import { summarizeDiagnostics } from '../utils/diagnostics';
import type { DebugPauseSnapshot } from '../utils/debuggerTypes';
import {
  computeAutoFitConsoleHeight,
  computePortalDropdownPosition,
  type PortalDropdownRect,
} from '../utils/layout';
import { parseConsoleLineReferences } from '../utils/sanitizer';
import type { TestCaseRunResult, UserTestCase } from '../utils/testRunner';
import type { VirtualFile } from '../vfs/types';
import { formatFileSize, isBinaryFileName, isCppSyntaxFile } from '../vfs/vfsHelpers';
import { DebuggerPanel } from './DebuggerPanel';
import { HexDumpView } from './HexDumpView';
import { TestCasesPanel } from './TestCasesPanel';

export interface ConsolePanelHandle {
  focusInput: () => void;
  measureIdealHeight: (workspaceHeight: number) => number;
}

interface ConsolePanelProps {
  activeTab: BottomPanelTab;
  onSelectTab: (tab: BottomPanelTab) => void;
  runId: number;
  status: RunStatus;
  chunks: ConsoleChunk[];
  diagnostics: CompilerDiagnostic[];
  rawCompilerOutput: string;
  compileTimeMs: number | null;
  runDurationMs: number | null;
  exitCode: number | null;
  exitReason: string | null;
  fontSize: number;
  files: VirtualFile[];
  entryFile: string;
  lastRunFile?: string | null;
  isWaitingForInput: boolean;
  showConsoleCommandBar: boolean;
  onToggleConsoleCommandBar: () => void;
  autoFitConsoleHeight: boolean;
  onToggleAutoFitConsoleHeight: () => void;
  onFocusPanel?: () => void;
  onContentLayoutChange?: () => void;
  onSendInput: (line: string) => void;
  onSendEof: () => void;
  onStop: () => void;
  onClear: () => void;
  onJumpToDiagnostic: (
    line: number,
    column?: number | null,
    severity?: 'error' | 'warning'
  ) => void;
  onHexDumpFile: (path: string) => void;
  onRunConsoleCommand: (command: string) => void;
  // Batch Tests tab
  testCases: UserTestCase[];
  testResultsById: Record<string, TestCaseRunResult>;
  runningTestCaseId: string | null;
  testsRunning: boolean;
  testsCompileError: string | null;
  onAddTestCase: () => void;
  onUpdateTestCase: (
    id: string,
    patch: Partial<Pick<UserTestCase, 'name' | 'stdin' | 'expectedOutput'>>
  ) => void;
  onDeleteTestCase: (id: string) => void;
  onRunAllTests: () => void;
  onStopTests: () => void;
  // Step-by-Step Debugger tab
  isDebugSession: boolean;
  debugSnapshot: DebugPauseSnapshot | null;
  breakpoints: number[];
  onStartDebug: () => void;
  onDebugContinue: () => void;
  onDebugStep: () => void;
  onClearBreakpoints: () => void;
}

function renderLinkedConsoleText(
  text: string,
  severity: 'error' | 'warning',
  onJump: (line: number, column?: number | null, sev?: 'error' | 'warning') => void
): ReactNode {
  const segments = parseConsoleLineReferences(text);
  if (segments.length === 1 && segments[0].type === 'text') return text;

  return segments.map((seg, idx) => {
    if (seg.type === 'text') {
      return <span key={`t-${idx}`}>{seg.text}</span>;
    }
    return (
      <button
        key={`l-${idx}`}
        type="button"
        data-testid="console-line-link"
        data-line={seg.line}
        title={`Перейти к строке ${seg.line}`}
        onClick={(e) => {
          e.stopPropagation();
          onJump(seg.line, null, severity);
        }}
        className="inline cursor-pointer rounded px-0.5 font-semibold underline decoration-dotted underline-offset-2 transition-opacity hover:opacity-80 focus-visible:outline-1 focus-visible:outline-current"
      >
        {seg.text}
      </button>
    );
  });
}

export const ConsolePanel = forwardRef<ConsolePanelHandle, ConsolePanelProps>(function ConsolePanel(
  {
    activeTab,
    onSelectTab,
    runId,
    status,
    chunks,
    diagnostics,
    rawCompilerOutput,
    compileTimeMs,
    runDurationMs,
    exitCode,
    exitReason,
    fontSize,
    files,
    entryFile,
    lastRunFile,
    isWaitingForInput,
    showConsoleCommandBar,
    onToggleConsoleCommandBar,
    autoFitConsoleHeight,
    onToggleAutoFitConsoleHeight,
    onFocusPanel,
    onContentLayoutChange,
    onSendInput,
    onSendEof,
    onStop,
    onClear,
    onJumpToDiagnostic,
    onHexDumpFile,
    onRunConsoleCommand,
    testCases,
    testResultsById,
    runningTestCaseId,
    testsRunning,
    testsCompileError,
    onAddTestCase,
    onUpdateTestCase,
    onDeleteTestCase,
    onRunAllTests,
    onStopTests,
    isDebugSession,
    debugSnapshot,
    breakpoints,
    onStartDebug,
    onDebugContinue,
    onDebugStep,
    onClearBreakpoints,
  },
  ref
) {
  const [inputValue, setInputValue] = useState('');
  const [commandValue, setCommandValue] = useState('');
  const [copied, setCopied] = useState(false);
  const [errorViewMode, setErrorViewMode] = useState<'parsed' | 'raw'>('parsed');
  const [warningsExpanded, setWarningsExpanded] = useState(false);
  const [hexMenuOpen, setHexMenuOpen] = useState(false);
  const [hexMenuRect, setHexMenuRect] = useState<PortalDropdownRect | null>(null);

  const headerRef = useRef<HTMLDivElement | null>(null);
  const warningsRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const runningFooterRef = useRef<HTMLDivElement | null>(null);
  const commandFooterRef = useRef<HTMLFormElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const commandInputRef = useRef<HTMLInputElement | null>(null);
  const hexTriggerRef = useRef<HTMLButtonElement | null>(null);
  const hexPortalRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onContentLayoutChangeRef = useRef(onContentLayoutChange);
  onContentLayoutChangeRef.current = onContentLayoutChange;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const updateHexMenuPosition = useCallback(() => {
    const triggerEl = hexTriggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    setHexMenuRect(
      computePortalDropdownPosition(rect, 272, window.innerWidth, window.innerHeight, 8)
    );
  }, []);

  useLayoutEffect(() => {
    if (!hexMenuOpen) return;
    updateHexMenuPosition();
  }, [hexMenuOpen, updateHexMenuPosition, files.length]);

  // Keep portal dropdown anchored on resize/scroll and close on outside click or Escape
  useEffect(() => {
    if (!hexMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (hexTriggerRef.current?.contains(target)) return;
      if (hexPortalRef.current?.contains(target)) return;
      setHexMenuOpen(false);
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHexMenuOpen(false);
      }
    };
    const onViewportChange = () => updateHexMenuPosition();
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [hexMenuOpen, updateHexMenuPosition]);

  const summary = useMemo(() => summarizeDiagnostics(diagnostics), [diagnostics]);

  const hasMeaningfulContent =
    chunks.length > 0 ||
    status === 'compile_error' ||
    status === 'compiling' ||
    status === 'running' ||
    (status !== 'idle' && diagnostics.length > 0);

  useImperativeHandle(
    ref,
    () => ({
      focusInput() {
        if (activeTab !== 'console') return;
        if (status === 'running' && inputRef.current) {
          inputRef.current.focus({ preventScroll: true });
        } else if (showConsoleCommandBar && commandInputRef.current) {
          commandInputRef.current.focus({ preventScroll: true });
        } else {
          scrollRef.current?.focus({ preventScroll: true });
        }
        if (window.scrollY !== 0 || window.scrollX !== 0) {
          window.scrollTo(0, 0);
        }
      },
      measureIdealHeight(workspaceHeight: number) {
        if (activeTab !== 'console') {
          const preferred = Math.round(workspaceHeight * 0.54);
          return Math.max(240, Math.min(preferred, Math.max(240, workspaceHeight - 170)));
        }

        const headerHeight = headerRef.current?.offsetHeight ?? 44;
        const warningsHeight = warningsRef.current?.offsetHeight ?? 0;
        const footerEl =
          status === 'running' ? runningFooterRef.current : commandFooterRef.current;
        const footerHeight = footerEl?.offsetHeight ?? 0;

        let contentHeight = 0;
        const scrollEl = scrollRef.current;
        const contentEl = contentRef.current;
        if (scrollEl && contentEl) {
          const cs = window.getComputedStyle(scrollEl);
          const padTop = Number.parseFloat(cs.paddingTop) || 0;
          const padBottom = Number.parseFloat(cs.paddingBottom) || 0;
          contentHeight = Math.ceil(contentEl.scrollHeight + padTop + padBottom);
        }

        return computeAutoFitConsoleHeight({
          workspaceHeight,
          contentHeight,
          headerHeight,
          warningsHeight,
          footerHeight,
          hasContent: hasMeaningfulContent,
        });
      },
    }),
    [activeTab, hasMeaningfulContent, showConsoleCommandBar, status]
  );

  // Notify parent after React commits output/layout changes so auto-fit measures exact scrollHeight
  useLayoutEffect(() => {
    onContentLayoutChangeRef.current?.();
  }, [
    activeTab,
    chunks,
    status,
    diagnostics,
    errorViewMode,
    warningsExpanded,
    showConsoleCommandBar,
    isWaitingForInput,
    fontSize,
    debugSnapshot,
    testCases.length,
  ]);

  // Auto-scroll console to bottom as output streams in
  useEffect(() => {
    if (activeTab !== 'console') return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeTab, chunks, status, inputValue]);

  // Reset draft input atomically on every new Run
  useEffect(() => {
    setInputValue('');
  }, [runId]);

  // Automatically focus inline console input when program starts running or waits for stdin
  useEffect(() => {
    if (status === 'running' && activeTab === 'console' && !debugSnapshot) {
      const timer = setTimeout(() => {
        inputRef.current?.focus({ preventScroll: true });
        if (window.scrollY !== 0 || window.scrollX !== 0) {
          window.scrollTo(0, 0);
        }
      }, 30);
      return () => clearTimeout(timer);
    }
  }, [activeTab, debugSnapshot, status, runId, isWaitingForInput]);

  const handleSubmitLine = () => {
    if (status !== 'running') return;
    onSendInput(inputValue);
    setInputValue('');
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Let Cmd+Enter / Ctrl+Enter bubble up to global Run shortcut on Magic Keyboard
    if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      handleSubmitLine();
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      onStop();
      return;
    }
    if (e.ctrlKey && e.key.toLowerCase() === 'd' && inputValue === '') {
      e.preventDefault();
      onSendEof();
    }
  };

  const handleSubmitCommand = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = commandValue.trim();
    if (!trimmed) return;
    onRunConsoleCommand(trimmed);
    setCommandValue('');
  };

  const handleCommandKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      handleSubmitCommand();
    }
  };

  const handleBodyClick = () => {
    // Allow users to drag-select output without stealing focus
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    onFocusPanel?.();
    if (status === 'running') {
      inputRef.current?.focus({ preventScroll: true });
    } else if (!showConsoleCommandBar) {
      scrollRef.current?.focus({ preventScroll: true });
    }
  };

  const handleCopyOutput = async () => {
    const text =
      status === 'compile_error'
        ? rawCompilerOutput
        : chunks.map((c) => c.text).join('');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const statusText = useMemo(() => {
    const filePrefix = lastRunFile ? `${lastRunFile} · ` : '';
    if (status === 'compiling') return `${filePrefix}Компиляция...`;
    if (status === 'running') {
      if (debugSnapshot) return `${filePrefix}Пауза · Строка ${debugSnapshot.line}`;
      return `${filePrefix}Выполняется · ввод активен`;
    }
    if (status === 'compile_error') {
      const parts: string[] = [];
      if (summary.errors > 0) parts.push(`Ошибок: ${summary.errors}`);
      if (summary.warnings > 0) parts.push(`Предупреждений: ${summary.warnings}`);
      return `${filePrefix}${parts.join(' · ') || 'Ошибка компиляции'}`;
    }
    if (status === 'stopped') return `${filePrefix}${exitReason || 'Остановлено'}`;
    if (status === 'completed') {
      const timeStr = runDurationMs !== null ? ` · ${runDurationMs} мс` : '';
      return `${filePrefix}Код выхода: ${exitCode ?? 0}${timeStr}`;
    }
    if (status === 'error') return `${filePrefix}Ошибка выполнения`;
    return 'Готово к запуску';
  }, [debugSnapshot, status, summary, exitCode, exitReason, runDurationMs, lastRunFile]);

  const hasCopyableContent =
    (status === 'compile_error' && rawCompilerOutput.length > 0) || chunks.length > 0;

  return (
    <section
      aria-label="Консоль, тесты и отладчик"
      data-testid="console-panel"
      className="@container flex h-full w-full flex-col bg-[var(--app-console)]"
    >
      {/* Bottom panel header with Консоль | Тесты | Отладка tab switcher (touch targets >= 44px) */}
      <div
        ref={headerRef}
        data-testid="console-header"
        className="flex min-h-[44px] shrink-0 items-center justify-between gap-1 border-b border-[var(--app-border)] bg-[var(--app-surface)] px-2 @[360px]:gap-2 @[360px]:px-3"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          <div
            role="tablist"
            aria-label="Режимы нижней панели"
            data-testid="bottom-panel-tabs"
            className="flex shrink-0 items-center gap-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'console'}
              data-testid="bottom-tab-console"
              onClick={() => {
                onSelectTab('console');
                onFocusPanel?.();
              }}
              className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'console'
                  ? 'text-[var(--app-text)]'
                  : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
              }`}
            >
              <span>Консоль</span>
              {activeTab === 'console' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full bg-[var(--app-accent)]"
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tests'}
              data-testid="bottom-tab-tests"
              onClick={() => {
                onSelectTab('tests');
                onFocusPanel?.();
              }}
              className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'tests'
                  ? 'text-[var(--app-text)]'
                  : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
              }`}
            >
              <FlaskConical className="h-3.5 w-3.5 shrink-0 opacity-80" />
              <span>Тесты</span>
              {testCases.length > 0 && (
                <span className="font-mono text-[10px] opacity-75 tabular-nums">
                  {testCases.length}
                </span>
              )}
              {activeTab === 'tests' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full bg-[var(--app-accent)]"
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'debug'}
              data-testid="bottom-tab-debug"
              onClick={() => {
                onSelectTab('debug');
                onFocusPanel?.();
              }}
              className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'debug'
                  ? 'text-[var(--app-text)]'
                  : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
              }`}
            >
              <Bug className="h-3.5 w-3.5 shrink-0 opacity-80" />
              <span>Отладка</span>
              {debugSnapshot !== null ? (
                <span
                  aria-label="Отладчик на паузе"
                  className="h-2 w-2 rounded-full bg-blue-500"
                />
              ) : breakpoints.length > 0 ? (
                <span className="font-mono text-[10px] text-rose-500 tabular-nums">
                  {breakpoints.length}
                </span>
              ) : null}
              {activeTab === 'debug' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-1.5 bottom-0 h-0.5 rounded-full bg-[var(--app-accent)]"
                />
              )}
            </button>
          </div>

          {activeTab === 'console' && (
            <>
              <span
                aria-hidden="true"
                className="hidden @[720px]:inline shrink-0 text-[var(--app-text-muted)]"
              >
                ·
              </span>
              <span
                data-testid="console-status"
                title={statusText}
                className={`hidden @[720px]:inline min-w-0 truncate text-xs tabular-nums ${
                  status === 'compile_error' || status === 'error'
                    ? 'font-medium text-rose-600 dark:text-rose-400'
                    : status === 'running'
                      ? 'font-medium text-blue-600 dark:text-blue-400'
                      : status === 'completed' && exitCode === 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-[var(--app-text-secondary)]'
                }`}
              >
                {statusText}
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          {activeTab === 'console' && status === 'running' && (
            <button
              type="button"
              onClick={onSendEof}
              title="Отправить конец ввода (Ctrl+D)"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md px-2 text-xs font-medium text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] whitespace-nowrap"
            >
              EOF
            </button>
          )}

          {activeTab === 'console' && (
            <>
              {/* Compact Hex-дамп file selector dropdown (rendered via Portal over everything) */}
              <button
                ref={hexTriggerRef}
                type="button"
                data-testid="console-hexdump-trigger"
                aria-label="Hex-дамп файла"
                aria-haspopup="menu"
                aria-expanded={hexMenuOpen}
                title="Показать Hex-дамп файла в консоли"
                onClick={() => {
                  if (!hexMenuOpen && hexTriggerRef.current) {
                    const rect = hexTriggerRef.current.getBoundingClientRect();
                    setHexMenuRect(
                      computePortalDropdownPosition(
                        rect,
                        272,
                        window.innerWidth,
                        window.innerHeight,
                        8
                      )
                    );
                  }
                  setHexMenuOpen((prev) => !prev);
                }}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  hexMenuOpen
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-text)]'
                    : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
                }`}
              >
                <Binary className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden @[500px]:inline">Hex-дамп</span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
              </button>

              {hexMenuOpen &&
                hexMenuRect &&
                typeof document !== 'undefined' &&
                createPortal(
                  <div
                    ref={hexPortalRef}
                    role="menu"
                    aria-label="Выбор файла для Hex-дампа"
                    data-testid="console-hexdump-menu"
                    style={{
                      position: 'fixed',
                      top: `${hexMenuRect.top}px`,
                      left: `${hexMenuRect.left}px`,
                      width: `${hexMenuRect.width}px`,
                      maxHeight: `${hexMenuRect.maxHeight}px`,
                      zIndex: 9999,
                    }}
                    className="overflow-y-auto rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-elevated)] p-1 text-[var(--app-text)] shadow-2xl"
                  >
                    <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--app-text-muted)]">
                      Файл для Hex-дампа
                    </div>
                    {files.length === 0 ? (
                      <div className="px-2.5 py-2 text-xs text-[var(--app-text-muted)]">
                        Нет файлов в рабочей области
                      </div>
                    ) : (
                      files.map((file) => {
                        const isBin = Boolean(file.isBinary || isBinaryFileName(file.name));
                        const isCpp = isCppSyntaxFile(file.name);
                        return (
                          <button
                            key={file.name}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              onHexDumpFile(file.name);
                              setHexMenuOpen(false);
                            }}
                            className="flex min-h-[44px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)]"
                          >
                            {isBin ? (
                              <FileBox className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
                            ) : isCpp ? (
                              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent)]" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-secondary)]" />
                            )}
                            <span className="min-w-0 flex-1 truncate font-mono" title={file.name}>
                              {file.name}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-[var(--app-text-muted)] tabular-nums">
                              {formatFileSize(file.size)}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>,
                  document.body
                )}
            </>
          )}

          <button
            type="button"
            data-testid="toggle-auto-fit-console"
            aria-label="Авторазмер консоли"
            aria-pressed={autoFitConsoleHeight}
            title={
              autoFitConsoleHeight
                ? 'Авторазмер консоли: вкл (нажмите, чтобы отключить)'
                : 'Авторазмер консоли: выкл (нажмите, чтобы включить)'
            }
            onClick={onToggleAutoFitConsoleHeight}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              autoFitConsoleHeight
                ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
            }`}
          >
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0" />
          </button>

          {activeTab === 'console' && (
            <>
              <button
                type="button"
                data-testid="toggle-console-command-bar"
                aria-label="Командная строка консоли (hexdump / run)"
                aria-pressed={showConsoleCommandBar}
                title={
                  showConsoleCommandBar
                    ? 'Скрыть командную строку консоли (hexdump / run)'
                    : 'Показать командную строку консоли (hexdump / run)'
                }
                onClick={onToggleConsoleCommandBar}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  showConsoleCommandBar
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]'
                }`}
              >
                <Terminal className="h-3.5 w-3.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleCopyOutput}
                disabled={!hasCopyableContent}
                aria-label="Копировать вывод консоли"
                title="Копировать вывод"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span className="hidden @[660px]:inline">
                  {copied ? 'Скопировано' : 'Копировать'}
                </span>
              </button>

              <button
                type="button"
                onClick={onClear}
                aria-label="Очистить консоль"
                title="Очистить консоль (⌘K)"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden @[660px]:inline">Очистить</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tab Body: Tests */}
      {activeTab === 'tests' && (
        <TestCasesPanel
          entryFile={entryFile}
          testCases={testCases}
          resultsById={testResultsById}
          runningCaseId={runningTestCaseId}
          isRunning={testsRunning}
          compileError={testsCompileError}
          onAddCase={onAddTestCase}
          onUpdateCase={onUpdateTestCase}
          onDeleteCase={onDeleteTestCase}
          onRunAll={onRunAllTests}
          onStop={onStopTests}
        />
      )}

      {/* Tab Body: Debugger */}
      {activeTab === 'debug' && (
        <DebuggerPanel
          entryFile={entryFile}
          status={status}
          isDebugSession={isDebugSession}
          snapshot={debugSnapshot}
          breakpoints={breakpoints}
          onStartDebug={onStartDebug}
          onContinue={onDebugContinue}
          onStep={onDebugStep}
          onStop={onStop}
          onClearBreakpoints={onClearBreakpoints}
          onJumpToLine={(line) => onJumpToDiagnostic(line, null, 'warning')}
        />
      )}

      {/* Tab Body: Console */}
      {activeTab === 'console' && (
        <>
          {/* Expandable compiler/sanitizer warnings strip when build succeeded with warnings */}
          {status !== 'compile_error' && summary.warnings > 0 && (
            <div
              ref={warningsRef}
              className="shrink-0 border-b border-amber-200 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/25"
            >
              <button
                type="button"
                onClick={() => setWarningsExpanded((v) => !v)}
                aria-expanded={warningsExpanded}
                className="flex min-h-[44px] w-full items-center justify-between px-3.5 py-2 text-left text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100/60 dark:text-amber-300 dark:hover:bg-amber-900/20"
              >
                <span className="flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>Предупреждения: {summary.warnings}</span>
                </span>
                {warningsExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>
              {warningsExpanded && (
                <div className="max-h-40 divide-y divide-amber-200/70 overflow-y-auto border-t border-amber-200/70 dark:divide-amber-900/40 dark:border-amber-900/40">
                  {diagnostics
                    .filter((d) => d.severity === 'warning')
                    .map((diag) => (
                      <button
                        key={diag.id}
                        type="button"
                        onClick={() =>
                          diag.line && onJumpToDiagnostic(diag.line, diag.column, 'warning')
                        }
                        className="flex min-h-[44px] w-full items-baseline gap-2.5 px-3.5 py-2 text-left font-mono text-xs text-amber-900 transition-colors hover:bg-amber-100/70 dark:text-amber-200 dark:hover:bg-amber-900/30"
                      >
                        {diag.line !== null && (
                          <span className="shrink-0 font-semibold tabular-nums">
                            {diag.line}:{diag.column ?? 1}
                          </span>
                        )}
                        <span className="break-words">{diag.message}</span>
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* Main console / error report body */}
          <div
            ref={scrollRef}
            tabIndex={-1}
            data-testid="console-scroll-body"
            onClick={handleBodyClick}
            onFocusCapture={() => onFocusPanel?.()}
            className={`min-h-0 flex-1 overflow-y-auto px-3 py-3 outline-none sm:px-4 sm:py-4 ${
              status === 'running' ? 'cursor-text' : ''
            }`}
            style={{ fontSize: `${fontSize}px`, lineHeight: 1.6 }}
          >
            <div ref={contentRef} data-testid="console-content-wrapper">
              {status === 'compiling' && (
                <div className="flex items-center gap-2.5 text-sm text-[#5B6576] dark:text-[#8B95A5]">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
                  <span>Компиляция кода...</span>
                </div>
              )}

              {status === 'compile_error' && (
                <div data-testid="error-report" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE4EC] pb-3 dark:border-[#232B38]">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <h2 className="text-sm font-semibold text-[#111827] dark:text-[#E6EDF3]">
                        Отчёт об ошибках компиляции
                      </h2>
                      {compileTimeMs !== null && (
                        <span className="text-xs text-[#5B6576] tabular-nums dark:text-[#8B95A5]">
                          · {compileTimeMs} мс
                        </span>
                      )}
                    </div>

                    <div
                      role="tablist"
                      aria-label="Формат отчёта об ошибках"
                      className="flex items-center rounded-md border border-[#DFE4EC] bg-[#F3F5F8] p-0.5 dark:border-[#232B38] dark:bg-[#141922]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={errorViewMode === 'parsed'}
                        onClick={() => setErrorViewMode('parsed')}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          errorViewMode === 'parsed'
                            ? 'bg-white text-[#111827] shadow-xs dark:bg-[#232B38] dark:text-[#E6EDF3]'
                            : 'text-[#5B6576] hover:text-[#111827] dark:text-[#8B95A5] dark:hover:text-[#E6EDF3]'
                        }`}
                      >
                        Разбор ({diagnostics.length})
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={errorViewMode === 'raw'}
                        onClick={() => setErrorViewMode('raw')}
                        className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          errorViewMode === 'raw'
                            ? 'bg-white text-[#111827] shadow-xs dark:bg-[#232B38] dark:text-[#E6EDF3]'
                            : 'text-[#5B6576] hover:text-[#111827] dark:text-[#8B95A5] dark:hover:text-[#E6EDF3]'
                        }`}
                      >
                        Сырой вывод
                      </button>
                    </div>
                  </div>

                  {errorViewMode === 'parsed' ? (
                    <div className="space-y-2.5">
                      {diagnostics.map((diag) => {
                        const isError = diag.severity === 'error';
                        const isWarning = diag.severity === 'warning';
                        const canJump = diag.line !== null;

                        return (
                          <button
                            key={diag.id}
                            type="button"
                            disabled={!canJump}
                            onClick={() => {
                              if (diag.line !== null) {
                                onJumpToDiagnostic(
                                  diag.line,
                                  diag.column,
                                  isWarning ? 'warning' : 'error'
                                );
                              }
                            }}
                            className={`block w-full rounded-lg border p-3 text-left transition-colors ${
                              isError
                                ? 'border-rose-200 bg-rose-50/50 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/20 dark:hover:bg-rose-950/35'
                                : isWarning
                                  ? 'border-amber-200 bg-amber-50/50 hover:bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/20 dark:hover:bg-amber-950/35'
                                  : 'border-[#DFE4EC] bg-white hover:bg-[#F8FAFC] dark:border-[#232B38] dark:bg-[#141922] dark:hover:bg-[#1A212C]'
                            } ${canJump ? 'cursor-pointer' : 'cursor-default'}`}
                          >
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              {isError ? (
                                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                              ) : isWarning ? (
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                              ) : (
                                <Info className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                              )}
                              <span
                                className={`font-semibold ${
                                  isError
                                    ? 'text-rose-700 dark:text-rose-300'
                                    : isWarning
                                      ? 'text-amber-800 dark:text-amber-300'
                                      : 'text-blue-700 dark:text-blue-300'
                                }`}
                              >
                                {isError ? 'Ошибка' : isWarning ? 'Предупреждение' : 'Примечание'}
                              </span>
                              {diag.line !== null && (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="text-[#94A3B8] dark:text-[#4B5565]"
                                  >
                                    ·
                                  </span>
                                  <span className="font-mono font-medium text-[#111827] tabular-nums dark:text-[#E6EDF3]">
                                    Строка {diag.line}
                                    {diag.column !== null ? `, колонка ${diag.column}` : ''}
                                  </span>
                                </>
                              )}
                              {canJump && (
                                <span className="ml-auto text-[#5B6576] dark:text-[#8B95A5]">
                                  Перейти →
                                </span>
                              )}
                            </div>

                            <p className="mt-1.5 font-mono text-[13px] leading-relaxed text-[#111827] break-words dark:text-[#E6EDF3]">
                              {diag.message}
                            </p>

                            {diag.codeSnippet && (
                              <pre className="mt-2 overflow-x-auto rounded bg-black/[0.04] px-2.5 py-1.5 font-mono text-xs leading-snug text-[#334155] dark:bg-black/30 dark:text-[#CBD5E1]">
                                {diag.codeSnippet}
                                {diag.caretLine ? `\n${diag.caretLine}` : ''}
                              </pre>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-[#DFE4EC] bg-white p-3 font-mono text-xs leading-relaxed text-[#111827] dark:border-[#232B38] dark:bg-[#11161E] dark:text-[#E6EDF3]">
                      {renderLinkedConsoleText(rawCompilerOutput, 'error', onJumpToDiagnostic)}
                    </pre>
                  )}
                </div>
              )}

              {status === 'idle' && chunks.length === 0 && (
                <div className="flex flex-col items-start justify-start pt-1 text-[var(--app-text-secondary)]">
                  <p className="text-sm leading-relaxed">
                    Нажмите{' '}
                    <strong className="font-semibold text-[var(--app-text)]">Запустить</strong> или{' '}
                    <kbd className="rounded border border-[var(--app-border)] bg-[var(--app-surface)] px-1.5 py-0.5 font-mono text-xs text-[var(--app-text)]">
                      ⌘↵
                    </kbd>{' '}
                    на Magic Keyboard, чтобы скомпилировать и запустить программу.
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--app-text-muted)]">
                    Во время выполнения числа и строки вводятся прямо здесь. Для просмотра бинарных
                    файлов используйте{' '}
                    <strong className="font-medium text-[var(--app-text-secondary)]">
                      Hex-дамп
                    </strong>
                    {showConsoleCommandBar ? (
                      <>
                        {' '}
                        или команду{' '}
                        <code className="rounded bg-[var(--app-surface)] px-1 py-0.5 font-mono text-[var(--app-text-secondary)]">
                          hexdump &lt;путь&gt;
                        </code>{' '}
                        ниже.
                      </>
                    ) : (
                      '.'
                    )}
                  </p>
                </div>
              )}

              {status !== 'compile_error' && (chunks.length > 0 || status === 'running') && (
                <div
                  data-testid="console-transcript"
                  className="font-mono whitespace-pre-wrap break-words text-[var(--app-text)]"
                >
                  {chunks.map((chunk) => {
                    if (chunk.kind === 'hexdump' && chunk.hexDump) {
                      return <HexDumpView key={chunk.id} payload={chunk.hexDump} />;
                    }
                    if (chunk.kind === 'stdin') {
                      return (
                        <span
                          key={chunk.id}
                          className="font-medium text-blue-700 dark:text-blue-400"
                        >
                          {chunk.text}
                        </span>
                      );
                    }
                    if (chunk.kind === 'warning') {
                      return (
                        <span
                          key={chunk.id}
                          data-testid="console-warning-chunk"
                          className="text-amber-600 dark:text-amber-400"
                        >
                          {renderLinkedConsoleText(chunk.text, 'warning', onJumpToDiagnostic)}
                        </span>
                      );
                    }
                    if (chunk.kind === 'stderr' || chunk.kind === 'error') {
                      return (
                        <span
                          key={chunk.id}
                          data-testid="console-error-chunk"
                          className="text-rose-600 dark:text-rose-400"
                        >
                          {renderLinkedConsoleText(chunk.text, 'error', onJumpToDiagnostic)}
                        </span>
                      );
                    }
                    if (chunk.kind === 'system') {
                      return (
                        <span
                          key={chunk.id}
                          className="block pt-3 text-xs text-[#64748B] dark:text-[#6E7A8A]"
                        >
                          {renderLinkedConsoleText(chunk.text, 'warning', onJumpToDiagnostic)}
                        </span>
                      );
                    }
                    return <span key={chunk.id}>{chunk.text}</span>;
                  })}

                  {/* Programiz-style inline keyboard input right at the end of stdout */}
                  {status === 'running' && (
                    <span className="inline-flex min-w-[96px] max-w-full items-center align-baseline">
                      <input
                        ref={inputRef}
                        type="text"
                        data-testid="console-stdin-input"
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={handleInputKeyDown}
                        aria-label="Ввод в консоль (stdin)"
                        placeholder={isWaitingForInput ? 'Ввод (stdin)...' : ''}
                        spellCheck={false}
                        autoCorrect="off"
                        autoCapitalize="off"
                        autoComplete="off"
                        data-gramm="false"
                        data-gramm_editor="false"
                        data-enable-grammarly="false"
                        style={{
                          width: `${Math.max(inputValue.length + 2, isWaitingForInput ? 16 : 10)}ch`,
                          fontSize: `${fontSize}px`,
                        }}
                        className="max-w-full border-0 border-b border-blue-500/35 bg-transparent px-0.5 py-0 font-mono font-medium text-blue-700 caret-blue-600 placeholder:text-blue-500/60 outline-none transition-colors focus:border-blue-600 focus:ring-0 dark:border-blue-400/35 dark:text-blue-400 dark:caret-blue-400 dark:placeholder:text-blue-400/60 dark:focus:border-blue-400"
                      />
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Interactive stdin helper bar while program is actively running */}
          {status === 'running' && (
            <div
              ref={runningFooterRef}
              data-testid="console-stdin-bar"
              onFocusCapture={() => onFocusPanel?.()}
              className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
            >
              <span
                className={`truncate text-xs ${
                  isWaitingForInput
                    ? 'font-medium text-blue-600 dark:text-blue-400'
                    : 'text-[var(--app-text-secondary)]'
                }`}
              >
                {isWaitingForInput
                  ? 'Ожидание ввода (stdin) — введите данные и нажмите Enter'
                  : 'Печатайте прямо в консоли и нажмите Enter для отправки ввода'}
              </span>
              <button
                type="button"
                onClick={handleSubmitLine}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-3 text-xs font-medium text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)] whitespace-nowrap"
              >
                <CornerDownLeft className="h-3.5 w-3.5" />
                <span>Отправить</span>
              </button>
            </div>
          )}

          {/* Idle Console Command Bar (unmounted from DOM when hidden so iPadOS WebKit hides ^ v arrows) */}
          {showConsoleCommandBar && status !== 'running' && status !== 'compiling' && (
            <form
              ref={commandFooterRef}
              data-testid="console-command-bar"
              onSubmit={handleSubmitCommand}
              onFocusCapture={() => onFocusPanel?.()}
              className="flex shrink-0 items-center gap-2 border-t border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
            >
              <Terminal className="h-4 w-4 shrink-0 text-[var(--app-text-muted)]" />
              <input
                ref={commandInputRef}
                type="text"
                data-testid="console-command-input"
                value={commandValue}
                onChange={(e) => setCommandValue(e.target.value)}
                onKeyDown={handleCommandKeyDown}
                aria-label="Команда консоли (например, hexdump или run файл)"
                placeholder="hexdump / run <путь к файлу>"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="off"
                autoComplete="off"
                data-gramm="false"
                data-gramm_editor="false"
                data-enable-grammarly="false"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent font-mono text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] outline-none"
              />
              <button
                type="submit"
                disabled={commandValue.trim().length === 0}
                aria-label="Выполнить команду консоли"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-2.5 text-xs font-medium text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <CornerDownLeft className="h-3.5 w-3.5" />
                <span className="hidden @[280px]:inline">Выполнить</span>
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
});
