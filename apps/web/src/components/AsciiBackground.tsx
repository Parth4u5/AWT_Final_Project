import { useEffect, useRef } from "react";

/**
 * Ambient ASCII background, inspired by React Bits' ASCII Text effect
 * (waving glyph field that scrambles near the pointer) reworked as a
 * lightweight 2D canvas so the site gains no WebGL dependency: characters
 * from the subject itself — code punctuation and letters — drift in
 * brightness waves behind the page tiles. Throttled to ~11fps, paused
 * while the tab is hidden (rAF), and drawn once, statically, when the
 * user prefers reduced motion.
 */

const CHARSET =
  " .,:;Il!i~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$</>;{}()";

function hash(x: number, y: number, tick: number): number {
  let h =
    Math.imul(x + 1, 374761393) ^
    Math.imul(y + 1, 668265263) ^
    Math.imul(tick + 1, 974634321);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function AsciiBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dark = document.documentElement.classList.contains("dark");
    let cols = 0;
    let rows = 0;
    let cellCss = 24;
    let raf = 0;
    let lastDraw = 0;
    let pointer: { x: number; y: number } | null = null;

    const draw = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cell = cellCss * dpr;
      const tick = Math.floor(now / 450);
      const baseColor = dark ? "#94a3b8" : "#64748b";
      const accentColor = dark ? "#22d3ee" : "#0e7490";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = `${cell * 0.92}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const h = hash(x, y, tick);
          const char = CHARSET[h % CHARSET.length] ?? " ";
          if (char === " ") continue;
          const wave =
            Math.sin(x * 0.32 + tick * 0.6) + Math.cos(y * 0.27 - tick * 0.45);
          let alpha = 0.04 + 0.09 * Math.max(0, wave);
          let glyph = char;
          if (pointer) {
            const dx = (x + 0.5) * cellCss - pointer.x;
            const dy = (y + 0.5) * cellCss - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 170) {
              alpha += (1 - dist / 170) * 0.28;
              glyph =
                CHARSET[hash(x, y, tick * 7 + 99) % CHARSET.length] ?? glyph;
            }
          }
          ctx.globalAlpha = Math.min(0.5, alpha);
          ctx.fillStyle = h % 29 === 0 ? accentColor : baseColor;
          ctx.fillText(glyph, (x + 0.5) * cell, (y + 0.5) * cell);
        }
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      cellCss = window.innerWidth < 640 ? 18 : 24;
      cols = Math.ceil(window.innerWidth / cellCss);
      rows = Math.ceil(window.innerHeight / cellCss);
    };

    const frame = (now: number) => {
      if (now - lastDraw >= 90) {
        draw(now);
        lastDraw = now;
      }
      raf = requestAnimationFrame(frame);
    };

    const onResize = () => {
      resize();
      if (reduced) draw(0);
    };
    const onPointer = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY };
    };
    const observer = new MutationObserver(() => {
      dark = document.documentElement.classList.contains("dark");
      if (reduced) draw(0);
    });

    resize();
    if (reduced) {
      draw(0);
    } else {
      raf = requestAnimationFrame(frame);
    }
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointer, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 h-full w-full"
    />
  );
}
