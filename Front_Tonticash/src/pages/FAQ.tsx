import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Search, HelpCircle, Mail, Phone, MessageCircle } from "lucide-react";

const faqData = [
  {
    category: "Général",
    questions: [
      {
        question: "Qu'est-ce que Zandapay ?",
        answer: "Zandapay est une application d'épargne collaborative qui vous permet de créer des plans d'épargne individuels ou en groupe. Inspirée des tontines traditionnelles africaines, elle modernise cette pratique ancestrale pour vous aider à atteindre vos objectifs financiers.",
      },
      {
        question: "Comment créer un compte ?",
        answer: "Pour créer un compte, cliquez sur 'S'inscrire' sur la page de connexion. Renseignez votre nom, numéro de téléphone et créez un mot de passe. Un code OTP sera envoyé sur votre téléphone pour vérifier votre numéro.",
      },
      {
        question: "L'application est-elle sécurisée ?",
        answer: "Oui, Zandapay utilise les dernières technologies de sécurité pour protéger vos données et vos transactions. Toutes les communications sont chiffrées et vos informations personnelles sont stockées de manière sécurisée.",
      },
    ],
  },
  {
    category: "Plans d'épargne",
    questions: [
      {
        question: "Comment créer un plan d'épargne ?",
        answer: "Cliquez sur 'Nouveau Plan' depuis le tableau de bord ou le menu latéral. Choisissez entre une cotisation individuelle ou une tontine, définissez un nom, un objectif, une fréquence de dépôt et une durée.",
      },
      {
        question: "Quelle est la différence entre une cotisation et une tontine ?",
        answer: "Une cotisation est un plan individuel de discipline financière personnelle, géré par vous seul. Une tontine est un plan de groupe classique qui permet d'épargner avec jusqu'à 15 personnes, chacun contribuant selon la fréquence définie. C'est idéal pour les projets familiaux ou entre amis.",
      },
      {
        question: "Puis-je modifier un plan après sa création ?",
        answer: "Vous pouvez modifier certains aspects de votre plan comme le nom ou l'objectif. Cependant, la fréquence et le montant des dépôts ne peuvent pas être modifiés une fois le plan démarré pour garantir la cohérence de l'épargne.",
      },
      {
        question: "Comment ajouter des membres à une tontine ?",
        answer: "Lors de la création d'une tontine, vous pouvez rechercher des utilisateurs par leur numéro de téléphone. Seuls les utilisateurs inscrits sur Zandapay peuvent être ajoutés. Vous pouvez ajouter jusqu'à 14 membres (15 avec vous).",
      },
    ],
  },
  {
    category: "Dépôts et Retraits",
    questions: [
      {
        question: "Comment effectuer un dépôt ?",
        answer: "Allez dans 'Dépôts' depuis le menu, sélectionnez le plan concerné, entrez le montant et confirmez. Le dépôt sera ajouté à votre plan immédiatement.",
      },
      {
        question: "Quand puis-je retirer mon argent ?",
        answer: "Vous pouvez retirer votre épargne une fois que le plan arrive à son terme ou lorsque vous atteignez votre objectif. Pour les plans de groupe, les règles de retrait sont définies par l'administrateur du groupe.",
      },
      {
        question: "Y a-t-il des frais de transaction ?",
        answer: "Zandapay applique des frais minimes sur certaines transactions pour maintenir le service. Les détails des frais sont affichés avant chaque opération pour une transparence totale.",
      },
    ],
  },
  {
    category: "Compte et Profil",
    questions: [
      {
        question: "Comment modifier mes informations personnelles ?",
        answer: "Rendez-vous dans 'Profil' depuis le menu latéral. Vous pouvez y modifier votre nom, votre photo de profil et changer votre mot de passe.",
      },
      {
        question: "Comment changer mon mot de passe ?",
        answer: "Dans la section 'Profil', cliquez sur 'Changer le mot de passe'. Entrez votre ancien mot de passe, puis le nouveau. Confirmez pour valider le changement.",
      },
      {
        question: "Comment supprimer mon compte ?",
        answer: "Pour supprimer votre compte, contactez notre support. Notez que vous devez d'abord retirer tous vos fonds et quitter tous les groupes avant de pouvoir supprimer votre compte.",
      },
    ],
  },
];

const FAQ = () => {
  useEffect(() => {
    document.title = "FAQ — Zandapay";
  }, []);

  const [searchQuery, setSearchQuery] = useState("");

  const filteredFaq = faqData.map((category) => ({
    ...category,
    questions: category.questions.filter(
      (q) =>
        q.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
        q.answer.toLowerCase().includes(searchQuery.toLowerCase())
    ),
  })).filter((category) => category.questions.length > 0);

  return (
    <div className="space-y-6 animate-fade-in max-w-4x2">
      <div>
        <h1 className="font-display text-3xl font-bold">Centre d'aide</h1>
        <p className="text-muted-foreground">
          Trouvez des réponses à vos questions
        </p>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-6">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher une question..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              aria-label="Rechercher dans la FAQ"
            />
          </div>
        </CardContent>
      </Card>

      {/* FAQ Sections */}
      {filteredFaq.length > 0 ? (
        filteredFaq.map((category) => (
          <Card key={category.category}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-primary" />
                {category.category}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="w-full">
                {category.questions.map((item, index) => (
                  <AccordionItem key={index} value={`item-${index}`}>
                    <AccordionTrigger className="text-left">
                      {item.question}
                    </AccordionTrigger>
                    <AccordionContent className="text-muted-foreground">
                      {item.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        ))
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <HelpCircle className="h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-lg font-medium mb-2">Aucun résultat trouvé</p>
            <p className="text-sm text-muted-foreground text-center">
              Essayez avec d'autres mots-clés ou contactez notre support
            </p>
          </CardContent>
        </Card>
      )}

      {/* Contact Support */}
      <Card>
        <CardHeader>
          <CardTitle>Besoin d'aide supplémentaire ?</CardTitle>
          <CardDescription>
            Notre équipe de support est disponible pour vous aider
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <Button variant="outline" className="h-auto py-4 flex flex-col gap-2">
              <Mail className="h-5 w-5" />
              <span className="text-sm">support@zandapay.com</span>
            </Button>
            <Button variant="outline" className="h-auto py-4 flex flex-col gap-2">
              <Phone className="h-5 w-5" />
              <span className="text-sm">+225 00 00 00 00</span>
            </Button>
            <Button variant="outline" className="h-auto py-4 flex flex-col gap-2">
              <MessageCircle className="h-5 w-5" />
              <span className="text-sm">Chat en direct</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default FAQ;
