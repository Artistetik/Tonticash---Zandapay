<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Supprimer le compte doublon egbozanchristophe@gmail.com
        // (numéro +2290144417900 déjà associé à christopheanagonou7@gmail.com)
        $user = DB::table('users')->where('email', 'egbozanchristophe@gmail.com')->first();

        if (!$user) {
            return; // Déjà supprimé ou inexistant
        }

        $planIds = DB::table('plans')->where('user_id', $user->id)->pluck('id');

        if ($planIds->isNotEmpty()) {
            DB::table('tontine_contributions')->whereIn('plan_id', $planIds)->delete();
            DB::table('tontine_turns')->whereIn('plan_id', $planIds)->delete();
            DB::table('contribution_schedule')->whereIn('plan_id', $planIds)->delete();
            DB::table('plan_members')->whereIn('plan_id', $planIds)->delete();
        }

        DB::table('plan_members')->where('user_id', $user->id)->delete();
        DB::table('transactions')->where('user_id', $user->id)->delete();
        DB::table('plans')->where('user_id', $user->id)->delete();
        DB::table('wallets')->where('user_id', $user->id)->delete();
        DB::table('notifications')->where('user_id', $user->id)->delete();
        DB::table('personal_access_tokens')
            ->where('tokenable_id', $user->id)
            ->where('tokenable_type', 'App\\Models\\User')
            ->delete();

        DB::table('users')->where('id', $user->id)->delete();
    }

    public function down(): void
    {
        // Suppression irréversible — pas de rollback possible
    }
};
