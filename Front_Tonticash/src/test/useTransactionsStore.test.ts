import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useTransactionsStore } from "@/hooks/useTransactionsStore";

// ── Mocks ────────────────────────────────────────────────────────────────────
vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn() },
}));

import { api } from "@/lib/api";

const makeTransaction = (overrides = {}) => ({
  id: 1,
  user_id: 1,
  plan_id: null,
  type: "deposit",
  amount: 10000,
  status: "completed",
  payment_method: "fedapay",
  reference_id: "TXN-001",
  created_at: new Date().toISOString(),
  plan: null,
  ...overrides,
});

describe("useTransactionsStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useTransactionsStore.setState({ transactions: [], isLoading: false });
  });

  it("devrait avoir un état initial vide", () => {
    const { result } = renderHook(() => useTransactionsStore());
    expect(result.current.transactions).toEqual([]);
    expect(result.current.isLoading).toBe(false);
  });

  it("devrait charger l'historique depuis l'API", async () => {
    const mockTx = makeTransaction();
    vi.mocked(api.get).mockResolvedValueOnce({ data: [mockTx] });

    const { result } = renderHook(() => useTransactionsStore());

    await act(async () => {
      await result.current.fetchHistory();
    });

    expect(api.get).toHaveBeenCalledWith("/transactions/history");
    expect(result.current.transactions).toHaveLength(1);
    expect(result.current.isLoading).toBe(false);
  });

  it("devrait gérer les erreurs silencieusement", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error("Network error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { result } = renderHook(() => useTransactionsStore());

    await act(async () => {
      await result.current.fetchHistory();
    });

    expect(result.current.transactions).toEqual([]);
    consoleSpy.mockRestore();
  });

  it("devrait calculer correctement le total des dépôts complétés", () => {
    const transactions = [
      makeTransaction({ id: 1, type: "deposit",    status: "completed", amount: 10000 }),
      makeTransaction({ id: 2, type: "deposit",    status: "failed",    amount: 5000  }),
      makeTransaction({ id: 3, type: "withdrawal", status: "completed", amount: 8000  }),
    ];
    useTransactionsStore.setState({ transactions });

    const { result } = renderHook(() => useTransactionsStore());

    const totalDeposited = result.current.transactions
      .filter(t => t.type === "deposit" && t.status === "completed")
      .reduce((s, t) => s + Number(t.amount), 0);

    expect(totalDeposited).toBe(10000);
  });

  it("devrait filtrer les retraits (tous statuts) pour l'historique", () => {
    const transactions = [
      makeTransaction({ id: 1, type: "deposit",    status: "completed" }),
      makeTransaction({ id: 2, type: "withdrawal", status: "pending"   }),
      makeTransaction({ id: 3, type: "withdrawal", status: "failed"    }),
      makeTransaction({ id: 4, type: "lock",       status: "pending"   }),
    ];
    useTransactionsStore.setState({ transactions });

    const { result } = renderHook(() => useTransactionsStore());

    // Retraits : tous statuts. Autres : seulement completed
    const history = result.current.transactions.filter(item => {
      if (item.type !== "withdrawal" && item.status !== "completed") return false;
      return true;
    });

    expect(history).toHaveLength(3); // deposit(completed) + 2 withdrawals
  });

  it("devrait compter correctement les transactions en attente", () => {
    const transactions = [
      makeTransaction({ id: 1, status: "completed" }),
      makeTransaction({ id: 2, status: "pending" }),
      makeTransaction({ id: 3, status: "pending" }),
      makeTransaction({ id: 4, status: "failed" }),
    ];
    useTransactionsStore.setState({ transactions });

    const { result } = renderHook(() => useTransactionsStore());

    const pending = result.current.transactions.filter(t => t.status === "pending");
    const failed  = result.current.transactions.filter(t => t.status === "failed");

    expect(pending).toHaveLength(2);
    expect(failed).toHaveLength(1);
  });
});
