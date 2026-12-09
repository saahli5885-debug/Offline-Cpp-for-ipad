import {
  Bug,
  Layers,
  Loader2,
  Play,
  Square,
  StepForward,
  Trash2,
} from 'lucide-react';
import type { RunStatus } from '../types/compiler';
import type {
  DebugArray1DWatch,
  DebugMatrix2DWatch,
  DebugPauseSnapshot,
  DebugScalarWatch,
  DebugWatchItem,
} from '../utils/debuggerTypes';

interface DebuggerPanelProps {
  entryFile: string;
  status: RunStatus;
  isDebugSession: boolean;
  snapshot: DebugPauseSnapshot | null;
  breakpoints: number[];
  onStartDebug: () => void;
  onContinue: () => void;
  onStep: () => void;
  onStop: () => void;
  onClearBreakpoints: () => void;
  onJumpToLine: (line: number) => void;
}

function WatchScopeBlock({
  title,
  items,
  testIdPrefix,
}: {
  title: string;
  items: DebugWatchItem[];
  testIdPrefix: string;
}) {
  if (items.length === 0) return null;

  const scalars = items.filter((it): it is DebugScalarWatch => it.kind === 'scalar');
  const arrays1d = items.filter((it): it is DebugArray1DWatch => it.kind === 'array1d');
  const matrices2d = items.filter((it): it is DebugMatrix2DWatch => it.kind === 'matrix2d');

  return (
    <div data-testid={`${testIdPrefix}-watch-section`} className="space-y-2.5">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--app-text-muted)]">
        {title}
      </div>

      {scalars.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]/70">
          <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[var(--app-border)] bg-[var(--app-elevated)]/60 text-[11px] text-[var(--app-text-muted)]">
                <th className="px-2.5 py-1.5 font-semibold">Имя</th>
                <th className="px-2.5 py-1.5 font-semibold">Тип</th>
                <th className="px-2.5 py-1.5 font-semibold">Значение</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--app-border)]/70">
              {scalars.map((item) => (
                <tr key={item.name} data-testid={`debug-var-${item.name}`}>
                  <td className="px-2.5 py-1.5 font-semibold text-[var(--app-text)] whitespace-nowrap">
                    {item.name}
                  </td>
                  <td className="px-2.5 py-1.5 text-[var(--app-text-secondary)] whitespace-nowrap">
                    {item.type}
                  </td>
                  <td className="px-2.5 py-1.5 text-[var(--app-accent)] break-all">
                    {item.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {arrays1d.map((arr) => (
        <div
          key={arr.name}
          data-testid={`debug-array-${arr.name}`}
          className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]/70 p-2.5"
        >
          <div className="mb-1.5 flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="font-semibold text-[var(--app-text)]">{arr.name}</span>
            <span className="text-[11px] text-[var(--app-text-secondary)]">{arr.type}</span>
            <span className="rounded bg-[var(--app-inset)] px-1.5 py-0.5 text-[10px] text-[var(--app-text-muted)] tabular-nums">
              размер: {arr.length}
            </span>
          </div>
          {arr.elements.length === 0 ? (
            <div className="font-mono text-[11px] text-[var(--app-text-muted)]">(пусто)</div>
          ) : (
            <div className="flex flex-wrap gap-1.5 font-mono text-xs tabular-nums">
              {arr.elements.map((val, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center rounded border border-[var(--app-border)] bg-[var(--app-inset)] px-1.5 py-0.5 text-[11px]"
                >
                  <span className="text-[var(--app-text-muted)]">[{idx}]=</span>
                  <span className="font-medium text-[var(--app-text)]">{val}</span>
                </span>
              ))}
              {arr.truncated && (
                <span className="inline-flex items-center px-1.5 py-0.5 text-[11px] text-[var(--app-text-muted)]">
                  ... (+{arr.length - arr.elements.length})
                </span>
              )}
            </div>
          )}
        </div>
      ))}

      {matrices2d.map((mat) => (
        <div
          key={mat.name}
          data-testid={`debug-matrix-${mat.name}`}
          className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]/70 p-2.5"
        >
          <div className="mb-2 flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="font-semibold text-[var(--app-text)]">{mat.name}</span>
            <span className="text-[11px] text-[var(--app-text-secondary)]">{mat.type}</span>
            <span className="rounded bg-[var(--app-inset)] px-1.5 py-0.5 text-[10px] text-[var(--app-text-muted)] tabular-nums">
              {mat.rows} × {mat.cols}
            </span>
          </div>
          <div className="overflow-x-auto rounded border border-[var(--app-border)] bg-[var(--app-inset)]">
            <table
              data-testid="debug-matrix-table"
              className="w-max min-w-full border-collapse text-right font-mono text-xs tabular-nums"
            >
              <thead>
                <tr className="border-b border-[var(--app-border)] bg-[var(--app-elevated)]/60 text-[10px] text-[var(--app-text-muted)]">
                  <th className="border-r border-[var(--app-border)] px-2 py-1 text-center">
                    r\c
                  </th>
                  {Array.from({ length: mat.cells[0]?.length ?? 0 }).map((_, colIdx) => (
                    <th key={colIdx} className="px-2.5 py-1 font-medium">
                      [{colIdx}]
                    </th>
                  ))}
                  {mat.truncatedCols && <th className="px-2 py-1">...</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--app-border)]/70">
                {mat.cells.map((row, rowIdx) => (
                  <tr key={rowIdx}>
                    <th className="border-r border-[var(--app-border)] bg-[var(--app-elevated)]/40 px-2 py-1 text-center text-[10px] font-medium text-[var(--app-text-muted)]">
                      [{rowIdx}]
                    </th>
                    {row.map((cellVal, colIdx) => (
                      <td
                        key={colIdx}
                        className="px-2.5 py-1 text-[var(--app-text)] whitespace-nowrap"
                      >
                        {cellVal}
                      </td>
                    ))}
                    {mat.truncatedCols && (
                      <td className="px-2 py-1 text-[var(--app-text-muted)]">...</td>
                    )}
                  </tr>
                ))}
                {mat.truncatedRows && (
                  <tr>
                    <td
                      colSpan={(mat.cells[0]?.length ?? 0) + (mat.truncatedCols ? 2 : 1)}
                      className="px-2.5 py-1 text-center text-[11px] text-[var(--app-text-muted)]"
                    >
                      ... ещё {mat.rows - mat.cells.length} строк
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DebuggerPanel({
  entryFile,
  status,
  isDebugSession,
  snapshot,
  breakpoints,
  onStartDebug,
  onContinue,
  onStep,
  onStop,
  onClearBreakpoints,
  onJumpToLine,
}: DebuggerPanelProps) {
  const isDebuggingActive = isDebugSession && status === 'running';
  const isPaused = isDebuggingActive && snapshot !== null;

  return (
    <div
      data-testid="debugger-panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--app-console)]"
    >
      {/* Controls Bar (>= 44px touch targets) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-border)] bg-[var(--app-surface)]/70 px-3 py-1.5">
        {isDebuggingActive ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="debug-continue-button"
                disabled={!isPaused}
                onClick={onContinue}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-current shrink-0" />
                <span>Продолжить</span>
              </button>

              <button
                type="button"
                data-testid="debug-step-button"
                disabled={!isPaused}
                onClick={onStep}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--app-accent)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--app-accent-hover)] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <StepForward className="h-3.5 w-3.5 shrink-0" />
                <span>Шаг (F10)</span>
              </button>

              <button
                type="button"
                data-testid="debug-stop-button"
                onClick={onStop}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-rose-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap"
              >
                <Square className="h-3 w-3 fill-current shrink-0" />
                <span>Остановить</span>
              </button>
            </div>

            {isPaused && snapshot ? (
              <button
                type="button"
                data-testid="debug-pause-badge"
                onClick={() => onJumpToLine(snapshot.line)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-blue-500/40 bg-blue-500/10 px-2.5 font-mono text-xs font-semibold text-blue-600 tabular-nums transition-colors hover:bg-blue-500/20 dark:text-blue-400"
              >
                <span>
                  Пауза · Строка {snapshot.line} · {snapshot.functionName}()
                </span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Выполняется...</span>
              </span>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="debug-start-panel-button"
                disabled={status === 'compiling' || status === 'running'}
                onClick={onStartDebug}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-[var(--app-accent)] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--app-accent-hover)] disabled:opacity-50 whitespace-nowrap"
              >
                <Bug className="h-3.5 w-3.5 shrink-0" />
                <span>Запустить отладку</span>
              </button>
              <span className="font-mono text-xs text-[var(--app-text-secondary)]">
                {entryFile}
              </span>
            </div>

            {breakpoints.length > 0 && (
              <button
                type="button"
                data-testid="debug-clear-breakpoints-button"
                onClick={onClearBreakpoints}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-3 text-xs font-medium text-[var(--app-text-secondary)] transition-colors hover:bg-[var(--app-hover)] hover:text-[var(--app-text)] whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                <span>Снять точки ({breakpoints.length})</span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Main Inspector Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {isPaused && snapshot ? (
          <>
            {/* Call Stack Breadcrumb */}
            {snapshot.callStack.length > 0 && (
              <div
                data-testid="debug-call-stack"
                className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]/70 px-2.5 py-2 text-xs"
              >
                <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--app-text-muted)]" />
                <span className="text-[11px] font-medium text-[var(--app-text-muted)]">
                  Стек:
                </span>
                {snapshot.callStack.map((frame, idx) => (
                  <span key={`${frame.functionName}-${idx}`} className="inline-flex items-center gap-1">
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-[var(--app-text-muted)]">
                        →
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onJumpToLine(frame.line)}
                      className="rounded bg-[var(--app-inset)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--app-text)] tabular-nums hover:bg-[var(--app-hover)]"
                    >
                      {frame.functionName}():{frame.line}
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Local & Global Watch */}
            {snapshot.locals.length === 0 && snapshot.globals.length === 0 ? (
              <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]/50 p-4 text-xs text-[var(--app-text-secondary)]">
                В текущей области видимости пока нет объявленных переменных. Нажмите «Шаг (F10)»,
                чтобы выполнить текущую строку.
              </div>
            ) : (
              <>
                <WatchScopeBlock
                  title="Локальные переменные"
                  items={snapshot.locals}
                  testIdPrefix="debug-locals"
                />
                <WatchScopeBlock
                  title="Глобальные переменные"
                  items={snapshot.globals}
                  testIdPrefix="debug-globals"
                />
              </>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)]/60 p-3.5 text-xs leading-relaxed text-[var(--app-text-secondary)]">
              <p className="font-medium text-[var(--app-text)]">
                Пошаговая отладка и инспектор массивов / матриц
              </p>
              <p className="mt-1">
                Нажмите на номер строки в редакторе, чтобы поставить красную точку останова, затем
                нажмите <strong className="text-[var(--app-text)]">«Отладка»</strong>. Если точки
                не расставлены, отладчик остановится на первой строке <code className="font-mono">main()</code>.
              </p>
            </div>

            {breakpoints.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--app-text-muted)]">
                  Активные точки останова ({breakpoints.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {breakpoints.map((line) => (
                    <button
                      key={line}
                      type="button"
                      onClick={() => onJumpToLine(line)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-elevated)] px-2.5 font-mono text-xs text-[var(--app-text)] tabular-nums transition-colors hover:bg-[var(--app-hover)]"
                    >
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                      <span>Строка {line}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
