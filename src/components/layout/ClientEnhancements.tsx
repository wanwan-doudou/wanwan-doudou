"use client";

import dynamic from "next/dynamic";
import { AtmosphereCanvas } from "@/components/layout/AtmosphereCanvas";
import { AnimeParticlesCanvas } from "@/components/anime/AnimeParticlesCanvas";
import { BackToTop } from "@/components/features/BackToTop";

const SakanaWidget = dynamic(
  () => import("@/components/features/SakanaWidget").then((m) => m.SakanaWidget),
  { ssr: false }
);

export function ClientEnhancements() {
  return (
    <>
      <AtmosphereCanvas />
      <AnimeParticlesCanvas />
      <SakanaWidget />
      <BackToTop />
    </>
  );
}
