# Documentation Technique - Projet TontiCash 📚

Cette documentation est conçue pour servir de base technique à l'élaboration de votre mémoire de soutenance. Elle détaille l'architecture logicielle, les acteurs, les processus et le schéma de données du système TontiCash.

---

## 1. Description des Acteurs

Le système TontiCash repose sur trois acteurs principaux et un agent système automatisé :

| Acteur             | Rôle                | Actions Principales                                                                                        |
| :----------------- | :------------------ | :--------------------------------------------------------------------------------------------------------- |
| **Client**         | Utilisateur Final   | S'inscrire, créer des plans d'épargne, rejoindre des tontines, effectuer des dépôts, suivre son évolution. |
| **Membre**         | Participant Tontine | Cotiser périodiquement, attendre son tour de rotation, recevoir le gain global.                            |
| **Administrateur** | Gestionnaire        | Valider le KYC, surveiller les flux financiers, gérer les anomalies, bloquer les fraudeurs.                |
| **Système**        | Agent Automatisé    | Calculer les dates de versement, déclencher les pénalités, gérer les rotations de tontine.                 |

---

## 2. Diagramme de Cas d'Utilisation (Use Case)

Le diagramme ci-dessous illustre les interactions possibles entre les acteurs et le système.

```mermaid
graph LR
    C((Client))
    A((Administrateur))
    S((Système))

    subgraph "Gestion Identité"
        UC1(S'authentifier)
        UC2(Valider KYC)
    end

    subgraph "Gestion Financière"
        UC3(Effectuer un Dépôt)
        UC4(Retirer des Fonds)
        UC5(Surveiller les Anomalies)
    end

    subgraph "Épargne & Tontine"
        UC6(Créer un Plan Individuel)
        UC7(Gérer une Tontine)
    end

    C --- UC1
    C --- UC3
    C --- UC4
    C --- UC6

    A --- UC1
    A --- UC2
    A --- UC5
    A --- UC7

    S --- UC7
    UC3 -.-> UC7
```

---

## 3. Architecture de la Base de Données (ERD)

Le schéma suivant représente les entités et leurs relations (Modèle Conceptuel de Données).

```mermaid
erDiagram
    USER ||--|| WALLET : possede
    USER ||--o{ PLAN : cree
    USER ||--o{ TRANSACTION : effectue
    USER ||--o{ PLAN_MEMBER : est_membre

    PLAN ||--o{ PLAN_MEMBER : contient
    PLAN ||--o{ TRANSACTION : genere
    PLAN ||--o{ TONTINE_TURN : organise
    PLAN ||--o{ CONTRIBUTION_SCHEDULE : prevoit

    PLAN_MEMBER ||--o{ TONTINE_CONTRIBUTION : paie
    TONTINE_TURN }|--|| USER : beneficiaire

    USER {
        int id
        string name
        string email
        string role
    }

    WALLET {
        int id
        int user_id
        decimal balance
    }

    PLAN {
        int id
        string name
        string type
        decimal target_amount
    }

    TRANSACTION {
        int id
        decimal amount
        string type
        string status
    }
```

---

## 4. Diagramme de Classes (UML)

Ce diagramme montre la structure des classes et leurs méthodes principales.

```mermaid
classDiagram
    class User {
        +String name
        +String phone
        +String role
        +login()
        +register()
    }

    class Plan {
        +String name
        +String type
        +Decimal contribution_amount
        +isTontine()
    }

    class Transaction {
        +Decimal amount
        +String status
        +process()
    }

    class TontineService {
        +initializeRotation()
        +processDistribution()
    }

    User "1" *-- "1" Wallet
    User "1" o-- "*" Plan
    Plan "1" *-- "*" Transaction
```

---

## 5. Flux de Processus (Workflow)

### A. Flux de Dépôt

1. Le Client initie un dépôt sur un Plan.
2. Le système interroge **FedaPay**.
3. En cas de succès, la `Transaction` est marquée `completed`.
4. Le `current_amount` du Plan est incrémenté.
5. Si c'est une tontine, la contribution est enregistrée pour le cycle en cours.

### B. Logic de Rotation Tontine

1. Une fois la tontine complète (nombre de membres atteint), le `TontineService` génère les `turns`.
2. À chaque cycle (ex: hebdomadaire), le système vérifie que tous les membres ont payé.
3. Le montant total du cycle est versé au bénéficiaire désigné par son `turn_index`.
4. Le cycle passe à `index + 1`.

---

> [!TIP]
> **Pour votre soutenance**, insistez sur la sécurité (hachage du téléphone, accessors de chiffrement dans le modèle `User`) et sur la transparence (journal des anomalies pour l'administrateur).
