"use client";

import { useEffect } from "react";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*";
const PAINT_INTERVAL = 40;

const isScrambleChar = (ch: string) => /[A-Za-z0-9]/.test(ch);

function scrambleValue(value: string, progress: number, seed: number) {
  if (progress >= 1) return value;
  const locked = Math.floor(progress * value.length);
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (!isScrambleChar(ch) || i < locked) {
      out += ch;
    } else {
      const idx =
        Math.abs(Math.floor(seed + i * 31)) % GLYPHS.length;
      out += GLYPHS[idx];
    }
  }
  return out;
}

/**
 * Scrambles every `[data-kinetic]` heading when it enters the viewport,
 * then locks it back to the real words. Runs globally so markup can stay
 * untouched — just add the attribute to a heading or important row.
 */
export default function KineticTextController() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const inView = new WeakMap<Element, boolean>();

    const play = (el: HTMLElement) => {
      if (el.dataset.kineticPlaying === "true") return;

      const nodes: Text[] = [];
      const originals: string[] = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);

      let current = walker.nextNode();
      while (current) {
        const text = current as Text;
        const value = text.nodeValue ?? "";
        if (value.trim().length > 0) {
          nodes.push(text);
          originals.push(value);
        }
        current = walker.nextNode();
      }

      if (nodes.length === 0) return;

      const label = (el.textContent ?? "").replace(/\s+/g, " ").trim();
      if (label.length > 0) el.setAttribute("aria-label", label);

      const chars = label.replace(/\s/g, "").length;
      if (chars < 3) return;

      el.dataset.kineticPlaying = "true";
      const duration = 520 + Math.min(420, chars * 14);
      const started = performance.now();
      let lastPaint = 0;

      const step = (now: number) => {
        const t = Math.min(1, (now - started) / duration);

        if (t >= 1) {
          nodes.forEach((node, i) => {
            if (node.nodeValue !== originals[i]) {
              node.nodeValue = originals[i];
            }
          });
          el.dataset.kineticPlaying = "false";
          return;
        }

        if (now - lastPaint >= PAINT_INTERVAL) {
          lastPaint = now;
          const seed = now * 0.06;
          nodes.forEach((node, i) => {
            const next = scrambleValue(originals[i], t, seed + i * 53);
            if (node.nodeValue !== next) node.nodeValue = next;
          });
        }

        requestAnimationFrame(step);
      };

      requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            if (inView.get(el)) return;
            inView.set(el, true);
            play(el);
          } else {
            inView.set(el, false);
          }
        });
      },
      { threshold: 0.55, rootMargin: "0px 0px -6% 0px" }
    );

    const observe = (el: HTMLElement) => {
      if (el.dataset.kineticBound === "true") return;
      el.dataset.kineticBound = "true";
      observer.observe(el);
    };

    const observeAll = (root: ParentNode) => {
      root.querySelectorAll<HTMLElement>("[data-kinetic]").forEach(observe);
    };

    observeAll(document);

    // Pick up headings mounted later (conditional sections / carousels).
    const mutations = new MutationObserver((records) => {
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          if (node.nodeType !== Node.ELEMENT_NODE) return;
          const el = node as HTMLElement;
          if (el.matches("[data-kinetic]")) observe(el);
          observeAll(el);
        });
      });
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, []);

  return null;
}
