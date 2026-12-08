import test from 'node:test';
import assert from 'node:assert/strict';
import { BrowserCppSession, compileInBrowser } from '../runtime/cppEngine';
import { runCompilerSelfTests, SELF_TEST_COUNT } from './selfTests';

test('runCompilerSelfTests executes all 12 isolated regression tests and passes 12/12', async () => {
  assert.equal(SELF_TEST_COUNT, 12);

  const progressTicks: number[] = [];
  const summary = await runCompilerSelfTests((_res, completed) => {
    progressTicks.push(completed);
  });

  assert.equal(summary.total, 12);
  assert.equal(progressTicks.length, 12);
  for (const r of summary.results) {
    assert.equal(
      r.passed,
      true,
      `Self-test #${r.index} (${r.id}) failed: details=${r.details ?? ''} expected=${r.expected ?? ''} actual=${r.actual ?? ''}`
    );
  }
  assert.equal(summary.passed, 12);
  assert.equal(summary.failed, 0);
});

test('BrowserCppSession watchdog terminates infinite loop with exit code 124 and skips final VFS sync', async () => {
  const code = `#include <fstream>
int main() {
    std::ofstream out("partial.txt");
    out << "unflushed";
    while (true) {}
    return 0;
}`;
  const compiled = compileInBrowser(code, 'cpp');
  assert.equal(compiled.ok, true, compiled.rawCompilerOutput);

  let stderr = '';
  let finalSynced = false;
  const result = await new Promise<{ code: number | null; reason?: string }>((resolve) => {
    new BrowserCppSession(compiled.program!, {
      maxSteps: 10_000,
      yieldEverySteps: 1_000,
      onStdout: () => {},
      onStderr: (chunk) => {
        stderr += chunk;
      },
      onVfsFinalSync: () => {
        finalSynced = true;
      },
      onExit: ({ code: exitCode, reason }) => resolve({ code: exitCode, reason }),
    });
  });

  assert.equal(result.code, 124);
  assert.match(
    result.reason ?? '',
    /Выполнение остановлено: превышен лимит шагов \(возможен бесконечный цикл\)/
  );
  assert.match(
    stderr,
    /Выполнение остановлено: превышен лимит шагов \(возможен бесконечный цикл\)/
  );
  assert.equal(finalSynced, false, 'Watchdog-aborted run must not flush partial VFS state');
});

test('aborting a running program with open streams does not emit onVfsFinalSync', async () => {
  const code = `#include <iostream>
#include <fstream>
int main() {
    std::ofstream out("should_not_flush.txt");
    out << "partial";
    int x;
    std::cin >> x;
    return 0;
}`;
  const compiled = compileInBrowser(code, 'cpp');
  assert.equal(compiled.ok, true, compiled.rawCompilerOutput);

  let finalSynced = false;
  const result = await new Promise<{ code: number | null; reason?: string }>((resolve) => {
    const session = new BrowserCppSession(compiled.program!, {
      onStdout: () => {},
      onStderr: () => {},
      onWaitingForInput: () => {
        session.stop();
      },
      onVfsFinalSync: () => {
        finalSynced = true;
      },
      onExit: ({ code: exitCode, reason }) => resolve({ code: exitCode, reason }),
    });
  });

  assert.equal(result.code, null);
  assert.equal(finalSynced, false, 'User-aborted run must not emit final VFS sync');
});
