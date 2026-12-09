import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  Compartment,
  EditorState,
  RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type ChangeSpec,
} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  gutter,
  GutterMarker,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
  syntaxTree,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { highlightSelectionMatches } from '@codemirror/search';
import { cpp } from '@codemirror/lang-cpp';
import { tags } from '@lezer/highlight';
import type { CompilerDiagnostic } from '../types/compiler';
import {
  classifyBetterComment,
  getBetterCommentClassName,
} from '../themes/betterComments';
import {
  resolveCommentStyle,
  type AppTheme,
  type CommentStylePreset,
} from '../themes/themes';

export interface SearchMatchStats {
  current: number;
  total: number;
}

export interface JumpHighlightSpec {
  line: number;
  severity: 'error' | 'warning';
}

export interface CodeEditorHandle {
  focus: () => void;
  getValue: () => string;
  getSelectedText: () => string;
  jumpToLine: (line: number, column?: number | null) => void;
  setSearchQuery: (query: string, caseSensitive: boolean) => SearchMatchStats;
  findNext: () => SearchMatchStats;
  findPrev: () => SearchMatchStats;
  replaceCurrent: (replacement: string) => SearchMatchStats;
  replaceAll: (replacement: string) => SearchMatchStats;
}

interface CodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  theme: AppTheme;
  commentStylePreset?: CommentStylePreset;
  commentItalic?: boolean;
  betterCommentsEnabled?: boolean;
  fontSize: number;
  lineWrapping: boolean;
  syntaxMode?: 'cpp' | 'plain';
  readOnly?: boolean;
  diagnostics: CompilerDiagnostic[];
  breakpoints?: ReadonlySet<number>;
  onToggleBreakpoint?: (line: number) => void;
  activeDebugLine?: number | null;
  jumpHighlight?: JumpHighlightSpec | null;
  onClearJumpHighlight?: () => void;
  onOpenFind?: (showReplace: boolean, seedText: string) => void;
  onSearchMatchStats?: (stats: SearchMatchStats) => void;
  onDebugStep?: () => boolean;
  onRun: () => void;
  onFormat: () => void;
  onWidthChange?: (width: number) => void;
  onFocus?: () => void;
}

// ---------------------------------------------------------------------------
// 1. Diagnostics & Temporary Click-to-Jump Highlights
// ---------------------------------------------------------------------------

const setDiagnosticsEffect = StateEffect.define<{
  diagnostics: CompilerDiagnostic[];
  mode: 'dark' | 'light';
}>();

const diagnosticLinesField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let next = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setDiagnosticsEffect)) {
        const { diagnostics, mode } = effect.value;
        const lineSeverity = new Map<number, 'error' | 'warning'>();
        for (const d of diagnostics) {
          if (d.line === null || d.line < 1 || d.line > tr.state.doc.lines) continue;
          if (d.severity === 'error') {
            lineSeverity.set(d.line, 'error');
          } else if (d.severity === 'warning' && !lineSeverity.has(d.line)) {
            lineSeverity.set(d.line, 'warning');
          }
        }

        const builder = new RangeSetBuilder<Decoration>();
        const sortedLines = Array.from(lineSeverity.entries()).sort((a, b) => a[0] - b[0]);
        for (const [lineNum, severity] of sortedLines) {
          const line = tr.state.doc.line(lineNum);
          const className =
            severity === 'error'
              ? mode === 'dark'
                ? 'cm-error-line-dark'
                : 'cm-error-line-light'
              : mode === 'dark'
                ? 'cm-warning-line-dark'
                : 'cm-warning-line-light';
          builder.add(line.from, line.from, Decoration.line({ class: className }));
        }
        next = builder.finish();
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const setJumpHighlightEffect = StateEffect.define<{
  line: number;
  severity: 'error' | 'warning';
  mode: 'dark' | 'light';
} | null>();

const jumpHighlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let next = tr.docChanged ? Decoration.none : decorations;
    for (const effect of tr.effects) {
      if (effect.is(setJumpHighlightEffect)) {
        const spec = effect.value;
        if (!spec || spec.line < 1 || spec.line > tr.state.doc.lines) {
          next = Decoration.none;
        } else {
          const line = tr.state.doc.line(spec.line);
          const className =
            spec.severity === 'error'
              ? spec.mode === 'dark'
                ? 'cm-error-line-dark'
                : 'cm-error-line-light'
              : spec.mode === 'dark'
                ? 'cm-warning-line-dark'
                : 'cm-warning-line-light';
          const builder = new RangeSetBuilder<Decoration>();
          builder.add(line.from, line.from, Decoration.line({ class: className }));
          next = builder.finish();
        }
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

// ---------------------------------------------------------------------------
// 2. Breakpoints Gutter & Active Debug Line
// ---------------------------------------------------------------------------

class BreakpointMarker extends GutterMarker {
  toDOM() {
    const dot = document.createElement('span');
    dot.className = 'cm-breakpoint-dot';
    dot.setAttribute('aria-label', 'Точка останова');
    return dot;
  }
}

const breakpointMarker = new BreakpointMarker();

const setBreakpointsEffect = StateEffect.define<number[]>();

const breakpointsField = StateField.define<RangeSet<GutterMarker>>({
  create() {
    return RangeSet.empty;
  },
  update(markers, tr) {
    let next = markers.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setBreakpointsEffect)) {
        const sorted = Array.from(new Set(effect.value))
          .filter((ln) => ln >= 1 && ln <= tr.state.doc.lines)
          .sort((a, b) => a - b);
        const builder = new RangeSetBuilder<GutterMarker>();
        for (const ln of sorted) {
          const line = tr.state.doc.line(ln);
          builder.add(line.from, line.from, breakpointMarker);
        }
        next = builder.finish();
      }
    }
    return next;
  },
});

const setActiveDebugLineEffect = StateEffect.define<{
  line: number | null;
  mode: 'dark' | 'light';
}>();

const activeDebugLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let next = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setActiveDebugLineEffect)) {
        const { line: lineNum, mode } = effect.value;
        if (lineNum === null || lineNum < 1 || lineNum > tr.state.doc.lines) {
          next = Decoration.none;
        } else {
          const line = tr.state.doc.line(lineNum);
          const className =
            mode === 'dark' ? 'cm-debug-active-line-dark' : 'cm-debug-active-line-light';
          const builder = new RangeSetBuilder<Decoration>();
          builder.add(line.from, line.from, Decoration.line({ class: className }));
          next = builder.finish();
        }
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

// ---------------------------------------------------------------------------
// 3. Custom Search / Find & Replace StateField
// ---------------------------------------------------------------------------

interface SearchRange {
  from: number;
  to: number;
}

interface CustomSearchState {
  query: string;
  caseSensitive: boolean;
  activeIndex: number; // 0-based index into matches, or -1 if none
  matches: SearchRange[];
}

function computeSearchMatches(
  docText: string,
  query: string,
  caseSensitive: boolean
): SearchRange[] {
  if (!query) return [];
  const haystack = caseSensitive ? docText : docText.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: SearchRange[] = [];
  let start = 0;
  while (start <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, start);
    if (idx === -1) break;
    matches.push({ from: idx, to: idx + needle.length });
    start = idx + Math.max(1, needle.length);
  }
  return matches;
}

const setSearchStateEffect = StateEffect.define<{
  query: string;
  caseSensitive: boolean;
  activeIndex?: number;
}>();

const searchStateField = StateField.define<CustomSearchState>({
  create() {
    return { query: '', caseSensitive: false, activeIndex: -1, matches: [] };
  },
  update(state, tr) {
    let query = state.query;
    let caseSensitive = state.caseSensitive;
    let requestedIndex: number | undefined;
    let changed = false;

    for (const effect of tr.effects) {
      if (effect.is(setSearchStateEffect)) {
        query = effect.value.query;
        caseSensitive = effect.value.caseSensitive;
        requestedIndex = effect.value.activeIndex;
        changed = true;
      }
    }

    if (!changed && !tr.docChanged) {
      return state;
    }

    const matches = computeSearchMatches(tr.state.doc.toString(), query, caseSensitive);
    let activeIndex = -1;
    if (matches.length > 0) {
      if (requestedIndex !== undefined) {
        activeIndex = ((requestedIndex % matches.length) + matches.length) % matches.length;
      } else if (state.activeIndex >= 0 && state.activeIndex < matches.length) {
        activeIndex = state.activeIndex;
      } else {
        activeIndex = 0;
      }
    }

    return { query, caseSensitive, activeIndex, matches };
  },
  provide: (field) =>
    EditorView.decorations.from(field, (s) => {
      if (s.matches.length === 0) return Decoration.none;
      const builder = new RangeSetBuilder<Decoration>();
      for (let i = 0; i < s.matches.length; i += 1) {
        const m = s.matches[i];
        builder.add(
          m.from,
          m.to,
          Decoration.mark({
            class: i === s.activeIndex ? 'cm-find-match-active' : 'cm-find-match',
          })
        );
      }
      return builder.finish();
    }),
});

function getStatsFromSearchState(s: CustomSearchState): SearchMatchStats {
  return {
    current: s.matches.length > 0 && s.activeIndex >= 0 ? s.activeIndex + 1 : 0,
    total: s.matches.length,
  };
}

// ---------------------------------------------------------------------------
// 4. Cmd+/ Line Comment Toggle Command (C++ // comments)
// ---------------------------------------------------------------------------

function toggleCppLineComment(view: EditorView): boolean {
  if (view.state.readOnly) return false;
  const doc = view.state.doc;
  const sel = view.state.selection.main;
  const startLine = doc.lineAt(sel.from);
  let endLine = doc.lineAt(sel.to);
  if (sel.to > sel.from && sel.to === endLine.from && endLine.number > startLine.number) {
    endLine = doc.line(endLine.number - 1);
  }

  const lines = [];
  for (let ln = startLine.number; ln <= endLine.number; ln += 1) {
    lines.push(doc.line(ln));
  }

  const nonEmptyLines = lines.filter((l) => l.text.trim().length > 0);
  const targetLines = nonEmptyLines.length > 0 ? nonEmptyLines : lines;
  const allCommented = targetLines.every((l) => /^\s*\/\//.test(l.text));

  const changes: ChangeSpec[] = [];
  if (allCommented) {
    for (const line of targetLines) {
      const m = /^(\s*)\/\/ ?/.exec(line.text);
      if (m) {
        const removeFrom = line.from + m[1].length;
        const removeTo = line.from + m[0].length;
        changes.push({ from: removeFrom, to: removeTo, insert: '' });
      }
    }
  } else {
    let minIndent = Infinity;
    for (const line of targetLines) {
      if (line.text.trim().length === 0) continue;
      const m = /^(\s*)/.exec(line.text);
      const indentLen = m ? m[1].length : 0;
      if (indentLen < minIndent) minIndent = indentLen;
    }
    if (!Number.isFinite(minIndent)) minIndent = 0;

    for (const line of targetLines) {
      const insertAt = line.from + Math.min(minIndent, line.length);
      changes.push({ from: insertAt, to: insertAt, insert: '// ' });
    }
  }

  if (changes.length > 0) {
    view.dispatch({ changes, userEvent: 'input' });
  }
  return true;
}

// ---------------------------------------------------------------------------
// 5. Better Comments & Syntax Highlighting
// ---------------------------------------------------------------------------

function createBetterCommentsExtension(mode: 'dark' | 'light') {
  const buildDecorations = (view: EditorView): DecorationSet => {
    const builder = new RangeSetBuilder<Decoration>();
    const tree = syntaxTree(view.state);
    for (const { from, to } of view.visibleRanges) {
      tree.iterate({
        from,
        to,
        enter(node) {
          if (node.name === 'LineComment') {
            const text = view.state.doc.sliceString(node.from, node.to);
            const kind = classifyBetterComment(text);
            if (kind) {
              builder.add(
                node.from,
                node.to,
                Decoration.mark({ class: getBetterCommentClassName(kind, mode) })
              );
            }
          }
        },
      });
    }
    return builder.finish();
  };

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildDecorations(view);
      }
      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        ) {
          this.decorations = buildDecorations(update.view);
        }
      }
    },
    { decorations: (v) => v.decorations }
  );
}

function createSyntaxHighlight(
  theme: AppTheme,
  commentStylePreset: CommentStylePreset,
  commentItalic: boolean
) {
  const s = theme.syntax;
  const commentStyle = resolveCommentStyle(theme, commentStylePreset, commentItalic);
  return HighlightStyle.define([
    { tag: tags.controlKeyword, color: s.controlKeyword ?? s.keyword },
    {
      tag: [tags.definitionKeyword, tags.keyword, tags.modifier, tags.operatorKeyword],
      color: s.keyword,
    },
    { tag: [tags.standard(tags.typeName), tags.typeName, tags.className], color: s.type },
    { tag: tags.namespace, color: s.namespace ?? s.type },
    {
      tag: [
        tags.function(tags.definition(tags.variableName)),
        tags.function(tags.variableName),
        tags.function(tags.propertyName),
      ],
      color: s.fn,
    },
    { tag: [tags.string, tags.special(tags.string), tags.character], color: s.string },
    { tag: tags.escape, color: s.number },
    { tag: [tags.number, tags.atom], color: s.number },
    { tag: [tags.bool, tags.null, tags.self], color: s.bool ?? s.number },
    {
      tag: [tags.comment, tags.lineComment, tags.blockComment],
      color: commentStyle.color,
      fontStyle: commentStyle.fontStyle,
    },
    { tag: [tags.meta, tags.processingInstruction], color: s.meta },
    {
      tag: [
        tags.operator,
        tags.arithmeticOperator,
        tags.logicOperator,
        tags.bitwiseOperator,
        tags.compareOperator,
        tags.definitionOperator,
        tags.updateOperator,
      ],
      color: s.operator,
    },
    { tag: tags.punctuation, color: s.punctuation ?? s.operator },
    { tag: [tags.variableName, tags.propertyName], color: s.variable },
  ]);
}

function createEditorTheme(theme: AppTheme, fontSize: number) {
  const isDark = theme.mode === 'dark';
  const { ui, syntax } = theme;
  return EditorView.theme(
    {
      '&': {
        backgroundColor: ui.bgApp,
        color: ui.textPrimary,
        fontSize: `${fontSize}px`,
        lineHeight: '1.6',
      },
      '.cm-gutters': {
        backgroundColor: syntax.gutterBg,
        color: syntax.gutterText,
        borderRight: `1px solid ${syntax.gutterBorder}`,
        minWidth: '46px',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 8px 0 2px',
        minWidth: '28px',
      },
      '.cm-activeLine': {
        backgroundColor: syntax.activeLine,
      },
      '.cm-activeLineGutter': {
        backgroundColor: syntax.activeGutter,
        color: syntax.activeGutterText,
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: syntax.cursor,
        borderLeftWidth: '2px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: syntax.selection,
      },
      '.cm-matchingBracket': {
        backgroundColor: syntax.bracketBg,
        outline: `1px solid ${syntax.bracketOutline}`,
      },
      '.cm-panels': {
        backgroundColor: ui.bgSurface,
        color: ui.textPrimary,
        borderBottom: `1px solid ${ui.border}`,
      },
      '.cm-searchMatch': {
        backgroundColor: syntax.searchMatch,
      },
    },
    { dark: isDark }
  );
}

// ---------------------------------------------------------------------------
// 6. CodeEditor Component
// ---------------------------------------------------------------------------

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor(
  {
    value,
    onChange,
    theme,
    commentStylePreset = 'theme',
    commentItalic = true,
    betterCommentsEnabled = true,
    fontSize,
    lineWrapping,
    syntaxMode = 'cpp',
    readOnly = false,
    diagnostics,
    breakpoints,
    onToggleBreakpoint,
    activeDebugLine = null,
    jumpHighlight = null,
    onClearJumpHighlight,
    onOpenFind,
    onSearchMatchStats,
    onDebugStep,
    onRun,
    onFormat,
    onWidthChange,
    onFocus,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartmentRef = useRef(new Compartment());
  const wrapCompartmentRef = useRef(new Compartment());
  const langCompartmentRef = useRef(new Compartment());
  const readOnlyCompartmentRef = useRef(new Compartment());
  const betterCommentsCompartmentRef = useRef(new Compartment());

  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  const onFormatRef = useRef(onFormat);
  const onWidthChangeRef = useRef(onWidthChange);
  const onFocusRef = useRef(onFocus);
  const onToggleBreakpointRef = useRef(onToggleBreakpoint);
  const onClearJumpHighlightRef = useRef(onClearJumpHighlight);
  const onOpenFindRef = useRef(onOpenFind);
  const onSearchMatchStatsRef = useRef(onSearchMatchStats);
  const onDebugStepRef = useRef(onDebugStep);
  const syntaxModeRef = useRef(syntaxMode);
  const readOnlyRef = useRef(readOnly);
  const isExternalSyncRef = useRef(false);

  onChangeRef.current = onChange;
  onRunRef.current = onRun;
  onFormatRef.current = onFormat;
  onWidthChangeRef.current = onWidthChange;
  onFocusRef.current = onFocus;
  onToggleBreakpointRef.current = onToggleBreakpoint;
  onClearJumpHighlightRef.current = onClearJumpHighlight;
  onOpenFindRef.current = onOpenFind;
  onSearchMatchStatsRef.current = onSearchMatchStats;
  onDebugStepRef.current = onDebugStep;
  syntaxModeRef.current = syntaxMode;
  readOnlyRef.current = readOnly;

  useImperativeHandle(ref, () => ({
    focus() {
      const view = viewRef.current;
      if (!view) return;
      view.contentDOM.focus({ preventScroll: true });
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
    },
    getValue() {
      return viewRef.current?.state.doc.toString() ?? '';
    },
    getSelectedText() {
      const view = viewRef.current;
      if (!view) return '';
      const sel = view.state.selection.main;
      if (sel.empty) return '';
      const text = view.state.doc.sliceString(sel.from, sel.to);
      return text.includes('\n') ? '' : text;
    },
    jumpToLine(lineNumber: number, column?: number | null) {
      const view = viewRef.current;
      if (!view) return;
      const clampedLine = Math.max(1, Math.min(lineNumber, view.state.doc.lines));
      const line = view.state.doc.line(clampedLine);
      const colOffset = column && column > 0 ? Math.min(column - 1, line.length) : 0;
      const pos = line.from + colOffset;
      view.dispatch({
        selection: { anchor: pos },
        effects: EditorView.scrollIntoView(pos, { y: 'center' }),
      });
      view.contentDOM.focus({ preventScroll: true });
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
    },
    setSearchQuery(query: string, caseSensitive: boolean): SearchMatchStats {
      const view = viewRef.current;
      if (!view) return { current: 0, total: 0 };
      const cursorPos = view.state.selection.main.from;
      const matches = computeSearchMatches(view.state.doc.toString(), query, caseSensitive);
      let activeIndex = -1;
      if (matches.length > 0) {
        const firstAtOrAfter = matches.findIndex((m) => m.from >= cursorPos);
        activeIndex = firstAtOrAfter >= 0 ? firstAtOrAfter : 0;
      }
      view.dispatch({
        effects: [
          setSearchStateEffect.of({ query, caseSensitive, activeIndex }),
          ...(activeIndex >= 0
            ? [EditorView.scrollIntoView(matches[activeIndex].from, { y: 'center' })]
            : []),
        ],
      });
      const stats = getStatsFromSearchState(view.state.field(searchStateField));
      onSearchMatchStatsRef.current?.(stats);
      return stats;
    },
    findNext(): SearchMatchStats {
      const view = viewRef.current;
      if (!view) return { current: 0, total: 0 };
      const st = view.state.field(searchStateField);
      if (st.matches.length === 0) return { current: 0, total: 0 };
      const nextIdx = (st.activeIndex + 1) % st.matches.length;
      const target = st.matches[nextIdx];
      view.dispatch({
        selection: { anchor: target.from, head: target.to },
        effects: [
          setSearchStateEffect.of({
            query: st.query,
            caseSensitive: st.caseSensitive,
            activeIndex: nextIdx,
          }),
          EditorView.scrollIntoView(target.from, { y: 'center' }),
        ],
      });
      const stats = getStatsFromSearchState(view.state.field(searchStateField));
      onSearchMatchStatsRef.current?.(stats);
      return stats;
    },
    findPrev(): SearchMatchStats {
      const view = viewRef.current;
      if (!view) return { current: 0, total: 0 };
      const st = view.state.field(searchStateField);
      if (st.matches.length === 0) return { current: 0, total: 0 };
      const prevIdx = (st.activeIndex - 1 + st.matches.length) % st.matches.length;
      const target = st.matches[prevIdx];
      view.dispatch({
        selection: { anchor: target.from, head: target.to },
        effects: [
          setSearchStateEffect.of({
            query: st.query,
            caseSensitive: st.caseSensitive,
            activeIndex: prevIdx,
          }),
          EditorView.scrollIntoView(target.from, { y: 'center' }),
        ],
      });
      const stats = getStatsFromSearchState(view.state.field(searchStateField));
      onSearchMatchStatsRef.current?.(stats);
      return stats;
    },
    replaceCurrent(replacement: string): SearchMatchStats {
      const view = viewRef.current;
      if (!view || view.state.readOnly) return { current: 0, total: 0 };
      const st = view.state.field(searchStateField);
      if (st.matches.length === 0 || st.activeIndex < 0) return { current: 0, total: 0 };
      const target = st.matches[st.activeIndex];
      const nextActiveIdx = st.activeIndex;
      view.dispatch({
        changes: { from: target.from, to: target.to, insert: replacement },
        selection: { anchor: target.from, head: target.from + replacement.length },
        effects: setSearchStateEffect.of({
          query: st.query,
          caseSensitive: st.caseSensitive,
          activeIndex: nextActiveIdx,
        }),
        userEvent: 'input.replace',
      });
      const updated = view.state.field(searchStateField);
      if (updated.matches.length > 0 && updated.activeIndex >= 0) {
        const nextMatch = updated.matches[updated.activeIndex];
        view.dispatch({
          effects: EditorView.scrollIntoView(nextMatch.from, { y: 'center' }),
        });
      }
      const stats = getStatsFromSearchState(updated);
      onSearchMatchStatsRef.current?.(stats);
      return stats;
    },
    replaceAll(replacement: string): SearchMatchStats {
      const view = viewRef.current;
      if (!view || view.state.readOnly) return { current: 0, total: 0 };
      const st = view.state.field(searchStateField);
      if (st.matches.length === 0) return { current: 0, total: 0 };
      const changes = st.matches.map((m) => ({
        from: m.from,
        to: m.to,
        insert: replacement,
      }));
      view.dispatch({
        changes,
        effects: setSearchStateEffect.of({
          query: st.query,
          caseSensitive: st.caseSensitive,
          activeIndex: 0,
        }),
        userEvent: 'input.replace',
      });
      const stats = getStatsFromSearchState(view.state.field(searchStateField));
      onSearchMatchStatsRef.current?.(stats);
      return stats;
    },
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const themeCompartment = themeCompartmentRef.current;
    const wrapCompartment = wrapCompartmentRef.current;
    const langCompartment = langCompartmentRef.current;
    const readOnlyCompartment = readOnlyCompartmentRef.current;
    const betterCommentsCompartment = betterCommentsCompartmentRef.current;

    const handleGutterToggle = (view: EditorView, lineFrom: number): boolean => {
      if (syntaxModeRef.current !== 'cpp' || readOnlyRef.current) return false;
      if (!onToggleBreakpointRef.current) return false;
      const lineNum = view.state.doc.lineAt(lineFrom).number;
      onToggleBreakpointRef.current(lineNum);
      return true;
    };

    const state = EditorState.create({
      doc: value,
      extensions: [
        breakpointsField,
        gutter({
          class: 'cm-breakpoint-gutter',
          markers: (v) => v.state.field(breakpointsField),
          initialSpacer: () => breakpointMarker,
          domEventHandlers: {
            mousedown(view, line) {
              return handleGutterToggle(view, line.from);
            },
          },
        }),
        lineNumbers({
          domEventHandlers: {
            mousedown(view, line) {
              return handleGutterToggle(view, line.from);
            },
          },
        }),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        indentUnit.of('    '),
        EditorState.tabSize.of(4),
        bracketMatching(),
        highlightSelectionMatches(),
        langCompartment.of(
          syntaxMode === 'cpp' ? [cpp(), indentOnInput(), closeBrackets()] : []
        ),
        readOnlyCompartment.of(
          readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []
        ),
        betterCommentsCompartment.of(
          betterCommentsEnabled && syntaxMode === 'cpp'
            ? createBetterCommentsExtension(theme.mode)
            : []
        ),
        diagnosticLinesField,
        jumpHighlightField,
        activeDebugLineField,
        searchStateField,
        EditorView.contentAttributes.of({
          'aria-label': 'Редактор кода C++ и C',
          spellcheck: 'false',
          autocorrect: 'off',
          autocapitalize: 'off',
          autocomplete: 'off',
          'data-gramm': 'false',
          'data-gramm_editor': 'false',
          'data-enable-grammarly': 'false',
          translate: 'no',
        }),
        EditorView.domEventHandlers({
          focus: () => {
            if (window.scrollY !== 0 || window.scrollX !== 0) {
              window.scrollTo(0, 0);
            }
            onFocusRef.current?.();
          },
          pointerdown: () => {
            onFocusRef.current?.();
          },
        }),
        themeCompartment.of([
          createEditorTheme(theme, fontSize),
          syntaxHighlighting(createSyntaxHighlight(theme, commentStylePreset, commentItalic)),
        ]),
        wrapCompartment.of(lineWrapping ? EditorView.lineWrapping : []),
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              onRunRef.current();
              return true;
            },
          },
          {
            key: 'Mod-Shift-f',
            preventDefault: true,
            run: () => {
              onFormatRef.current();
              return true;
            },
          },
          {
            key: 'Mod-/',
            preventDefault: true,
            run: toggleCppLineComment,
          },
          {
            key: 'Mod-f',
            preventDefault: true,
            run: (view) => {
              const sel = view.state.selection.main;
              const selected = !sel.empty ? view.state.doc.sliceString(sel.from, sel.to) : '';
              onOpenFindRef.current?.(false, selected.includes('\n') ? '' : selected);
              return true;
            },
          },
          {
            key: 'Mod-h',
            preventDefault: true,
            run: (view) => {
              const sel = view.state.selection.main;
              const selected = !sel.empty ? view.state.doc.sliceString(sel.from, sel.to) : '';
              onOpenFindRef.current?.(true, selected.includes('\n') ? '' : selected);
              return true;
            },
          },
          {
            key: 'F10',
            run: () => {
              return onDebugStepRef.current ? onDebugStepRef.current() : false;
            },
          },
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            if (!isExternalSyncRef.current) {
              onChangeRef.current(update.state.doc.toString());
              onClearJumpHighlightRef.current?.();
            }
            const s = update.state.field(searchStateField);
            if (s.query.length > 0) {
              onSearchMatchStatsRef.current?.(getStatsFromSearchState(s));
            }
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: container,
    });
    viewRef.current = view;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 0) {
        onWidthChangeRef.current?.(Math.round(width));
      }
      view.requestMeasure();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      view.destroy();
      viewRef.current = null;
    };
    // Mount CodeMirror once; external value/theme/wrap/diagnostics/breakpoints sync via effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external document changes (template switch, format, language switch, file import)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      isExternalSyncRef.current = true;
      try {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      } finally {
        isExternalSyncRef.current = false;
      }
    }
  }, [value]);

  // Sync theme, comment style, & font size dynamically without remounting editor state/history
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartmentRef.current.reconfigure([
        createEditorTheme(theme, fontSize),
        syntaxHighlighting(createSyntaxHighlight(theme, commentStylePreset, commentItalic)),
      ]),
    });
    view.requestMeasure();
  }, [theme, fontSize, commentStylePreset, commentItalic]);

  // Sync word wrap dynamically without losing cursor position or undo stack
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: wrapCompartmentRef.current.reconfigure(
        lineWrapping ? EditorView.lineWrapping : []
      ),
    });
    view.requestMeasure();
  }, [lineWrapping]);

  // Sync language syntax mode (C/C++/headers vs plain text/data files)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartmentRef.current.reconfigure(
        syntaxMode === 'cpp' ? [cpp(), indentOnInput(), closeBrackets()] : []
      ),
    });
    view.requestMeasure();
  }, [syntaxMode]);

  // Sync read-only state (e.g. hex preview for binary files)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartmentRef.current.reconfigure(
        readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []
      ),
    });
    view.requestMeasure();
  }, [readOnly]);

  // Sync Better Comments decorations when toggled, theme mode changes, or syntax mode changes
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: betterCommentsCompartmentRef.current.reconfigure(
        betterCommentsEnabled && syntaxMode === 'cpp'
          ? createBetterCommentsExtension(theme.mode)
          : []
      ),
    });
  }, [betterCommentsEnabled, syntaxMode, theme.mode]);

  // Sync error/warning line highlights
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setDiagnosticsEffect.of({ diagnostics, mode: theme.mode }),
    });
  }, [diagnostics, theme.mode]);

  // Sync clickable console error/warning jump highlight
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setJumpHighlightEffect.of(
        jumpHighlight ? { ...jumpHighlight, mode: theme.mode } : null
      ),
    });
  }, [jumpHighlight, theme.mode]);

  // Sync breakpoints gutter markers
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const lines = breakpoints ? Array.from(breakpoints) : [];
    view.dispatch({
      effects: setBreakpointsEffect.of(lines),
    });
  }, [breakpoints, value]);

  // Sync active debugger execution line and auto-scroll it into view
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const effects: StateEffect<unknown>[] = [
      setActiveDebugLineEffect.of({ line: activeDebugLine ?? null, mode: theme.mode }),
    ];
    if (
      activeDebugLine !== null &&
      activeDebugLine >= 1 &&
      activeDebugLine <= view.state.doc.lines
    ) {
      const line = view.state.doc.line(activeDebugLine);
      effects.push(EditorView.scrollIntoView(line.from, { y: 'center' }));
    }
    view.dispatch({ effects });
  }, [activeDebugLine, theme.mode]);

  return (
    <div
      ref={containerRef}
      data-testid="code-editor"
      data-wrap={lineWrapping ? 'on' : 'off'}
      data-syntax={syntaxMode}
      data-readonly={readOnly ? 'true' : 'false'}
      data-comment-preset={commentStylePreset}
      data-comment-italic={commentItalic ? 'true' : 'false'}
      data-better-comments={betterCommentsEnabled ? 'true' : 'false'}
      data-debug-line={activeDebugLine ?? ''}
      className="h-full w-full min-w-0 max-w-full box-border overflow-hidden bg-[var(--app-bg)]"
    />
  );
});
