import { useEffect, useRef } from "react";

/**
 * Animated ASCII rain background, inspired by React Bits' ASCII Text
 * effect (its charset, waving glyphs and scramble ticks) reworked as a
 * lightweight 2D canvas: columns of code-like glyphs stream straight
 * down the page behind the tiles, each column with a bright head and a
 * fading trail, mutating glyphs as it falls. No WebGL dependency.
 * Capped at ~30fps, automatically paused while the tab is hidden
 * (rAF), and drawn once, statically, when the user prefers reduced
 * motion (including mid-session OS setting changes).
 */

const CHARSET =
  " .,:;Il!i~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$</>;{}()<>";

function hash(x: number, y: number, tick: number): number {
  let h =
    Math.imul(x + 1, 374761393) ^
    Math.imul(y + 1, 668265263) ^
    Math.imul(tick + 1, 974634321);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

interface RainColumn {
  /** Head position in rows (float; may be above or below the viewport). */
  headY: number;
  /** Fall speed in rows per second. */
  speed: number;
  /** Trail length in glyphs behind the head. */
  trail: number;
  /** Whether this column's head uses the accent colour. */
  accentHead: boolean;
}

export function AsciiBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    let reduced = motionQuery?.matches ?? false;
    let dark = document.documentElement.classList.contains("dark");
    let alive = true;
    let cols: RainColumn[] = [];
    let rows = 0;
    let cellCss = 20;
    let raf = 0;
    let lastDraw = 0;

    const makeColumn = (randomY: boolean): RainColumn => ({
      headY: randomY ? Math.random() * (rows + 20) - 10 : -Math.random() * 10,
      speed: 6 + Math.random() * 11,
      trail: 7 + Math.floor(Math.random() * 12),
      accentHead: Math.random() < 0.32,
    });

    const draw = (now: number, dtSec: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cell = cellCss * dpr;
      const tick = Math.floor(now / 160);
      const baseColor = dark ? "#94a3b8" : "#64748b";
      const accentColor = dark ? "#22d3ee" : "#0e7490";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = `${cell * 0.92}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let x = 0; x < cols.length; x++) {
        const column = cols[x];
        if (!column) continue;
        if (dtSec > 0) {
          column.headY += column.speed * dtSec;
          if (column.headY - column.trail > rows) {
            cols[x] = makeColumn(false);
            continue;
          }
        }
        const headRow = Math.floor(column.headY);
        for (let i = 0; i < column.trail; i++) {
          const row = headRow - i;
          if (row < 0 || row >= rows) continue;
          const char = CHARSET[hash(x, row, tick) % CHARSET.length] ?? " ";
          if (char === " ") continue;
          const fade = 1 - i / column.trail;
          const isHead = i === 0;
          ctx.globalAlpha = isHead ? 0.65 : 0.08 + 0.34 * fade * fade;
          ctx.fillStyle = isHead && column.accentHead ? accentColor : baseColor;
          ctx.fillText(char, (x + 0.5) * cell, (row + 0.5) * cell);
        }
      }
      ctx.globalAlpha = 1;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      cellCss = window.innerWidth < 640 ? 16 : 20;
      rows = Math.ceil(window.innerHeight / cellCss);
      const count = Math.ceil(window.innerWidth / cellCss);
      if (cols.length !== count) {
        cols = Array.from({ length: count }, () => makeColumn(true));
      }
    };

    const frame = (now: number) => {
      if (now - lastDraw >= 33) {
        const dtSec = Math.min(0.05, Math.max(0, (now - lastDraw) / 1000));
        draw(now, dtSec);
        lastDraw = now;
      }
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      lastDraw = 0;
      raf = requestAnimationFrame(frame);
    };

    const onMediaChange = () => {
      reduced = motionQuery?.matches ?? false;
      if (reduced) {
        cancelAnimationFrame(raf);
        draw(0, 0);
      } else {
        start();
      }
    };

    const onResize = () => {
      resize();
      if (reduced) draw(0, 0);
    };

    const observer = new MutationObserver(() => {
      dark = document.documentElement.classList.contains("dark");
      if (reduced) draw(0, 0);
    });

    resize();
    if (reduced) {
      draw(0, 0);
    } else {
      raf = requestAnimationFrame(frame);
    }
    // Redraw the static frame once the mono font arrives (reduced path).
    void document.fonts?.ready.then(() => {
      if (alive && reduced) draw(0, 0);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    motionQuery?.addEventListener?.("change", onMediaChange);
    window.addEventListener("resize", onResize);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      motionQuery?.removeEventListener?.("change", onMediaChange);
      window.removeEventListener("resize", onResize);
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
