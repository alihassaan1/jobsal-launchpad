import { useId } from "react";
import { cn } from "@/lib/utils";

// Albanian kilim / embroidery motif: stepped diamond, inner diamond, red centre, corner hooks.
function steppedDiamond(c = 36, r = 30, st = 6) {
  let x = c, y = c - r;
  let d = `M${x} ${y}`;
  const n = r / st;
  for (let i = 0; i < n; i++) { x += st; d += `H${x}`; y += st; d += `V${y}`; }
  for (let i = 0; i < n; i++) { y += st; d += `V${y}`; x -= st; d += `H${x}`; }
  for (let i = 0; i < n; i++) { x -= st; d += `H${x}`; y -= st; d += `V${y}`; }
  for (let i = 0; i < n; i++) { y -= st; d += `V${y}`; x += st; d += `H${x}`; }
  return d + "Z";
}
const OUTER = steppedDiamond();
const HOOKS: [number, number, number, number][] = [[0, 0, 1, 1], [72, 0, -1, 1], [0, 72, 1, -1], [72, 72, -1, -1]];

/** A tiling Albanian kilim pattern that fills its parent. */
export function KilimFill({ className, scale = 1.25 }: { className?: string; scale?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg aria-hidden="true" className={cn("block h-full w-full", className)}>
      <defs>
        <pattern id={`kl${id}`} width="72" height="72" patternUnits="userSpaceOnUse" patternTransform={`scale(${scale})`}>
          <path d={OUTER} fill="none" stroke="#CF1F2A" strokeWidth="1.6" />
          <path d="M36 18 L54 36 L36 54 L18 36Z" fill="none" stroke="#16181D" strokeWidth="1.2" opacity=".55" />
          <path d="M36 28 L44 36 L36 44 L28 36Z" fill="#CF1F2A" />
          {HOOKS.map(([a, b, dx, dy], i) => (
            <path key={i} d={`M${a} ${b + dy * 10} L${a + dx * 10} ${b} M${a + dx * 4} ${b + dy * 14} L${a + dx * 14} ${b + dy * 4}`} stroke="#16181D" strokeWidth="1.2" opacity=".5" fill="none" />
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#kl${id})`} />
    </svg>
  );
}

/**
 * Slowly drifting kilim pattern for hero areas. `fade` hides it behind text:
 * "left" fades it out on the left (desktop heroes), "top" fades it from the top.
 */
export function KilimBackdrop({ opacity = 0.16, fade = "left", className }: { opacity?: number; fade?: "left" | "top" | "none"; className?: string }) {
  const mask =
    fade === "left"
      ? "linear-gradient(100deg, transparent 0%, transparent 30%, #000 62%)"
      : fade === "top"
        ? "linear-gradient(180deg, transparent 0%, transparent 45%, #000 100%)"
        : undefined;
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} style={mask ? { WebkitMaskImage: mask, maskImage: mask } : undefined}>
      <div className="jx-drift absolute left-0 top-0 h-full w-[200%]" style={{ opacity }}>
        <KilimFill />
      </div>
    </div>
  );
}

/** Small pulsing red diamonds placed over a hero. */
export function KilimGlow({ style, delay = 0 }: { style: React.CSSProperties; delay?: number }) {
  return (
    <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26" className="jx-glow absolute" style={{ ...style, animationDelay: `${delay}s` }}>
      <path d="M13 1 L25 13 L13 25 L1 13Z" fill="#CF1F2A" />
      <path d="M13 8 L18 13 L13 18 L8 13Z" fill="#F7F6F3" />
    </svg>
  );
}

/** Thin row of red diamonds, used as a border line. */
export function DiamondRule({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg aria-hidden="true" className={cn("block h-2.5 w-full", className)}>
      <defs>
        <pattern id={`dr${id}`} width="20" height="10" patternUnits="userSpaceOnUse">
          <path d="M10 0 L20 5 L10 10 L0 5Z" fill="#CF1F2A" />
          <path d="M10 3 L14 5 L10 7 L6 5Z" fill="#FFFFFF" />
        </pattern>
      </defs>
      <rect width="100%" height="10" fill={`url(#dr${id})`} />
    </svg>
  );
}
