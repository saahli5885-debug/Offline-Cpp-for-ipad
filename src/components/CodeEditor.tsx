import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Compartment, EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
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
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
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

export interface CodeEditorHandle {
  focus: () => void;
  getValue: () => string;
  jumpToLine: (line: number, column?: number | null) => void;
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
  onRun: () => void;
  onFormat: () => void;
  onWidthChange?: (width: number) => void;
  onFocus?: () => void;
}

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
        minWidth: '38px',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 8px 0 6px',
        minWidth: '30px',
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
  const isExternalSyncRef = useRef(false);

  onChangeRef.current = onChange;
  onRunRef.current = onRun;
  onFormatRef.current = onFormat;
  onWidthChangeRef.current = onWidthChange;
  onFocusRef.current = onFocus;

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
    jumpToLine(lineNumber: number, column?: number | null) {
      const view = viewRef.current;
      if (!view) return;
      const clampedLine = Math.max(1, Math.min(lineNumber, view.state.doc.lines));
      const line = view.state.doc.line(clampedLine);
      const colOffset = column && column > 0 ? Math.min(column - 1, line.length) : 0;
      const pos = line.from + colOffset;
      view.dispatch({
        selection: { anchor: pos },
        scrollIntoView: true,
      });
      view.contentDOM.focus({ preventScroll: true });
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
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

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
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
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !isExternalSyncRef.current) {
            onChangeRef.current(update.state.doc.toString());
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
    // Mount CodeMirror once; external value/theme/wrap/diagnostics sync via effects below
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
      className="h-full w-full min-w-0 max-w-full box-border overflow-hidden bg-[var(--app-bg)]"
    />
  );
});
