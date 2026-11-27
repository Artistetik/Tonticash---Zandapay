import { useState } from "react";
import { usePlansStore } from "@/hooks/usePlansStore";
import { useTransactionsStore } from "@/hooks/useTransactionsStore";
import { useUserStore } from "@/hooks/useUserStore";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Coins, ArrowRight } from "lucide-react";

export const TransferToPlan = () => {
    const { plans, fetchPlans } = usePlansStore();
    const { makeTransfer, isLoading } = useTransactionsStore();
    const { user, setUser } = useUserStore();
    const [formData, setFormData] = useState({ plan_id: "", amount: "" });

    const availableBalance = user.wallet?.available_balance || 0;

    const handleTransfer = async (e: React.FormEvent) => {
        e.preventDefault();
        const amount = Number(formData.amount);

        if (amount > availableBalance) {
            return;
        }

        const success = await makeTransfer({
            plan_id: Number(formData.plan_id),
            amount: amount
        });

        if (success) {
            setFormData({ plan_id: "", amount: "" });
            fetchPlans();
        }
    };

    return (
        <Card className="border-0 bg-white/80 dark:bg-slate-800 backdrop-blur-sm shadow-lg dark:shadow-none transition-colors">
            <CardHeader>
                <CardTitle className="text-lg text-slate-900 dark:text-slate-100">Transférer vers un plan</CardTitle>
                <CardDescription className="dark:text-slate-400">Déplacez vos fonds disponibles vers votre épargne</CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleTransfer} className="space-y-4">
                    <div className="space-y-2">
                        <Label className="dark:text-slate-300">Plan de destination</Label>
                        <Select
                            value={formData.plan_id}
                            onValueChange={(val) => setFormData(prev => ({ ...prev, plan_id: val }))}
                            required
                        >
                            <SelectTrigger className="bg-white/50 dark:bg-slate-900/50 dark:border-slate-700 dark:text-slate-100">
                                <SelectValue placeholder="Choisir un plan" />
                            </SelectTrigger>
                            <SelectContent className="dark:bg-slate-800 dark:border-slate-700">
                                {plans.map((p) => (
                                    <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <Label className="dark:text-slate-300">Montant à transférer</Label>
                        <div className="relative">
                            <Coins className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                            <Input
                                type="number"
                                placeholder="Ex: 5000"
                                className="pl-10 bg-white/50 dark:bg-slate-900/50 dark:border-slate-700 dark:text-white"
                                value={formData.amount}
                                onChange={(e) => setFormData(prev => ({ ...prev, amount: e.target.value }))}
                                max={availableBalance}
                                required
                            />
                        </div>
                        <p className="text-xs text-muted-foreground dark:text-slate-400 text-right">
                            Max: {availableBalance.toLocaleString()} FCFA
                        </p>
                    </div>

                    <Button type="submit" className="w-full gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-900/20" disabled={isLoading || availableBalance === 0}>
                        {isLoading ? "Transfert en cours..." : <>Confirmer le transfert <ArrowRight className="h-4 w-4" /></>}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
};
