import { DashboardShell } from "@/components/dashboard-shell";
import { getDashboardStats, getPetDewormingSummary } from "@/lib/db";
import { getEnvReadiness } from "@/lib/env";
import type {
  DashboardStats,
  EnvReadiness,
  PetDewormingSummary,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default function HomePage() {
  let initialStats: DashboardStats | null = null;
  let initialEnv: EnvReadiness | null = null;
  let initialPetSummary: PetDewormingSummary | null = null;

  try {
    initialStats = getDashboardStats({ days: 30 });
    initialEnv = getEnvReadiness();
    initialPetSummary = getPetDewormingSummary();
  } catch {
    initialStats = null;
    initialEnv = null;
    initialPetSummary = null;
  }

  return (
    <DashboardShell
      initialStats={initialStats}
      initialEnv={initialEnv}
      initialPetSummary={initialPetSummary}
    />
  );
}
