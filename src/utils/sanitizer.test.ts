import assert from 'node:assert/strict';
import test from 'node:test';
import { compileInBrowser } from '../runtime/cppEngine';
import { InteractiveStdin, runProgram } from '../runtime/interpreter';
import { analyzeStaticWarnings, parseConsoleLineReferences } from './sanitizer';

async function executeCode(code: string, language: 'cpp' | 'c' = 'cpp', sanitizerEnabled = true) {
  const entry = language === 'cpp' ? 'main.cpp' : 'main.c';
  const compiled = compileInBrowser(code, language, { [entry]: code }, entry);
  assert.equal(compiled.ok, true, compiled.rawCompilerOutput);
  assert.ok(compiled.program);

  let stdout = '';
  let stderr = '';
  const warnings: string[] = [];
  let exitCode: number | null = null;
  let caughtError = '';

  try {
    exitCode = await runProgram(compiled.program, {
      onStdout: (c) => {
        stdout += c;
      },
      onStderr: (c) => {
        stderr += c;
      },
      onWarning: (w) => {
        warnings.push(w);
      },
      stdin: new InteractiveStdin({ initial: '', interactive: false }),
      signal: new AbortController().signal,
      sanitizerEnabled,
    });
  } catch (err) {
    caughtError = err instanceof Error ? err.message : String(err);
  }

  return { stdout, stderr, warnings, exitCode, caughtError, program: compiled.program };
}

test('Sanitizer: out-of-bounds static array access reports exact Russian message with line number', async () => {
  const code = `#include <iostream>
int main() {
    int arr[3] = {10, 20, 30};
    int x = arr[5];
    std::cout << x;
    return 0;
}`;
  const res = await executeCode(code, 'cpp', true);
  assert.match(res.caughtError, /Строка 4: выход за границы массива 'arr' \(индекс 5 при размере 3\)/);
});

test('Sanitizer: out-of-bounds std::vector access reports exact Russian message', async () => {
  const code = `#include <vector>
int main() {
    std::vector<int> v;
    v.push_back(7);
    int y = v[2];
    return y;
}`;
  const res = await executeCode(code, 'cpp', true);
  assert.match(res.caughtError, /Строка 5: выход за границы массива 'v' \(индекс 2 при размере 1\)/);
});

test('Sanitizer: NULL pointer dereference reports exact Russian message with line number', async () => {
  const code = `#include <stdio.h>
int main(void) {
    int *p = NULL;
    int v = *p;
    printf("%d", v);
    return 0;
}`;
  const res = await executeCode(code, 'c', true);
  assert.match(res.caughtError, /Строка 4: разыменование нулевого указателя \(NULL\)/);
});

test('Sanitizer: double free halts with exact Russian diagnostic', async () => {
  const code = `#include <stdlib.h>
int main(void) {
    int *p = (int*)malloc(sizeof(int) * 4);
    free(p);
    free(p);
    return 0;
}`;
  const res = await executeCode(code, 'c', true);
  assert.match(res.caughtError, /Строка 5: повторное освобождение памяти \(double free\)/);
});

test('Sanitizer: memory leak warning emitted on exit code 0 when malloc/new not freed', async () => {
  const code = `#include <stdlib.h>
int main(void) {
    int *a = (int*)malloc(16);
    int *b = (int*)calloc(2, 4);
    a[0] = 1;
    b[0] = 2;
    return 0;
}`;
  const res = await executeCode(code, 'c', true);
  assert.equal(res.exitCode, 0);
  assert.equal(res.warnings.length, 1);
  assert.match(res.warnings[0], /Утечка памяти: 2 блок\(ов\)/);
  assert.match(res.warnings[0], /строки: 3, 4/);
});

test('Sanitizer: no memory leak warning when all blocks are properly freed', async () => {
  const code = `#include <stdlib.h>
int main(void) {
    int *a = (int*)malloc(16);
    a[0] = 42;
    free(a);
    return 0;
}`;
  const res = await executeCode(code, 'c', true);
  assert.equal(res.exitCode, 0);
  assert.equal(res.warnings.length, 0);
});

test('Static analyzer: warns on assignment in condition and scanf missing & (but not %s or &x)', () => {
  const code = `#include <stdio.h>
int main(void) {
    int a = 0;
    char name[16];
    scanf("%d %s", a, name);
    scanf("%d", &a);
    if (a = 5) {
        printf("%d", a);
    }
    return 0;
}`;
  const compiled = compileInBrowser(code, 'c', { 'main.c': code }, 'main.c');
  assert.equal(compiled.ok, true);
  assert.ok(compiled.program);

  const warnings = analyzeStaticWarnings(compiled.program, 'main.c', code);
  assert.equal(warnings.length, 2);
  assert.equal(warnings[0].line, 5);
  assert.match(warnings[0].message, /в scanf переменная 'a' передана без '&'/);
  assert.equal(warnings[1].line, 7);
  assert.match(warnings[1].message, /присваивание '=' внутри условия/);
});

test('parseConsoleLineReferences extracts clickable Строка N, line N, and leak line lists', () => {
  const segs1 = parseConsoleLineReferences(
    "Строка 12: выход за границы массива 'a' (индекс 5 при размере 3)"
  );
  const links1 = segs1.filter((s) => s.type === 'line-link');
  assert.equal(links1.length, 1);
  assert.equal(links1[0].line, 12);
  assert.equal(links1[0].text, 'Строка 12');

  const segs2 = parseConsoleLineReferences(
    '⚠ Утечка памяти: 2 блок(ов) (24 Б) не освобождены (строки: 4, 9)'
  );
  const links2 = segs2.filter((s) => s.type === 'line-link');
  assert.deepEqual(
    links2.map((r) => ({ line: r.line, text: r.text })),
    [
      { line: 4, text: '4' },
      { line: 9, text: '9' },
    ]
  );

  const segs3 = parseConsoleLineReferences('Error at line 18: unexpected token');
  const links3 = segs3.filter((s) => s.type === 'line-link');
  assert.equal(links3.length, 1);
  assert.equal(links3[0].line, 18);
});
