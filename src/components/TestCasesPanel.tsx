import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Play,
  Plus,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  normalizeTestOutput,
  type TestCaseRunResult,
  type UserTestCase,
} from '../utils/testRunner';

interface TestCasesPanelProps {
  entryFile: string;
  testCases: UserTestCase[];
  resultsById: Record<string, TestCaseRunResult>;
  runningCaseId: string | null;
  isRunning: boolean;
  compileError: string | null;
  onAddCase: () => void;
  onUpdateCase: (
    id: string,
    patch: Partial<Pick<UserTestCase, 'name' | 'stdin' | 'expectedOutput'>>
  ) => void;
  onDeleteCase: (id: string) => void;
  onRunAll: () => void;
  onStop: () => void;
}

export function TestCasesPanel({
  entryFile,
  testCases,
  resultsById,
  runningCaseId,
  isRunning,
  compileError,
  onAddCase,
  onUpdateCase,
  onDeleteCase,
  onRunAll,
  onStop,
}: TestCasesPanelProps) {
  const [expandedDiffIds, setExpandedDiffIds] = useState<Record<string, boolean>>({});

  const completedResults = testCases
    .map((tc) => resultsById[tc.id])
    .filter((r): r is TestCaseRunResult => Boolean(r));
  const passedCount = completedResults.filter((r) => r.status === 'pass').length;
  const failedCount = completedResults.filter(
    (r) => r.status === 'fail' || r.status === 'error'
  ).length;

  const toggleDiff = (id: string) => {
    setExpandedDiffIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      data-testid="test-cases-panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--app-console)]"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-border)] bg-[var(--app-surface)]/70 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-xs text-[var(--app-text-secondary)]">
            {entryFile}
          </span>
          {completedResults.length > 0 && !isRunning && (
            <span
              data-testid="tests-summary-badge"
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                failedCount === 0
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400'
              }`}
            >
              {passedCount} / {testCases.length} PASS
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-testid="add-test-case-button"
            disabled={isRunning}
            onClick={onAddCase}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-3 text-xs font-medium text-[var(--app-text)] transition-colors hover:bg-[var(--app-hover)] disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>Тест</span>
          </button>

          {isRunning ? (
            <button
              type="button"
              data-testid="stop-all-tests-button"
              onClick={onStop}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-rose-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap"
            >
              <Square className="h-3 w-3 fill-current shrink-0" />
              <span>Остановить</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="run-all-tests-button"
              disabled={testCases.length === 0}
              onClick={onRunAll}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--app-accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--app-accent-hover)] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current shrink-0" />
              <span>Прогнать все</span>
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {compileError && (
          <div
            data-testid="tests-compile-error"
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Ошибка компиляции — тесты не запущены</span>
            </div>
            <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap font-mono text-[11px]">
              {compileError}
            </pre>
          </div>
        )}

        {testCases.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--app-border-strong)] bg-[var(--app-surface)]/50 p-5 text-center">
            <p className="text-xs font-medium text-[var(--app-text)]">
              Для файла <span className="font-mono">{entryFile}</span> ещё нет тест-кейсов
            </p>
            <p className="mt-1 text-xs text-[var(--app-text-secondary)]">
              Нажмите «+ Тест», задайте входные данные (stdin) и ожидаемый вывод — прогон идёт в
              изолированной песочнице без изменения ваших файлов.
            </p>
            <button
              type="button"
              onClick={onAddCase}
              className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--app-accent)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--app-accent-hover)]"
            >
              <Plus className="h-4 w-4" />
              <span>Добавить первый тест</span>
            </button>
          </div>
        ) : (
          testCases.map((tc, index) => {
            const result = resultsById[tc.id];
            const isCaseRunning = runningCaseId === tc.id;
            const isFail = result?.status === 'fail' || result?.status === 'error';
            const isPass = result?.status === 'pass';
            const showDiff =
              result !== undefined &&
              (expandedDiffIds[tc.id] !== undefined ? expandedDiffIds[tc.id] : isFail);

            return (
              <div
                key={tc.id}
                data-testid={`test-case-card-${index}`}
                className={`rounded-lg border transition-colors ${
                  isPass
                    ? 'border-emerald-500/35 bg-[var(--app-surface)]/70'
                    : isFail
                      ? 'border-rose-500/40 bg-[var(--app-surface)]/70'
                      : 'border-[var(--app-border)] bg-[var(--app-surface)]/60'
                }`}
              >
                {/* Card header */}
                <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--app-border)] px-2.5 py-1.5">
                  <input
                    type="text"
                    value={tc.name}
                    disabled={isRunning}
                    onChange={(e) => onUpdateCase(tc.id, { name: e.target.value })}
                    aria-label={`Название теста ${index + 1}`}
                    data-testid={`test-case-name-${index}`}
                    className="min-h-[44px] min-w-[120px] flex-1 rounded-md bg-transparent px-2 text-xs font-semibold text-[var(--app-text)] outline-none focus:bg-[var(--app-inset)] focus:ring-1 focus:ring-[var(--app-accent)]"
                  />

                  <div className="flex shrink-0 items-center gap-1.5">
                    {isCaseRunning ? (
                      <span
                        data-testid={`test-case-status-${index}`}
                        className="inline-flex items-center gap-1 rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400"
                      >
                        <Loader2 className="h-3 w-3 animate-spin" />
                        RUN
                      </span>
                    ) : isPass ? (
                      <span
                        data-testid={`test-case-status-${index}`}
                        className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        PASS
                      </span>
                    ) : isFail ? (
                      <span
                        data-testid={`test-case-status-${index}`}
                        className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-600 dark:text-rose-400"
                      >
                        <XCircle className="h-3 w-3" />
                        FAIL
                      </span>
                    ) : null}

                    {result && !isCaseRunning && (
                      <span className="font-mono text-[11px] text-[var(--app-text-secondary)] tabular-nums">
                        {result.durationMs} мс
                      </span>
                    )}

                    {result && !isCaseRunning && (
                      <button
                        type="button"
                        data-testid={`test-case-toggle-diff-${index}`}
                        onClick={() => toggleDiff(tc.id)}
                        aria-expanded={showDiff}
                        title={showDiff ? 'Скрыть результат' : 'Показать результат / diff'}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)]"
                      >
                        {showDiff ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        <span>Diff</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => onDeleteCase(tc.id)}
                      aria-label={`Удалить ${tc.name}`}
                      title="Удалить тест"
                      data-testid={`test-case-delete-${index}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-[var(--app-text-muted)] transition-colors hover:bg-rose-500/10 hover:text-rose-500 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Stdin & Expected output inputs */}
                <div className="grid grid-cols-1 gap-2.5 p-2.5 @[480px]:grid-cols-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-[var(--app-text-secondary)]">
                      Ввод (stdin)
                    </span>
                    <textarea
                      rows={2}
                      value={tc.stdin}
                      disabled={isRunning}
                      onChange={(e) => onUpdateCase(tc.id, { stdin: e.target.value })}
                      data-testid={`test-case-stdin-${index}`}
                      placeholder="Например: 5 10"
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="off"
                      className="w-full resize-y rounded-md border border-[var(--app-border-strong)] bg-[var(--app-inset)] px-2.5 py-2 font-mono text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] outline-none focus:border-[var(--app-accent)]"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-[var(--app-text-secondary)]">
                      Ожидаемый вывод
                    </span>
                    <textarea
                      rows={2}
                      value={tc.expectedOutput}
                      disabled={isRunning}
                      onChange={(e) => onUpdateCase(tc.id, { expectedOutput: e.target.value })}
                      data-testid={`test-case-expected-${index}`}
                      placeholder="Опционально (пробелы в конце строк игнорируются)"
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="off"
                      className="w-full resize-y rounded-md border border-[var(--app-border-strong)] bg-[var(--app-inset)] px-2.5 py-2 font-mono text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] outline-none focus:border-[var(--app-accent)]"
                    />
                  </label>
                </div>

                {/* Expandable Diff / Actual vs Expected output */}
                {showDiff && result && (
                  <div
                    data-testid={`test-case-diff-${index}`}
                    className="space-y-2 border-t border-[var(--app-border)] bg-[var(--app-inset)]/80 px-2.5 py-2.5 text-xs"
                  >
                    {result.errorMessage && (
                      <div className="flex items-start gap-1.5 text-rose-600 dark:text-rose-400">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="font-mono text-[11px] break-words">
                          {result.errorMessage}
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 @[440px]:grid-cols-2">
                      <div className="min-w-0">
                        <div className="mb-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Ожидалось
                        </div>
                        <pre className="max-h-36 overflow-auto rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] p-2 font-mono text-[11px] text-[var(--app-text)] whitespace-pre-wrap break-words">
                          {tc.expectedOutput.trim().length > 0
                            ? normalizeTestOutput(tc.expectedOutput)
                            : '(не задано — проверялся код выхода 0)'}
                        </pre>
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`mb-1 text-[11px] font-semibold ${
                            isPass
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          Получено
                        </div>
                        <pre className="max-h-36 overflow-auto rounded-md border border-[var(--app-border)] bg-[var(--app-surface)] p-2 font-mono text-[11px] text-[var(--app-text)] whitespace-pre-wrap break-words">
                          {result.actualOutput.length > 0
                            ? normalizeTestOutput(result.actualOutput)
                            : '(пустой вывод)'}
                        </pre>
                      </div>
                    </div>

                    {result.stderr && (
                      <div className="min-w-0">
                        <div className="mb-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          stderr
                        </div>
                        <pre className="max-h-28 overflow-auto rounded-md border border-rose-500/30 bg-rose-500/5 p-2 font-mono text-[11px] text-rose-600 dark:text-rose-300 whitespace-pre-wrap break-words">
                          {result.stderr}
                        </pre>
                      </div>
                    )}

                    {result.warnings.length > 0 && (
                      <div className="space-y-1 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                        {result.warnings.map((w, wi) => (
                          <div key={wi} className="flex items-start gap-1.5">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span className="break-words">{w}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
