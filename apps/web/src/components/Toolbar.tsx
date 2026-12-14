import type { PlaybackSpeed } from "../workspace/PlaybackController";
import { Button } from "./ui/button";

interface ToolbarProps {
  playing: boolean;
  speed: PlaybackSpeed;
  onRun: () => void;
  onPause: () => void;
  onStep: () => void;
  onSpeed: (speed: PlaybackSpeed) => void;
  onReset: () => void;
}

const SPEEDS: PlaybackSpeed[] = [0.25, 0.5, 1, 2, 4, "instant"];

export function Toolbar({
  playing,
  speed,
  onRun,
  onPause,
  onStep,
  onSpeed,
  onReset,
}: ToolbarProps) {
  return (
    <div data-tour="controls" className="flex flex-wrap items-center gap-2">
      <Button
        onClick={playing ? onPause : onRun}
        aria-label={playing ? "Pause program" : "Run program"}
      >
        {playing ? "Pause" : "Run"}
      </Button>
      <Button variant="secondary" onClick={onStep} aria-label="Step one event">
        Step
      </Button>
      <Button variant="ghost" onClick={onReset} aria-label="Reset playback">
        Reset
      </Button>
      <label className="flex items-center gap-2 text-xs">
        Speed
        <select
          aria-label="Playback speed"
          value={String(speed)}
          onChange={(event) => {
            const raw = event.target.value;
            onSpeed(
              raw === "instant" ? "instant" : (Number(raw) as PlaybackSpeed),
            );
          }}
          className="rounded-control border border-slate-600 bg-slate-900 px-2 py-1 text-slate-100"
        >
          {SPEEDS.map((option) => (
            <option key={String(option)} value={String(option)}>
              {option}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
