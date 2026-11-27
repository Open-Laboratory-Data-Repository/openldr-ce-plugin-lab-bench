# Laboratoire

Les postes de travail relient le patient, la demande, le prélèvement et le compte rendu. Le menu en haut à droite dépend de l’onglet. À la réception, il permet d’inscrire un patient, de créer une demande ou de recevoir un prélèvement. Ouvrez un dossier pour agir sur ce patient, cette analyse ou ce compte rendu.

## Accueillir un patient

1. Dans Reception, recherchez l'identifiant exact. Vérifiez le nom et la date de naissance.
2. Si le patient est absent, choisissez Register patient. Saisissez le nom, la date de naissance, l'établissement et l'identifiant.
3. Enregistrez le patient puis choisissez Create order dans son dossier.

## Demander et recevoir les analyses

1. Scannez le numéro de demande. Sélectionnez l'établissement et toutes les analyses demandées. Indiquez le prescripteur et l'urgence. Pour retirer une analyse sélectionnée, cliquez sur sa ligne.
2. Choisissez Create order puis ouvrez une analyse. Vérifiez l'étiquette et le type de prélèvement. Indiquez l'heure de collecte si elle est connue.
3. Choisissez Receive specimen. Pour renvoyer une demande, indiquez le motif puis choisissez Return to site. Reject specimen permet de demander un nouveau prélèvement.

## Saisir, vérifier et publier

1. Dans Result entry, ouvrez l'analyse puis choisissez Start work. Saisissez les résultats et choisissez Save draft ou Submit result for review.
2. Un autre opérateur ouvre Review. Il peut choisir Accept result ou Return for correction avec un motif.
3. Choisissez Issue report to CE avec un compte autorisé pour tous les établissements. Dans Reports, Download report enregistre le compte rendu.
4. Pour corriger un compte rendu, ouvrez l'analyse, indiquez le motif puis choisissez Amend report. La nouvelle édition doit aussi être vérifiée.

Pour un test numérique, vérifiez l’intervalle de référence du patient. Si nécessaire, choisissez un autre intervalle applicable du catalogue. La révision affiche l’intervalle enregistré et la comparaison avec la mesure. Si le catalogue change après la soumission, renvoyez le résultat pour une nouvelle saisie.

## Suivre la qualité

1. Dans Quality, créez un lot de contrôle ou un échantillon d'évaluation externe avec Add quality program.
2. Saisissez les limites attribuées, l'unité et la mesure. Choisissez Record measurement.
3. Pour une mesure hors limites, consignez l'action corrective dans l'historique.

Dans Reception, scannez ou saisissez l’identifiant exact du patient et appuyez sur Entrée. Ouvrez le patient dans les résultats. Queues donne accès aux arrivées, aux analyses et à la vérification.

## Publication automatique et rejet définitif

Dans Settings, activez la publication automatique si la politique du laboratoire le permet. Elle est désactivée par défaut. L’analyse doit aussi permettre la publication sans vérification dans CE. Les valeurs critiques, les corrections et les résultats transcrits après transfert passent en révision. Dans Reception, Reject without redraw enregistre un rejet définitif. Un opérateur autorisé pour tous les sites peut relancer l’envoi dans Review → Final rejections.

## Transferts et qualité

Ouvrez une analyse reçue et indiquez le laboratoire destinataire et la référence de suivi. Dans Referrals, confirmez la réception ou échangez le fichier de transfert. Le destinataire choisit le patient et l’analyse dans son propre catalogue. Il renvoie l’édition publiée. Vérifiez la transcription avant de publier le résultat localement.

Dans Quality, ouvrez Proficiency schemes. Inscrivez le programme, créez un cycle, ajoutez les analyses puis enregistrez les résultats. Consignez la vérification, l’accusé de réception et les résultats du fournisseur. Documentez les actions correctives avant de clôturer le cycle. Pour un lot de contrôle, ouvrez la courbe des mesures et les alertes selon la moyenne et l’écart type attribués.

## Fichiers et rapports

Dans Result entry, exportez la feuille de travail du prélèvement que vous avez pris en charge. Complétez-la dans Laboratory files. Réimportez le fichier dans la même analyse, vérifiez l’aperçu et enregistrez le brouillon. Si la révision a changé, exportez une nouvelle feuille. Cet écran accepte aussi un fichier de résultats HL7 ORU final. Dans Reports, exportez une édition et ouvrez-la dans Laboratory files pour imprimer ou enregistrer le PDF. Lab activity report exporte les volumes et délais par analyse et période.

## Rechercher et ouvrir un dossier

Quand la fenêtre rétrécit, utilisez le sélecteur de service au-dessus de la barre d’outils. Le service actuel reste sélectionné.

Le menu ⋯ à côté du titre de la fiche contient les actions et Close. Vous pouvez aussi appuyer sur Échap ou cliquer en dehors de la fiche.

Cliquez sur la ligne pour ouvrir la fiche. Au clavier, placez le focus sur le nom et appuyez sur Entrée. Le menu ⋯ reste accessible séparément.

Dans Patients, recherchez le nom ou l’identifiant. Orders recherche le numéro de demande. Dans Result entry, scannez l’étiquette du prélèvement ou filtrez par numéro de demande. Review recherche le numéro de demande et permet de filtrer par analyse, opérateur, section ou priorité. Reports distingue les éditions actuelles des éditions remplacées. Quality recherche le lot ou le programme sélectionné. Referrals affiche le laboratoire destinataire et la référence de suivi. Test catalog recherche le nom ou le code de l’analyse.

Dans Settings, cherchez le laboratoire exécutant par nom ou code. Ajoutez ou modifiez une entrée dans le menu de la liste, puis choisissez Save settings. Désactiver une entrée conserve les dossiers antérieurs. Pour un retour, une modification, un transfert ou une action corrective, sélectionnez un code et sa description. Une entrée telle que Autre demande une explication.

Pour associer un patient, ouvrez le sélecteur Patient. Si vous avez accès à la liste, recherchez un nom ou un identifiant, ou parcourez les pages. Avec le droit de recherche exacte seul, saisissez un identifiant complet et lancez la recherche. Vérifiez les coordonnées du patient avant de l’associer. Pour retirer un motif avant l’enregistrement, choisissez Clear selection dans la liste. Son explication sera aussi effacée.

## Ouvrir une édition du compte rendu de laboratoire

1. Dans Laboratoire, ouvrez Rapports. Recherchez le numéro de demande et sélectionnez l’édition à consulter.
2. Choisissez **Open edition … in CE Reports**. Vérifiez le numéro d’édition, la date d’émission et les résultats. **Version antérieure** indique que CE possède une version plus récente.
3. Choisissez **Retour au compte rendu du laboratoire** pour retrouver cette édition. Si elle est indisponible dans CE, la copie émise reste consultable dans le volet du laboratoire.

## Vérifier les envois toutes les cinq minutes

Au laboratoire destinataire, associez un compte d’échange dédié au site expéditeur. Sur le site expéditeur, vérifiez l’empreinte du certificat avec le destinataire avant de lui faire confiance. Créez un connecteur HTTPS avec le compte et la clé du destinataire. Autorisez Lab Bench à utiliser ce connecteur et activez son accès réseau. Dans les paramètres du laboratoire, sélectionnez le site exécutant, ouvrez **Referral route**, saisissez le code destinataire, sélectionnez le connecteur et enregistrez. Rouvrez la fiche pour copier les identifiants de la route et du connecteur.

Sur le site expéditeur, créez un compte limité au site exécutant avec la permission **Poll referral status**. Dans les paramètres réseau, activez **Let workflows call this OpenLDR** et copiez l’origine locale affichée. Importez `config/referral-poll-workflow.json` dans les workflows, une fois par route. Le workflow est initialement désactivé. Ouvrez **Check referral**. Remplacez LOCAL_ORIGIN dans l’URL, puis ROUTE_ID et CONNECTOR_ID dans le corps de la requête. Dans les en-têtes, saisissez le JSON suivant en remplaçant LOCAL_KEY par la clé du compte local. Enregistrez puis activez la planification.

```json
{"Content-Type":"application/json","Authorization":"Bearer LOCAL_KEY"}
```

Exécutez le workflow et consultez son historique. Chaque exécution vérifie au plus un envoi. Le destinataire associe l’envoi au patient et à l’analyse. Le rapport signé revient pour vérification locale. En cas de panne, utilisez **Check now** ou **Export dispatch file**. Lors du renouvellement des clés, modifiez celle du destinataire dans le connecteur et celle du compte local dans les en-têtes du workflow.

Pour émettre le rapport, le réviseur du laboratoire destinataire doit avoir accès à Lab Bench, la permission de valider les résultats, une portée couvrant tous les sites et la permission patients.find ou patients.view.

Lorsqu’un agent envoie un prélèvement avec une route enregistrée, Lab Bench prépare le fichier immédiatement. La prochaine vérification planifiée de ce prélèvement l’envoie. Pour un envoi antérieur à la configuration de la route ou à cette fonctionnalité, choisissez **Check now** une fois. La fiche affiche l’heure du dernier échec. Une vérification réussie efface cet avis. CE chiffre les en-têtes à l’enregistrement. Exportez un modèle avec le champ des en-têtes vide. Ne distribuez jamais de clé active avec un workflow exporté.

Les exports et les nouvelles tentatives utilisent le fichier préparé. Les corrections ultérieures du dossier patient ne le modifient pas. Si la préparation échoue lors de l’envoi, un agent ayant accès au patient peut choisir **Check now** pour la relancer.
