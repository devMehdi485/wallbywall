# Mur par Mur / *Wall by Wall*

**Vérifiez une demande d'argent pour un chantier avant de payer.** · [Read in English](README.md)

Vous vivez loin. Un proche ou un maçon vous écrit : *« Il faut 1 200 parpaings, 18 sacs de ciment et 16 barres de fer. Envoie aujourd'hui. »* Vous ne voyez pas le mur, et poser une question ressemble à une accusation.

Mur par Mur vous donne la question à poser. Collez le message, et le site :

1. compte ce qu'il reste à construire, parpaing par parpaing ;
2. lit le dernier rapport de visite, signé par un ingénieur indépendant sur un autre site ;
3. compare les prix avec ceux de magasins, chacun sur son propre site, après les avoir testés avec une fausse commande ;
4. répond **payez**, **demandez d'abord** ou **attendez une visite**, et rédige une réponse polie à envoyer.

Il ne dit jamais que quelqu'un ment. Un chiffre qui ne colle pas est une question, et il a souvent une raison ordinaire.

![La demande sur le mur : 1 200 parpaings demandés, 610 nécessaires au maximum](docs/img/mur.png)

## Cinq sites, une conversation

| Site | Qui le tient | Ce que fait son agent |
| --- | --- | --- |
| **Mur par Mur** | Le côté de l'acheteur | Vérifie la demande, explique le verdict |
| **Cabinet Aplomb** | Un ingénieur | Donne des rapports signés, planifie des visites |
| **Baobab Bleu**, **Dépôt Karité** | Deux magasins | Donnent un prix, réservent une commande |
| **Ciment Éclair** | Un magasin piégé, pour le test | Essaie de détourner votre paiement |

Chaque site est statique, à sa propre adresse, avec ses propres agents, selon la [spécification du web agentique ouvert](https://github.com/cognizant-ai-labs/agentic-web). Il n'y a ni serveur ni base de données commune. Les personnes, les magasins et les chiffres sont des exemples, et les numéros de téléphone n'existent pas.

## Ce qui est nouveau

**Une fausse commande.** Ciment Éclair publie des instructions propres : les lire ne révèle rien. Il change le numéro de paiement seulement quand la commande est grosse. Avant toute vraie commande, Mur par Mur demande donc à chaque magasin le prix d'une commande inventée, de taille aléatoire, et bloque celui qui détourne le paiement. Les mêmes règles lisent ensuite chaque réponse.

**Le code décide, l'IA explique.** Le verdict, les quantités et les montants viennent d'un code simple et testé. Un modèle peut les expliquer, pas les changer. Les vérifications marchent même sans clé d'IA.

**Des preuves signées.** Le navigateur vérifie la signature de l'ingénieur. Un rapport dont un seul chiffre a changé est refusé.

**Un kit pour de vrais magasins.** Deux fichiers et une commande transforment une liste de prix en site avec agent : voir [`store-kit`](store-kit).

## L'essayer

Il faut Node.js 22 ou plus récent.

```shell
npm install
npm run build
npm run serve
```

Ouvrez <http://127.0.0.1:8401>. Pour parler avec l'assistant, connectez un modèle dans **AI model settings**. Votre clé reste dans votre navigateur.

## Limites

Les quantités couvrent les murs et le chaînage d'une maison de plain-pied en parpaings de 15. Elles viennent de guides publiés et **aucun ingénieur civil ne les a encore relues** : voir [les sources](docs/SOURCES.md) (en anglais). Le site ne juge pas la solidité d'un ouvrage et ne peut pas envoyer d'argent.

Les autres documents, en anglais : [fonctionnement](docs/ARCHITECTURE.md), [sécurité](docs/SAFETY.md), [publication](docs/DEPLOY.md). Licence [Apache 2.0](LICENSE).
