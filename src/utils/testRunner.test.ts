import assert from 'node:assert/strict';
import test from 'node:test';
import { BrowserCppSession, compileInBrowser } from '../runtime/cppEngine';
import { createVirtualFile } from '../vfs/vfsHelpers';
import type { DebugPauseSnapshot } from './debuggerTypes';
import {
  normalizeTestOutput,
  outputsMatch,
  runBatchTestCases,
  type UserTestCase,
} from './testRunner';

test('normalizeTestOutput trims trailing spaces per line and trailing newlines', () => {
  assert.equal(normalizeTestOutput('10 20   \r\n30\t\n\n'), '10 20\n30');
  assert.equal(outputsMatch('42  \n\n', '42'), true);
  assert.equal(outputsMatch('42\n43', '42\n44'), false);
});

test('runBatchTestCases evaluates PASS and FAIL cases in isolated VFS without touching real files', async () => {
  const code = `#include <fstream>
#include <iostream>
using namespace std;

int main() {
    int a, b;
    cin >> a >> b;
    ofstream out("secret.txt");
    out << "mutated";
    cout << (a + b) << "\\n";
    return 0;
}`;
  const originalSecret = createVirtualFile('secret.txt', 'original-workspace-content');
  const originalMain = createVirtualFile('main.cpp', code);

  const testCases: UserTestCase[] = [
    { id: 't1', name: 'Сумма 2+3', stdin: '2 3\n', expectedOutput: '5' },
    { id: 't2', name: 'Сумма 10+20 (ошибка)', stdin: '10 20\n', expectedOutput: '999' },
  ];

  const summary = await runBatchTestCases({
    code,
    language: 'cpp',
    entryFile: 'main.cpp',
    virtualFiles: [originalMain, originalSecret],
    initialFolders: [],
    testCases,
    sanitizerEnabled: true,
  });

  assert.equal(summary.total, 2);
  assert.equal(summary.passed, 1);
  assert.equal(summary.failed, 1);
  assert.equal(summary.results[0].status, 'pass');
  assert.equal(summary.results[1].status, 'fail');
  assert.equal(normalizeTestOutput(summary.results[1].actualOutput), '30');

  // Verify real VirtualFile bytes were completely untouched
  assert.equal(originalSecret.content, 'original-workspace-content');
  assert.equal(new TextDecoder().decode(originalSecret.bytes), 'original-workspace-content');
});

test('Step-by-step Debugger pauses at breakpoint, inspects scalars, 1D array, and 2D matrices, steps, and aborts cleanly', async () => {
  const code = `#include <iostream>
#include <stdlib.h>
using namespace std;

int main() {
    int sum = 7;
    int arr[3] = {10, 20, 30};
    int mat[2][3] = {{1, 2, 3}, {4, 5, 6}};
    int **dyn = (int**)malloc(2 * sizeof(int*));
    dyn[0] = (int*)malloc(2 * sizeof(int));
    dyn[1] = (int*)malloc(2 * sizeof(int));
    dyn[0][0] = 11; dyn[0][1] = 12;
    dyn[1][0] = 21; dyn[1][1] = 22;
    sum = sum + mat[1][2] + dyn[1][0];
    free(dyn[0]);
    free(dyn[1]);
    free(dyn);
    cout << sum << "\\n";
    return 0;
}`;
  const compiled = compileInBrowser(code, 'cpp', { 'main.cpp': code }, 'main.cpp');
  assert.equal(compiled.ok, true, compiled.rawCompilerOutput);
  assert.ok(compiled.program);

  const snapshots: DebugPauseSnapshot[] = [];
  let exited = false;
  let exitReason: string | undefined;

  await new Promise<void>((resolve) => {
    const session = new BrowserCppSession(compiled.program!, {
      sanitizerEnabled: true,
      debugMode: true,
      debugStartPaused: false,
      getBreakpoints: () => new Set([14]),
      onStdout: () => {},
      onStderr: () => {},
      onDebugPause: (snap) => {
        snapshots.push(snap);
        if (snapshots.length === 1) {
          // Step once to line 15 after `sum = sum + mat[1][2] + dyn[1][0];`
          setTimeout(() => session.debugStep(), 0);
        } else {
          // Abort cleanly while paused!
          setTimeout(() => session.stop(), 0);
        }
      },
      onExit: (msg) => {
        exited = true;
        exitReason = msg.reason;
        resolve();
      },
    });
  });

  assert.equal(exited, true);
  assert.equal(snapshots.length, 2);
  assert.equal(snapshots[0].line, 14);
  assert.equal(snapshots[1].line, 15);

  // Check scalar updated after step (7 + 6 + 21 = 34)
  const sumBefore = snapshots[0].locals.find((v) => v.name === 'sum');
  const sumAfter = snapshots[1].locals.find((v) => v.name === 'sum');
  assert.equal(sumBefore?.kind, 'scalar');
  assert.equal(sumBefore?.kind === 'scalar' ? sumBefore.value : '', '7');
  assert.equal(sumAfter?.kind, 'scalar');
  assert.equal(sumAfter?.kind === 'scalar' ? sumAfter.value : '', '34');

  // Check 1D array watch
  const arrWatch = snapshots[0].locals.find((v) => v.name === 'arr');
  assert.equal(arrWatch?.kind, 'array1d');
  if (arrWatch?.kind === 'array1d') {
    assert.deepEqual(arrWatch.elements, ['10', '20', '30']);
  }

  // Check fixed 2D matrix watch
  const matWatch = snapshots[0].locals.find((v) => v.name === 'mat');
  assert.equal(matWatch?.kind, 'matrix2d');
  if (matWatch?.kind === 'matrix2d') {
    assert.equal(matWatch.rows, 2);
    assert.equal(matWatch.cols, 3);
    assert.deepEqual(matWatch.cells, [
      ['1', '2', '3'],
      ['4', '5', '6'],
    ]);
  }

  // Check dynamic int** 2D matrix watch
  const dynWatch = snapshots[0].locals.find((v) => v.name === 'dyn');
  assert.equal(dynWatch?.kind, 'matrix2d');
  if (dynWatch?.kind === 'matrix2d') {
    assert.equal(dynWatch.rows, 2);
    assert.equal(dynWatch.cols, 2);
    assert.deepEqual(dynWatch.cells, [
      ['11', '12'],
      ['21', '22'],
    ]);
  }

  assert.ok(exitReason);
});
