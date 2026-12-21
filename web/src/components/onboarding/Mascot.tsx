import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useState } from "react";

export type Mood = "hello" | "happy" | "point" | "think";

/**
 * Cap, Tab's guide: the logo's glass capsule with a face. The lime inside is how full
 * the tab is, so it fills up as the tour goes on. It blinks, bobs, and waves hello.
 */
export function Mascot({ size = 96, fill = 0.35, mood = "happy", className = "" }: { size?: number; fill?: number; mood?: Mood; className?: string }) {
  const reduce = useReducedMotion();
  const id = useId().replace(/:/g, "");
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (reduce) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 140);
        loop();
      }, 2600 + Math.random() * 2400);
    };
    loop();
    return () => clearTimeout(t);
  }, [reduce]);

  // Body: a 64 × 100 capsule inside a 120 × 132 box, leaving room for the arm.
  const top = 18;
  const h = 100;
  const level = top + h - 6 - Math.max(0, Math.min(1, fill)) * (h - 14);
  const eyeY = mood === "think" ? 52 : 56;
  const look = mood === "point" ? 4 : mood === "think" ? -3 : 0;

  return (
    <motion.svg
      viewBox="0 0 120 132"
      width={size}
      height={(size * 132) / 120}
      className={`overflow-visible ${className}`}
      animate={reduce ? undefined : { y: [0, -4, 0] }}
      transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      aria-hidden
    >
      <defs>
        <clipPath id={`body-${id}`}>
          <rect x="28" y={top} width="64" height={h} rx="32" />
        </clipPath>
        <linearGradient id={`lime-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e4ff8f" />
          <stop offset="0.45" stopColor="#c8ff3d" />
          <stop offset="1" stopColor="#8fc414" />
        </linearGradient>
        <linearGradient id={`glass-${id}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.1" />
        </linearGradient>
        <radialGradient id={`glow-${id}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#c8ff3d" stopOpacity="0.35" />
          <stop offset="1" stopColor="#c8ff3d" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* soft lime glow under the body */}
      <ellipse cx="60" cy="124" rx="34" ry="6" fill={`url(#glow-${id})`} />

      {/* waving arm (behind the body) */}
      {mood === "hello" && (
        <motion.g
          style={{ originX: "88px", originY: "70px" }}
          animate={reduce ? undefined : { rotate: [0, -22, 6, -22, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.2, ease: "easeInOut" }}
        >
          <path d="M88 70 Q104 60 106 44" stroke="#d9dde2" strokeWidth="6" strokeLinecap="round" fill="none" />
          <circle cx="106" cy="42" r="5.5" fill="#eef0f2" />
        </motion.g>
      )}
      {mood === "point" && (
        <motion.g animate={reduce ? undefined : { x: [0, 3, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}>
          <path d="M90 76 Q104 76 112 70" stroke="#d9dde2" strokeWidth="6" strokeLinecap="round" fill="none" />
          <circle cx="113" cy="69" r="5" fill="#eef0f2" />
        </motion.g>
      )}

      {/* body: glass capsule */}
      <rect x="28" y={top} width="64" height={h} rx="32" fill="#14161a" />
      <g clipPath={`url(#body-${id})`}>
        {/* lime liquid with a moving surface */}
        <motion.g initial={false} animate={{ y: level }} transition={{ type: "spring", stiffness: 60, damping: 14 }}>
          <motion.path
            d="M0 6 Q15 0 30 6 T60 6 T90 6 T120 6 T150 6 T180 6 V140 H0 Z"
            fill={`url(#lime-${id})`}
            animate={reduce ? undefined : { x: [-60, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "linear" }}
          />
          <rect x="0" y="4" width="200" height="2" fill="#fff" opacity="0.35" />
        </motion.g>
      </g>
      <rect x="28" y={top} width="64" height={h} rx="32" fill={`url(#glass-${id})`} />
      <rect x="28.75" y={top + 0.75} width="62.5" height={h - 1.5} rx="31.25" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1.5" />
      {/* highlight */}
      <rect x="36" y={top + 12} width="7" height="38" rx="3.5" fill="#fff" opacity="0.18" />

      {/* the cap: the logo's white bar */}
      <rect x="44" y={top - 9} width="32" height="7" rx="3.5" fill="#eef0f2" />

      {/* face */}
      <g transform={`translate(${look} 0)`}>
        {blink ? (
          <>
            <path d={`M47 ${eyeY} h8`} stroke="#eef0f2" strokeWidth="3" strokeLinecap="round" />
            <path d={`M65 ${eyeY} h8`} stroke="#eef0f2" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : (
          <>
            <ellipse cx="51" cy={eyeY} rx="4.2" ry="5.4" fill="#eef0f2" />
            <ellipse cx="69" cy={eyeY} rx="4.2" ry="5.4" fill="#eef0f2" />
            <circle cx="52.4" cy={eyeY - 1.8} r="1.4" fill="#14161a" />
            <circle cx="70.4" cy={eyeY - 1.8} r="1.4" fill="#14161a" />
          </>
        )}
        {mood === "think" ? (
          <path d={`M55 ${eyeY + 13} h10`} stroke="#eef0f2" strokeWidth="2.6" strokeLinecap="round" />
        ) : (
          <path d={`M53 ${eyeY + 11} Q60 ${eyeY + (mood === "happy" || mood === "hello" ? 18 : 15)} 67 ${eyeY + 11}`} stroke="#eef0f2" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        )}
        {/* cheeks */}
        <circle cx="44" cy={eyeY + 9} r="3" fill="#ff6f5e" opacity="0.28" />
        <circle cx="76" cy={eyeY + 9} r="3" fill="#ff6f5e" opacity="0.28" />
      </g>
    </motion.svg>
  );
}
