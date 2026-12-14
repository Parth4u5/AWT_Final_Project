import { autocompletion, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import {
  bracketMatching,
  HighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { type Diagnostic, linter } from "@codemirror/lint";
import {
  EditorState,
  RangeSetBuilder,
  StateEffect,
  StateField,
} from "@codemirror/state";
// (oneDark intentionally unused: its built-in purple highlight palette wins
// CodeMirror facet precedence over a custom style and fails contrast rules.)
import {
  Decoration,
  type DecorationSet,
  EditorView,
  gutter,
  GutterMarker,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import { useEffect, useRef } from "react";

import { engineCompletions, engineDiagnostics } from "../../lib/engine-lint";

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  breakpoints: Set<number>;
  onToggleBreakpoint: (line: number) => void;
  activeLine?: number | undefined;
}

/**
 * Bright-on-dark syntax palette (≥4.5:1 on the OneDark editor background).
 * `defaultHighlightStyle` is a light-background palette and was unreadable
 * (1.4:1) on the dark editor chrome.
 */
const editorHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: "#ff7a93", fontWeight: "600" },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName)],
    color: "#61afef",
  },
  { tag: [t.number, t.bool, t.null], color: "#e0a370" },
  { tag: t.string, color: "#98c379" },
  { tag: t.comment, color: "#a8b2c0", fontStyle: "italic" },
  { tag: [t.className, t.typeName, t.tagName], color: "#e5c07b" },
  { tag: t.variableName, color: "#e8eaee" },
  { tag: [t.propertyName, t.attributeName], color: "#e8eaee" },
  { tag: t.operator, color: "#c8cdd5" },
  { tag: t.punctuation, color: "#c8cdd5" },
  { tag: t.regexp, color: "#56b6c2" },
  { tag: t.meta, color: "#c8cdd5" },
]);

const editorFontTheme = EditorView.theme({
  "&": { fontFamily: '"JetBrains Mono", ui-monospace, monospace' },
});

/** OneDark-compatible editor chrome without OneDark's syntax palette. */
const editorChromeTheme = EditorView.theme({
  "&": { backgroundColor: "#282c34", color: "#e8eaee", height: "100%" },
  ".cm-content": { caretColor: "#e8eaee" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#e8eaee" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
    { backgroundColor: "#3e4451" },
  ".cm-gutters": {
    backgroundColor: "#282c34",
    color: "#7d8590",
    borderRight: "none",
  },
  ".cm-activeLine": { backgroundColor: "#2c313a" },
  ".cm-activeLineGutter": { backgroundColor: "#2c313a", color: "#c8cdd5" },
  ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {
    backgroundColor: "#3e4451",
    color: "#e8eaee",
    outline: "1px solid #5c6370",
  },
  ".cm-tooltip": {
    backgroundColor: "#21252b",
    border: "1px solid #181a1f",
    color: "#e8eaee",
  },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "#2c313a",
    color: "#e8eaee",
  },
});

const setActiveLine = StateEffect.define<number | undefined>();
const setBreakpointMarker = StateEffect.define<number>();

const activeLineField = StateField.define<number | undefined>({
  create: () => undefined,
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setActiveLine)) return effect.value;
    }
    return value;
  },
  provide: (field) =>
    EditorView.decorations.compute([field], (state): DecorationSet => {
      const line = state.field(field);
      if (line === undefined || line > state.doc.lines) return Decoration.none;
      const builder = new RangeSetBuilder<Decoration>();
      const info = state.doc.line(line);
      builder.add(
        info.from,
        info.from,
        Decoration.line({ class: "cm-active-execution-line" }),
      );
      return builder.finish();
    }),
});

const breakpointField = StateField.define<ReadonlySet<number>>({
  create: () => new Set(),
  update(value, transaction) {
    let next = value;
    for (const effect of transaction.effects) {
      if (effect.is(setBreakpointMarker)) {
        const copy = new Set(next);
        if (copy.has(effect.value)) copy.delete(effect.value);
        else copy.add(effect.value);
        next = copy;
      }
    }
    return next;
  },
});

class BreakpointMarker extends GutterMarker {
  toDOM(): Node {
    const dot = document.createElement("span");
    dot.textContent = "●";
    dot.className = "text-state-error";
    return dot;
  }
}

const breakpointGutter = gutter({
  class: "cm-breakpoint-gutter",
  markers: (view) => {
    const builder = new RangeSetBuilder<GutterMarker>();
    for (const line of view.state.field(breakpointField)) {
      if (line > view.state.doc.lines) continue;
      const info = view.state.doc.line(line);
      builder.add(info.from, info.from, new BreakpointMarker());
    }
    return builder.finish();
  },
  initialSpacer: () => new BreakpointMarker(),
  domEventHandlers: {
    mousedown: (view, _line, event) => {
      const mouse = event as MouseEvent;
      const target = mouse.target as HTMLElement;
      if (!target.closest(".cm-breakpoint-gutter")) return false;
      const pos = view.posAtCoords({ x: mouse.clientX, y: mouse.clientY });
      if (pos === null) return false;
      view.dispatch({
        effects: setBreakpointMarker.of(view.state.doc.lineAt(pos).number),
      });
      return true;
    },
  },
});

const engineLinter = linter((view): Diagnostic[] => {
  const diagnostics = engineDiagnostics(view.state.doc.toString());
  return diagnostics.map((diagnostic) => {
    const line = view.state.doc.line(
      Math.min(diagnostic.line, view.state.doc.lines),
    );
    return {
      from: line.from + Math.min(diagnostic.column, line.length),
      to: line.to,
      severity: "error" as const,
      message: diagnostic.message,
    };
  });
});

const engineAutocomplete = autocompletion({
  override: [
    (context) => {
      const word = context.matchBefore(/[A-Za-z_$][\w$]*/);
      if (!word || (word.from === word.to && !context.explicit)) return null;
      return {
        from: word.from,
        options: engineCompletions().map((completion) => ({
          label: completion.label,
          type: completion.type,
        })),
      };
    },
  ],
});

/** Lazily imported by the playground; never loaded on public pages. */
export default function CodeEditor({
  value,
  onChange,
  breakpoints,
  onToggleBreakpoint,
  activeLine,
}: CodeEditorProps) {
  const host = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const toggleRef = useRef(onToggleBreakpoint);
  useEffect(() => {
    toggleRef.current = onToggleBreakpoint;
  }, [onToggleBreakpoint]);

  useEffect(() => {
    if (!host.current) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        breakpointGutter,
        activeLineField,
        breakpointField,
        history(),
        highlightActiveLine(),
        bracketMatching(),
        javascript(),
        engineLinter,
        engineAutocomplete,
        editorChromeTheme,
        syntaxHighlighting(editorHighlightStyle, { fallback: true }),
        editorFontTheme,
        EditorState.tabSize.of(2),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...completionKeymap,
          {
            key: "Mod-.",
            run: (view) => {
              toggleRef.current(
                view.state.doc.lineAt(view.state.selection.main.head).number,
              );
              return true;
            },
          },
        ]),
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange(update.state.doc.toString());
        }),
      ],
    });

    const view = new EditorView({ state, parent: host.current });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    viewRef.current?.dispatch({ effects: setActiveLine.of(activeLine) });
  }, [activeLine]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: [...breakpoints].map((line) => setBreakpointMarker.of(line)),
    });
  }, [breakpoints]);

  return (
    <div
      ref={host}
      className="rounded-control h-full overflow-hidden border border-slate-200 dark:border-slate-800"
      aria-label="JavaScript source editor"
    />
  );
}
