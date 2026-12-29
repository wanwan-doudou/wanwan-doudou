/* oxlint-disable nextjs/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  preloadWallpaperImage,
  usePreferences,
  WALLPAPER_ROTATE_INTERVAL_MS,
} from "@/components/providers/PreferencesProvider";

const FADE_MS = 1000;
const KENBURNS_DURATION_MS = WALLPAPER_ROTATE_INTERVAL_MS + FADE_MS;

/**
 * 全站常驻高清二次元壁纸三阶段淡入淡出引擎（参考旧平台 Slideshow.tsx）：
 * - 在全站所有路由上始终 fixed inset-0 z-0 挂载，路由切换绝不卸载、绝不断流
 * - 三阶段状态机（activeLayer / incomingLayer / fading）+ 独立 animKey 触发线性 Ken Burns 慢推进，零跳帧、零闪白
 * - 首张冷启动前渲染深邃剧场底色 #0f1117，绝不渲染空 src 的 <img>
 */
export function AtmosphereCanvas() {
  const { atmosphereEnabled, atmosphereImage, wallpaperVeil } = usePreferences();

  const [activeLayer, setActiveLayer] = useState<0 | 1 | null>(null);
  const [incomingLayer, setIncomingLayer] = useState<0 | 1 | null>(null);
  const [fading, setFading] = useState(false);
  const [layer0Src, setLayer0Src] = useState<string | null>(null);
  const [layer1Src, setLayer1Src] = useState<string | null>(null);
  const [layer0AnimKey, setLayer0AnimKey] = useState(0);
  const [layer1AnimKey, setLayer1AnimKey] = useState(0);

  const activeLayerRef = useRef<0 | 1 | null>(null);
  const incomingLayerRef = useRef<0 | 1 | null>(null);
  const layer0SrcRef = useRef<string | null>(null);
  const layer1SrcRef = useRef<string | null>(null);
  const pendingSrcRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);
  const transitionTimeoutRef = useRef<number | null>(null);
  const startTransitionRef = useRef<(src: string) => void>(() => {});

  useEffect(() => {
    activeLayerRef.current = activeLayer;
  }, [activeLayer]);

  useEffect(() => {
    incomingLayerRef.current = incomingLayer;
  }, [incomingLayer]);

  useEffect(() => {
    layer0SrcRef.current = layer0Src;
  }, [layer0Src]);

  useEffect(() => {
    layer1SrcRef.current = layer1Src;
  }, [layer1Src]);

  const clearTimers = useCallback(() => {
    if (raf1Ref.current !== null) {
      window.cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      window.cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
    if (transitionTimeoutRef.current !== null) {
      window.clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = null;
    }
  }, []);

  const startTransition = useCallback(
    (src: string) => {
      const currentActive = activeLayerRef.current;
      const currentSrc =
        currentActive === 0
          ? layer0SrcRef.current
          : currentActive === 1
            ? layer1SrcRef.current
            : null;
      if (src === currentSrc) return;

      // 若正在淡入淡出中，暂存最新目标并在本次 1000ms 过渡完成后立即接力，保证零跳帧
      if (incomingLayerRef.current !== null) {
        pendingSrcRef.current = src;
        return;
      }

      const nextLayer: 0 | 1 = currentActive === 0 ? 1 : 0;

      if (nextLayer === 0) {
        layer0SrcRef.current = src;
        setLayer0Src(src);
        setLayer0AnimKey((v) => v + 1);
      } else {
        layer1SrcRef.current = src;
        setLayer1Src(src);
        setLayer1AnimKey((v) => v + 1);
      }

      incomingLayerRef.current = nextLayer;
      setIncomingLayer(nextLayer);
      setFading(false);

      // 双帧后触发 fading，确保新图层先以 opacity: 0 提交绘制再丝滑交叉淡入淡出
      raf1Ref.current = window.requestAnimationFrame(() => {
        raf1Ref.current = null;
        raf2Ref.current = window.requestAnimationFrame(() => {
          raf2Ref.current = null;
          setFading(true);
        });
      });

      transitionTimeoutRef.current = window.setTimeout(() => {
        transitionTimeoutRef.current = null;
        activeLayerRef.current = nextLayer;
        incomingLayerRef.current = null;
        setActiveLayer(nextLayer);
        setIncomingLayer(null);
        setFading(false);

        const queued = pendingSrcRef.current;
        pendingSrcRef.current = null;
        if (queued && queued !== src) {
          startTransitionRef.current(queued);
        }
      }, FADE_MS);
    },
    []
  );

  useEffect(() => {
    startTransitionRef.current = startTransition;
  }, [startTransition]);

  useEffect(() => {
    if (!atmosphereEnabled || !atmosphereImage) return;

    const currentActive = activeLayerRef.current;
    const currentSrc =
      currentActive === 0
        ? layer0SrcRef.current
        : currentActive === 1
          ? layer1SrcRef.current
          : null;
    if (atmosphereImage === currentSrc && incomingLayerRef.current === null) {
      return;
    }

    const reqId = ++requestIdRef.current;

    void preloadWallpaperImage(atmosphereImage).then((ok) => {
      if (!ok || requestIdRef.current !== reqId) return;
      startTransition(atmosphereImage);
    });
  }, [atmosphereEnabled, atmosphereImage, startTransition]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  if (!atmosphereEnabled) {
    return (
      <div
        aria-hidden="true"
        data-atmosphere-active="false"
        className="pointer-events-none fixed inset-0 z-0 bg-background"
      />
    );
  }

  const layerOpacity = (layer: 0 | 1): number => {
    if (incomingLayer === null) {
      return layer === activeLayer ? 1 : 0;
    }
    if (layer === incomingLayer) return fading ? 1 : 0;
    if (layer === activeLayer) return fading ? 0 : 1;
    return 0;
  };

  const layerAnimationName = (animKey: number) =>
    animKey % 2 === 0 ? "slideshow-kenburns-a" : "slideshow-kenburns-b";

  const layerZIndex = (layer: 0 | 1): number => {
    if (incomingLayer === layer) return 2;
    if (activeLayer === layer) return 1;
    return 0;
  };

  // clear 默认极清透近乎无遮罩（仅底部微弱渐隐，绝不发白发灰）；balanced / focus 柔和压暗
  const veilBackground =
    wallpaperVeil === "focus"
      ? "linear-gradient(180deg, rgba(10, 12, 18, 0.28) 0%, rgba(10, 12, 18, 0.22) 50%, rgba(10, 12, 18, 0.36) 100%)"
      : wallpaperVeil === "balanced"
        ? "linear-gradient(180deg, rgba(10, 12, 18, 0.14) 0%, rgba(10, 12, 18, 0.08) 50%, rgba(10, 12, 18, 0.2) 100%)"
        : "linear-gradient(180deg, rgba(10, 12, 18, 0.06) 0%, rgba(10, 12, 18, 0.0) 42%, rgba(10, 12, 18, 0.1) 100%)";

  const layers: Array<{ id: 0 | 1; src: string | null; animKey: number }> = [
    { id: 0, src: layer0Src, animKey: layer0AnimKey },
    { id: 1, src: layer1Src, animKey: layer1AnimKey },
  ];

  return (
    <div
      aria-hidden="true"
      data-atmosphere-active="true"
      data-wallpaper-veil={wallpaperVeil}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0f1117]"
    >
      {/* 冷启动纯上游加载过渡剧场底幕 */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(65% 55% at 72% 28%, rgba(240, 124, 154, 0.12) 0%, transparent 70%), radial-gradient(60% 50% at 24% 75%, rgba(120, 140, 185, 0.1) 0%, transparent 72%)",
        }}
      />

      {layers.map(({ id, src, animKey }) =>
        src ? (
          <div
            key={id}
            data-atmosphere-layer={id === 0 ? "A" : "B"}
            data-layer-active={layerOpacity(id) === 1 ? "true" : "false"}
            className="slideshow-layer absolute inset-0 overflow-hidden"
            style={{
              zIndex: layerZIndex(id),
              opacity: layerOpacity(id),
              transition: `opacity ${FADE_MS}ms ease-in-out`,
              willChange: "opacity, transform",
              animationName: layerAnimationName(animKey),
              animationDuration: `${KENBURNS_DURATION_MS}ms`,
              animationTimingFunction: "linear",
              animationFillMode: "forwards",
            }}
          >
            <img
              src={src}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center select-none"
            />
          </div>
        ) : null
      )}

      {/* 极轻通透度调节层，绝不发白发糊 */}
      <div
        className="absolute inset-0 z-10 transition-opacity duration-500 ease-out"
        style={{ backgroundImage: veilBackground }}
      />
    </div>
  );
}
