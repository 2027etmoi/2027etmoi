# Méthode : page « Vérifier une affirmation »

La page [Vérifier](/verifier.html) est une **recherche dans les données du site**. Ce n'est ni un agent ni une intelligence artificielle, et elle ne rend aucun verdict.

## Ce qu'elle fait

1. `scripts/build.py` rassemble tous les faits déjà publiés (statuts, programmes, mesures, prises de parole, positions sur les questions clés, parcours, affaires judiciaires, votes, moyennes de sondages, calendrier) dans `data/recherche.json`. Chaque fait garde sa source et sa date. Rien n'y est rédigé qui ne figure déjà dans `data/`.
2. `assets/verifier.js` télécharge ce fichier et cherche **dans le navigateur du visiteur** :
   - les noms des candidats sont reconnus (nom complet ou nom de famille, une faute de frappe d'une lettre est tolérée) ;
   - les mots sont ramenés à leur racine et les expressions figées à un seul mot (« salaire minimum » vaut « smic ») ;
   - des notions voisines sont ajoutées avec un poids faible (« pension » pour « retraite ») ;
   - les faits sont classés selon les mots en commun (formule BM25 : un mot rare compte plus qu'un mot fréquent). Les nombres comptent davantage.
3. La page affiche les faits les mieux classés, avec les mots reconnus surlignés, la source et un lien vers la page du site.

## Ce qu'elle ne fait pas

- Elle ne comprend pas la phrase : une négation, une nuance, un sous-entendu lui échappent.
- Elle ne dit jamais « vrai » ou « faux ». Un fait affiché peut contredire la phrase saisie.
- Elle ne cherche que dans les données du site. Une recherche sans résultat ne prouve rien.
- Elle n'envoie rien : pas de serveur, pas de modèle de langage, pas de paramètre d'adresse. La phrase reste après le « # » de l'adresse, partie qui n'est pas transmise au serveur.

## Avertissement affiché

La page précise qu'il s'agit d'une recherche de type sémantique, pas d'un agent, et que les résultats sont fournis à titre indicatif, sans garantie d'exactitude ni d'exhaustivité, sans engager la responsabilité de l'éditeur. Seules les sources citées font foi.

## Fichiers pour les assistants

Pour qui interroge le site avec son propre assistant, le build produit aussi :

- `txt/<identifiant>.txt` : tous les faits d'une personne ;
- `txt/theme-<thème>.txt` : mesures, positions et déclarations de tous les candidats sur un thème ;
- `llms-full.txt` : l'ensemble en un fichier (plus d'un Mo).

La page prépare un texte à copier, qui renvoie vers le fichier de la personne reconnue, à défaut vers celui du thème. Le site ne fournit pas d'assistant et n'en recommande aucun.

## Règles d'évolution

- Ajouter un synonyme ou une notion : liste `NOTIONS` et `EXPRESSIONS` dans `assets/verifier.js`. Rester sur des équivalences neutres et courantes.
- Ne jamais ajouter de règle qui favorise ou pénalise un candidat. Seule règle de classement liée aux personnes : sans nom dans la phrase, les faits des personnes qui ne se présentent plus passent après ceux des candidats.
- Tout nouveau type de fait doit porter une source.
