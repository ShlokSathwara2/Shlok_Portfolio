"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/* ═══════════════════════════════════════════════════════════════════════════
   Particle Portrait — Act 1
   Pixel-Perfect Particle Matrix of Shlok Sathwara (Extracted Cutout Photo).
   Every particle samples the EXACT pixel coordinates and RGB colors of Shlok's
   cutout, strictly bounded within the true silhouette (no stray particles).
   The giant background word morphs across scroll:
   DEVELOPER → ENGINEER → CREATOR → AI ARCHITECT
   ═══════════════════════════════════════════════════════════════════════════ */

export const WORDS = ["DEVELOPER", "ENGINEER", "CREATOR", "AI ARCHITECT"] as const;

export const PORTRAIT_CFG = {
  stageHeightVh: 320,
  gridSize: 3, // High density for razor-sharp definition
  dotRadius: 1.8,
  maxParticles: 9500,
  mobileMaxParticles: 4200,
  assembleRange: [0.06, 0.44] as [number, number],
  dissolveRange: [0.56, 0.88] as [number, number],
  photoReveal: [0.60, 0.90] as [number, number],
  src: "/portrait-cutout.webp",
};

type Dot = {
  hx: number;
  hy: number;
  sx: number;
  sy: number;
  r: number;
  g: number;
  b: number;
  d: number;
  lum: number;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease3 = (t: number) => t * t * (3 - 2 * t);

export default function ParticlePortrait() {
  const stageRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLHeadingElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const dots = useRef<Dot[]>([]);
  const prog = useRef(0);
  const lastDrawnProg = useRef(-1);
  const lastDotCount = useRef(0);
  const isVisible = useRef(true);
  const rafId = useRef(0);
  const [currentWord, setCurrentWord] = useState<string>("DEVELOPER");
  const [portraitBox, setPortraitBox] = useState({
    left: 32,
    top: 14,
    width: 36,
    height: 72,
  });

  const reduced = useSyncExternalStore(
    (onStoreChange) => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  );

  /* ── Sample ONLY Shlok from the cutout image with EXACT image pixel colors ── */
  const buildDots = useCallback((img: HTMLImageElement) => {
    const sc = document.createElement("canvas");
    const ctx = sc.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const mx = 200;
    const ar = img.naturalWidth / img.naturalHeight;
    sc.width = ar >= 1 ? mx : Math.round(mx * ar);
    sc.height = ar >= 1 ? Math.round(mx / ar) : mx;
    ctx.drawImage(img, 0, 0, sc.width, sc.height);
    const px = ctx.getImageData(0, 0, sc.width, sc.height).data;

    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const mob = viewW < 768;
    const cap = mob ? PORTRAIT_CFG.mobileMaxParticles : PORTRAIT_CFG.maxParticles;
    const g = PORTRAIT_CFG.gridSize;

    // Portrait box sizing matching 1:1 on both canvas and DOM
    const targetH = Math.min(viewH * (mob ? 0.65 : 0.74), viewW * (mob ? 1.05 : 0.75));
    const targetW = targetH * ar;
    const wf = targetW / viewW;
    const hf = targetH / viewH;
    const ox = (1 - wf) / 2;
    const oy = (1 - hf) / 2 + 0.02;

    setPortraitBox({
      left: ox * 100,
      top: oy * 100,
      width: wf * 100,
      height: hf * 100,
    });

    const out: Dot[] = [];

    for (let y = 0; y < sc.height && out.length < cap; y += g) {
      for (let x = 0; x < sc.width && out.length < cap; x += g) {
        const i = (y * sc.width + x) * 4;
        const alpha = px[i + 3];

        // STRICT threshold: ONLY solid pixels of Shlok's body, face and hair!
        // Never samples fringe or transparent pixels so dots strictly stay within the border!
        if (alpha < 110) continue;

        const red = px[i];
        const green = px[i + 1];
        const blue = px[i + 2];
        const lum = (red * 0.299 + green * 0.587 + blue * 0.114) / 255;
        if (lum < 0.035) continue;

        // Exact normalized target position corresponding 1:1 to the image
        const hx = ox + (x / sc.width) * wf;
        const hy = oy + (y / sc.height) * hf;

        const ang = Math.random() * Math.PI * 2;
        const dist = 0.15 + Math.random() * 0.45;

        out.push({
          hx,
          hy,
          sx: 0.5 + Math.cos(ang) * dist,
          sy: 0.95 + Math.sin(ang) * (dist * 0.4),
          // EXACT TRUE IMAGE PIXEL COLORS
          r: red,
          g: green,
          b: blue,
          d: Math.random() * 0.22,
          lum,
        });
      }
    }
    dots.current = out;
  }, []);

  /* ── Load image ── */
  useEffect(() => {
    if (reduced) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = PORTRAIT_CFG.src;
    img.onload = () => buildDots(img);
  }, [buildDots, reduced]);

  /* ── Canvas Render Loop (dirty-checked & viewport-gated for 120fps) ── */
  useEffect(() => {
    if (reduced) return;
    const c = canvasRef.current;
    const st = stageRef.current;
    if (!c || !st) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      c.width = window.innerWidth * dpr;
      c.height = window.innerHeight * dpr;
      c.style.width = window.innerWidth + "px";
      c.style.height = window.innerHeight + "px";
      lastDrawnProg.current = -1;
    };
    resize();
    window.addEventListener("resize", resize);

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          lastDrawnProg.current = -1;
        }
      },
      { rootMargin: "250px 0px 250px 0px" }
    );
    observer.observe(st);

    const draw = () => {
      rafId.current = requestAnimationFrame(draw);

      if (!isVisible.current) return;

      const ds = dots.current;
      const p = prog.current;
      if (ds.length === 0) return;

      // Skip redundant redraws when scroll progress hasn't changed
      if (lastDrawnProg.current === p && lastDotCount.current === ds.length) {
        return;
      }
      lastDrawnProg.current = p;
      lastDotCount.current = ds.length;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cssW = c.width / dpr;
      const cssH = c.height / dpr;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);

      const [aS, aE] = PORTRAIT_CFG.assembleRange;
      const [dS, dE] = PORTRAIT_CFG.dissolveRange;
      const invAssemble = 1 / (aE - aS);
      const invDissolve = 1 / (dE - dS);
      const scale = cssW / 1440;
      const baseSize = PORTRAIT_CFG.dotRadius * scale * 2 * dpr;
      const minSize = Math.ceil(1.8 * dpr);

      // Draw in device pixels so every dot lands on crisp, un-anti-aliased
      // pixels — dramatically cheaper at 120fps than transformed fillRects.
      for (let i = 0; i < ds.length; i++) {
        const d = ds[i];
        const rawT = clamp01((p - aS - d.d) * invAssemble);
        const t = ease3(rawT);
        const diss = clamp01((p - dS) * invDissolve);
        const alpha = (rawT * 2.6 < 1 ? rawT * 2.6 : 1) * (1 - diss);
        if (alpha < 0.02) continue;

        const cx = lerp(d.sx, d.hx, t);
        const cy = lerp(d.sy, d.hy, t);

        const pxX = (cx * cssW * dpr) | 0;
        const pxY = (cy * cssH * dpr) | 0;
        const sz = Math.max(minSize, (baseSize * (0.8 + t * 0.4)) | 0);
        const half = sz >> 1;

        const blendR = (56 + (d.r - 56) * t) | 0;
        const blendG = (189 + (d.g - 189) * t) | 0;
        const blendB = (248 + (d.b - 248) * t) | 0;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = `rgb(${blendR},${blendG},${blendB})`;
        ctx.fillRect(pxX - half, pxY - half, sz, sz);
      }
      ctx.globalAlpha = 1;
    };

    rafId.current = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId.current);
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [reduced]);

  /* ── ScrollTrigger for word morphing & color transition ── */
  useEffect(() => {
    if (reduced) return;
    gsap.registerPlugin(ScrollTrigger);
    const st = stageRef.current;
    const tx = textRef.current;
    const ph = photoRef.current;
    if (!st || !tx || !ph) return;

    // Initial RGB state; React re-renders below keep this since the h2 has
    // no controlled inline style to overwrite it.
    tx.style.color = "hsl(190, 100%, 64%)";
    tx.style.textShadow = "0 0 34px hsla(235, 100%, 60%, 0.5)";
    tx.style.setProperty("-webkit-text-stroke-color", "hsla(190, 100%, 78%, 0.28)");

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: st,
        start: "top top",
        end: "bottom bottom",
        scrub: true,
        onUpdate(self) {
          const p = self.progress;
          prog.current = p;

          // Word Cycling: DEVELOPER → ENGINEER → CREATOR → AI ARCHITECT
          let wordIdx = 0;
          if (p >= 0.75) {
            wordIdx = 3;
          } else if (p >= 0.5) {
            wordIdx = 2;
          } else if (p >= 0.25) {
            wordIdx = 1;
          }
          const nextWord = WORDS[wordIdx];
          setCurrentWord((prev) => (prev === nextWord ? prev : nextWord));

          // RGB color cycle: the giant word's hue follows scroll progress.
          const hue = (190 + p * 360) % 360;
          const glowHue = (hue + 45) % 360;
          tx.style.color = `hsl(${hue.toFixed(1)}, 100%, 64%)`;
          tx.style.textShadow = `0 0 34px hsla(${glowHue.toFixed(1)}, 100%, 60%, 0.5)`;
          tx.style.setProperty(
            "-webkit-text-stroke-color",
            `hsla(${hue.toFixed(1)}, 100%, 78%, 0.28)`
          );

          // Photo opacity ramp: reveals seamlessly at the exact same position
          const [pRStart, pREnd] = PORTRAIT_CFG.photoReveal;
          const pP = clamp01((p - pRStart) / (pREnd - pRStart));
          ph.style.opacity = String(pP);
        },
      });
    }, st);

    return () => ctx.revert();
  }, [reduced]);

  /* ── Kinetic letter reveal when the background word morphs ── */
  useEffect(() => {
    if (reduced) return;
    const tx = textRef.current;
    if (!tx) return;
    const letters = tx.querySelectorAll<HTMLElement>("[data-kletter]");
    letters.forEach((el, idx) => {
      el.animate(
        [
          {
            opacity: 0,
            transform: "translate3d(0, 28px, 0) scale(0.86)",
          },
          {
            opacity: 1,
            transform: "translate3d(0, 0, 0) scale(1)",
          },
        ],
        {
          duration: 340,
          delay: idx * 22,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "both",
        }
      );
    });
  }, [currentWord, reduced]);

  if (reduced) {
    return (
      <section
        className="particle-portrait-stage"
        style={{ height: "auto" }}
        aria-label="Developer portrait"
      >
        <div className="particle-portrait-sticky" style={{ position: "relative" }}>
          <h2 className="particle-portrait-word" style={{ color: "#38bdf8" }} aria-hidden>
            DEVELOPER
          </h2>
          <div
            className="particle-portrait-photo"
            style={{
              position: "relative",
              opacity: 1,
              width: "min(400px, 80vw)",
            }}
          >
            <img
              src={PORTRAIT_CFG.src}
              alt="Shlok Sathwara"
              style={{ width: "100%", height: "auto", objectFit: "contain", display: "block" }}
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={stageRef}
      className="particle-portrait-stage"
      style={{ height: `${PORTRAIT_CFG.stageHeightVh}vh` }}
      aria-label="Developer title and portrait reveal"
    >
      <div className="particle-portrait-sticky">
        {/* Morphing Giant Word with Scroll-Driven RGB Color Shift */}
        <h2 ref={textRef} className="particle-portrait-word" aria-hidden>
          {currentWord.split("").map((ch, idx) => (
            <span
              key={`${currentWord}-${idx}`}
              data-kletter
              style={{
                display: "inline-block",
                whiteSpace: ch === " " ? "pre" : undefined,
                willChange: "transform, opacity",
              }}
            >
              {ch}
            </span>
          ))}
        </h2>

        {/* Precision Pixel Particles Canvas */}
        <canvas ref={canvasRef} className="particle-portrait-canvas" aria-hidden />

        {/* Clean Cutout Photo (Positioned 100% identically to particles) */}
        <div
          ref={photoRef}
          className="particle-portrait-photo"
          style={{
            position: "absolute",
            left: `${portraitBox.left}%`,
            top: `${portraitBox.top}%`,
            width: `${portraitBox.width}%`,
            height: `${portraitBox.height}%`,
            opacity: 0,
            pointerEvents: "none",
          }}
        >
          <img
            src={PORTRAIT_CFG.src}
            alt="Shlok Sathwara — Developer"
            loading="lazy"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              display: "block",
            }}
          />
        </div>
      </div>
    </section>
  );
}
