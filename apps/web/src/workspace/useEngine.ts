import type { ProgramResult } from "@jsflow/engine";
import { useCallback, useEffect, useRef, useState } from "react";

import type { WorkerRequest, WorkerResponse } from "./messages";

export interface UseEngineResult {
  runCode: (source: string, breakpoints: number[]) => void;
  step: () => void;
  pause: () => void;
  seek: (index: number) => void;
  result: ProgramResult | null;
  pausedLine: number | null;
  error: string | null;
  running: boolean;
}

/** Spawns the engine worker on demand and always terminates it on unmount. */
export function useEngine(): UseEngineResult {
  const workerRef = useRef<Worker | null>(null);
  const [result, setResult] = useState<ProgramResult | null>(null);
  const [pausedLine, setPausedLine] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const terminate = useCallback(() => {
    workerRef.current?.postMessage({ type: "dispose" } satisfies WorkerRequest);
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  useEffect(() => terminate, [terminate]);

  const send = useCallback((message: WorkerRequest) => {
    workerRef.current?.postMessage(message);
  }, []);

  const runCode = useCallback(
    (source: string, breakpoints: number[]) => {
      terminate();
      setError(null);
      setPausedLine(null);
      setResult(null);
      setRunning(true);

      const worker = new Worker(
        new URL("./engine.worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
      workerRef.current = worker;

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        if (message.type === "result") {
          setResult(message.result);
          setRunning(false);
        }
        if (message.type === "paused") setPausedLine(message.line);
        if (message.type === "error") {
          setError(message.message);
          setRunning(false);
        }
      };
      worker.onerror = () => {
        setError("The engine worker failed to start.");
        setRunning(false);
      };

      send({ type: "run", source, breakpoints });
    },
    [send, terminate],
  );

  return {
    runCode,
    step: () => send({ type: "step" }),
    pause: () => send({ type: "pause" }),
    seek: (index) => send({ type: "seek", index }),
    result,
    pausedLine,
    error,
    running,
  };
}
