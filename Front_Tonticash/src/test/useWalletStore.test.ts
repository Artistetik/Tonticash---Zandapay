import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useWalletStore } from "@/hooks/useWalletStore";

// ── Mocks ────────────────────────────────────────────────────────────────────
vi.mock("@/lib/api", () => ({
  api: {
    get:  vi.fn(),
    post: vi.fn(),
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

const MOCK_SUMMARY = {
  available_balance: 50000,
  locked_balance: 25000,
  total_balance: 75000,
};

const MOCK_TRANSACTION = {
  id: 1,
  user_id: 1,
  wallet_id: 1,
  plan_id: null,
  type: "deposit" as const,
  amount: 10000,
  balance_before: 40000,
  balance_after: 50000,
  status: "completed" as const,
  payment_method: "fedapay",
  reference_id: "TXN-001",
  feda_reference: null,
  description: null,
  created_at: "2024-01-15T10:30:00Z",
  plan: null,
};

describe("useWalletStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWalletStore.setState({
      summary: { available_balance: 0, locked_balance: 0, total_balance: 0 },
      transactions: [],
      isLoading: false,
    });
  });

  it("devrait avoir un solde initial à zéro", () => {
    const { result } = renderHook(() => useWalletStore());
    expect(result.current.summary.available_balance).toBe(0);
    expect(result.current.summary.locked_balance).toBe(0);
    expect(result.current.summary.total_balance).toBe(0);
    expect(result.current.transactions).toEqual([]);
  });

  it("devrait charger le portefeuille depuis l'API", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { wallet: MOCK_SUMMARY, transactions: [MOCK_TRANSACTION] },
    });

    const { result } = renderHook(() => useWalletStore());

    await act(async () => {
      await result.current.fetchWallet();
    });

    expect(api.get).toHaveBeenCalledWith("/wallet");
    expect(result.current.summary.available_balance).toBe(50000);
    expect(result.current.summary.locked_balance).toBe(25000);
    expect(result.current.transactions).toHaveLength(1);
    expect(result.current.isLoading).toBe(false);
  });

  it("devrait charger le résumé depuis l'API", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: MOCK_SUMMARY });

    const { result } = renderHook(() => useWalletStore());

    await act(async () => {
      await result.current.fetchSummary();
    });

    expect(api.get).toHaveBeenCalledWith("/wallet/summary");
    expect(result.current.summary.total_balance).toBe(75000);
  });

  it("devrait retourner null si le dépôt échoue", async () => {
    vi.mocked(api.post).mockRejectedValueOnce({
      response: { data: { message: "Montant trop faible" } },
    });

    const { result } = renderHook(() => useWalletStore());

    let res: { payment_url: string } | null = undefined!;
    await act(async () => {
      res = await result.current.deposit(500);
    });

    expect(res).toBeNull();
  });

  it("devrait mettre à jour le solde après fundPlan", async () => {
    const updatedWallet = { available_balance: 40000, locked_balance: 35000, total_balance: 75000 };
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { wallet: updatedWallet, message: "Plan alimenté" },
    });

    const { result } = renderHook(() => useWalletStore());

    await act(async () => {
      await result.current.fundPlan({ plan_id: 1, amount: 10000 });
    });

    expect(result.current.summary.available_balance).toBe(40000);
    expect(result.current.summary.locked_balance).toBe(35000);
  });
});
