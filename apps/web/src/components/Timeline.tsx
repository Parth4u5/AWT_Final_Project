interface TimelineProps {
  current: number;
  total: number;
  onSeek: (index: number) => void;
}

export function Timeline({ current, total, onSeek }: TimelineProps) {
  const max = Math.max(0, total - 1);
  return (
    <label className="flex items-center gap-3 text-xs">
      <span className="text-state-idle">
        Step {current + 1} / {total}
      </span>
      <input
        type="range"
        aria-label="Execution timeline"
        min={0}
        max={max}
        value={Math.min(current, max)}
        onChange={(event) => onSeek(Number(event.target.value))}
        className="accent-accent w-full"
      />
    </label>
  );
}
