import type { Language } from '../types/compiler';
import { compileInBrowser } from '../runtime/cppEngine';
import {
  InteractiveStdin,
  RuntimeAbortError,
  runProgram,
  StackOverflowError,
  WatchdogLimitError,
} from '../runtime/interpreter';
import type { VirtualFile } from '../vfs/types';
import { decodeUtf8, normalizePath } from '../vfs/vfsHelpers';

export interface UserTestCase {
  id: string;
  name: string;
  stdin: string;
  expectedOutput: string;
}

export type TestCaseStatus = 'idle' | 'running' | 'pass' | 'fail' | 'error';

export interface TestCaseRunResult {
  caseId: string;
  status: TestCaseStatus;
  durationMs: number;
  actualOutput: string;
  expectedOutput: string;
  stderr: string;
  warnings: string[];
  exitCode: number | null;
  errorMessage?: string;
}

export interface BatchTestSummary {
  total: number;
  passed: number;
  failed: number;
  totalDurationMs: number;
  compileError?: string;
  results: TestCaseRunResult[];
}

export const TEST_CASES_STORAGE_KEY = 'cppstudio.testCases.v1';

export function normalizeTestOutput(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '');
}

export function outputsMatch(actual: string, expected: string): boolean {
  return normalizeTestOutput(actual) === normalizeTestOutput(expected);
}

export function createTestCaseId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyTestCase(existingCount: number): UserTestCase {
  return {
    id: createTestCaseId(),
    name: `Тест #${existingCount + 1}`,
    stdin: '',
    expectedOutput: '',
  };
}

function readAllStoredTestCases(): Record<string, UserTestCase[]> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(TEST_CASES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, UserTestCase[]> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(val)) continue;
      result[key] = val
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id ? item.id : createTestCaseId(),
          name: typeof item.name === 'string' && item.name ? item.name : `Тест #${idx + 1}`,
          stdin: typeof item.stdin === 'string' ? item.stdin : '',
          expectedOutput: typeof item.expectedOutput === 'string' ? item.expectedOutput : '',
        }));
    }
    return result;
  } catch {
    return {};
  }
}

export function loadTestCasesForFile(filePath: string): UserTestCase[] {
  const key = normalizePath(filePath);
  const all = readAllStoredTestCases();
  return all[key] ? all[key].map((tc) => ({ ...tc })) : [];
}

export function saveTestCasesForFile(filePath: string, cases: UserTestCase[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const key = normalizePath(filePath);
    const all = readAllStoredTestCases();
    all[key] = cases.map((tc) => ({
      id: tc.id,
      name: tc.name,
      stdin: tc.stdin,
      expectedOutput: tc.expectedOutput,
    }));
    localStorage.setItem(TEST_CASES_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors in restricted WebKit private contexts
  }
}

export interface RunBatchTestCasesOptions {
  code: string;
  language: Language;
  entryFile: string;
  virtualFiles: VirtualFile[];
  initialFolders: string[];
  testCases: UserTestCase[];
  sanitizerEnabled?: boolean;
  maxSteps?: number;
  maxCallDepth?: number;
  yieldEverySteps?: number;
  signal?: AbortSignal;
  onCaseStart?: (caseId: string) => void;
  onCaseComplete?: (result: TestCaseRunResult) => void;
}

export async function runBatchTestCases(
  options: RunBatchTestCasesOptions
): Promise<BatchTestSummary> {
  const suiteStarted = performance.now();
  const textFiles: Record<string, string> = {};
  for (const file of options.virtualFiles) {
    if (!file.isBinary) {
      textFiles[file.name] = file.content;
    }
  }
  textFiles[options.entryFile] = options.code;

  const compiled = compileInBrowser(options.code, options.language, textFiles, options.entryFile);
  if (!compiled.ok || !compiled.program) {
    const compileError = compiled.rawCompilerOutput || 'Ошибка компиляции';
    const failedResults: TestCaseRunResult[] = options.testCases.map((tc) => {
      const r: TestCaseRunResult = {
        caseId: tc.id,
        status: 'error',
        durationMs: 0,
        actualOutput: '',
        expectedOutput: tc.expectedOutput,
        stderr: compileError,
        warnings: [],
        exitCode: null,
        errorMessage: 'Ошибка компиляции',
      };
      options.onCaseComplete?.(r);
      return r;
    });
    return {
      total: options.testCases.length,
      passed: 0,
      failed: options.testCases.length,
      totalDurationMs: Math.max(0, Math.round(performance.now() - suiteStarted)),
      compileError,
      results: failedResults,
    };
  }

  const results: TestCaseRunResult[] = [];

  for (const tc of options.testCases) {
    if (options.signal?.aborted) {
      break;
    }

    options.onCaseStart?.(tc.id);
    const caseStarted = performance.now();

    // Isolated deep-cloned VFS sandbox per test case: NEVER mutates user workspace or IndexedDB
    const sandboxFiles: Record<string, Uint8Array> = {};
    for (const file of options.virtualFiles) {
      sandboxFiles[file.name] = new Uint8Array(file.bytes);
    }

    let stdout = '';
    let stderr = '';
    const warnings: string[] = [];
    let exitCode: number | null = null;
    let errorMessage: string | undefined;

    const stdin = new InteractiveStdin({
      initial: tc.stdin,
      interactive: false,
    });

    try {
      exitCode = await runProgram(compiled.program, {
        onStdout: (chunk) => {
          stdout += chunk;
        },
        onStderr: (chunk) => {
          stderr += chunk;
        },
        onWarning: (msg) => {
          warnings.push(msg);
        },
        stdin,
        signal: options.signal ?? new AbortController().signal,
        initialFiles: sandboxFiles,
        initialFolders: [...options.initialFolders],
        sanitizerEnabled: options.sanitizerEnabled ?? true,
        maxSteps: options.maxSteps ?? 1_000_000,
        maxCallDepth: options.maxCallDepth ?? 512,
        yieldEverySteps: options.yieldEverySteps ?? 2_000,
      });
    } catch (err) {
      if (err instanceof RuntimeAbortError) {
        errorMessage = 'Остановлено пользователем';
        exitCode = null;
      } else if (err instanceof WatchdogLimitError) {
        errorMessage = err.message;
        stderr += (stderr ? '\n' : '') + err.message;
        exitCode = err.exitCode;
      } else if (err instanceof StackOverflowError) {
        errorMessage = err.message;
        stderr += (stderr ? '\n' : '') + err.message;
        exitCode = 1;
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        errorMessage = msg;
        stderr += (stderr ? '\n' : '') + msg;
        exitCode = 1;
      }
    }

    const durationMs = Math.max(0, Math.round(performance.now() - caseStarted));
    const hasExpected = tc.expectedOutput.trim().length > 0;
    let status: TestCaseStatus;
    if (errorMessage) {
      status = 'fail';
    } else if (exitCode !== 0) {
      status = 'fail';
      errorMessage = `Код выхода: ${exitCode ?? 'неизвестно'}`;
    } else if (!hasExpected) {
      status = 'pass';
    } else {
      status = outputsMatch(stdout, tc.expectedOutput) ? 'pass' : 'fail';
    }

    const result: TestCaseRunResult = {
      caseId: tc.id,
      status,
      durationMs,
      actualOutput: stdout,
      expectedOutput: tc.expectedOutput,
      stderr: stderr.trim(),
      warnings,
      exitCode,
      errorMessage,
    };
    results.push(result);
    options.onCaseComplete?.(result);

    if (options.signal?.aborted) {
      break;
    }
  }

  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.length - passed;
  return {
    total: options.testCases.length,
    passed,
    failed,
    totalDurationMs: Math.max(0, Math.round(performance.now() - suiteStarted)),
    results,
  };
}

export function decodeSandboxPreview(bytes: Uint8Array): string {
  return decodeUtf8(bytes);
}
