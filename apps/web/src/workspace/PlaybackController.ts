import type { EngineEvent, ProgramResult } from "@jsflow/engine";

export type PlaybackSpeed = 0.25 | 0.5 | 1 | 2 | 4 | "instant";

export const SPEEDS: PlaybackSpeed[] = [0.25, 0.5, 1, 2, 4, "instant"];

export interface PlaybackState {
  cursor: number;
  events: EngineEvent[];
  current: EngineEvent | undefined;
  result: ProgramResult | null;
  playing: boolean;
  speed: PlaybackSpeed;
}

type Listener = (state: PlaybackState) => void;

/** Owns playback cursor, speed and subscriptions for a single program run. */
export class PlaybackController {
  private state: PlaybackState = {
    cursor: 0,
    events: [],
    current: undefined,
    result: null,
    playing: false,
    speed: 1,
  };
  private readonly listeners = new Set<Listener>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  get cursor(): number {
    return this.state.cursor;
  }

  get snapshot(): PlaybackState {
    return this.state;
  }

  get current(): EngineEvent | undefined {
    return this.state.events[this.state.cursor];
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    // Publish a fresh snapshot object: subscribers feed this straight into
    // React setState, which bails out on an identical reference — mutating
    // and re-emitting the same object made playback, speed, and reset
    // invisible in the UI even though the cursor moved internally.
    this.state = { ...this.state };
    for (const listener of this.listeners) listener(this.state);
  }

  load(result: ProgramResult): void {
    this.stop();
    this.state = {
      cursor: 0,
      events: result.events,
      current: result.events[0],
      result,
      playing: false,
      speed: this.state.speed,
    };
    this.emit();
  }

  step(delta = 1): void {
    const max = Math.max(0, this.state.events.length - 1);
    this.state.cursor = Math.min(max, Math.max(0, this.state.cursor + delta));
    this.state.current = this.state.events[this.state.cursor];
    this.emit();
  }

  seek(index: number): void {
    const max = Math.max(0, this.state.events.length - 1);
    this.state.cursor = Math.min(max, Math.max(0, index));
    this.state.current = this.state.events[this.state.cursor];
    this.emit();
  }

  setSpeed(speed: PlaybackSpeed): void {
    this.state.speed = speed;
    if (this.state.playing) this.scheduleNext();
    this.emit();
  }

  play(): void {
    if (this.state.events.length === 0) return;
    this.state.playing = true;
    this.scheduleNext();
    this.emit();
  }

  pause(): void {
    this.stop();
    this.emit();
  }

  reset(): void {
    this.stop();
    this.state.cursor = 0;
    this.state.current = this.state.events[0];
    this.emit();
  }

  dispose(): void {
    this.stop();
    this.listeners.clear();
  }

  private stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.state.playing = false;
  }

  private scheduleNext(): void {
    if (this.timer) clearTimeout(this.timer);
    if (!this.state.playing) return;
    if (this.state.cursor >= this.state.events.length - 1) {
      this.stop();
      return;
    }
    const speed = this.state.speed;
    if (speed === "instant") {
      // Jump straight to the end in one update rather than 100k timer turns.
      this.state.cursor = Math.max(0, this.state.events.length - 1);
      this.state.current = this.state.events[this.state.cursor];
      this.stop();
      this.emit();
      return;
    }
    const delay = 1000 / speed;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.step();
      this.scheduleNext();
    }, delay);
  }
}
