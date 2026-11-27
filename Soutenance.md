# TontiCash — Dossier Technique de Soutenance

> Plateforme d'épargne collaborative : cotisations individuelles & tontines de groupe
> Stack : Laravel 11 (API) · React / TypeScript (Frontend) · MySQL · FedaPay

---

## Table des matières

1. [Diagramme de Cas d'Utilisation](#1-diagramme-de-cas-dutilisation)
2. [Diagramme de Classes](#2-diagramme-de-classes)
3. [Schéma Relationnel de Base de Données](#3-schéma-relationnel-de-base-de-données)
4. [Diagrammes de Séquence](#4-diagrammes-de-séquence)
   - 4.1 Inscription & Vérification OTP
   - 4.2 Connexion avec Double Authentification (2FA)
   - 4.3 Dépôt via FedaPay
   - 4.4 Création d'une Cotisation Individuelle
   - 4.5 Cotisation en Retard → Gel du Plan
   - 4.6 Création & Démarrage d'une Tontine
   - 4.7 Retrait de Fonds Disponibles

---

## 1. Diagramme de Cas d'Utilisation

```mermaid
flowchart LR
    classDef actor fill:#dae8fc,stroke:#6c8ebf,color:#000,font-weight:bold
    classDef adminActor fill:#d5e8d4,stroke:#82b366,color:#000,font-weight:bold
    classDef fedaActor fill:#ffe6cc,stroke:#d6b656,color:#000,font-weight:bold
    classDef uc fill:#ffffff,stroke:#999,color:#333

    U(["👤 Utilisateur"]):::actor
    ADM(["🔑 Administrateur"]):::adminActor
    FP(["💳 FedaPay"]):::fedaActor

    subgraph AUTH["🔐 Authentification"]
        a1(["S'inscrire"]):::uc
        a2(["Vérifier OTP"]):::uc
        a3(["Se connecter"]):::uc
        a4(["Activer 2FA"]):::uc
        a5(["Réinitialiser mdp"]):::uc
    end

    subgraph PORT["💰 Portefeuille"]
        p1(["Déposer des fonds"]):::uc
        p2(["Retirer des fonds"]):::uc
        p3(["Consulter le solde"]):::uc
        p4(["Voir l'historique"]):::uc
    end

    subgraph COT["📅 Cotisation Individuelle"]
        c1(["Créer plan d'épargne"]):::uc
        c2(["Alimenter un plan"]):::uc
        c3(["Annuler un plan"]):::uc
        c4(["Reprendre plan gelé"]):::uc
        c5(["Consulter calendrier"]):::uc
    end

    subgraph TON["👥 Tontine Groupe"]
        t1(["Créer une tontine"]):::uc
        t2(["Inviter membres"]):::uc
        t3(["Rejoindre via token"]):::uc
        t4(["Définir ordre rotation"]):::uc
        t5(["Démarrer la tontine"]):::uc
        t6(["Contribuer au tour"]):::uc
    end

    subgraph NOTIF["🔔 Notifications"]
        n1(["Recevoir alertes"]):::uc
        n2(["Marquer comme lu"]):::uc
    end

    subgraph ADMIN["⚙️ Administration"]
        ad1(["Gérer utilisateurs"]):::uc
        ad2(["Gérer plans"]):::uc
        ad3(["Logs d'audit"]):::uc
        ad4(["Approuver retraits"]):::uc
        ad5(["Voir anomalies"]):::uc
    end

    %% Associations Utilisateur
    U --> a1 & a3 & a5
    U --> p1 & p2 & p3 & p4
    U --> c1 & c2 & c3 & c4 & c5
    U --> t1 & t2 & t3 & t4 & t5 & t6
    U --> n1 & n2

    %% Associations Administrateur
    ADM --> a3
    ADM --> ad1 & ad2 & ad3 & ad4 & ad5

    %% FedaPay
    p1 -->|"«initie»"| FP
    FP -->|"«callback»"| p1

    %% Relations include / extend
    a1 -.->|"«include»"| a2
    a3 -.->|"«extend»"| a4
    c1 -.->|"«include»"| c2
    t1 -.->|"«include»"| t2
    t4 -.->|"«include»"| t5
```

> **Rendu :** Ouvrez la preview markdown (`Ctrl+Shift+V`) avec l'extension **Markdown Preview Mermaid Support** installée.

---

## 2. Diagramme de Classes

```mermaid
classDiagram
    direction TB

    class User {
        +int id
        +string name
        +string email
        +string phone (chiffré)
        +string phone_hash
        +string password
        +enum role : user|admin
        +bool is_active
        +string otp_code
        +datetime otp_expires_at
        +bool two_factor_enabled
        +string two_factor_code
        +string last_login_ip
        +string last_login_user_agent
        +datetime last_login_at
        +string country (chiffré)
        +datetime deleted_at
        +normalizePhone(phone) string
        +plans() HasMany
        +wallet() HasOne
        +transactions() HasMany
        +notifications() HasMany
        +memberships() HasMany
    }

    class Wallet {
        +int id
        +int user_id
        +int available_balance
        +int locked_balance
        +getTotalBalanceAttribute() int
        +user() BelongsTo
        +transactions() HasMany
    }

    class Plan {
        +int id
        +int user_id
        +string name
        +string objective
        +enum type : individual|group
        +enum status : active|pending|completed|closed|frozen|cancelled
        +decimal contribution_amount
        +decimal target_amount
        +decimal current_amount
        +enum frequency : daily|weekly|monthly
        +enum weekend_mode : 7j7|lun_ven|lun_sam
        +date start_date
        +date withdrawal_date
        +date unlock_date
        +int expected_contributions
        +int actual_contributions
        +int missed_contributions_count
        +datetime frozen_at
        +string frozen_reason
        +int max_members
        +int caution_amount
        +int grace_period_hours
        +datetime deleted_at
        +isTontine() bool
        +isUnlocked() bool
        +isFrozen() bool
        +progressPercentage() float
        +arrearsAmount() decimal
        +user() BelongsTo
        +members() HasMany
        +transactions() HasMany
        +contributionSchedule() HasMany
        +tontineTurns() HasMany
    }

    class PlanMember {
        +int id
        +int plan_id
        +int user_id
        +string phone
        +enum status : pending|joined|active|invited
        +enum role : admin|member
        +int number_of_hands
        +json receiving_turns
        +string invitation_token
        +datetime joined_at
        +int rotation_order
        +enum caution_status : none|paid|locked|released|used
        +plan() BelongsTo
        +user() BelongsTo
    }

    class Transaction {
        +int id
        +int user_id
        +int wallet_id
        +int plan_id
        +enum type : deposit|withdrawal|lock|release|cotisation
        +int amount
        +int balance_before
        +int balance_after
        +enum status : pending|completed|failed
        +string payment_method
        +string reference_id
        +string feda_reference
        +string description
        +date expected_date
        +bool is_late
        +int days_late
        +user() BelongsTo
        +plan() BelongsTo
        +wallet() BelongsTo
        +fedaTransaction() HasOne
    }

    class FedaTransaction {
        +int id
        +int user_id
        +int transaction_id
        +string feda_id
        +int amount
        +enum status : pending|completed|failed
        +json raw_payload
        +user() BelongsTo
        +transaction() BelongsTo
    }

    class ContributionSchedule {
        +int id
        +int plan_id
        +date expected_date
        +time expected_time
        +bool is_weekend
        +bool is_excluded
        +bool is_completed
        +int transaction_id
        +datetime alert_triggered_at
        +bool user_dismissed_alert
        +isLate() bool
        +daysLate() int
        +plan() BelongsTo
        +transaction() BelongsTo
    }

    class TontineTurn {
        +int id
        +int plan_id
        +int turn_number
        +int receiver_id
        +decimal expected_amount
        +decimal collected_amount
        +decimal distributed_amount
        +date scheduled_date
        +date distribution_date
        +enum status : pending|collecting|completed|failed
        +allMembersContributed() bool
        +collectionPercentage() float
        +isLate() bool
        +startCollection()
        +complete()
        +plan() BelongsTo
        +receiver() BelongsTo
        +contributions() HasMany
    }

    class TontineContribution {
        +int id
        +int plan_id
        +int turn_id
        +int member_id
        +int user_id
        +decimal expected_amount
        +decimal paid_amount
        +string payment_method
        +date expected_date
        +datetime paid_date
        +bool is_late
        +int days_late
        +enum status : pending|completed|failed
        +markAsCompleted()
        +markAsFailed()
        +calculateLateness() array
        +turn() BelongsTo
        +member() BelongsTo
    }

    class Notification {
        +int id
        +int user_id
        +enum type : info|success|warning|error
        +string title
        +string message
        +bool is_read
        +json data
        +user() BelongsTo
    }

    class AuditLog {
        +int id
        +int user_id
        +string action
        +string description
        +string ip_address
        +string target_type
        +int target_id
        +json target_data
        +user() BelongsTo
    }

    class Message {
        +int id
        +int plan_id
        +int user_id
        +string content
        +plan() BelongsTo
        +user() BelongsTo
    }

    %% Relations
    User "1" --> "1" Wallet : possède
    User "1" --> "0..*" Plan : crée
    User "1" --> "0..*" Transaction : effectue
    User "1" --> "0..*" PlanMember : participe via
    User "1" --> "0..*" Notification : reçoit
    User "1" --> "0..*" AuditLog : génère

    Wallet "1" --> "0..*" Transaction : enregistre

    Plan "1" --> "0..*" PlanMember : contient
    Plan "1" --> "0..*" Transaction : lie
    Plan "1" --> "0..*" ContributionSchedule : génère
    Plan "1" --> "0..*" TontineTurn : organise
    Plan "1" --> "0..*" TontineContribution : collecte
    Plan "1" --> "0..*" Message : héberge

    TontineTurn "1" --> "0..*" TontineContribution : regroupe
    Transaction "1" --> "0..1" FedaTransaction : détaille
    Transaction "1" --> "0..1" ContributionSchedule : valide
```

---

## 3. Schéma Relationnel de Base de Données

```mermaid
erDiagram

    users {
        bigint id PK
        varchar name
        varchar email UK
        text phone "chiffré"
        varchar phone_hash UK
        varchar password
        enum role "user|admin"
        boolean is_active
        varchar otp_code
        timestamp otp_expires_at
        boolean two_factor_enabled
        varchar two_factor_code
        timestamp two_factor_expires_at
        varchar fcm_token
        date date_of_birth
        text country "chiffré"
        varchar profile_photo_path
        varchar last_login_ip
        varchar last_login_user_agent
        timestamp last_login_at
        timestamp deleted_at
        timestamps created_updated
    }

    wallets {
        bigint id PK
        bigint user_id FK
        int available_balance
        int locked_balance
        timestamps created_updated
    }

    plans {
        bigint id PK
        bigint user_id FK
        varchar name
        text objective
        enum type "individual|group"
        enum status "active|pending|completed|closed|frozen|cancelled"
        decimal contribution_amount
        decimal target_amount
        decimal current_amount
        enum frequency "daily|weekly|monthly"
        enum weekend_mode "7j7|lun_ven|lun_sam"
        time contribution_time
        int contribution_day_of_week
        int contribution_day_of_month
        datetime start_date
        date withdrawal_date
        date unlock_date
        int expected_contributions
        int actual_contributions
        int missed_contributions_count
        datetime frozen_at
        text frozen_reason
        int max_members
        int current_rotation_index
        int caution_amount
        int grace_period_hours
        time payment_deadline_time
        int guarantee_percentage
        json rotation_order_draft
        boolean rotation_order_locked
        int duration_days
        varchar timezone_used
        timestamp deleted_at
        timestamps created_updated
    }

    plan_members {
        bigint id PK
        bigint plan_id FK
        bigint user_id FK
        varchar phone
        enum status "pending|joined|active|invited"
        enum role "admin|member"
        int number_of_hands
        json receiving_turns
        varchar invitation_token
        timestamp invitation_sent_at
        timestamp joined_at
        decimal total_to_contribute
        decimal guarantee_paid
        int rotation_order
        enum caution_status "none|paid|locked|released|used"
        timestamp caution_locked_at
        timestamp caution_released_at
        timestamps created_updated
    }

    transactions {
        bigint id PK
        bigint user_id FK
        bigint wallet_id FK
        bigint plan_id FK
        enum type "deposit|withdrawal|lock|release|cotisation"
        int amount
        int balance_before
        int balance_after
        enum status "pending|completed|failed"
        varchar payment_method
        varchar reference_id UK
        varchar feda_reference
        text description
        date expected_date
        boolean is_late
        int days_late
        datetime expires_at
        timestamps created_updated
    }

    feda_transactions {
        bigint id PK
        bigint user_id FK
        bigint transaction_id FK
        varchar feda_id
        int amount
        enum status "pending|completed|failed"
        json raw_payload
        timestamps created_updated
    }

    contribution_schedule {
        bigint id PK
        bigint plan_id FK
        bigint transaction_id FK
        date expected_date
        time expected_time
        boolean is_weekend
        boolean is_excluded
        boolean is_completed
        datetime alert_triggered_at
        boolean user_dismissed_alert
        timestamps created_updated
    }

    tontine_turns {
        bigint id PK
        bigint plan_id FK
        bigint receiver_id FK
        int turn_number
        int receiver_hand_number
        decimal expected_amount
        decimal collected_amount
        decimal distributed_amount
        date scheduled_date
        date distribution_date
        enum status "pending|collecting|completed|failed"
        timestamps created_updated
    }

    tontine_contributions {
        bigint id PK
        bigint plan_id FK
        bigint turn_id FK
        bigint member_id FK
        bigint user_id FK
        decimal expected_amount
        decimal paid_amount
        varchar payment_method
        date expected_date
        datetime paid_date
        boolean is_late
        int days_late
        enum status "pending|completed|failed"
        timestamps created_updated
    }

    notifications {
        bigint id PK
        bigint user_id FK
        enum type "info|success|warning|error"
        varchar title
        text message
        boolean is_read
        json data
        timestamps created_updated
    }

    audit_logs {
        bigint id PK
        bigint user_id FK
        varchar action
        text description
        varchar ip_address
        varchar target_type
        bigint target_id
        longtext target_data
        timestamps created_updated
    }

    messages {
        bigint id PK
        bigint plan_id FK
        bigint user_id FK
        text content
        timestamps created_updated
    }

    %% Relations
    users ||--o{ plans : "crée"
    users ||--|| wallets : "possède"
    users ||--o{ transactions : "effectue"
    users ||--o{ plan_members : "participe"
    users ||--o{ notifications : "reçoit"
    users ||--o{ audit_logs : "génère"
    users ||--o{ messages : "envoie"
    users ||--o{ feda_transactions : "initie"
    users ||--o{ tontine_contributions : "paye"

    plans ||--o{ plan_members : "regroupe"
    plans ||--o{ transactions : "concerne"
    plans ||--o{ contribution_schedule : "génère"
    plans ||--o{ tontine_turns : "organise"
    plans ||--o{ tontine_contributions : "collecte"
    plans ||--o{ messages : "héberge"

    wallets ||--o{ transactions : "enregistre"

    transactions ||--o| feda_transactions : "détaille"
    transactions ||--o| contribution_schedule : "valide"

    tontine_turns ||--o{ tontine_contributions : "rassemble"
    tontine_turns }o--|| users : "destinataire"

    plan_members ||--o{ tontine_contributions : "génère"
```

---

## 4. Diagrammes de Séquence

### 4.1 — Inscription & Vérification OTP

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend React
    participant API as API Laravel
    participant DB as Base de données
    participant MAIL as Service Mail

    U->>F: Remplit le formulaire (nom, email, téléphone, mdp)
    F->>API: POST /api/auth/register
    API->>DB: Vérifie unicité email & phone_hash
    alt Déjà existant
        API-->>F: 422 - Email/téléphone déjà utilisé
        F-->>U: Message d'erreur
    else Nouveau
        API->>DB: INSERT users (is_active=false, otp_code, otp_expires_at)
        API->>MAIL: sendOtp(email, otp_code)
        MAIL-->>U: Email avec code OTP (6 chiffres, valable 15 min)
        API-->>F: 201 - Inscription réussie, OTP envoyé
        F-->>U: Page de vérification OTP
    end

    U->>F: Saisit le code OTP
    F->>API: POST /api/auth/verify-otp {email, code}
    API->>DB: Vérifie otp_code & otp_expires_at
    alt Code invalide ou expiré
        API-->>F: 422 - Code invalide
        F-->>U: Erreur + option renvoi
    else Code valide
        API->>DB: UPDATE users SET is_active=true, email_verified_at=now()
        API->>DB: INSERT wallets (user_id, available_balance=0)
        API-->>F: 200 - Compte activé + token Sanctum
        F->>F: Stocke le token (localStorage)
        F-->>U: Redirige vers le Dashboard
    end
```

---

### 4.2 — Connexion avec Double Authentification (2FA)

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend React
    participant API as API Laravel
    participant DB as Base de données
    participant MAIL as Service Mail

    U->>F: Email + Mot de passe
    F->>API: POST /api/auth/login
    API->>DB: Recherche user par email ou phone_hash
    alt Introuvable ou inactif
        API-->>F: 401 - Identifiants invalides
    else Trouvé & actif
        API->>API: Vérifie Hash::check(password)
        alt Mauvais mot de passe
            API-->>F: 401 - Identifiants invalides
        else Mot de passe correct
            API->>DB: UPDATE last_login_ip, last_login_user_agent, last_login_at
            API->>API: Détecte si nouvel appareil (user_agent diff)
            opt Nouvel appareil détecté
                API->>MAIL: defer → NewLoginAlertMail (après réponse)
            end
            alt 2FA activé
                API-->>F: 200 - {two_factor_required: true}
                F-->>U: Page de saisie code 2FA
                API->>MAIL: Envoie code 2FA (10 min, throttle 3/min)
                U->>F: Saisit le code 2FA
                F->>API: POST /api/auth/2fa/verify {code}
                API->>DB: Vérifie two_factor_code & expiry
                alt Code invalide
                    API-->>F: 422 - Code invalide (throttle 5/min)
                else Code valide
                    API->>DB: createToken(user)
                    API-->>F: 200 - token Sanctum + user
                    F-->>U: Dashboard
                end
            else 2FA désactivé
                API->>DB: createToken(user)
                API-->>F: 200 - token Sanctum + user
                F-->>U: Dashboard
            end
        end
    end
```

---

### 4.3 — Dépôt de Fonds via FedaPay

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend React
    participant API as API Laravel
    participant DB as Base de données
    participant FEDA as FedaPay

    U->>F: Saisit le montant à déposer
    F->>API: POST /api/transactions/deposit {amount, phone, method}
    API->>DB: INSERT transactions (status=pending, expires_at=+30min)
    API->>FEDA: Crée transaction FedaPay (amount, customer, callback_url)
    FEDA-->>API: {feda_id, payment_url}
    API->>DB: INSERT feda_transactions (feda_id, status=pending)
    API-->>F: {payment_url}
    F-->>U: Redirige vers FedaPay (Mobile Money)

    U->>FEDA: Confirme paiement sur téléphone
    FEDA->>API: GET /api/transactions/callback?id=feda_id (Callback)
    API->>FEDA: Vérifie statut transaction via API FedaPay
    alt Paiement réussi
        API->>DB: UPDATE transactions SET status=completed
        API->>DB: UPDATE feda_transactions SET status=completed
        API->>DB: UPDATE wallets SET available_balance += amount
        API->>DB: INSERT notifications (type=success, "Dépôt confirmé")
        API-->>F: Redirige vers /wallet?success=true
    else Paiement échoué
        API->>DB: UPDATE transactions SET status=failed
        API-->>F: Redirige vers /wallet?error=true
    end

    Note over FEDA,API: Webhook de confirmation (double sécurité)
    FEDA->>API: POST /api/webhook/fedapay {event, transaction}
    API->>DB: Vérifie & synchronise si transaction encore pending
    API-->>FEDA: 200 OK
```

---

### 4.4 — Création d'une Cotisation Individuelle

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend React
    participant API as API Laravel
    participant CS as CotisationService
    participant WS as WalletService
    participant DB as Base de données

    U->>F: Remplit le formulaire (nom, fréquence, montant, durée, dates)
    F->>API: POST /api/cotisations {name, frequency, amount, start_date, withdrawal_date, weekend_mode}
    API->>CS: validateCreation(data, user)

    CS->>CS: Vérifie montant min/max selon fréquence
    Note right of CS: daily: 500–50 000 FCFA<br/>weekly: 5 000–500 000 FCFA<br/>monthly: 10 000–1 000 000 FCFA

    CS->>CS: Vérifie durée min/max selon fréquence
    Note right of CS: daily: 14–365 jours<br/>weekly: 4–52 semaines<br/>monthly: 3–24 mois

    CS->>DB: Compte plans actifs de l'utilisateur
    CS->>CS: Vérifie MAX_ACTIVE_COTISATIONS = 3

    alt Validation échouée
        CS-->>API: Erreurs de validation
        API-->>F: 422 - {errors}
        F-->>U: Messages d'erreur
    else Validation OK
        API->>CS: createPlan(data, user)
        CS->>DB: INSERT plans (status=active, expected_contributions=N)
        CS->>CS: calculateSchedule(plan)

        loop Pour chaque date de cotisation
            CS->>CS: Applique règles week-end (7j7 / lun_ven / lun_sam)
            CS->>CS: addMonthNoOverflow() pour éviter overflow
            CS->>DB: INSERT contribution_schedule (plan_id, expected_date, expected_time)
        end

        CS->>WS: lock(user, plan_id, 0, "Initialisation plan")
        API-->>F: 201 - {plan, schedule}
        F-->>U: Plan créé avec succès → page détails
    end
```

---

### 4.5 — Cotisation en Retard → Gel Automatique du Plan

```mermaid
sequenceDiagram
    participant CRON as Scheduler Laravel
    participant CS as CotisationService
    participant NS as NotificationService
    participant DB as Base de données
    actor U as Utilisateur
    participant F as Frontend React
    participant API as API Laravel

    CRON->>CS: checkLateContributions() [tâche planifiée]
    CS->>DB: Requête schedules en retard (expected_date < now, is_completed=false)

    loop Pour chaque plan en retard
        CS->>DB: Incrémente missed_contributions_count
        CS->>CS: Vérifie seuil de tolérance
        Note right of CS: daily: 1 jour<br/>weekly: 3 jours<br/>monthly: 7 jours

        alt Seuil dépassé ET plan non gelé
            CS->>DB: UPDATE plans SET status=frozen, frozen_at=now()
            CS->>NS: warning(user, "Plan gelé", "Cotisations manquées")
            NS->>DB: INSERT notifications
        else En dessous du seuil
            CS->>NS: warning(user, "Retard détecté", details)
        end
    end

    Note over U,F: Plus tard — Utilisateur consulte son dashboard
    U->>F: Ouvre l'application
    F->>API: GET /api/dashboard
    API-->>F: {late_contributions: [...], plans: [{status: "frozen"}]}
    F-->>U: Alerte rouge "Plan gelé"

    U->>F: Clique "Voir le plan gelé"
    F-->>U: Modal : Continuer ou Abandonner

    alt Décision : Continuer
        U->>F: Clique "Reprendre le plan"
        F->>API: POST /api/cotisations/{id}/freeze-response {decision: "continue"}
        API->>CS: handleFreezeResponse(plan, "continue")
        CS->>DB: UPDATE plans SET status=active, frozen_at=null
        CS->>DB: Réinitialise missed_contributions_count
        CS->>NS: success(user, "Plan réactivé")
        API-->>F: 200 - Plan réactivé
        F-->>U: Plan de nouveau actif

    else Décision : Abandonner
        U->>F: Clique "Abandonner"
        F->>API: POST /api/cotisations/{id}/freeze-response {decision: "abandon"}
        API->>CS: handleFreezeResponse(plan, "abandon")
        CS->>DB: UPDATE plans SET status=cancelled
        CS->>NS: info(user, "Plan annulé")
        API-->>F: 200 - Plan annulé
        F-->>U: Plan clôturé
    end
```

---

### 4.6 — Création & Démarrage d'une Tontine

```mermaid
sequenceDiagram
    actor ADM as Administrateur (Créateur)
    actor MBR as Membre Invité
    participant F as Frontend
    participant API as API Laravel
    participant TS as TontineService
    participant WS as WalletService
    participant DB as Base de données
    participant MAIL as Service Mail

    %% Phase 1 : Création
    ADM->>F: Crée tontine (montant, fréquence, nb membres, caution)
    F->>API: POST /api/tontines
    API->>DB: INSERT plans (type=group, status=pending)
    API->>DB: INSERT plan_members (role=admin, status=active)
    API-->>F: 201 - Tontine créée (en attente)

    %% Phase 2 : Invitations
    ADM->>F: Invite membres par numéro de téléphone
    F->>API: POST /api/tontines/{id}/invite {phone}
    API->>TS: inviteMember(plan, phone)
    TS->>DB: INSERT plan_members (status=invited, invitation_token=uuid, expires +7j)
    TS->>MAIL: Envoie lien d'invitation
    MAIL-->>MBR: Email avec lien (token valable 7 jours)

    %% Phase 3 : Rejoindre
    MBR->>F: Clique sur le lien d'invitation
    F->>API: GET /api/tontines/preview/{token}
    API-->>F: Détails tontine (nom, montant, membres)
    F-->>MBR: Page de confirmation
    MBR->>F: Confirme l'adhésion
    F->>API: POST /api/tontines/join/{token}
    API->>TS: joinTontine(token, user)
    TS->>WS: lock(user, plan_id, caution_amount, "Caution tontine")
    TS->>DB: UPDATE plan_members SET status=active, joined_at=now()
    TS->>DB: UPDATE plan_members SET caution_status=locked
    API-->>F: 200 - Adhésion confirmée

    %% Phase 4 : Ordre de rotation
    ADM->>F: Définit l'ordre de rotation (drag & drop)
    F->>API: POST /api/tontines/{id}/set-order {order: [user_ids]}
    API->>DB: UPDATE plan_members SET rotation_order=N
    API-->>F: Ordre enregistré

    ADM->>F: Verrouille l'ordre
    F->>API: POST /api/tontines/{id}/lock-order
    API->>DB: UPDATE plans SET rotation_order_locked=true
    API-->>F: 200 - Ordre verrouillé (immuable)

    %% Phase 5 : Démarrage
    ADM->>F: Lance la tontine
    F->>API: POST /api/tontines/{id}/start
    API->>TS: startTontine(plan)
    loop Pour chaque membre dans l'ordre
        TS->>DB: INSERT tontine_turns (turn_number, receiver_id, scheduled_date)
        TS->>DB: INSERT tontine_contributions pour chaque autre membre
    end
    API->>DB: UPDATE plans SET status=active
    API-->>F: 200 - Tontine démarrée
    F-->>ADM: Vue des tours planifiés
```

---

### 4.7 — Retrait de Fonds Disponibles

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant F as Frontend React
    participant API as API Laravel
    participant WS as WalletService
    participant DB as Base de données
    participant ADM as Administrateur
    participant MAIL as Service Mail

    U->>F: Consulte "Fonds Disponibles" (Dashboard)
    F->>API: GET /api/dashboard
    API->>DB: Recherche plans avec unlock_date <= today()
    API-->>F: {upcoming_withdrawals: [{plan_id, amount, is_unlocked: true}]}
    F-->>U: Affiche carte "Libéré" avec montant disponible

    U->>F: Clique "Retirer maintenant"
    F->>API: POST /api/transactions/withdraw {plan_id, amount, method}
    API->>DB: Vérifie plan.unlock_date <= now()
    API->>DB: Vérifie wallet.available_balance >= amount

    alt Conditions non remplies
        API-->>F: 422 - Fonds non encore disponibles
        F-->>U: Message d'erreur
    else Conditions OK
        API->>WS: withdraw(user, amount, "Retrait plan")
        WS->>DB: lockForUpdate() sur wallet
        WS->>DB: UPDATE wallets SET available_balance -= amount
        WS->>DB: INSERT transactions (type=withdrawal, status=pending)
        API->>DB: UPDATE plans SET status=closed
        API->>DB: INSERT notifications (success, "Retrait en cours")
        API-->>F: 200 - Demande enregistrée

        Note over ADM,MAIL: Traitement administrateur
        ADM->>API: GET /api/admin/transactions (voir retraits en attente)
        ADM->>API: POST /api/admin/withdrawals/{id}/approve
        API->>DB: UPDATE transactions SET status=completed
        API->>MAIL: Notifie l'utilisateur (retrait validé)
        MAIL-->>U: Email confirmation + montant reçu
        F-->>U: Notification "Retrait effectué"
    end
```

---

## Récapitulatif des Règles Métier

| Règle | Valeur |
|---|---|
| Plans actifs simultanés max | 3 |
| Montant journalier | 500 – 50 000 FCFA |
| Montant hebdomadaire | 5 000 – 500 000 FCFA |
| Montant mensuel | 10 000 – 1 000 000 FCFA |
| Durée cotisation journalière | 14 – 365 jours |
| Durée cotisation hebdomadaire | 4 – 52 semaines |
| Durée cotisation mensuelle | 3 – 24 mois |
| Tolérance retard (journalier) | 1 jour |
| Tolérance retard (hebdomadaire) | 3 jours |
| Tolérance retard (mensuel) | 7 jours |
| Mains max par membre (tontine) | 2 |
| Délai de grâce paiement tontine | 24 heures |
| Expiry token invitation tontine | 7 jours |
| Expiry code OTP | 15 minutes |
| Expiry code 2FA | 10 minutes |
| Expiry transaction FedaPay | 30 minutes |

---

*Document généré pour la soutenance du projet TontiCash — Mars 2026*
