"use client";

import { useEffect, useRef } from "react";
import { usePreferences } from "@/components/providers/PreferencesProvider";

interface SakuraPetal {
  x: number;
  y: number;
  size: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  swayPhase: number;
  swaySpeed: number;
  swayAmp: number;
  flipPhase: number;
  flipSpeed: number;
  alpha: number;
  tint: "blush" | "ivory";
}

interface StarDust {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  twinklePhase: number;
  twinkleSpeed: number;
  alpha: number;
  kind: "dot" | "spark";
  color: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
}

/**
 * 新海诚系克制微粒画布：
 * - 亮色「白露纸感」：极低密度、低透明度的淡樱花瓣轻缓飘落
 * - 暗色「星夜画册」：若隐若现的淡月微星与偶发纤细流星
 * - 始终克制不喧宾夺主，自动响应 particlesEnabled、document.hidden 与 prefers-reduced-motion
 */
export function AnimeParticlesCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme, particlesEnabled } = usePreferences();

  useEffect(() => {
    if (!particlesEnabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const motionMql = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionMql.matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let running = !document.hidden && !motionMql.matches;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const isDark = resolvedTheme === "dark";
    const compact = width < 768;

    // 极克制落樱数量与柔和透明度
    const petalCount = compact ? 5 : 9;
    const petals: SakuraPetal[] = Array.from({ length: petalCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: 5 + Math.random() * 3.5,
      vx: 7 + Math.random() * 9,
      vy: 14 + Math.random() * 14,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.8,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.7 + Math.random() * 0.65,
      swayAmp: 9 + Math.random() * 11,
      flipPhase: Math.random() * Math.PI * 2,
      flipSpeed: 0.9 + Math.random() * 0.85,
      alpha: 0.16 + Math.random() * 0.15,
      tint: idx % 2 === 0 ? "blush" : "ivory",
    }));

    // 极克制微星数量与柔和透明度
    const starCount = compact ? 8 : 14;
    const starColors = ["#efeff2", "#f07c9a", "#d6b274", "#c7cedd"];
    const stars: StarDust[] = Array.from({ length: starCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: idx % 6 === 0 ? 2.6 + Math.random() * 1.4 : 0.9 + Math.random() * 1.1,
      vx: (Math.random() - 0.5) * 2.5,
      vy: -(2 + Math.random() * 4),
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.85 + Math.random() * 1.2,
      alpha: 0.15 + Math.random() * 0.2,
      kind: idx % 6 === 0 ? "spark" : "dot",
      color: starColors[idx % starColors.length],
    }));

    let shootingStar: ShootingStar | null = null;
    let nextMeteorDelay = 6.5 + Math.random() * 7;

    const drawSakuraPetal = (p: SakuraPetal) => {
      const flipScale = 0.48 + 0.52 * Math.abs(Math.cos(p.flipPhase));
      const s = p.size;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(1, flipScale);
      ctx.globalAlpha = p.alpha;

      const grad = ctx.createLinearGradient(0, -s, 0, s);
      if (p.tint === "blush") {
        grad.addColorStop(0, "#fae1e8");
        grad.addColorStop(1, "#d95375");
      } else {
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(1, "#f2b8c7");
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.9);
      ctx.bezierCurveTo(-s * 0.9, s * 0.24, -s * 0.82, -s * 0.7, -s * 0.2, -s * 0.94);
      ctx.lineTo(0, -s * 0.62);
      ctx.lineTo(s * 0.2, -s * 0.94);
      ctx.bezierCurveTo(s * 0.82, -s * 0.7, s * 0.9, s * 0.24, 0, s * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawFourPointStar = (x: number, y: number, r: number, color: string, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.quadraticCurveTo(0, 0, 0, r);
      ctx.quadraticCurveTo(0, 0, -r, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r);
      ctx.fill();
      ctx.restore();
    };

    const spawnShootingStar = () => {
      const startX = width * (0.22 + Math.random() * 0.68);
      const startY = height * (0.05 + Math.random() * 0.26);
      const speed = 460 + Math.random() * 180;
      const angle = Math.PI * (0.7 + Math.random() * 0.12);
      shootingStar = {
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        length: 76 + Math.random() * 44,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.28,
      };
    };

    const frame = (now: number) => {
      if (!running) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      if (!isDark) {
        for (const p of petals) {
          p.swayPhase += p.swaySpeed * dt;
          p.flipPhase += p.flipSpeed * dt;
          p.angle += p.spin * dt;
          p.x += (p.vx + Math.sin(p.swayPhase) * p.swayAmp) * dt;
          p.y += p.vy * dt;

          if (p.y > height + 20) {
            p.y = -18;
            p.x = Math.random() * width;
          }
          if (p.x > width + 20) p.x = -18;
          else if (p.x < -20) p.x = width + 18;

          drawSakuraPetal(p);
        }
      } else {
        for (const s of stars) {
          s.twinklePhase += s.twinkleSpeed * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;

          if (s.y < -14) {
            s.y = height + 12;
            s.x = Math.random() * width;
          }
          if (s.x > width + 14) s.x = -10;
          if (s.x < -14) s.x = width + 10;

          const twinkle = s.alpha * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(s.twinklePhase)));

          if (s.kind === "spark") {
            drawFourPointStar(s.x, s.y, s.radius * 1.35, s.color, twinkle);
          } else {
            ctx.save();
            ctx.globalAlpha = twinkle;
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        if (!shootingStar) {
          nextMeteorDelay -= dt;
          if (nextMeteorDelay <= 0) {
            spawnShootingStar();
            nextMeteorDelay = 9.5 + Math.random() * 7;
          }
        } else {
          shootingStar.life += dt;
          shootingStar.x += shootingStar.vx * dt;
          shootingStar.y += shootingStar.vy * dt;

          const progress = shootingStar.life / shootingStar.maxLife;
          if (progress >= 1) {
            shootingStar = null;
          } else {
            const fade = Math.sin(progress * Math.PI);
            const mag = Math.hypot(shootingStar.vx, shootingStar.vy) || 1;
            const tailX = shootingStar.x - (shootingStar.vx / mag) * shootingStar.length;
            const tailY = shootingStar.y - (shootingStar.vy / mag) * shootingStar.length;

            ctx.save();
            const grad = ctx.createLinearGradient(
              shootingStar.x,
              shootingStar.y,
              tailX,
              tailY
            );
            grad.addColorStop(0, `rgba(239, 239, 242, ${(fade * 0.58).toFixed(2)})`);
            grad.addColorStop(0.45, `rgba(240, 124, 154, ${(fade * 0.28).toFixed(2)})`);
            grad.addColorStop(1, "rgba(240, 124, 154, 0)");

            ctx.strokeStyle = grad;
            ctx.lineWidth = 1.1;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shootingStar.x, shootingStar.y);
            ctx.lineTo(tailX, tailY);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    const updateRunning = () => {
      const shouldRun = !document.hidden && !motionMql.matches;
      if (shouldRun && !running) {
        running = true;
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(frame);
      } else if (!shouldRun && running) {
        running = false;
        window.cancelAnimationFrame(rafId);
        if (motionMql.matches) {
          ctx.clearRect(0, 0, width, height);
        }
      }
    };

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", updateRunning);
    motionMql.addEventListener("change", updateRunning);

    if (running) {
      rafId = window.requestAnimationFrame(frame);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", updateRunning);
      motionMql.removeEventListener("change", updateRunning);
    };
  }, [resolvedTheme, particlesEnabled]);

  if (!particlesEnabled) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-anime-particles={resolvedTheme === "dark" ? "starlight" : "sakura"}
      className="pointer-events-none fixed inset-0 z-[1] h-full w-full"
    />
  );
}
