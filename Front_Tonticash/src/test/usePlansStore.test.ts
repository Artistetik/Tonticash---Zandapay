import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { usePlansStore } from "@/hooks/usePlansStore";

// ── Mocks ────────────────────────────────────────────────────────────────────
vi.mock("@/lib/api", () => ({
  api: {
    get:    vi.fn(),
    post:   vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error:   vi.fn(),
    info:    vi.fn(),
  },
}));

import { api } from "@/lib/api";

const MOCK_PLAN = {
  id: 1,
  user_id: 1,
  name: "Épargne vacances",
  contribution_amount: 5000,
  target_amount: 150000,
  current_amount: 25000,
  frequency: "monthly" as const,
  type: "individual" as const,
  status: "active" as const,
  start_date: "2024-01-01T00:00:00Z",
  withdrawal_date: "2024-12-31",
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-01-01T00:00:00Z",
  can_delete: false,
};

describe("usePlansStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Réinitialiser le store Zustand entre les tests
    usePlansStore.setState({ plans: [], isLoading: false });
  });

  it("devrait avoir un état initial vide", () => {
    const { result } = renderHook(() => usePlansStore());
    expect(result.current.plans).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  it("devrait charger les plans depuis l'API", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: [MOCK_PLAN] });

    const { result } = renderHook(() => usePlansStore());

    await act(async () => {
      await result.current.fetchPlans();
    });

    expect(api.get).toHaveBeenCalledWith("/plans");
    expect(result.current.plans).toHaveLength(1);
    expect(result.current.plans[0].name).toBe("Épargne vacances");
    expect(result.current.isLoading).toBe(false);
  });

  it("devrait gérer les erreurs de fetchPlans", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error("Network error"));

    const { result } = renderHook(() => usePlansStore());

    await act(async () => {
      await result.current.fetchPlans();
    });

    expect(result.current.plans).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  it("devrait créer un plan et l'ajouter à la liste", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: { plan: MOCK_PLAN } });

    const { result } = renderHook(() => usePlansStore());

    let created: typeof MOCK_PLAN | null = null;
    await act(async () => {
      created = await result.current.createPlan({ name: "Épargne vacances" });
    });

    expect(api.post).toHaveBeenCalledWith("/plans", { name: "Épargne vacances" });
    expect(created).not.toBeNull();
    expect(result.current.plans).toHaveLength(1);
  });

  it("devrait supprimer un plan de la liste", async () => {
    // Pré-remplir le store
    usePlansStore.setState({ plans: [MOCK_PLAN] });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: { message: "Supprimé" } });

    const { result } = renderHook(() => usePlansStore());

    await act(async () => {
      await result.current.deletePlan(1);
    });

    expect(api.delete).toHaveBeenCalledWith("/plans/1");
    expect(result.current.plans).toHaveLength(0);
  });

  it("devrait filtrer les plans individuels correctement", () => {
    const groupPlan = { ...MOCK_PLAN, id: 2, type: "group" as const };
    usePlansStore.setState({ plans: [MOCK_PLAN, groupPlan] });

    const { result } = renderHook(() => usePlansStore());
    const individualPlans = result.current.plans.filter(
      p => p.type === "individual" || !p.type
    );

    expect(individualPlans).toHaveLength(1);
    expect(individualPlans[0].id).toBe(1);
  });

  it("devrait calculer le total épargné", () => {
    const plan2 = { ...MOCK_PLAN, id: 2, current_amount: 50000 };
    usePlansStore.setState({ plans: [MOCK_PLAN, plan2] });

    const { result } = renderHook(() => usePlansStore());
    const total = result.current.plans.reduce(
      (s, p) => s + Number(p.current_amount), 0
    );

    expect(total).toBe(75000);
  });
});
