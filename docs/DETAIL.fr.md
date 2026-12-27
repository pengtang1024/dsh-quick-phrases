# Phrases rapides

## Ce que fait l'extension

Ajoute une rangée de boutons de phrase (`继续`, `提交`, `推送`, `发版` …) à côté du champ de saisie.

- **Libellé** : le bouton n'affiche que le nom court de la phrase.
- **Texte** : un clic envoie directement le texte complet de la phrase.
- Les deux se modifient séparément : le bouton peut rester court alors que le message envoyé est une phrase complète.

**Le comportement au clic est configurable** (par défaut : envoi direct) :

- **Envoyer directement (par défaut)** : lorsque le champ est vide et sans pièce jointe, un seul clic envoie la phrase.
- **Remplir le champ** : écrit seulement le texte dans le brouillon ; l'envoi reste à votre décision.

Dans les deux modes, si le champ **contient déjà du texte en cours de rédaction ou des pièces jointes**, le clic ne les remplace pas : la phrase est insérée au curseur.

## Où se trouve la rangée

Sa position peut être changée à tout moment depuis la page des paramètres ; le changement prend effet immédiatement :

| Position | Emplacement | Remarques |
| --- | --- | --- |
| Sous le champ de saisie (par défaut) | `conversation.composer.dock` | Une rangée disposée avec le dock de l'hôte sous la carte de saisie ; la plus spacieuse, idéale pour beaucoup de phrases. |
| Au-dessus du champ de saisie | `conversation.input.dock` | Une rangée complète au-dessus de la carte de saisie. Sa largeur et son centrage suivent la géométrie de la carte dock de l'hôte (`--dsh-composer-card-max-width` / `--dsh-composer-side-clearance` / `--dsh-composer-dock-inset`) : elle s'aligne sur les bords intérieurs de la carte et se place au-dessus de la file d'attente et du panneau des tâches, sans les séparer de la carte. |
| À droite de la barre d'outils | `conversation.input.right` | Dans la barre d'outils du champ (`+`, permissions, sélecteur de modèle), pour garder les boutons près du curseur ; l'espace est limité et la gestion du débordement est décidée par «Débordement». |

Les trois rangées sont enregistrées, mais seule la rangée choisie est affichée : changer de position est un simple redessin, pas un rechargement de la page.

## Replier et masquer

La rangée ne doit pas gêner la saisie : elle peut être repliée à la demande et sa forme habituelle est un paramètre :

- **Replier manuellement** : cliquez sur `收起 ▾` à la fin de la rangée ; elle se réduit alors en une petite pastille `▸ 快捷短语`. Cliquez sur la pastille pour la déplier temporairement, puis de nouveau sur «收起» pour la replier.
- **Replier automatiquement** (par défaut) : avec l'interrupteur « Replier pendant la saisie » activé, la rangée se réduit en pastille dès que le champ contient du texte ou des pièces jointes, et se déplie quand le brouillon est vidé.
- **Garder visible** : choisissez cette option pour que la rangée complète reste affichée.

Après avoir déplié la pastille, cliquer sur une phrase se comporte exactement comme avec la rangée ouverte : si le champ contient déjà du texte, celui-ci est inséré au curseur sans écraser le brouillon.

Le réglage **Affichage de la rangée** de l'onglet « Affichage et comportement » est un groupe d'options segmentées à quatre états :

- **Afficher la rangée complète** : la rangée reste visible et le bouton «收起» à la fin permet toujours de la replier temporairement ;
- **Groupe de boutons** : les phrases sont réunies dans un contrôle segmenté continu, sans espace entre elles ; chacune reste cliquable. Le bouton «收起» et l'engrenage de gestion se trouvent dans le même segment, l'ajustement de largeur décide de leur affichage (le bouton «收起» est masqué en premier, puis l'entrée de gestion), et l'entrée de gestion obéit aussi à l'interrupteur « Afficher l’accès à la gestion » ;
- **Replier en pastille** : il ne reste qu'une petite pastille à côté du champ ; cliquez dessus pour déplier ;
- **Masquer entièrement** : la rangée disparaît complètement de l'interface, **sans laisser même la pastille** ; rien n'est affiché.
  - Pour la récupérer, retournez dans **Paramètres → Phrases rapides** et choisissez une autre option dans «Affichage de la rangée» (quand «Masquer entièrement» est choisi, la mention «整排已隐藏» s'affiche à côté des options).
  - Revenir à «Afficher la rangée complète» efface en même temps l'état replié et la rangée complète réapparaît directement.

Le bouton `收起 ▾` à la fin équivaut à choisir «Replier en pastille». Les quatre options segmentées se composent de quatre formes : `rowModeOf(hidden, collapsed, style)` la dérive avec `hidden → 'hidden'`, `collapsed → 'pill'`, `style === 'group' → 'group'` et sinon `'full'`. Le changement écrit trois clés : «Groupe de boutons» enregistre `rowstyle='group'` et efface `hidden` / `collapsed`, «Afficher la rangée complète» efface `hidden` et `collapsed` et remet `rowstyle='row'`, «Replier en pastille» écrit `collapsed='1'`, `hidden='0'`, `rowstyle='row'`, et «Masquer entièrement» n'écrit que `hidden='1'` en conservant `rowstyle` et `collapsed` ; lors du réaffichage, la priorité de `hidden` dans `rowModeOf` décide. `hidden` et `collapsed` restent la vérité commune pour les anciennes versions, le bouton «收起» et le repli automatique.

> **Astuce** : la clé `dsh.quick-phrases.rowstyle.v1` est nouvelle et ne stocke que le choix explicite «Groupe de boutons» ; les anciennes données, plusieurs fenêtres et une modification manuelle de `localStorage` n'entrent donc pas en conflit.

### Suppression automatique sur écran étroit

Quand la fenêtre se rétrécit, la rangée supprime ses contrôles **les uns après les autres selon la largeur réellement disponible** :

- la valeur par défaut «Tronquer» ne demande aucun réglage supplémentaire et n'utilise pas de seuil fixe en pixels ; passez «Débordement» à «Passer à la ligne» ou «Défiler» dans les paramètres pour retenir les phrases autrement (en mode groupe de boutons, «Passer à la ligne» se comporte comme «Défiler») ;
- le calcul utilise la largeur mesurée : les libellés courts comme longs se dégradent correctement.

1. d'abord le bouton **收起** (le moins important) ;
2. puis l'accès **Gérer** ;
3. puis les phrases **de la dernière vers le début**, en gardant les premières.

À largeur extrême **seule la première phrase utilisable reste** ; la rangée ne se vide jamais et, sans aucune phrase, les accès Replier et Gérer restent disponibles. Élargir la fenêtre ramène les contrôles selon les mêmes règles.

Même si le bouton Replier disparaît sur écran étroit, la rangée peut toujours être repliée :

- un brouillon la réduit en pastille avec «Replier automatiquement» ;
- ou vous pouvez choisir «Replier en pastille» dans les options segmentées «Affichage de la rangée».

Si l'accès Gérer disparaît, **Paramètres → Phrases rapides** ouvre toujours le gestionnaire. Les quatre options segmentées, le repli automatique et le masquage d'une phrase restent inchangés.

Une phrase précise peut être masquée avec l'interrupteur **œil** sur sa carte dans le gestionnaire : son bouton disparaît de la rangée, mais la carte reste dans le gestionnaire marquée «已隐藏» ; recliquez pour la réafficher. Chaque carte dispose aussi d'un interrupteur **Toujours afficher** (épingle) : une phrase ainsi marquée n'est masquée ni par «Nombre maximal visible» ni par la suppression sur écran étroit, et sa carte porte la mention «Toujours affiché» ; Toujours afficher et Masquer sont exclusifs : activer l'un désactive l'autre.

## Gérer les phrases

Ouvrez **Paramètres → Phrases rapides**. Tout en haut se trouvent deux onglets fixes : **Phrases** (par défaut) et **Affichage et comportement**. L'onglet Phrases contient le panneau des phrases (onglets segmentés Global / Projet, mode du projet actuel, liste des phrases et bande de maintenance), avec les mêmes fonctions et opérations ; dans l'onglet d'affichage, la zone fixe contient la barre d'onglets et la carte d'**aperçu de la ligne**, puis la liste compacte des réglages. Le pied de page ne conserve que la note d'enregistrement automatique et la ligne d'étoile.

Les onze options de comportement sont disposées en lignes compactes d'une seule ligne, en trois groupes :

- **Affichage et forme** (5) : Position, Affichage de la rangée, Densité des boutons, Contenu du bouton et Afficher la bordure ;
- **Interaction et comportement** (2) : Au clic sur une phrase et Replier pendant la saisie ;
- **Plus de réglages** (4) : Afficher l’accès à la gestion, Afficher le bouton replier, Nombre maximal visible et Débordement. Ce groupe commence replié et ne s'ouvre pas automatiquement lorsque les valeurs changent ; replié, son en-tête affiche toujours un résumé des valeurs actuelles (accès / repli / max / débordement) ; un clic l'ouvre et les champs restent montés.

Chaque ligne présente à gauche l'étiquette et un bouton ⓘ, à droite le contrôle ; les explications sont repliées par défaut et le bouton ⓘ les déploie sur place (une seule ouverte à la fois, refermée au changement d'onglet, accessible au clavier). Les options à plusieurs états restent des boutons segmentés (`role=group`, chaque option est un `button` avec `aria-pressed`) ; **Afficher la bordure**, **Replier pendant la saisie**, **Afficher l’accès à la gestion** et **Afficher le bouton replier** sont des interrupteurs (`role=switch` + `aria-checked`). L'ancienne terminologie « Réglages avancés » et le compteur « N personnalisées » n'apparaissent plus. Le bandeau « N modifiés » accompagné de **Réinitialiser tous les réglages** (confirmation en deux étapes ; ne réinitialise que les onze options, sans toucher aux phrases ni au mode de chaque projet) n'apparaît en haut de la liste que si au moins une option a été modifiée ; si une seule option diffère de sa valeur par défaut effective (Host Config s'il existe ; sinon la valeur intégrée), sa ligne affiche un point et un bouton « Réinitialiser » qui ne réinitialise que cette option (pour « Affichage de la rangée », il réinitialise aussi les trois clés associées). Il y a toujours onze paramètres, et les clés de stockage, valeurs et valeurs par défaut ne changent pas.

L'**aperçu de la ligne** reste fixé en haut de l'onglet « Affichage et comportement », au-dessus d'un champ de saisie simulé, et indique « position · forme » (avec un projet courant, il indique aussi le mode « Fusionner / Projet d'abord ») : les quatre états (rangée complète, groupe de boutons, pastille, masquage total) sont reflétés ; les phrases sont prises selon le mode du projet actuel (par défaut Fusionner : projet d'abord, globales ensuite ; Projet d'abord : uniquement les phrases du projet, avec repli sur les globales si la liste du projet est vide ; les phrases identiques d'un niveau à l'autre sont fusionnées de la même façon), puis tronquées selon « Maximum visible » (les phrases toujours affichées sont toujours conservées). L'en-tête de l'aperçu comporte l'interrupteur **Simuler la saisie**, qui simule un brouillon dans le champ : s'il est activé, « Replier pendant la saisie » l'est aussi et la rangée n'est pas masquée, la ligne de l'aperçu se replie en pastille comme la rangée réelle ; la carte et l'interrupteur portent l'aide « Aperçu indicatif ; la mise en page réelle s’adapte à la largeur du champ ». Il est en lecture seule et ne fait pas la suppression selon la largeur (c'est la vraie rangée près du champ de saisie qui s'en charge) : faute de place, le CSS passe à la ligne, défile ou rogne selon « Débordement ».

Quand « Affichage de la rangée » vaut « Replier en pastille » ou « Masquer complètement », l'avis apparaît en haut de la liste des réglages de l'onglet « Affichage et comportement » (avant la barre et la carte des réglages) et signale que certains détails des boutons restent sans effet, avec « Revenir à la ligne complète » en un clic ; la carte fixe d'aperçu continue simplement d'afficher la forme correspondante.

> **Ajustement de conception pour petits écrans** : sur les écrans étroits (≤560px), le gestionnaire ne modifie que la mise en page — l'étiquette du champ est au-dessus, les options segmentées remplissent toute la ligne et se répartissent également (36px de hauteur tactile chacune), les interrupteurs s'agrandissent, les explications ⓘ se déploient toujours à la demande avec leur texte complet, les cibles tactiles s'agrandissent (textarea de 44px), les boutons de section partagent une ligne, les marges se resserrent et le long texte passe à la ligne n'importe où ; les libellés «Nom affiché» / «Texte envoyé» et le bouton d'icône des cartes de phrase sont conservés ; **aucun élément n'est supprimé et aucune fonction ne change** (mécanisme distinct de la suppression selon la largeur de la rangée, décrite plus haut).

### Global et projet

Les phrases ont deux niveaux, **Global** et le **projet courant**, que l'on change avec les onglets segmentés en haut du panneau des phrases :

- **Global** : visible dans toutes les sessions ; les deux phrases par défaut `继续` / `发版` sont globales, et **Restaurer les phrases par défaut** ne restaure que ces deux intégrées ici.
- **Projet** : n'apparaît que dans le projet courant ; le nom du projet s'affiche à côté des onglets (le titre de l'espace de travail ou, à défaut, le nom du dossier), et les phrases de projet sont enregistrées séparément pour chaque chemin de projet.
- **Mode du projet** : le réglage «Mode du projet actuel» du panneau des phrases propose «Fusionner» (par défaut : phrases du projet d'abord, phrases globales ensuite) ou «Projet d'abord» (uniquement les phrases du projet ; si la liste du projet est vide, repli sur les phrases globales). Ce réglage est enregistré par chemin de projet et ne s'applique qu'au projet actuel ; s'il n'est pas défini, Fusionner est la valeur par défaut. Si la liste du projet est vide et que «Projet d'abord» est choisi, le panneau signale que les phrases globales sont affichées à la place.
- Gérer, ajouter, supprimer, masquer, toujours afficher, icône et glisser / ↑ / ↓ pour réordonner n'agissent que sur le niveau sélectionné ; **Vider les phrases** ne vide que le niveau courant, et l'onglet Projet ne propose pas **Restaurer les phrases par défaut**.
- **Copier / Déplacer** : chaque carte de phrase propose des boutons copier et déplacer. Copier ajoute un doublon avec un nouvel id dans l'autre niveau (la phrase source est conservée) ; Déplacer retire la phrase du niveau source et l'ajoute au niveau cible. Le niveau cible est le projet actuel ou Global ; si aucun projet actuel n'est détecté, les boutons copier / déplacer vers le projet sont désactivés. Copier / déplacer conserve le nom affiché, le texte envoyé, l'icône, l'état masqué et l'état toujours affiché ; si le niveau cible possède déjà le même id, il reçoit un nouvel id.
- **Toujours afficher** : chaque phrase peut être marquée comme toujours affichée. Ces phrases ne sont ni tronquées par «Nombre maximal visible» ni retirées lors de la suppression en fin de rangée sur écran étroit ; c'est exclusif avec «Masquer». Replier toute la rangée ou la masquer entièrement suit toujours le réglage «Affichage de la rangée».
- La rangée affiche le résultat selon le mode du projet actuel : par défaut **Fusionner** (phrases du projet actuel d'abord, phrases globales ensuite ; une phrase globale ayant le même nom affiché, texte envoyé et icône qu'une phrase du projet est fusionnée dans celle-ci et n'est affichée qu'une fois, l'entrée du projet est conservée, et les copies masquées ou au texte vide ne participent pas à la fusion) ; avec «Projet d'abord», seules les phrases du projet apparaissent, avec repli sur les phrases globales si la liste du projet est vide. Dans un même niveau, l'ordre de la liste s'applique ; le résultat passe ensuite par les règles existantes de masquage, de nombre maximal visible, d'ajustement de largeur et de repli automatique.
- Si aucun projet courant n'est détecté (ou si la page est ouverte depuis une entrée sans projet), l'onglet Projet est désactivé avec un message et seul Global est disponible.

**Paramètres de comportement** (appliqués dès la sélection, sans redémarrage). Valeurs, valeur par défaut et effet des onze paramètres :

| Paramètre | Valeurs | Valeur par défaut | Effet |
| --- | --- | --- | --- |
| Position d'affichage | Sous le champ / Au-dessus du champ / À droite de la barre d'outils | Sous le champ | Détermine dans quel emplacement la rangée apparaît ; le déplacement est immédiat. Le détail de chaque position figure dans «Où se trouve la rangée», plus haut. |
| Lors d'un clic sur une phrase | Envoyer directement / Remplir le champ | Envoyer directement | «Envoyer directement» envoie la phrase en un clic quand le champ est vide et sans pièce jointe ; «Remplir le champ» écrit seulement le texte dans le brouillon. Dans les deux modes, un texte ou des pièces jointes existants sont préservés et la phrase est insérée au curseur. |
| Affichage de la rangée | Afficher la rangée complète / Groupe de boutons / Replier en pastille / Masquer entièrement | Afficher la rangée complète | Contrôle la forme habituelle : «Groupe de boutons» réunit les phrases dans un contrôle segmenté continu sans espace, chacune reste cliquable, et le bouton «收起» ainsi que l'engrenage de gestion se trouvent dans le même segment ; l'ajustement de largeur décide de leur affichage (le bouton «收起» est masqué en premier, puis l'entrée de gestion) et l'entrée de gestion obéit aussi à l'interrupteur « Afficher l’accès à la gestion » ; «Replier en pastille» ne laisse qu'une pastille dépliable ; «Masquer entièrement» n'affiche rien, pas même la pastille, et seule cette page peut la rétablir. «Afficher la rangée complète» et «Groupe de boutons» effacent l'état replié, et «Groupe de boutons» lève en plus le masquage total. Voir «Replier et masquer», plus haut. |
| Afficher la bordure | Avec bordure / Sans bordure | Avec bordure | Interrupteur (activé = avec bordure, désactivé = sans bordure). Contrôle si les boutons de phrase, l'engrenage de gestion, le bouton «收起», la pastille repliée et l'aperçu des boutons sur cette page portent un contour. «Sans bordure» retire le contour et utilise la couleur de fond ; en mode «Groupe de boutons», les segments sont séparés par une fine ligne intérieure de 1px ; l'anneau de focus clavier n'est pas affecté. L'option est orthogonale à la forme d'affichage : la rangée complète, le groupe de boutons et la pastille prennent chacun en charge bordure/sans bordure indépendamment, et «Masquer entièrement» n'affiche aucun bouton, donc l'option n'y a pas d'effet visible. |
| Afficher l’accès à la gestion | Icône engrenage / Masquer l'accès | Icône engrenage | Interrupteur (activé = icône engrenage, désactivé = masquer l'accès). Apparence de l'accès «Gérer» à la fin de la rangée. Par défaut, aucune clé `manage.v1` n'est écrite (valeur par défaut de l'hôte : `text`) ; les valeurs historiques `text` et `icon` dessinent le même engrenage et s'affichent activées, les nouveaux choix écrivent `icon` à l'activation et `hidden` à la désactivation, et une réinitialisation revient au réglage par défaut. Désactivé, aucun bouton de gestion n'est rendu, mais la rangée continue de fonctionner et cette page reste accessible. |
| Replier pendant la saisie | Replier automatiquement / Garder visible | Replier automatiquement | Interrupteur (activé = replier automatiquement, désactivé = garder visible). Si la rangée se réduit en pastille lorsqu'un brouillon ou des pièces jointes apparaissent. «Replier automatiquement» la déplie quand le brouillon est vidé ; «Garder visible» maintient la rangée complète. |
| Densité des boutons | Standard / Compacte / Confortable | Standard | Ajuste ensemble la hauteur, les marges internes et la largeur maximale de tous les boutons de phrase ; la barre d'outils du champ descend automatiquement d'un cran. Elle participe aussi à l'estimation de largeur, tandis que la suppression sur écran étroit utilise toujours la largeur réelle. |
| Contenu du bouton | Texte seul / Icône d'abord / Icône + texte | Icône d'abord | «Icône d'abord» n'affiche que l'icône si la phrase en a une et retombe sur le nom sinon ; «Icône + texte» affiche les deux côte à côte ; «Texte seul» affiche toujours le nom. |
| Nombre maximal visible | Tout / 3 / 5 / 8 / 12 | Tout | Limite le nombre de phrases affichées sur une rangée ; les autres restent dans la liste sans être rendues. Les phrases toujours affichées sont toujours conservées et occupent une place ; les autres phrases complètent la limite dans l'ordre. Se combine avec le mode de débordement. |
| Débordement | Tronquer / Passer à la ligne / Défiler | Tronquer | Par défaut, réduit les boutons depuis la fin selon la largeur réelle ; «Passer à la ligne» conserve tout sur plusieurs lignes ; «Défiler» conserve tout sur une seule ligne défilable horizontalement. En mode groupe de boutons, la rangée ne peut pas se couper : «Passer à la ligne» se comporte comme «Défiler» (la valeur enregistrée ne change pas). Dans la barre d'outils, «Passer à la ligne» autorise une hauteur plus grande et le défilement reste sur une ligne. |
| Afficher le bouton replier | Afficher / Masquer | Afficher | Interrupteur (activé = afficher, désactivé = masquer). Contrôle si le bouton de repli en fin de rangée participe au rendu et à l'ajustement de largeur ; une fois masqué, le repli automatique en présence de texte reste actif. |

**Panneau des phrases** (une ligne par phrase, le bloc entier partage un seul panneau avec des séparateurs fins) :

- **Glisser pour réordonner** : saisissez la poignée à gauche et déplacez la carte vers le haut ou le bas ; au relâchement, elle prend sa nouvelle position. Vous pouvez aussi la déplacer d'un cran avec **↑ / ↓** à droite de la carte. L'ordre de la liste correspond à l'ordre de gauche à droite des boutons dans la rangée.
- **Nom affiché** : le champ du nom est précédé du libellé fixe «Nom affiché» ; sa valeur est le texte du bouton, que vous modifiez directement ici (p. ex. `提交`).
- **Icône (définie par phrase, hors des onze réglages globaux)** : à gauche du champ du nom se trouve le bouton d'icône : il affiche «+ Icône» tant qu'aucune icône n'est choisie, puis l'icône et «Icône» une fois choisie ; un clic ouvre le sélecteur avec 30 icônes choisies et regroupées par étape (Flux : Continuer, Arrêter, Terminé, Passation, Rollback ; Livraison : Version, Déployer, Publier, Correctif ; Versions : Branche, Commit, Push, Pull, Fusionner ; Développement : Corriger, Tester, Refactorer, Compiler, Docs, Terminal, Code, Config, Rechercher ; Collaboration : À faire, Réviser, Discuter ; Exploitation : Serveur, Base de données, Sécurité, Alerte), chacune avec son nom localisé ; ou n'importe quel emoji (seul le premier graphème est pris, donc les emoji composés de plusieurs points de code comme ❤️, 🇨🇳, 👍🏽 et 👨‍👩‍👧‍👦 restent entiers) ; vide signifie aucune icône. Les 14 icônes retirées (`bolt`, `rocket`, `sparkle`, `flag`, `braces`, `brackets`, `cloud`, `chip`, `file-code`, `folder`, `key`, `lock`, `link`, `git`) ne figurent plus dans le sélecteur, mais les phrases qui en avaient déjà enregistré une l'affichent toujours. C'est le réglage global «Contenu du bouton» qui décide si l'icône remplace le texte ; le texte reste toujours dans l'infobulle et le nom accessible.
- **Texte envoyé** : le grand champ ci-dessous, précédé à gauche du libellé fixe «Texte envoyé», gère plusieurs lignes.
- **Aperçu du bouton** : en bas de chaque carte, un aperçu en temps réel montre à quoi ressemble le bouton et combien de caractères il envoie, pour repérer un libellé trop large.
- **Œil** : masque ou restaure cette phrase. Masquée, elle quitte la rangée et sa carte reste dans le gestionnaire avec le badge «已隐藏». Masquer et Toujours afficher sont exclusifs.
- **Toujours afficher (épingle)** : marque cette phrase comme toujours affichée, la carte porte la mention «Toujours affiché» ; recliquez pour annuler. Ces phrases ne sont pas masquées par «Nombre maximal visible» ni par la suppression sur écran étroit ; exclusif avec Masquer.
- **Copier / Déplacer** : copie ou déplace cette phrase vers l'autre niveau (Global ↔ projet actuel). Copier conserve la phrase source et ajoute une copie ; Déplacer la retire du niveau actuel et l'ajoute à l'autre. Si le niveau cible a déjà le même id, un nouvel id est attribué automatiquement ; sans projet actuel, les boutons copier / déplacer vers le projet sont désactivés. Une fois l'action terminée, un bref message de résultat s'affiche sous la liste.
- **✕** : le premier clic transforme seulement le bouton en «Confirmer» ; un second clic dans les quatre secondes supprime vraiment la phrase, pour éviter une suppression accidentelle.
- **Ajouter une phrase** : c'est le seul bouton principal de l'en-tête du panneau ; il ajoute une carte vide au niveau courant et place le curseur sur le libellé. Quand la liste est vide, l'état vide propose la même action. La barre **Entretien**, en bas de la liste, regroupe **Restaurer les phrases par défaut** (onglet Global uniquement ; restaure les deux intégrées) et **Vider les phrases** (supprime uniquement le niveau courant ; le bouton est grisé quand cette liste est vide) ; chacune passe en état de confirmation au premier clic et s'exécute au second. **Restaurer tous les paramètres** est en haut de la liste des réglages de l'onglet «Affichage et comportement» et n'apparaît que lorsqu'au moins un réglage diffère du réglage par défaut (avec « N modifiés » à gauche) ; il remet les onze paramètres à Host Config / valeurs intégrées sans toucher aux phrases d'aucun niveau ni réinitialiser le mode de chaque projet, également en deux étapes ; si une seule option diffère, sa ligne affiche un point et « Réinitialiser ».

Les modifications sont enregistrées et appliquées immédiatement, sans redémarrage. Les phrases sont conservées dans le stockage local du navigateur (`localStorage`), avec l'isolation du stockage Web de DSH : changer de machine ou effacer les données du site les fait perdre. Chaque état correspond à une clé :

```text
dsh.quick-phrases.v1             liste des phrases (id / label / text / hidden / pinned / icon)
dsh.quick-phrases.projects.v1    phrases du projet ({ "<chemin du projet>": Phrase[] }, tableaux non vides uniquement)
dsh.quick-phrases.project-modes.v1 mode du projet ({ "<chemin du projet>": "project" } ; uniquement les valeurs non par défaut, non défini = Fusionner)
dsh.quick-phrases.placement.v1   position
dsh.quick-phrases.click.v1       comportement au clic
dsh.quick-phrases.collapsed.v1   état replié
dsh.quick-phrases.autohide.v1    option de repli automatique
dsh.quick-phrases.hidden.v1      état de masquage total
dsh.quick-phrases.rowstyle.v1    forme de la rangée (row / group, par défaut row)
dsh.quick-phrases.manage.v1      style de l'accès de gestion (icon / hidden ; la valeur historique text s'affiche comme icon)
dsh.quick-phrases.border.v1      bordure (line / none)
dsh.quick-phrases.density.v1     densité des boutons (standard / compact / comfortable)
dsh.quick-phrases.content.v1     contenu du bouton (text / icon / both)
dsh.quick-phrases.maxcount.v1    nombre maximal visible (all / 3 / 5 / 8 / 12)
dsh.quick-phrases.overflow.v1    débordement (shed / wrap / scroll)
dsh.quick-phrases.collapseentry.v1 bouton de repli (show / hide)
```

Les quatre options segmentées «Affichage de la rangée» n'ont pas de clé de valeur propre : elles se composent de `hidden.v1`, `collapsed.v1` et `rowstyle.v1`, et les écrivent en combinaison.

**Host Config comme valeur initiale** : l'hôte expose la configuration du gestionnaire de plugins en JSON via `GET /plugins/dsh-quick-phrases/config`. Le client la lit une fois à chaque activation, et elle ne s'applique qu'aux réglages qui n'ont **jamais été écrits en local** (effet en mémoire, sans écrire dans `localStorage`). Ainsi, les modifications ultérieures du gestionnaire de plugins s'appliquent de nouveau après un redémarrage ; dès que vous choisissez une valeur dans les paramètres, la valeur locale l'emporte. Le point de modification, le « Réinitialiser » de chaque ligne et « Restaurer tous les paramètres » se basent sur la valeur par défaut effective : Host Config lorsqu'il existe (avec ses valeurs valides), sinon les valeurs intégrées (recalculées si Host Config arrive ou change plus tard). « Réinitialiser » supprime la clé locale de cette option et revient à la valeur par défaut effective ; « Restaurer tous les paramètres » supprime les clés locales des onze options et rend la main à Host Config / aux valeurs intégrées. Le mode du projet (`dsh.quick-phrases.project-modes.v1`), comme la liste des phrases, n'existe que dans le `localStorage` local et ne reçoit pas de valeur initiale de Host Config.

## Ouvrir depuis le champ de saisie

L'accès **Gérer** à la fin de la rangée mène à la même page de paramètres (si la rangée est repliée en pastille, dépliez-la d'abord ; en mode groupe de boutons, il se trouve dans le même segment).

- Dans les paramètres, l'interrupteur « Afficher l’accès à la gestion » activé affiche l'icône engrenage et désactivé masque l'accès. Par défaut, aucune clé locale n'est écrite ; les valeurs historiques `text` et `icon` dessinent le même engrenage et apparaissent activées, tandis que les nouveaux choix écrivent `icon` à l'activation et `hidden` à la désactivation.
- Une fois désactivé, la rangée n'affiche plus de bouton de gestion et **Paramètres → Phrases rapides** est la voie d'accès.
- Si l'entrée des paramètres n'est pas encore montée dans l'interface actuelle, le message «请在『设置 — 快捷短语』中管理» s'affiche à la place.

## Style

Boutons, champs et cartes utilisent les jetons sémantiques de l'hôte (`--dsw-alias-*`, `--dsw-radius-*`, `--dsw-focus-*`) et suivent les thèmes clair et sombre de DSH.

La couleur de premier plan du bouton principal reprend `--dsw-alias-label-primary-foreground`, comme la variante primary du bouton de l'hôte, pour garantir le contraste dans les deux thèmes.

## Limites

- Les phrases sont du texte brut : ni variables interprétées, ni commandes exécutées.
- Elles n'apparaissent qu'autour du champ de saisie de la session ; les tâches en arrière-plan et les tâches planifiées ne sont pas affectées.
- La langue suit celle de l'interface DSH (chinois / anglais) ; les deux phrases par défaut sont également générées dans la langue correspondante.

## Pour aller plus loin

- Détails d'implémentation (emplacements, couche de données, styles et tests) : [docs/ARCHITECTURE.md](ARCHITECTURE.md)
- Contribuer : [CONTRIBUTING.md](../CONTRIBUTING.md)
- Signalements de sécurité : [SECURITY.md](../SECURITY.md)
