import { autocompletion, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import {
  bracketMatching,
  defaultHighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { type Diagnostic, linter } from "@codemirror/lint";
import { EditorState } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { useEffect, useRef } from "react";

import { engineCompletions, engineDiagnostics } from "../../lib/engine-lint";

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  breakpoints: Set<number>;
  onToggleBreakpoint: (line: number) => void;
  activeLine?: number | undefined;
}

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

  useEffect(() => {
    if (!host.current) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        history(),
        highlightActiveLine(),
        bracketMatching(),
        syntaxHighlighting(defaultHighlightStyle),
        javascript(),
        engineLinter,
        engineAutocomplete,
        oneDark,
        keymap.of([...defaultKeymap, ...historyKeymap, ...completionKeymap]),
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange(update.state.doc.toString());
        }),
        EditorView.domEventHandlers({
          click: (_event, view) => {
            const line = view.state.doc.lineAt(view.posAtCoords(_event) ?? 0);
            onToggleBreakpoint(line.number);
            return false;
          },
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
    const view = viewRef.current;
    if (!view || activeLine === undefined) return;
    const line = view.state.doc.line(
      Math.min(activeLine, view.state.doc.lines),
    );
    view.dispatch({ selection: { anchor: line.from } });
  }, [activeLine]);

  return (
    <div
      ref={host}
      data-breakpoints={[...breakpoints].join(",")}
      className="rounded-card h-full overflow-hidden border border-slate-700"
      aria-label="JavaScript source editor"
    />
  );
}
