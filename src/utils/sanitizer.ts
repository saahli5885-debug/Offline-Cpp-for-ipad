import type { CompilerDiagnostic } from '../types/compiler';
import type { Expr, ProgramNode, Stmt, TypeSpec, VarDeclItem } from '../runtime/parser';

export interface HeapAllocationRecord {
  blockId: number;
  line: number;
  bytes: number;
  source: 'malloc' | 'calloc' | 'new';
  freed: boolean;
  freedLine?: number;
}

export interface MemoryLeakSummary {
  blockCount: number;
  totalBytes: number;
  lines: number[];
  message: string;
}

/**
 * Tracks dynamic heap allocations (`malloc`, `calloc`, `new`) during a single run
 * to detect double-free immediately and report memory leaks at program exit.
 */
export class MemorySanitizerTracker {
  private readonly records = new Map<number, HeapAllocationRecord>();

  recordAlloc(
    blockId: number,
    line: number,
    bytes: number,
    source: 'malloc' | 'calloc' | 'new'
  ): void {
    const safeLine = line > 0 ? line : 1;
    const safeBytes = Math.max(0, Math.trunc(bytes));
    this.records.set(blockId, {
      blockId,
      line: safeLine,
      bytes: safeBytes,
      source,
      freed: false,
    });
  }

  recordFree(blockId: number, line: number): { ok: true } | { ok: false; error: string } {
    const rec = this.records.get(blockId);
    const safeLine = line > 0 ? line : 1;
    if (!rec) {
      return { ok: true };
    }
    if (rec.freed) {
      return {
        ok: false,
        error: `Строка ${safeLine}: повторное освобождение памяти (double free)`,
      };
    }
    rec.freed = true;
    rec.freedLine = safeLine;
    return { ok: true };
  }

  getLeakedBlocks(): HeapAllocationRecord[] {
    const leaks: HeapAllocationRecord[] = [];
    for (const rec of this.records.values()) {
      if (!rec.freed) {
        leaks.push(rec);
      }
    }
    return leaks;
  }

  formatLeakSummary(): MemoryLeakSummary | null {
    const leaks = this.getLeakedBlocks();
    if (leaks.length === 0) return null;

    let totalBytes = 0;
    const lines: number[] = [];
    for (const leak of leaks) {
      totalBytes += leak.bytes;
      lines.push(leak.line);
    }

    const lineLabel = lines.join(', ');
    const message = `⚠ Утечка памяти: ${leaks.length} блок(ов) (${totalBytes} Б) не освобождены (строки: ${lineLabel})`;
    return {
      blockCount: leaks.length,
      totalBytes,
      lines,
      message,
    };
  }
}

export function formatOutOfBoundsError(
  line: number | undefined,
  arrayName: string | undefined,
  index: number,
  size: number
): string {
  const safeLine = line && line > 0 ? line : 1;
  if (arrayName) {
    return `Строка ${safeLine}: выход за границы массива '${arrayName}' (индекс ${index} при размере ${size})`;
  }
  return `Строка ${safeLine}: выход за границы массива (индекс ${index} при размере ${size})`;
}

export function formatNullDerefError(line: number | undefined): string {
  const safeLine = line && line > 0 ? line : 1;
  return `Строка ${safeLine}: разыменование нулевого указателя (NULL)`;
}

export function formatUseAfterFreeError(line: number | undefined): string {
  const safeLine = line && line > 0 ? line : 1;
  return `Строка ${safeLine}: обращение к освобождённой памяти (use-after-free)`;
}

// ============================================================================
// Pre-run Static Analyzer (Non-blocking warnings)
// ============================================================================

const SCALAR_SCANF_TYPES = new Set([
  'int',
  'double',
  'float',
  'char',
  'short',
  'long',
  'long long',
  'bool',
  'size_t',
  'ssize_t',
  'ptrdiff_t',
  'int8_t',
  'uint8_t',
  'int16_t',
  'uint16_t',
  'int32_t',
  'uint32_t',
  'int64_t',
  'uint64_t',
]);

interface StaticVarSymbol {
  type: TypeSpec;
  isArray: boolean;
}

class StaticScope {
  readonly vars = new Map<string, StaticVarSymbol>();
  constructor(readonly parent: StaticScope | null) {}

  lookup(name: string): StaticVarSymbol | undefined {
    let cur: StaticScope | null = this;
    while (cur) {
      const hit = cur.vars.get(name);
      if (hit) return hit;
      cur = cur.parent;
    }
    return undefined;
  }
}

/**
 * Extracts active conversion specifiers from a `scanf`/`fscanf` format string.
 * Returns specifier letters (e.g. `'d'`, `'f'`, `'s'`, `'c'`), skipping `%%` and `%*...`.
 */
export function parseScanfSpecifiers(fmt: string): string[] {
  const specs: string[] = [];
  let i = 0;
  while (i < fmt.length) {
    if (fmt[i] !== '%') {
      i += 1;
      continue;
    }
    i += 1;
    if (i >= fmt.length) break;
    if (fmt[i] === '%') {
      i += 1;
      continue;
    }

    // Optional assignment-suppression `*`
    let suppressed = false;
    if (fmt[i] === '*') {
      suppressed = true;
      i += 1;
    }

    // Optional maximum field width digits
    while (i < fmt.length && fmt[i] >= '0' && fmt[i] <= '9') {
      i += 1;
    }

    // Optional length modifiers (hh, h, ll, l, L, z, t, j)
    if (i < fmt.length) {
      if ((fmt[i] === 'h' || fmt[i] === 'l') && fmt[i + 1] === fmt[i]) {
        i += 2;
      } else if ('hlLzjt'.includes(fmt[i])) {
        i += 1;
      }
    }

    if (i >= fmt.length) break;

    if (fmt[i] === '[') {
      // Scanset %[...] reads into a char buffer
      i += 1;
      if (i < fmt.length && fmt[i] === '^') i += 1;
      if (i < fmt.length && fmt[i] === ']') i += 1;
      while (i < fmt.length && fmt[i] !== ']') i += 1;
      if (i < fmt.length && fmt[i] === ']') i += 1;
      if (!suppressed) specs.push('[');
      continue;
    }

    const spec = fmt[i];
    i += 1;
    if (!suppressed) {
      specs.push(spec);
    }
  }
  return specs;
}

function isScalarScanfSpecifier(spec: string): boolean {
  return spec !== 's' && spec !== '[' && spec !== 'p' && spec !== 'n';
}

export function analyzeStaticWarnings(
  program: ProgramNode,
  fileName: string,
  code: string
): CompilerDiagnostic[] {
  const warnings: CompilerDiagnostic[] = [];
  const sourceLines = code.split(/\r?\n/);
  const seenKeys = new Set<string>();
  let counter = 0;

  const pushWarning = (line: number, column: number | null, message: string) => {
    const key = `${line}:${message}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    counter += 1;
    const snippet = line >= 1 && line <= sourceLines.length ? sourceLines[line - 1] : undefined;
    warnings.push({
      id: `sanitizer-warn-${counter}`,
      file: fileName,
      line,
      column,
      severity: 'warning',
      message,
      codeSnippet: snippet,
    });
  };

  const checkConditionExpr = (cond: Expr) => {
    if (cond.kind === 'assign' && cond.op === '=') {
      pushWarning(
        cond.line,
        cond.column,
        `Строка ${cond.line}: присваивание '=' внутри условия (возможно, имелось в виду '==')`
      );
      return;
    }
    if (cond.kind === 'binary' && (cond.op === '&&' || cond.op === '||')) {
      checkConditionExpr(cond.left);
      checkConditionExpr(cond.right);
    }
  };

  const visitExpr = (expr: Expr | undefined, scope: StaticScope): void => {
    if (!expr) return;
    switch (expr.kind) {
      case 'unary':
      case 'postfix':
        visitExpr(expr.arg, scope);
        break;
      case 'binary':
      case 'assign':
        visitExpr(expr.left, scope);
        visitExpr(expr.right, scope);
        break;
      case 'ternary':
        checkConditionExpr(expr.cond);
        visitExpr(expr.cond, scope);
        visitExpr(expr.thenExpr, scope);
        visitExpr(expr.elseExpr, scope);
        break;
      case 'index':
        visitExpr(expr.target, scope);
        visitExpr(expr.index, scope);
        break;
      case 'member':
        visitExpr(expr.target, scope);
        break;
      case 'cast':
        visitExpr(expr.expr, scope);
        break;
      case 'sizeof':
        visitExpr(expr.expr, scope);
        break;
      case 'new':
        visitExpr(expr.count, scope);
        if (expr.args) {
          for (const a of expr.args) visitExpr(a, scope);
        }
        break;
      case 'delete':
        visitExpr(expr.target, scope);
        break;
      case 'init_list':
        for (const el of expr.elements) visitExpr(el, scope);
        break;
      case 'type_construct':
        for (const a of expr.args) visitExpr(a, scope);
        break;
      case 'call': {
        visitExpr(expr.callee, scope);
        for (const a of expr.args) visitExpr(a, scope);

        if (expr.callee.kind === 'ident') {
          const fnName = expr.callee.name;
          if (fnName === 'scanf' || fnName === 'fscanf') {
            const fmtIdx = fnName === 'scanf' ? 0 : 1;
            const fmtArg = expr.args[fmtIdx];
            if (fmtArg && fmtArg.kind === 'string') {
              const specs = parseScanfSpecifiers(fmtArg.value);
              const valueArgs = expr.args.slice(fmtIdx + 1);
              for (let idx = 0; idx < valueArgs.length && idx < specs.length; idx += 1) {
                const spec = specs[idx];
                const arg = valueArgs[idx];
                if (!isScalarScanfSpecifier(spec)) continue;
                if (arg.kind === 'ident') {
                  const sym = scope.lookup(arg.name);
                  if (
                    sym &&
                    !sym.isArray &&
                    sym.type.pointerDepth === 0 &&
                    SCALAR_SCANF_TYPES.has(sym.type.base)
                  ) {
                    pushWarning(
                      arg.line,
                      arg.column,
                      `Строка ${arg.line}: в ${fnName} переменная '${arg.name}' передана без '&' (используйте &${arg.name})`
                    );
                  }
                }
              }
            }
          }
        }
        break;
      }
      default:
        break;
    }
  };

  const registerVarItem = (item: VarDeclItem, scope: StaticScope) => {
    const isArray = Boolean(item.arraySizes && item.arraySizes.length > 0);
    scope.vars.set(item.name, { type: item.type, isArray });
    if (item.arraySizes) {
      for (const sz of item.arraySizes) visitExpr(sz, scope);
    }
    visitExpr(item.init, scope);
    if (item.ctorArgs) {
      for (const a of item.ctorArgs) visitExpr(a, scope);
    }
  };

  const visitStmt = (stmt: Stmt | undefined, scope: StaticScope): void => {
    if (!stmt) return;
    switch (stmt.kind) {
      case 'block': {
        const inner = new StaticScope(scope);
        for (const s of stmt.stmts) visitStmt(s, inner);
        break;
      }
      case 'vardecl':
        for (const item of stmt.items) registerVarItem(item, scope);
        break;
      case 'expr':
        visitExpr(stmt.expr, scope);
        break;
      case 'if':
        checkConditionExpr(stmt.cond);
        visitExpr(stmt.cond, scope);
        visitStmt(stmt.thenBranch, scope);
        visitStmt(stmt.elseBranch, scope);
        break;
      case 'while':
        checkConditionExpr(stmt.cond);
        visitExpr(stmt.cond, scope);
        visitStmt(stmt.body, scope);
        break;
      case 'do_while':
        visitStmt(stmt.body, scope);
        checkConditionExpr(stmt.cond);
        visitExpr(stmt.cond, scope);
        break;
      case 'for': {
        const loopScope = new StaticScope(scope);
        visitStmt(stmt.init, loopScope);
        if (stmt.cond) {
          checkConditionExpr(stmt.cond);
          visitExpr(stmt.cond, loopScope);
        }
        visitExpr(stmt.update, loopScope);
        visitStmt(stmt.body, loopScope);
        break;
      }
      case 'range_for': {
        visitExpr(stmt.iterable, scope);
        const iterScope = new StaticScope(scope);
        iterScope.vars.set(stmt.varName, { type: stmt.varType, isArray: false });
        visitStmt(stmt.body, iterScope);
        break;
      }
      case 'switch':
        visitExpr(stmt.discriminant, scope);
        for (const c of stmt.cases) {
          visitExpr(c.test ?? undefined, scope);
          const caseScope = new StaticScope(scope);
          for (const s of c.stmts) visitStmt(s, caseScope);
        }
        break;
      case 'try_catch':
        visitStmt(stmt.tryBlock, scope);
        for (const clause of stmt.catches) {
          const catchScope = new StaticScope(scope);
          if (clause.paramName && clause.paramType) {
            catchScope.vars.set(clause.paramName, { type: clause.paramType, isArray: false });
          }
          visitStmt(clause.body, catchScope);
        }
        break;
      case 'throw':
        visitExpr(stmt.value, scope);
        break;
      case 'return':
        visitExpr(stmt.value, scope);
        break;
      default:
        break;
    }
  };

  const globalScope = new StaticScope(null);
  for (const decl of program.declarations) {
    if (decl.kind === 'vardecl') {
      for (const item of decl.items) registerVarItem(item, globalScope);
    }
  }

  for (const decl of program.declarations) {
    if (decl.kind === 'function' && decl.body) {
      const fnScope = new StaticScope(globalScope);
      for (const p of decl.params) {
        fnScope.vars.set(p.name, { type: p.type, isArray: Boolean(p.isArray) });
      }
      visitStmt(decl.body, fnScope);
    } else if (decl.kind === 'struct') {
      for (const m of decl.methods) {
        if (!m.body) continue;
        const mScope = new StaticScope(globalScope);
        for (const f of decl.fields) {
          mScope.vars.set(f.name, {
            type: f.type,
            isArray: Boolean(f.arraySizes && f.arraySizes.length > 0),
          });
        }
        for (const p of m.params) {
          mScope.vars.set(p.name, { type: p.type, isArray: Boolean(p.isArray) });
        }
        visitStmt(m.body, mScope);
      }
    }
  }

  return warnings;
}

// ============================================================================
// Clickable Console Line Reference Parser (`Строка N`, `line N`, `(строки: N, M)`)
// ============================================================================

export type ConsoleLineSegment =
  | { type: 'text'; text: string }
  | { type: 'line-link'; text: string; line: number };

const LINE_REF_REGEX =
  /((?:Строка|строка|Line|line)\s+(\d+))|(\(строки:\s*([\d,\s]+)\))/g;

export function parseConsoleLineReferences(text: string): ConsoleLineSegment[] {
  const segments: ConsoleLineSegment[] = [];
  let lastIndex = 0;
  LINE_REF_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = LINE_REF_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, match.index) });
    }

    if (match[1] && match[2]) {
      const lineNum = Number.parseInt(match[2], 10);
      if (Number.isFinite(lineNum) && lineNum > 0) {
        segments.push({ type: 'line-link', text: match[1], line: lineNum });
      } else {
        segments.push({ type: 'text', text: match[0] });
      }
    } else if (match[3] && match[4]) {
      // Split `(строки: 12, 18)` so every line number is individually clickable
      segments.push({ type: 'text', text: '(строки: ' });
      const parts = match[4].split(/(\d+)/);
      for (const part of parts) {
        if (/^\d+$/.test(part)) {
          const lineNum = Number.parseInt(part, 10);
          if (Number.isFinite(lineNum) && lineNum > 0) {
            segments.push({ type: 'line-link', text: part, line: lineNum });
          } else {
            segments.push({ type: 'text', text: part });
          }
        } else if (part.length > 0) {
          segments.push({ type: 'text', text: part });
        }
      }
      segments.push({ type: 'text', text: ')' });
    } else {
      segments.push({ type: 'text', text: match[0] });
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', text }];
}
