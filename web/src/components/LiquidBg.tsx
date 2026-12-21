import { useEffect, useRef } from "react";

/**
 * The field the glass sits on: slow liquid graphite, lit like brushed metal, with
 * a little lime caught in the brightest crests. One fragment shader, no library.
 * Renders at reduced resolution, pauses when the tab is hidden, and draws a single
 * still frame for people who prefer reduced motion.
 */
const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;

float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 3; i++) { v += a*noise(p); p = r*p*2.02; a *= 0.5; }
  return v;
}
float field(vec2 p, float t){
  vec2 q = vec2(fbm(p + vec2(0.0, t*0.05)), fbm(p + vec2(5.2, 1.3) - t*0.04));
  vec2 r = vec2(fbm(p + 3.0*q + vec2(1.7, 9.2) + t*0.03), fbm(p + 3.0*q + vec2(8.3, 2.8) - t*0.035));
  return fbm(p + 3.2*r);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5*uRes) / min(uRes.x, uRes.y);
  p *= 0.8;
  p += (uMouse - 0.5) * 0.08;
  float t = uTime;

  float e = 0.004;
  float h  = field(p, t);
  float hx = field(p + vec2(e, 0.0), t);
  float hy = field(p + vec2(0.0, e), t);
  vec3 n = normalize(vec3((h - hx)/e*0.16, (h - hy)/e*0.16, 1.0));

  vec3 L = normalize(vec3(-0.45, 0.6, 0.65));
  vec3 V = vec3(0.0, 0.0, 1.0);
  float diff = clamp(dot(n, L), 0.0, 1.0);
  float spec = pow(clamp(dot(reflect(-L, n), V), 0.0, 1.0), 22.0);
  float rim  = pow(1.0 - n.z, 2.0);

  vec3 base = mix(vec3(0.04, 0.043, 0.05), vec3(0.3, 0.31, 0.33), smoothstep(0.25, 0.85, h));
  vec3 col = base * (0.45 + 0.9*diff);
  col += vec3(0.9, 0.92, 0.95) * spec * 0.75;
  col += vec3(0.78, 1.0, 0.24) * smoothstep(0.58, 0.78, h) * (spec * 1.6 + rim * 0.25);   // lime caught in crests

  // Darken towards the edges and the bottom so text always sits on a quiet field.
  float vig = smoothstep(1.3, 0.15, length((uv - vec2(0.68, 0.55)) * vec2(1.0, 1.3)));
  col *= 0.3 + 0.9*vig;
  col *= mix(0.38, 1.0, smoothstep(0.15, 0.72, uv.x));
  col = pow(col, vec3(0.95));
  // film grain
  col += (hash(gl_FragCoord.xy + fract(t)) - 0.5) * 0.018;
  gl_FragColor = vec4(col, 1.0);
}`;

const VERT = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

export function LiquidBg({ dim = false }: { dim?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return;

    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn("LiquidBg shader:", gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uMouse = gl.getUniformLocation(prog, "uMouse");

    const scale = 0.5; // the field is soft; half resolution is plenty
    const resize = () => {
      const w = Math.max(1, Math.floor(window.innerWidth * scale));
      const h = Math.max(1, Math.floor(window.innerHeight * scale));
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
    };
    resize();
    window.addEventListener("resize", resize);

    const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    const onMove = (e: PointerEvent) => {
      mouse.tx = e.clientX / window.innerWidth;
      mouse.ty = 1 - e.clientY / window.innerHeight;
    };
    window.addEventListener("pointermove", onMove);

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const frame = () => {
      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      gl.uniform1f(uTime, 12 + (performance.now() - t0) / 1000);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVis);
    frame();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-paper">
      <canvas ref={ref} className="h-full w-full" />
      <div className={`absolute inset-0 bg-paper transition-opacity duration-700 ${dim ? "opacity-70" : "opacity-0"}`} />
    </div>
  );
}
