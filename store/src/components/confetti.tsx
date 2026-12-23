"use client";
import { useEffect, useRef } from "react";

const COLORS = ["#ff5a1f", "#ffd400", "#1f3bff", "#e0218a", "#17c964"];
export const CELEBRATE = "celebrate";

/** Plays once, straight after a shopper's payment goes through. */
export function Confetti({ token }: { token: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(CELEBRATE) !== token) return;
      sessionStorage.removeItem(CELEBRATE);
    } catch { return; }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = canvas.current!, ctx = el.getContext("2d")!;
    el.width = innerWidth;
    el.height = innerHeight;
    const bits = Array.from({ length: 150 }, (_, i) => ({
      x: i % 2 ? 0 : el.width, y: el.height * 0.75, vx: (i % 2 ? 1 : -1) * (4 + Math.random() * 14), vy: -8 - Math.random() * 16,
      turn: Math.random() * 6, spin: (Math.random() - 0.5) * 0.3, size: 6 + Math.random() * 8, color: COLORS[i % COLORS.length],
    }));
    let frame = 0;
    const draw = () => {
      ctx.clearRect(0, 0, el.width, el.height);
      for (const b of bits) {
        b.x += b.vx; b.y += b.vy; b.vy += 0.42; b.vx *= 0.985; b.turn += b.spin;
        ctx.setTransform(Math.cos(b.turn), Math.sin(b.turn), -0.3, 1, b.x, b.y);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (bits.some((b) => b.y < el.height + 20)) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [token]);
  return <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-50" />;
}
