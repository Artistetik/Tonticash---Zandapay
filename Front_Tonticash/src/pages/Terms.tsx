import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { FileText, Shield, Users, CreditCard, AlertTriangle, Scale } from "lucide-react";

const Terms = () => {
  useEffect(() => {
    document.title = "Conditions d'utilisation — Zandapay";
  }, []);

  const sections = [
    {
      icon: FileText,
      title: "1. Acceptation des conditions",
      content: `En accédant et en utilisant l'application Zandapay, vous acceptez d'être lié par les présentes conditions d'utilisation. Si vous n'acceptez pas ces conditions, veuillez ne pas utiliser notre service.

Ces conditions peuvent être modifiées à tout moment. Nous vous informerons de tout changement significatif par notification dans l'application ou par email.`,
    },
    {
      icon: Users,
      title: "2. Inscription et compte",
      content: `Pour utiliser Zandapay, vous devez :
• Avoir au moins 18 ans
• Fournir des informations exactes et complètes lors de l'inscription
• Maintenir la confidentialité de vos identifiants de connexion
• Nous informer immédiatement de toute utilisation non autorisée de votre compte

Vous êtes responsable de toutes les activités effectuées sous votre compte. Zandapay se réserve le droit de suspendre ou de supprimer tout compte en cas de violation de ces conditions.`,
    },
    {
      icon: CreditCard,
      title: "3. Services d'épargne",
      content: `Zandapay propose des services d'épargne collaborative :

Plans individuels : Vous définissez vos objectifs et gérez votre épargne personnelle.

Plans de groupe : Vous pouvez créer ou rejoindre des groupes d'épargne avec d'autres utilisateurs. L'administrateur du groupe définit les règles de fonctionnement.

Les dépôts sont effectués selon la fréquence choisie (journalière, hebdomadaire, mensuelle). Les retraits sont soumis aux conditions du plan et aux règles du groupe le cas échéant.`,
    },
    {
      icon: Shield,
      title: "4. Sécurité et confidentialité",
      content: `Nous nous engageons à protéger vos données personnelles :
• Chiffrement de toutes les communications
• Stockage sécurisé des données
• Aucune vente de vos informations à des tiers
• Accès limité à vos données par notre personnel

Consultez notre politique de confidentialité pour plus de détails sur le traitement de vos données.`,
    },
    {
      icon: AlertTriangle,
      title: "5. Responsabilités et limitations",
      content: `Zandapay ne peut être tenu responsable :
• Des pertes résultant de l'utilisation incorrecte du service
• Des problèmes techniques indépendants de notre volonté
• Des actions des autres membres dans les plans de groupe
• Des retards dans les transactions dus aux opérateurs

Nous nous efforçons de maintenir le service disponible 24h/24, mais ne garantissons pas une disponibilité ininterrompue.`,
    },
    {
      icon: Scale,
      title: "6. Résolution des litiges",
      content: `En cas de litige :
1. Contactez d'abord notre service client
2. Si le problème persiste, une médiation peut être envisagée
3. En dernier recours, les tribunaux compétents sont ceux de Côte d'Ivoire

Les présentes conditions sont régies par le droit ivoirien.`,
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in max-w-4x2">
      <div>
        <h1 className="font-display text-3xl font-bold">Conditions d'utilisation</h1>
        <p className="text-muted-foreground">
          Dernière mise à jour : Janvier 2025
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <p className="text-muted-foreground">
            Bienvenue sur Zandapay. En utilisant notre application, vous acceptez les conditions suivantes. 
            Veuillez les lire attentivement avant d'utiliser nos services.
          </p>
        </CardContent>
      </Card>

      {sections.map((section, index) => (
        <Card key={index}>
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <section.icon className="h-5 w-5 text-primary" />
              </div>
              {section.title}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground whitespace-pre-line">
              {section.content}
            </p>
          </CardContent>
        </Card>
      ))}

      <Separator />

      <Card>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground text-center">
            En utilisant Zandapay, vous confirmez avoir lu, compris et accepté ces conditions d'utilisation.
            Pour toute question, contactez-nous à{" "}
            <a href="mailto:support@zandapay.com" className="text-primary hover:underline">
              support@zandapay.com
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

export default Terms;
