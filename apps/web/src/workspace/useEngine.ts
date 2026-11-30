import type { ProgramResult } from "@jsflow/engine";
import { useCallback, useEffect, useRef, useState } from "react";

import type { WorkerRequest, WorkerResponse } from "./messages";

export interface UseEngineResult {
  runCode: (source: string) => void;
  result: ProgramResult | null;
  error: string | null;
  running: boolean;
}

/** Spawns the engine worker on demand and always terminates it on unmount. */
export function useEngine(): UseEngineResult {
  const workerRef = useRef<Worker | null>(null);
  const [result, setResult] = useState<ProgramResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const terminate = useCallback(() => {
    workerRef.current?.postMessage({ type: "dispose" } satisfies WorkerRequest);
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  useEffect(() => terminate, [terminate]);

  const runCode = useCallback(
    (source: string) => {
      terminate();
      setError(null);
      setResult(null);
      setRunning(true);

      const worker = new Worker(
        new URL("./engine.worker.ts", import.meta.url),
        { type: "module" },
      );
      workerRef.current = worker;

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        setRunning(false);
        if (message.type === "result") setResult(message.result);
        if (message.type === "error") setError(message.message);
        terminate();
      };
      worker.onerror = () => {
        setError("The engine worker failed to start.");
        setRunning(false);
        terminate();
      };

      worker.postMessage({
        type: "run",
        source,
        breakpoints: [],
      } satisfies WorkerRequest);
    },
    [terminate],
  );

  return { runCode, result, error, running };
}
