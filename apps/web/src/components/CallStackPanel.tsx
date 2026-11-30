import type { CallFrame } from "@jsflow/engine";

import { Button } from "./ui/button";

interface CallStackPanelProps {
  frames: CallFrame[];
  onSeek: (line: number) => void;
}

export function CallStackPanel({ frames, onSeek }: CallStackPanelProps) {
  if (frames.length === 0) return <p className="text-state-idle">No frames</p>;

  return (
    <ol className="space-y-1 text-xs">
      {frames.map((frame, index) => (
        <li key={`${frame.name}-${index}`}>
          <Button variant="ghost" onClick={() => onSeek(frame.line)}>
            {frame.name} — line {frame.line}
          </Button>
        </li>
      ))}
    </ol>
  );
}
