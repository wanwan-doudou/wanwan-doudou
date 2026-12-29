"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { siteConfig } from "@/config/site";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { usePreferences } from "@/components/providers/PreferencesProvider";

interface SakanaInstance {
  mount: (el: HTMLElement) => void;
  unmount: () => void;
}

type SakanaConstructor = new (options: { character: string }) => SakanaInstance;

function getSakanaConstructor(): SakanaConstructor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { SakanaWidget?: unknown }).SakanaWidget;
  return typeof ctor === "function" ? (ctor as SakanaConstructor) : null;
}

export function SakanaWidget() {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const { sakanaEnabled } = usePreferences();
  const [scriptReady, setScriptReady] = useState(() => Boolean(getSakanaConstructor()));
  const hostRef = useRef<HTMLDivElement | null>(null);

  const visible = sakanaEnabled && isDesktop;
  const ready = scriptReady || Boolean(getSakanaConstructor());

  useEffect(() => {
    const host = hostRef.current;
    if (!visible || !ready || !host) return;

    const SakanaWidgetCtor = getSakanaConstructor();
    if (!SakanaWidgetCtor) return;

    // 交给库一个 React 不直接托管的内层节点，避免其替换 DOM 导致 React 卸载异常
    const slot = document.createElement("div");
    host.appendChild(slot);

    const instance = new SakanaWidgetCtor({ character: "takina" });
    instance.mount(slot);

    return () => {
      // 用户点击挂件内置关闭按钮后会触发库自身 unmount()，清理阶段避免重复卸载抛错
      if (slot.childElementCount > 0) {
        instance.unmount();
      }
      host.replaceChildren();
    };
  }, [visible, ready]);

  if (!visible) return null;

  return (
    <>
      <div
        ref={hostRef}
        className="sakana-widget fixed bottom-4 right-4 z-30"
        aria-label="石蒜看板娘互动挂件"
      />
      <Script
        src={siteConfig.sakanaWidget.scriptSrc}
        strategy="lazyOnload"
        onLoad={() => setScriptReady(true)}
      />
    </>
  );
}
