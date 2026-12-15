import type { EngineEvent } from "./types.js";

/** Emits sequence-numbered events. One tracer per program run. */
export class Tracer {
  private sequence = 0;

  constructor(private readonly sink?: EngineEvent[]) {}

  emit(event: Omit<EngineEvent, "seq">): EngineEvent {
    const emitted = { ...event, seq: this.sequence++ };
    this.sink?.push(emitted);
    return emitted;
  }

  peek(): number {
    return this.sequence;
  }

  reset(): void {
    this.sequence = 0;
  }
}
