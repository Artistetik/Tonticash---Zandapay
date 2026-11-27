<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // ─── 1. plans : champs tontine V2 ───────────────────────────────
        Schema::table('plans', function (Blueprint $table) {
            // Limite de mains : 2 maximum (au lieu de 5)
            // La contrainte est gérée côté applicatif mais on stocke le max configuré
            if (!Schema::hasColumn('plans', 'max_hands_per_member')) {
                $table->unsignedTinyInteger('max_hands_per_member')->default(2)->after('max_members');
            }

            // Montant de caution = 1 tour (calculé à la création)
            if (!Schema::hasColumn('plans', 'caution_amount')) {
                $table->unsignedBigInteger('caution_amount')->default(0)->after('max_hands_per_member');
            }

            // Délai de grâce en heures avant exclusion automatique
            if (!Schema::hasColumn('plans', 'grace_period_hours')) {
                $table->unsignedTinyInteger('grace_period_hours')->default(24)->after('caution_amount');
            }

            // Heure limite de paiement (ex: "20:00")
            if (!Schema::hasColumn('plans', 'payment_deadline_time')) {
                $table->string('payment_deadline_time', 5)->default('20:00')->after('grace_period_hours');
            }

            // Ordre de rotation brouillon (défini par admin AVANT démarrage)
            // Format JSON : [{"user_id":1,"member_id":3,"hand_number":1}, ...]
            if (!Schema::hasColumn('plans', 'rotation_order_draft')) {
                $table->json('rotation_order_draft')->nullable()->after('payment_deadline_time');
            }

            // Indique si l'ordre a été verrouillé par l'admin
            if (!Schema::hasColumn('plans', 'rotation_order_locked')) {
                $table->boolean('rotation_order_locked')->default(false)->after('rotation_order_draft');
            }
        });

        // ─── 2. plan_members : statuts + caution ────────────────────────
        // Ajouter 'defaulted' à l'enum status (on garde 'joined'/'pending' pour les cotisations)
        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE plan_members MODIFY COLUMN `status` ENUM('pending','joined','invited','active','suspended','excluded','defaulted') NOT NULL DEFAULT 'invited'");
        }

        Schema::table('plan_members', function (Blueprint $table) {
            if (!Schema::hasColumn('plan_members', 'caution_status')) {
                $table->enum('caution_status', ['none','paid','used','released'])->default('none')->after('guarantee_paid');
            }
            if (!Schema::hasColumn('plan_members', 'caution_locked_at')) {
                $table->timestamp('caution_locked_at')->nullable()->after('caution_status');
            }
            if (!Schema::hasColumn('plan_members', 'caution_used_at')) {
                $table->timestamp('caution_used_at')->nullable()->after('caution_locked_at');
            }
            if (!Schema::hasColumn('plan_members', 'caution_released_at')) {
                $table->timestamp('caution_released_at')->nullable()->after('caution_used_at');
            }
            if (!Schema::hasColumn('plan_members', 'caution_transaction_id')) {
                $table->unsignedBigInteger('caution_transaction_id')->nullable()->after('caution_released_at');
            }
            if (!Schema::hasColumn('plan_members', 'grace_deadline')) {
                $table->timestamp('grace_deadline')->nullable()->after('caution_transaction_id');
            }
        });

        // ─── 3. tontine_turns : timestamps lock + distribution ──────────
        Schema::table('tontine_turns', function (Blueprint $table) {
            if (!Schema::hasColumn('tontine_turns', 'all_locked_at')) {
                $table->timestamp('all_locked_at')->nullable()->after('status');
            }
        });

        // ─── 4. tontine_contributions : wallet lock tracking ────────────
        Schema::table('tontine_contributions', function (Blueprint $table) {
            if (!Schema::hasColumn('tontine_contributions', 'locked_at')) {
                $table->timestamp('locked_at')->nullable()->after('paid_date');
            }
            if (!Schema::hasColumn('tontine_contributions', 'grace_deadline')) {
                $table->timestamp('grace_deadline')->nullable()->after('locked_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->dropColumn(['max_hands_per_member', 'caution_amount', 'grace_period_hours',
                                'payment_deadline_time', 'rotation_order_draft', 'rotation_order_locked']);
        });

        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE plan_members MODIFY COLUMN `status` ENUM('pending','joined','invited','active','suspended','excluded') NOT NULL DEFAULT 'invited'");
        }

        Schema::table('plan_members', function (Blueprint $table) {
            $table->dropColumn(['caution_status', 'caution_transaction_id', 'grace_deadline']);
        });

        Schema::table('tontine_turns', function (Blueprint $table) {
            $table->dropColumn(['all_locked_at']);
        });

        Schema::table('tontine_contributions', function (Blueprint $table) {
            $table->dropColumn(['locked_at', 'grace_deadline']);
        });
    }
};
