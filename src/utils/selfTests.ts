import type { Language } from '../types/compiler';
import { compileInBrowser } from '../runtime/cppEngine';
import {
  InteractiveStdin,
  runProgram,
  StackOverflowError,
  WatchdogLimitError,
} from '../runtime/interpreter';
import { StreamAbortError } from '../runtime/streams';
import { decodeUtf8 } from '../vfs/vfsHelpers';

export interface SelfTestResult {
  id: string;
  index: number;
  name: string;
  passed: boolean;
  durationMs: number;
  details?: string;
  expected?: string;
  actual?: string;
}

export interface SelfTestSuiteSummary {
  total: number;
  passed: number;
  failed: number;
  totalDurationMs: number;
  results: SelfTestResult[];
}

interface SandboxRunOptions {
  code: string;
  language: Language;
  stdinText?: string;
  initialFiles?: Record<string, string | Uint8Array>;
  initialFolders?: string[];
  maxSteps?: number;
  maxCallDepth?: number;
  yieldEverySteps?: number;
}

interface SandboxRunOutcome {
  compiledOk: boolean;
  compileError: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  reason?: string;
  vfs: Record<string, Uint8Array>;
}

async function runInIsolatedSandbox(options: SandboxRunOptions): Promise<SandboxRunOutcome> {
  const initialTextFiles: Record<string, string> = {};
  if (options.initialFiles) {
    for (const [k, v] of Object.entries(options.initialFiles)) {
      initialTextFiles[k] = typeof v === 'string' ? v : decodeUtf8(v);
    }
  }

  const entryFile = options.language === 'cpp' ? 'selftest.cpp' : 'selftest.c';
  const compiled = compileInBrowser(options.code, options.language, initialTextFiles, entryFile);
  if (!compiled.ok || !compiled.program) {
    return {
      compiledOk: false,
      compileError: compiled.rawCompilerOutput || 'Ошибка компиляции',
      stdout: '',
      stderr: '',
      exitCode: null,
      vfs: {},
    };
  }

  let stdout = '';
  let stderr = '';
  let finalVfs: Record<string, Uint8Array> = {};
  const controller = new AbortController();
  const stdin = new InteractiveStdin({
    initial: options.stdinText ?? '',
    interactive: false,
  });

  try {
    const exitCode = await runProgram(compiled.program, {
      onStdout: (chunk) => {
        stdout += chunk;
      },
      onStderr: (chunk) => {
        stderr += chunk;
      },
      stdin,
      signal: controller.signal,
      initialFiles: options.initialFiles,
      initialFolders: options.initialFolders,
      maxSteps: options.maxSteps,
      maxCallDepth: options.maxCallDepth,
      yieldEverySteps: options.yieldEverySteps,
      onVfsFinalSync: (snapshot) => {
        finalVfs = snapshot;
      },
    });

    return {
      compiledOk: true,
      compileError: '',
      stdout,
      stderr,
      exitCode,
      vfs: finalVfs,
    };
  } catch (err) {
    if (err instanceof WatchdogLimitError) {
      stderr += `\n${err.message}\n`;
      return {
        compiledOk: true,
        compileError: '',
        stdout,
        stderr,
        exitCode: err.exitCode,
        reason: err.message,
        vfs: finalVfs,
      };
    }
    if (err instanceof StreamAbortError) {
      return {
        compiledOk: true,
        compileError: '',
        stdout,
        stderr,
        exitCode: null,
        reason: err.message,
        vfs: finalVfs,
      };
    }
    if (err instanceof StackOverflowError) {
      stderr += `\n${err.message}\n`;
      return {
        compiledOk: true,
        compileError: '',
        stdout,
        stderr,
        exitCode: 1,
        reason: err.message,
        vfs: finalVfs,
      };
    }
    const msg = err instanceof Error ? err.message : String(err);
    stderr += `\n${msg}\n`;
    return {
      compiledOk: true,
      compileError: '',
      stdout,
      stderr,
      exitCode: 1,
      reason: msg,
      vfs: finalVfs,
    };
  }
}

interface SelfTestCase {
  id: string;
  name: string;
  execute: () => Promise<{
    passed: boolean;
    details?: string;
    expected?: string;
    actual?: string;
  }>;
}

const SELF_TEST_CASES: SelfTestCase[] = [
  {
    id: 'basic-cpp-recursion',
    name: 'Арифметика, циклы, функции и рекурсия (C++)',
    execute: async () => {
      const code = `#include <iostream>
using namespace std;

int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}

int fib(int n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}

int main() {
    int sqSum = 0;
    for (int i = 1; i <= 5; i++) {
        sqSum += i * i;
    }
    cout << "FACT=" << fact(6) << "|FIB=" << fib(8) << "|SQ=" << sqSum << "\\n";
    return 0;
}`;
      const res = await runInIsolatedSandbox({ code, language: 'cpp' });
      const expected = 'FACT=720|FIB=21|SQ=55';
      const actual = res.stdout.trim();
      if (!res.compiledOk) {
        return { passed: false, details: res.compileError };
      }
      const passed = res.exitCode === 0 && actual === expected && res.stderr === '';
      return {
        passed,
        expected,
        actual: res.stderr ? `${actual} (stderr: ${res.stderr.trim()})` : actual,
        details: passed ? 'exitCode=0' : `Несовпадение вывода (exitCode=${res.exitCode})`,
      };
    },
  },
  {
    id: 'sstream-cin-ws-getline',
    name: '<sstream> + std::cin с std::ws и std::getline',
    execute: async () => {
      const code = `#include <iostream>
#include <sstream>
#include <string>
using namespace std;

int main() {
    int count = 0;
    string title;
    cin >> count >> ws;
    getline(cin, title);

    istringstream iss("10 25 35");
    int x = 0, sum = 0;
    while (iss >> x) {
        sum += x;
    }
    ostringstream oss;
    oss << count << "|" << title << "|" << sum;
    cout << oss.str() << "\\n";
    return 0;
}`;
      const res = await runInIsolatedSandbox({
        code,
        language: 'cpp',
        stdinText: '  42\n   Привет, C++ Studio!\n',
      });
      const expected = '42|Привет, C++ Studio!|70';
      const actual = res.stdout.trim();
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const passed = res.exitCode === 0 && actual === expected;
      return {
        passed,
        expected,
        actual,
        details: passed ? 'std::ws, getline и stringstream отработали точно' : res.stderr || 'Ошибка разбора потока',
      };
    },
  },
  {
    id: 'fstream-raii-vector',
    name: '<fstream> запись/чтение (ofstream, ifstream, vector, RAII)',
    execute: async () => {
      const code = `#include <fstream>
#include <iostream>
#include <string>
#include <vector>
using namespace std;

int main() {
    {
        ofstream out("notes.txt");
        out << "alpha\\n";
        out << "beta\\n";
        out << "gamma\\n";
    }
    ifstream in("notes.txt");
    vector<string> lines;
    string line;
    while (getline(in, line)) {
        lines.push_back(line);
    }
    cout << lines.size() << ":" << lines[0] << "," << lines[2] << "\\n";
    return 0;
}`;
      const res = await runInIsolatedSandbox({ code, language: 'cpp' });
      const expected = '3:alpha,gamma';
      const actual = res.stdout.trim();
      const vfsBytes = res.vfs['notes.txt'];
      const vfsText = vfsBytes ? decodeUtf8(vfsBytes) : '';
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const passed =
        res.exitCode === 0 &&
        actual === expected &&
        vfsText === 'alpha\nbeta\ngamma\n';
      return {
        passed,
        expected: `${expected} + VFS(notes.txt)`,
        actual: `${actual} + VFS(${JSON.stringify(vfsText)})`,
        details: passed ? 'RAII закрытие и чтение в vector подтверждены' : res.stderr || 'Несовпадение VFS или вывода',
      };
    },
  },
  {
    id: 'fstream-flags-fail',
    name: '<fstream> флаги (ios::trunc, ios::app, .fail())',
    execute: async () => {
      const code = `#include <fstream>
#include <iostream>
#include <string>
using namespace std;

int main() {
    ifstream missing("no_such_file.txt");
    bool missingFailed = missing.fail();

    ofstream f1("log.txt", ios::out | ios::trunc);
    f1 << "fresh\\n";
    f1.close();

    ofstream f2("log.txt", ios::out | ios::app);
    f2 << "added\\n";
    f2.close();

    ifstream in("log.txt");
    string a, b;
    getline(in, a);
    getline(in, b);
    cout << (missingFailed ? "FAIL_OK" : "FAIL_BAD") << "|" << a << "|" << b << "\\n";
    return 0;
}`;
      const res = await runInIsolatedSandbox({
        code,
        language: 'cpp',
        initialFiles: { 'log.txt': 'stale_old_content\n' },
      });
      const expected = 'FAIL_OK|fresh|added';
      const actual = res.stdout.trim();
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const passed = res.exitCode === 0 && actual === expected;
      return {
        passed,
        expected,
        actual,
        details: passed ? 'trunc, app и проверка отсутствующего файла верны' : res.stderr || 'Несовпадение флагов fstream',
      };
    },
  },
  {
    id: 'cstdio-text-io',
    name: '<cstdio> текстовый I/O (fopen w/a/r, fprintf, fscanf, fgets, NULL)',
    execute: async () => {
      const code = `#include <stdio.h>
#include <string.h>

int main(void) {
    FILE *missing = fopen("absent.txt", "r");
    int nullOk = (missing == NULL);

    FILE *w = fopen("cfile.txt", "w");
    fprintf(w, "%d %s\\n", 77, "hello");
    fclose(w);

    FILE *a = fopen("cfile.txt", "a");
    fprintf(a, "second line\\n");
    fclose(a);

    FILE *r = fopen("cfile.txt", "r");
    int num = 0;
    char word[32];
    char rest[64];
    char line2[64];
    fscanf(r, "%d %31s", &num, word);
    fgets(rest, 64, r);
    fgets(line2, 64, r);
    fclose(r);

    size_t len = strlen(line2);
    if (len > 0 && line2[len - 1] == '\\n') line2[len - 1] = '\\0';

    printf("%d|%d|%s|%s\\n", nullOk, num, word, line2);
    return 0;
}`;
      const res = await runInIsolatedSandbox({ code, language: 'c' });
      const expected = '1|77|hello|second line';
      const actual = res.stdout.trim();
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const passed = res.exitCode === 0 && actual === expected;
      return {
        passed,
        expected,
        actual,
        details: passed ? 'fopen/fprintf/fscanf/fgets/NULL прошли проверку' : res.stderr || 'Ошибка C stdio',
      };
    },
  },
  {
    id: 'c-binary-struct-fwrite-fread',
    name: 'Бинарный struct через C fwrite/fread ("wb"/"rb")',
    execute: async () => {
      const code = `#include <stdio.h>

struct Record {
    int id;
    double score;
    char tag[8];
};

int main(void) {
    struct Record out[2] = {
        {101, 9.5, "A1"},
        {202, 4.25, "B2"}
    };

    FILE *fw = fopen("records.bin", "wb");
    size_t nw = fwrite(out, sizeof(struct Record), 2, fw);
    fclose(fw);

    struct Record in[2];
    FILE *fr = fopen("records.bin", "rb");
    size_t nr = fread(in, sizeof(struct Record), 2, fr);
    fclose(fr);

    printf("%d|%d|%d|%.1f|%s|%d|%.2f|%s\\n",
        (int)nw, (int)nr,
        in[0].id, in[0].score, in[0].tag,
        in[1].id, in[1].score, in[1].tag);
    return 0;
}`;
      const res = await runInIsolatedSandbox({ code, language: 'c' });
      const expected = '2|2|101|9.5|A1|202|4.25|B2';
      const actual = res.stdout.trim();
      const binBytes = res.vfs['records.bin'];
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const passed =
        res.exitCode === 0 &&
        actual === expected &&
        binBytes instanceof Uint8Array &&
        binBytes.byteLength > 0;
      return {
        passed,
        expected,
        actual: `${actual} (${binBytes?.byteLength ?? 0} Б)`,
        details: passed ? `Записано ${binBytes.byteLength} байт` : res.stderr || 'Ошибка бинарного fwrite/fread',
      };
    },
  },
  {
    id: 'cpp-binary-struct-reinterpret-cast',
    name: 'Бинарный struct через C++ ios::binary + reinterpret_cast',
    execute: async () => {
      const code = `#include <fstream>
#include <iostream>
using namespace std;

struct Point {
    int id;
    double x;
    double y;
};

int main() {
    Point p;
    p.id = 7;
    p.x = -3.5;
    p.y = 12.25;

    ofstream out("point.bin", ios::binary);
    out.write(reinterpret_cast<const char*>(&p), sizeof(Point));
    out.close();

    Point q;
    q.id = 0;
    q.x = 0.0;
    q.y = 0.0;

    ifstream in("point.bin", ios::binary);
    in.read(reinterpret_cast<char*>(&q), sizeof(Point));
    in.close();

    cout << q.id << "|" << q.x << "|" << q.y << "\\n";
    return 0;
}`;
      const res = await runInIsolatedSandbox({ code, language: 'cpp' });
      const expected = '7|-3.5|12.25';
      const actual = res.stdout.trim();
      const binBytes = res.vfs['point.bin'];
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const passed =
        res.exitCode === 0 &&
        actual === expected &&
        binBytes instanceof Uint8Array &&
        binBytes.byteLength >= 20;
      return {
        passed,
        expected,
        actual: `${actual} (${binBytes?.byteLength ?? 0} Б)`,
        details: passed ? `Бинарный roundtrip ${binBytes.byteLength} байт` : res.stderr || 'Ошибка ios::binary',
      };
    },
  },
  {
    id: 'nested-folder-paths',
    name: 'Вложенные папки ("dir/sub/data.bin") в песочнице VFS',
    execute: async () => {
      const code = `#include <stdio.h>

int main(void) {
    int values[3] = {11, 22, 33};
    FILE *fw = fopen("dir/sub/data.bin", "wb");
    if (fw == NULL) {
        printf("OPEN_W_FAIL\\n");
        return 1;
    }
    fwrite(values, sizeof(int), 3, fw);
    fclose(fw);

    int loaded[3] = {0, 0, 0};
    FILE *fr = fopen("dir/sub/data.bin", "rb");
    if (fr == NULL) {
        printf("OPEN_R_FAIL\\n");
        return 1;
    }
    fread(loaded, sizeof(int), 3, fr);
    fclose(fr);

    printf("%d,%d,%d\\n", loaded[0], loaded[1], loaded[2]);
    return 0;
}`;
      const res = await runInIsolatedSandbox({ code, language: 'c' });
      const expected = '11,22,33';
      const actual = res.stdout.trim();
      const nestedBytes = res.vfs['dir/sub/data.bin'];
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const passed =
        res.exitCode === 0 &&
        actual === expected &&
        nestedBytes instanceof Uint8Array &&
        nestedBytes.byteLength === 12;
      return {
        passed,
        expected: `${expected} + dir/sub/data.bin (12 Б)`,
        actual: `${actual} (${nestedBytes?.byteLength ?? 0} Б)`,
        details: passed ? 'Родительские папки созданы автоматически' : res.stderr || 'Не найден вложенный путь в VFS',
      };
    },
  },
  {
    id: 'raw-binary-vfs-null-bytes',
    name: 'Целостность сырых байтов VFS (включая \\0 и 0x80..0xFF для Hex Dump)',
    execute: async () => {
      const code = `#include <stdio.h>

int main(void) {
    unsigned char raw[8] = {0, 1, 127, 128, 0, 255, 65, 0};
    FILE *fw = fopen("raw.bin", "wb");
    fwrite(raw, 1, 8, fw);
    fclose(fw);
    return 0;
}`;
      const expectedBytes = [0x00, 0x01, 0x7f, 0x80, 0x00, 0xff, 0x41, 0x00];
      const res = await runInIsolatedSandbox({ code, language: 'c' });
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const saved = res.vfs['raw.bin'];
      const actualArr = saved ? Array.from(saved) : [];
      const exactMatch =
        res.exitCode === 0 &&
        saved instanceof Uint8Array &&
        actualArr.length === expectedBytes.length &&
        expectedBytes.every((b, idx) => actualArr[idx] === b);
      const fmtHex = (arr: number[]) =>
        arr.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
      return {
        passed: exactMatch,
        expected: fmtHex(expectedBytes),
        actual: fmtHex(actualArr),
        details: exactMatch ? 'Точное совпадение всех 8 байт с 0x00 и 0xFF' : 'Обнаружено искажение байтов',
      };
    },
  },
  {
    id: 'c-pointers-and-arrays',
    name: 'Указатели и массивы в C (&, *, индексация, изменение в функции)',
    execute: async () => {
      const code = `#include <stdio.h>

void swap_ints(int *a, int *b) {
    int tmp = *a;
    *a = *b;
    *b = tmp;
}

void scale_arr(int *arr, int n, int factor) {
    for (int i = 0; i < n; i++) {
        *(arr + i) = arr[i] * factor;
    }
}

int main(void) {
    int x = 5, y = 9;
    swap_ints(&x, &y);
    int nums[4] = {1, 2, 3, 4};
    scale_arr(nums, 4, 3);
    printf("%d,%d|%d,%d,%d,%d\\n", x, y, nums[0], nums[1], nums[2], nums[3]);
    return 0;
}`;
      const res = await runInIsolatedSandbox({ code, language: 'c' });
      const expected = '9,5|3,6,9,12';
      const actual = res.stdout.trim();
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const passed = res.exitCode === 0 && actual === expected;
      return {
        passed,
        expected,
        actual,
        details: passed ? 'Арифметика указателей и разыменование корректны' : res.stderr || 'Ошибка работы с указателями',
      };
    },
  },
  {
    id: 'watchdog-infinite-loop',
    name: 'Watchdog бесконечного цикла (while (true) {})',
    execute: async () => {
      const code = `int main() {
    while (true) {}
    return 0;
}`;
      const res = await runInIsolatedSandbox({
        code,
        language: 'cpp',
        maxSteps: 20_000,
        yieldEverySteps: 2_000,
      });
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const expectedMsg = 'Выполнение остановлено: превышен лимит шагов (возможен бесконечный цикл)';
      const hasMessage =
        (res.reason ?? '').includes(expectedMsg) || res.stderr.includes(expectedMsg);
      const passed = res.exitCode === 124 && hasMessage;
      return {
        passed,
        expected: `exitCode=124, "${expectedMsg}"`,
        actual: `exitCode=${res.exitCode}, reason=${res.reason ?? res.stderr.trim()}`,
        details: passed ? 'Цикл остановлен сторожевым таймером без зависания UI' : 'Watchdog не сработал корректно',
      };
    },
  },
  {
    id: 'watchdog-infinite-recursion',
    name: 'Watchdog бесконечной рекурсии (void f() { f(); })',
    execute: async () => {
      const code = `void f() {
    f();
}
int main() {
    f();
    return 0;
}`;
      const res = await runInIsolatedSandbox({
        code,
        language: 'cpp',
        maxCallDepth: 512,
      });
      if (!res.compiledOk) return { passed: false, details: res.compileError };
      const expectedFragment =
        'Ошибка времени выполнения: переполнение стека вызовов (бесконечная рекурсия';
      const hasMessage =
        (res.reason ?? '').includes(expectedFragment) || res.stderr.includes(expectedFragment);
      const passed = res.exitCode === 1 && hasMessage;
      return {
        passed,
        expected: `exitCode=1, "${expectedFragment}...)"`,
        actual: `exitCode=${res.exitCode}, stderr=${res.stderr.trim()}`,
        details: passed ? 'Переполнение стека перехвачено на лимите 512 кадров' : 'Ошибка рекурсии не перехвачена',
      };
    },
  },
];

export const SELF_TEST_COUNT = SELF_TEST_CASES.length;

export async function runCompilerSelfTests(
  onProgress?: (result: SelfTestResult, completedCount: number, totalCount: number) => void
): Promise<SelfTestSuiteSummary> {
  const suiteStartedAt = performance.now();
  const results: SelfTestResult[] = [];
  const total = SELF_TEST_CASES.length;

  for (let i = 0; i < total; i += 1) {
    const tc = SELF_TEST_CASES[i];
    const startedAt = performance.now();
    let result: SelfTestResult;
    try {
      const outcome = await tc.execute();
      result = {
        id: tc.id,
        index: i + 1,
        name: tc.name,
        passed: outcome.passed,
        durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
        details: outcome.details,
        expected: outcome.expected,
        actual: outcome.actual,
      };
    } catch (err) {
      result = {
        id: tc.id,
        index: i + 1,
        name: tc.name,
        passed: false,
        durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
        details: err instanceof Error ? err.message : String(err),
      };
    }

    results.push(result);
    onProgress?.(result, i + 1, total);
  }

  const passed = results.filter((r) => r.passed).length;
  return {
    total,
    passed,
    failed: total - passed,
    totalDurationMs: Math.max(0, Math.round(performance.now() - suiteStartedAt)),
    results,
  };
}
