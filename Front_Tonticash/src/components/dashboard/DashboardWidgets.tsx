import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, ArrowDownLeft, TrendingUp, Users, Calendar, Coins, Plus, Eye, EyeOff } from "lucide-react";
import { useState } from "react";

export const HeroBalanceCard = ({ balance, growth = 0, onDeposit }: { balance: number, growth?: number, onDeposit: () => void }) => {
    const [showBalance, setShowBalance] = useState(true);

    return (
        <div className="col-span-1 md:col-span-2 lg:col-span-2 row-span-1 glass-card rounded-[2rem] overflow-hidden relative group">
            <div className="absolute inset-0 bg-gradient-wealth opacity-90 group-hover:opacity-95 transition-opacity" />
            <div className="absolute top-0 right-0 p-8 opacity-20 transform group-hover:scale-110 transition-transform">
                <TrendingUp size={120} className="text-white" />
            </div>

            <div className="relative p-8 h-full flex flex-col justify-between text-white">
                <div>
                    <div className="flex justify-between items-start mb-4">
                        <span className="text-emerald-100/80 text-xs font-bold uppercase tracking-widest">Total des Cotisations</span>
                        <button
                            onClick={(e) => { e.preventDefault(); setShowBalance(!showBalance); }}
                            className="text-emerald-100/50 hover:text-white transition-colors"
                        >
                            {showBalance ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                    </div>
                    <h2 className="text-4xl md:text-5xl font-bold tracking-tight mb-2">
                        {showBalance ? `${balance.toLocaleString()} F` : "•••••••"}
                    </h2>
                    <div className="flex items-center gap-2 text-emerald-300 text-sm font-medium">
                        <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                        {growth >= 0 ? '+' : ''}{growth.toFixed(1)}% ce mois-ci
                    </div>
                </div>

                <div className="flex items-center gap-4 mt-8">
                    <Button
                        onClick={onDeposit}
                        className="bg-white text-emerald-900 hover:bg-emerald-50 rounded-2xl px-8 py-6 font-bold text-lg shadow-xl shadow-emerald-900/20 transition-all active:scale-95"
                    >
                        <Plus className="mr-2 h-5 w-5" strokeWidth={3} /> Cotiser
                    </Button>
                    <div className="flex -space-x-3">
                        {[1, 2, 3, 4].map((i) => (
                            <div key={i} className="h-10 w-10 rounded-full border-2 border-emerald-800 bg-emerald-700 flex items-center justify-center text-[10px] font-bold">
                                {String.fromCharCode(64 + i)}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export const NextTurnWidget = ({ daysLeft, amount }: { daysLeft: number, amount: number }) => (
    <div className="col-span-1 glass-card rounded-[2rem] p-6 flex flex-col justify-between border-emerald-100/20 bg-adaptive">
        <div className="flex justify-between items-start">
            <div className="h-12 w-12 rounded-2xl bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                <Calendar className="text-emerald-600 h-6 w-6" />
            </div>
            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-900/50 px-2 py-1 rounded-full uppercase">Bientôt</span>
        </div>

        <div className="mt-4">
            <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">Prochaine Cotisation</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white">Dans {daysLeft} jours</h3>
            <p className="text-emerald-600 dark:text-emerald-400 font-bold text-sm mt-1">+{amount.toLocaleString()} F attendus</p>
        </div>

        <div className="mt-4 w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div className="bg-emerald-500 h-full w-3/4 rounded-full" />
        </div>
    </div>
);

export const GrowthGraphWidget = ({ data = [40, 60, 45, 70, 55, 90, 80] }: { data?: number[] }) => (
    <div className="col-span-1 glass-card rounded-[2rem] p-6 flex flex-col justify-between overflow-hidden relative bg-adaptive">
        <div className="flex justify-between items-start relative z-10">
            <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center">
                <TrendingUp className="text-blue-600 h-6 w-6" />
            </div>
        </div>

        <div className="mt-4 relative z-10">
            <p className="text-slate-500 dark:text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">Historique</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-white text-adaptive">Évolution</h3>
        </div>

        <div className="absolute bottom-0 left-0 right-0 h-24 flex items-end px-2 gap-1">
            {data.map((h, i) => (
                <div
                    key={i}
                    className="flex-1 bg-gradient-to-t from-emerald-500/20 to-emerald-500/50 rounded-t-lg transition-all hover:to-emerald-500"
                    style={{ height: `${h}%` }}
                />
            ))}
        </div>
    </div>
);

export const ActivityFeedWidget = ({ activities }: { activities: any[] }) => (
    <div className="col-span-1 md:col-span-2 lg:col-span-2 glass-card rounded-[2rem] p-6">
        <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">Flux d'Activité</h3>
            <Users size={20} className="text-slate-400" />
        </div>

        <div className="space-y-4">
            {activities && activities.length > 0 ? activities.map((activity, i) => (
                <div key={i} className="flex items-center justify-between group cursor-pointer hover:bg-slate-50/50 dark:hover:bg-slate-800/50 p-2 rounded-2xl transition-all">
                    <div className="flex items-center gap-4">
                        <div className={`h-12 w-12 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 ${activity.type === 'deposit' ? 'bg-emerald-50 text-emerald-600' : 'bg-orange-50 text-orange-600'}`}>
                            {activity.type === 'deposit' ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                        </div>
                        <div>
                            <p className="text-sm font-bold text-slate-800 dark:text-white line-clamp-1">{activity.plan?.name || 'Tontine de Groupe'}</p>
                            <p className="text-[10px] text-slate-400 font-medium">{new Date(activity.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <p className={`text-sm font-black ${activity.type === 'deposit' ? 'text-emerald-600' : 'text-slate-800 dark:text-white'}`}>
                            {activity.type === 'deposit' ? '+' : '-'}{activity.amount.toLocaleString()} F
                        </p>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter">SUCCESS</p>
                    </div>
                </div>
            )) : (
                <div className="text-center py-8 text-slate-400">
                    <p className="text-sm italic">Aucune activité récente</p>
                </div>
            )}
        </div>
    </div>
);
