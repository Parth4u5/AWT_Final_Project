interface TextAreaEditorProps {
  value: string;
  onChange: (value: string) => void;
}

/** Accessible plain-text fallback used until CodeMirror loads. */
export function TextAreaEditor({ value, onChange }: TextAreaEditorProps) {
  return (
    <textarea
      aria-label="JavaScript source code"
      className="rounded-control focus-visible:outline-accent mt-4 h-64 w-full border border-slate-300 bg-slate-950 p-4 font-mono text-xs text-green-400 focus-visible:outline-2 dark:border-slate-700"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
