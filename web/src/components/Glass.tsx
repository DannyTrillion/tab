import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/**
 * Liquid glass. Every panel gets the frosted `.tab-glass` look; in Chromium, which
 * accepts SVG filters inside `backdrop-filter`, it also refracts: content behind
 * the panel bends at its rounded edge like light through a thick lens.
 *
 * The refraction is a displacement map generated for the panel's exact size and
 * corner radius: zero in the flat middle, rising towards the rim along the edge
 * normal. Safari and Firefox keep the frosted fallback.
 */

const refracts = (() => {
  if (typeof navigator === "undefined") return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands;
  return !!brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand));
})();

function displacementMap(w: number, h: number, r: number, bezel: number): string {
  // Low resolution is enough: the filter scales the map to the panel.
  const k = Math.min(1, 220 / Math.max(w, h));
  const W = Math.max(8, Math.round(w * k));
  const H = Math.max(8, Math.round(h * k));
  const R = r * k;
  const B = Math.max(2, bezel * k);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(W, H);
  const hx = W / 2 - R;
  const hy = H / 2 - R;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const px = x + 0.5 - W / 2;
      const py = y + 0.5 - H / 2;
      const qx = Math.abs(px) - hx;
      const qy = Math.abs(py) - hy;
      // signed distance to the rounded rectangle, and its outward normal
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const sdf = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - R;
      let nx: number;
      let ny: number;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        nx = (qx / l) * Math.sign(px);
        ny = (qy / l) * Math.sign(py);
      } else if (qx > qy) {
        nx = Math.sign(px);
        ny = 0;
      } else {
        nx = 0;
        ny = Math.sign(py);
      }
      const d = -sdf; // depth inside the panel
      // A convex lens profile: flat in the middle, steep at the rim.
      const t = d <= 0 ? 1 : d >= B ? 0 : 1 - d / B;
      const m = Math.pow(t, 2.2);
      const i = (y * W + x) * 4;
      img.data[i] = 128 + nx * m * 127;
      img.data[i + 1] = 128 + ny * m * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

type Props = {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  radius?: number;
  /** How far in from the edge the lens bends, in px. */
  bezel?: number;
  /** Strength of the bend, in px of displacement. */
  strength?: number;
  blur?: number;
  as?: "div" | "header" | "nav" | "section" | "article";
} & Omit<React.HTMLAttributes<HTMLElement>, "className" | "style" | "children">;

export function Glass({ children, className = "", style, radius = 28, bezel = 26, strength = 46, blur = 3, as: Tag = "div", ...rest }: Props) {
  const ref = useRef<HTMLElement>(null);
  const id = useId().replace(/:/g, "");
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [map, setMap] = useState<string | null>(null);

  useLayoutEffect(() => {
    if (!refracts || !ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.borderBoxSize?.[0]?.inlineSize ?? el.offsetWidth);
      const h = Math.round(e.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight);
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!size || size.w < 4 || size.h < 4) return;
    const r = Math.min(radius, size.w / 2, size.h / 2);
    setMap(displacementMap(size.w, size.h, r, Math.min(bezel, r + bezel / 2, size.h / 2)));
  }, [size, radius, bezel]);

  // The rim and sheen follow the pointer.
  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - b.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - b.top}px`);
    rest.onPointerMove?.(e);
  };

  const filter = map ? `url(#lg-${id}) saturate(165%) brightness(1.06)` : undefined;
  const Comp = Tag as "div";
  return (
    <Comp
      {...(rest as React.HTMLAttributes<HTMLDivElement>)}
      ref={ref as React.Ref<HTMLDivElement>}
      onPointerMove={onPointerMove as unknown as React.PointerEventHandler<HTMLDivElement>}
      className={`tab-glass ${className}`}
      style={{ borderRadius: radius, ...(filter ? { backdropFilter: filter, WebkitBackdropFilter: filter } : {}), ...style }}
    >
      {map && size && (
        <svg width="0" height="0" className="absolute" aria-hidden>
          <filter id={`lg-${id}`} x="0" y="0" width={size.w} height={size.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="soft" />
            <feImage href={map} x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" result="map" />
            <feDisplacementMap in="soft" in2="map" scale={-strength} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      {children}
    </Comp>
  );
}
