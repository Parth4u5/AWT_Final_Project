import { useEffect, useRef } from "react";

/**
 * Static ASCII patterned background: a fixed grid of code-themed glyphs
 * drawn once per mount/resize/theme/font load — no animation loop and
 * no per-frame cost (an animated wave layer at 60fps made the whole
 * site feel laggy, so this is deliberately still). Glyph brightness
 * follows a frozen sine pattern; occasional glyphs use the accent
 * colour. Decorative only: aria-hidden, pointer-events-none, and
 * excluded from /embed by the root layout.
 */

const CHARSET =
  " .,:;Il!i~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$</>;{}()";

function hash(x: number, y: number): number {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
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

    let alive = true;

    const draw = () => {
      const dark = document.documentElement.classList.contains("dark");
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const cellCss = width < 640 ? 18 : 22;
      const cell = cellCss * dpr;
      const cols = Math.ceil(width / cellCss);
      const rows = Math.ceil(height / cellCss);
      const baseColor = dark ? "#94a3b8" : "#64748b";
      const accentColor = dark ? "#22d3ee" : "#0e7490";

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.font = `${cell * 0.92}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const h = hash(x, y);
          const char = CHARSET[h % CHARSET.length] ?? " ";
          if (char === " ") continue;
          const wave =
            0.5 +
            0.5 *
              Math.sin(x * 0.32) *
              Math.cos(y * 0.27) *
              Math.sin((x + y) * 0.11);
          ctx.globalAlpha = 0.12 + 0.3 * wave;
          ctx.fillStyle = h % 29 === 0 ? accentColor : baseColor;
          ctx.fillText(char, (x + 0.5) * cell, (y + 0.5) * cell);
        }
      }
      ctx.globalAlpha = 1;
    };

    const observer = new MutationObserver(draw);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    window.addEventListener("resize", draw);
    void document.fonts?.ready.then(() => {
      if (alive) draw();
    });
    draw();

    return () => {
      alive = false;
      observer.disconnect();
      window.removeEventListener("resize", draw);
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
