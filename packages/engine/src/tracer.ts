import type { EngineEvent } from "./types";

/** Emits sequence-numbered events. One tracer per program run. */
export class Tracer {
  private sequence = 0;

  emit(event: Omit<EngineEvent, "seq">): EngineEvent {
    return { ...event, seq: this.sequence++ };
  }

  peek(): number {
    return this.sequence;
  }

  reset(): void {
    this.sequence = 0;
  }
}
