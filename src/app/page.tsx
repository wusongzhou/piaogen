import { DashboardShell } from "@/components/dashboard-shell";
import {
  getDashboardStats,
  getFlashCapsuleSummary,
  getPetDewormingSummary,
} from "@/lib/db";
import { getEnvReadiness } from "@/lib/env";
import type {
  DashboardStats,
  EnvReadiness,
  FlashCapsuleSummary,
  PetDewormingSummary,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default function HomePage() {
  let initialStats: DashboardStats | null = null;
  let initialEnv: EnvReadiness | null = null;
  let initialPetSummary: PetDewormingSummary | null = null;
  let initialCapsuleSummary: FlashCapsuleSummary | null = null;

  try {
    initialStats = getDashboardStats({ days: 30 });
    initialEnv = getEnvReadiness();
    initialPetSummary = getPetDewormingSummary();
    initialCapsuleSummary = getFlashCapsuleSummary();
  } catch {
    initialStats = null;
    initialEnv = null;
    initialPetSummary = null;
    initialCapsuleSummary = null;
  }

  return (
    <DashboardShell
      initialStats={initialStats}
      initialEnv={initialEnv}
      initialPetSummary={initialPetSummary}
      initialCapsuleSummary={initialCapsuleSummary}
    />
  );
}
