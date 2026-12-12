import { useId, useMemo } from "react";
import { cn } from "@/lib/utils";

// Tirana's painted apartment blocks, the Pyramid and the outline of Mount Dajti.
// A few windows light up now and then. Drawn once from a fixed seed so it never jumps.
const PALETTE = ["#F2B880", "#8FC1B5", "#E88D7A", "#F6D66B", "#9DB4E0", "#C7A6D9", "#F4A6A0", "#A8D5A2"];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export default function TiranaSkyline({ height = 120, className, seed = 7, width = 1440 }: { height?: number; className?: string; seed?: number; width?: number }) {
  const id = useId().replace(/:/g, "");
  const H = height;
  const { blocks, lights } = useMemo(() => {
    const r = rng(seed);
    const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
    const blocks: { x: number; w: number; h: number; c: string; pyramid?: boolean }[] = [];
    const lights: { x: number; y: number; d: number }[] = [];
    let x = 0, n = 0;
    while (x < width) {
      const w = pick([44, 52, 60, 70, 84, 96]);
      const h = Math.round(H * (0.38 + r() * 0.42));
      if (x > width * 0.39 && x < width * 0.49 && !blocks.some((b) => b.pyramid)) {
        blocks.push({ x, w: 120, h: Math.round(H * 0.48), c: "#D2CFC9", pyramid: true });
        x += 126; n++; continue;
      }
      blocks.push({ x, w, h, c: PALETTE[n % PALETTE.length] });
      for (let k = 0; k < 2; k++) {
        const gx = Math.ceil((x + 4) / 14) * 14, gy = Math.ceil((H - h + 6) / 14) * 14;
        const cols = Math.max(0, Math.floor((x + w - 4 - gx - 10) / 14));
        const rows = Math.max(0, Math.floor((H - 6 - gy - 11) / 14));
        lights.push({ x: gx + 4 + 14 * Math.floor(r() * (cols + 1)), y: gy + 4 + 14 * Math.floor(r() * (rows + 1)), d: r() * 6 });
      }
      x += w + pick([2, 4, 6]); n++;
    }
    return { blocks, lights };
  }, [seed, H, width]);

  const m = (f: number) => Math.round(H * f);
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${width} ${H}`} preserveAspectRatio="xMidYMax slice" className={cn("block h-full w-full", className)}>
      <defs>
        <pattern id={`w${id}`} width="14" height="14" patternUnits="userSpaceOnUse">
          <rect x="4" y="4" width="6" height="7" rx="1" fill="#FFFFFF" opacity=".75" />
        </pattern>
      </defs>
      <path d={`M0 ${H - m(.33)} L${width * .125} ${H - m(.65)} L${width * .22} ${H - m(.48)} L${width * .36} ${H - m(.8)} L${width * .49} ${H - m(.55)} L${width * .6} ${H - m(.73)} L${width * .74} ${H - m(.5)} L${width * .86} ${H - m(.7)} L${width} ${H - m(.47)} V${H} H0Z`} fill="#E6E4E0" opacity=".7" />
      {blocks.map((b, i) =>
        b.pyramid ? (
          <g key={i}>
            <path d={`M${b.x} ${H} L${b.x + 60} ${H - b.h} L${b.x + 120} ${H}Z`} fill={b.c} />
            <path d={`M${b.x + 60} ${H - b.h} V${H}`} stroke="#FFFFFF" strokeWidth="2" opacity=".6" />
          </g>
        ) : (
          <g key={i}>
            <rect x={b.x} y={H - b.h} width={b.w} height={b.h} rx="3" fill={b.c} opacity=".78" />
            <rect x={b.x + 4} y={H - b.h + 6} width={b.w - 8} height={b.h - 12} fill={`url(#w${id})`} />
          </g>
        ),
      )}
      {lights.map((l, i) => (
        <rect key={i} className="jx-window" style={{ animationDelay: `${l.d.toFixed(1)}s` }} x={l.x} y={l.y} width="6" height="7" rx="1" fill="#FFFFFF" />
      ))}
    </svg>
  );
}
