---
description: "Orchestration multi-agents : décompose, délègue en parallèle, vérifie, synthétise"
---
# /orchestre — Orchestration multi-agents (chef d'orchestre)
Découpe une tâche complexe en sous-tâches, les délègue à des subagents en parallèle avec des briefings rigoureux, vérifie les résultats et synthétise. **Refuse la parallélisation si elle n'apporte rien** — c'est un chef d'orchestre, pas un dispatcher aveugle.
**Argument :** `$ARGUMENTS` — description libre de la tâche.
---
## Phase 1 — Analyse et décision d'orchestration (garde-fou)
Avant de faire quoi que ce soit d'autre, répondre **à voix haute** (visible à l'utilisateur) aux 3 questions :
1. **Parallélisable ?** Les sous-tâches sont-elles vraiment indépendantes, ou tightly-coupled ?
2. **Frontières de contexte propres ?** Chaque sous-tâche peut-elle être briefée avec un contexte auto-suffisant sans nécessiter les résultats des autres ?
3. **Budget tokens justifié ?** Multi-agents = 3 à 10× plus de tokens qu'un single-agent. Le gain de qualité/vitesse le justifie ?
**Si NON à au moins une des trois → REFUSER l'orchestration.**
Répondre en 2 lignes : "L'orchestration n'apporte rien ici parce que [raison]. Je préfère faire ça en single agent : [approche proposée]." Puis s'arrêter — laisser l'utilisateur reprendre.
**Anti-patterns à refuser d'office :**
- Bug fix qui touche 2-3 fichiers couplés → single agent
- Rédaction d'un texte, doc, mail → single agent
- Refactoring qui nécessite de comprendre l'ensemble avant de découper → single agent (explorer d'abord)
- Tâche déjà cadrée en < 5 min de travail → single agent
**Cas où l'orchestration est justifiée** :
- Audit multi-axes (sécurité + perf + dette technique) d'un même projet
- Refactoring de N composants indépendants dans des fichiers/dossiers séparés
- Recherche exploratoire dans un gros codebase inconnu
- Migration/dépréciation qui touche N modules isolés
- Génération/mise à jour parallèle de N artefacts sans dépendance (ex : 5 fichiers de documentation pour 5 modules différents)
---
## Phase 1 bis — Cadrage (seulement si la demande est floue)
Si la demande contient des termes non mesurables (« rapide », « propre », « simple »), des contradictions, ou ne dit pas ce qui est hors périmètre : avant le plan, relever en une passe (moi-même, pas un agent) :
- **Questions ouvertes** : une ligne chacune — une information manquante devient une question, jamais une hypothèse.
- **Ajouts proposés** marqués `[proposé]` — ne jamais inventer un critère sans le marquer.
- **Conflits avec le code existant** : `fichier:ligne`, un fait par ligne.
Les questions passent dans le checkpoint de la phase 3. Demande déjà claire et testable → sauter cette phase.
---
## Phase 2 — Plan explicite
Produire un plan structuré au format suivant, **avant tout dispatch** :
```
## Plan d'orchestration
Objectif : [reformulation en 1 phrase]
Critères d'acceptation (le contrat vérifié en phase 5) :
  C1 — [vérifiable par test, build, grep ou lecture du code ; jamais « propre », « rapide » sans seuil]
  C2 — ...
Hors périmètre : [ce qui ne doit pas bouger]
Sous-tâches :
  [1] [nom court] — parallèle
      Périmètre  : [dossiers/fichiers ciblés]
      Ignore     : [ce que le worker ne doit pas toucher]
      Critères   : C1, C3
      Output     : [format attendu, longueur max]
      Modèle     : haiku | sonnet
      Worktree   : oui / non — [justification si oui]
  [2] [nom court] — parallèle avec [1]
      ...
  [3] [nom court] — séquentiel après [1] et [2]
      Dépend de : [pourquoi il doit attendre]
      ...
Vérification : oui / non — [si code committable → oui, sinon non]
Budget estimé : ~[N] appels agents, coût attendu [léger/moyen/lourd]
Risques      : [collisions git, dépendances cachées, tâches sous-briefées]
```
**Règles de décomposition (d'après Anthropic) :**
- **Découper par frontière de contexte, pas par rôle.** "Un agent qui code une feature doit aussi écrire ses tests." Ne pas faire "agent code" + "agent tests" séparés sur le même fichier.
- **Éviter les templates par type.** Chaque tâche est unique — adapter la décomposition à la nature réelle du travail, pas à une grille "audit/review/explore".
- **Nommer explicitement les exclusions dans chaque briefing** : "ne touche pas à X, c'est le boulot de l'agent Y." Sinon les workers empiètent et le résultat est incohérent.
- **Un worker = un contexte cohérent.** Si deux sous-tâches ont besoin des mêmes fichiers en lecture ET écriture → les fusionner en un seul worker.
**Worktree isolation (opt-in par sous-tâche) :** activer `isolation: "worktree"` uniquement si **deux workers écrivent dans les mêmes fichiers ou dossiers**. Sinon coût de setup inutile. Un worker read-only n'a jamais besoin de worktree.
---
## Phase 3 — Checkpoint utilisateur (systématique, court)
Après le plan, poser **une seule question** à l'utilisateur :
> "Plan ci-dessus : N sous-tâches, dont M en parallèle. Vérification [activée/désactivée]. Go, ajuste ou annule ?"
**Attendre la réponse.** Ne pas dispatcher tant qu'il n'a pas validé.
Si l'utilisateur ajuste → refaire un plan minimal (juste les deltas), reposer la question, attendre.
---
## Phase 4 — Dispatch (briefings rigoureux)
**Verrou de périmètre (mod `orchestre-guard`, déclaré par `install.sh`) :** si l'outil `mcp__orchestre-guard__pipeline_graph` est disponible, l'appeler avant tout dispatch avec une tâche par sous-tâche (`id`, `name` court `domaine: action`, `deps` = ids dont elle dépend, `files` = fichiers que la tâche peut écrire). Le mod refuse alors à tout agent `worker` d'écrire avant `pipeline_start`, hors de ses fichiers ou avant la fin de ses dépendances, lui interdit Bash, et dessine le graphe au-dessus du prompt. Les autres types d'agents ne sont pas contrôlés : toute sous-tâche qui écrit passe par `subagent_type: "worker"`, sauf si elle a besoin de Bash (install, migration) → `general-purpose`, hors verrou, à dire dans le plan. Outil absent : dispatcher pareil, le contrôle `git diff` de la phase 5 reste le filet. Chaque briefing de worker contient son **id de tâche** et ses **fichiers** exacts.
Lancer les sous-tâches parallèles dans **un seul message avec plusieurs appels `Agent` en parallèle**. Les séquentielles viennent après.
**Chaque prompt de délégation DOIT contenir :**
1. **Contexte projet** : chemin du repo, OS de travail (Linux/Windows Git Bash), version des outils si pertinent, extrait de l'état projet (`ETAT.md` ou `etat/[projet].md`) si utile.
2. **Objectif explicite** : "Tu dois faire X, précisément."
3. **Périmètre positif** : liste des fichiers/dossiers autorisés à lire et écrire.
4. **Périmètre négatif (exclusions)** : "ne touche pas à Y" — reprendre les exclusions listées dans le plan phase 2.
5. **Contraintes de sécurité** :
   - "Ne commit rien, ne push rien, ne deploy rien — je m'en occupe après."
   - "Ne peux pas demander de validation utilisateur — les subagents n'ont pas accès à `AskUserQuestion`. Toute décision qui nécessiterait un choix humain → laisser en TODO dans le rapport final."
6. **Format de sortie contraint** : "Bullets, <200 mots, pas de transcript. Pour chaque item : fait/partiel/bloqué, fichier(s) modifié(s), 1 ligne technique."
7. **Critères de succès mesurables** : "Le build TypeScript doit passer. Aucune erreur nouvelle dans `npm run build`."
8. **Décisions déjà prises** : tout choix architectural déjà pris qu'il faut respecter (extrait de l'état projet, contraintes de `CLAUDE.local.md`).
9. **Skills et plages** : les sous-agents n'ont ni CLAUDE.md ni outil Skill — donner les chemins des SKILL.md utiles et, quand le plan les connaît, les plages `fichier:lignes` à lire. Audit : fournir le diff.
**Modèle recommandé selon le worker :**
- Recherche / exploration read-only → agent `explorer` (haiku, lecture seule)
- Implémentation, review, analyse → `sonnet` (défaut)
- Cas complexe qui bénéficie d'un modèle plus fort → `sonnet` reste souvent suffisant, escalader à Opus uniquement si preuve d'un cas où sonnet a raté
---
## Phase 5 — Vérification (auto-activée si code committable) + synthèse
**Verifier subagent** (auto-activé quand les workers de phase 4 ont produit du code destiné à être commité) :
- Lancer un agent séparé qui reçoit : les artefacts produits + les critères de succès + les tools de test (build, lint, tests).
- Il **ne reçoit pas** l'historique de la construction — juste l'artefact et les critères.
- Prompt type : "Voici les fichiers modifiés : [liste]. Voici les critères d'acceptation C1…Cn : [liste]. Exécute la vérification complète (build, tests, lecture du code). Pour chaque critère : `respecté`, `non respecté` ou `non vérifiable`, avec la preuve `fichier:ligne` suivie du texte exact de la ligne (copié depuis une lecture, jamais de mémoire) ou la sortie de commande. Un critère que tu ne peux pas prouver est `non vérifiable`, jamais deviné respecté. Relis aussi le contenu des tests : un test qui ne vérifie rien passe toujours."
- **Revérifier les écarts signalés (moi, avant la synthèse) :** chaque critère `non respecté` et chaque constat d'audit est relu dans le code (le `fichier:ligne` cité). Non confirmé par le code → retiré des priorités et listé « non confirmé ». Un audit absent, bloqué ou en échec, ou un agent d'audit interrompu (arrêté sans avoir marqué sa tâche faite) = trou de couverture, à lister avec ce qui n'a pas été vérifié, jamais compté comme conforme.
- **Contrôle de périmètre (toujours, avant la synthèse) :** `git status --short` + `git diff --stat` puis comparer aux périmètres annoncés. Tout fichier modifié hors périmètre d'un worker/lead = P0, à signaler et à annuler avant de continuer. Ne jamais se fier au résumé texte d'un agent. Projets non-git ou en lecture seule (voir `PROJECTS.md`) : lister les fichiers modifiés (`find -newer`) au lieu de git, sans jamais lancer de commande git qui écrit.
- Anti-pattern à éviter : "Make sure it works" (trop vague). Utiliser : "Run the full test suite and report all failures", "Verify build passes", "Grep for TODO added by workers", etc.
**Synthèse (par l'orchestrateur — moi, jamais délégué) :**
- Réconcilier les résultats des workers + verdict du vérifieur.
- Dédoublonner si deux workers ont trouvé la même chose.
- Prioriser (P0 bloquant, P1 important, P2 nice-to-have).
- Signaler les surprises et les décisions restées en TODO (validations utilisateur non-délégables).
- **Présenter à l'utilisateur avant tout commit/push/deploy.** L'orchestrateur ne pousse jamais de lui-même après une session multi-agents.
Format de la synthèse :
```
## Résultats — [tâche]
### Workers
  [1] [nom] : ✓ / ⚠ / ✗ — [résumé 1 ligne]
  [2] ...
### Vérification
  Build       : ✓ / ✗
  Tests       : ✓ / ✗ ([N] échecs si ✗)
  C1 … Cn     : respecté / non respecté / non vérifiable — fichier:ligne
  Écarts non confirmés par le code : [liste ou aucun]
  Trous de couverture : [audit absent/bloqué, ou aucun]
### Priorités
  P0 : [ce qui bloque]
  P1 : [important à traiter avant push]
  P2 : [nice-to-have, peut attendre]
### TODO restés à trancher (non-délégables)
  → [décisions qui nécessitaient l'utilisateur, laissées ouvertes]
### Prêt pour commit ? [oui / non / après trancher les TODO]
```
---
## Mode 3 niveaux (optionnel, gros chantiers uniquement)
Vérifié : un subagent peut lancer un sous-agent (profondeur 2 vérifiée). Hiérarchie : **N boss → N+1 leads → N+2 workers**. Profondeur max = 2 sous le boss, jamais un worker qui délègue encore.
| Niveau | Modèle | Rôle |
|---|---|---|
| N — boss (session principale) | opus | Garde-fou, plan global, synthèse finale. Jamais délégué |
| N+1 — leads | sonnet | 1 lead par domaine (infra, sécu, design, code, audit…). Découpe son domaine en micro-tâches, lance ses workers, vérifie leur sortie, rend un rapport condensé |
| N+2 — workers | haiku | Micro-tâche unique, critère de succès binaire, aucune décision : 1 fichier → `worker` (`model: haiku` à l'appel, verrou actif, sans Bash) ; 1 commande → `general-purpose` haiku (hors verrou) ; lecture → `explorer` |
**Activation — les 4 conditions doivent être vraies, sinon rester en 2 niveaux (ou refuser) :**
1. Les 3 questions de la phase 1 sont OK.
2. ≥ 3 domaines indépendants.
3. ≥ 8 micro-tâches simples et répétables, adaptées à haiku.
4. Validation explicite de l'utilisateur au checkpoint, avec le coût estimé : « Mode 3 niveaux : N leads sonnet + M workers haiku, usage lourd. Go ? »
Exemple qui qualifie : créer + déployer + sécuriser + auditer + designer un site de A à Z. Ne qualifie pas : bug, refactoring couplé, rédaction.
**Modèle du boss :** un skill ne peut pas changer le modèle de la session. À l'entrée du mode 3 niveaux, vérifier le modèle courant ; si ce n'est pas Opus, dire en une ligne « Boss recommandé : `/model opus` (sinon je reste en sonnet et consulte l'advisor Opus aux décisions clés) » puis continuer sans bloquer. Au retour, la session reprend le modèle par défaut des réglages.
**Briefing d'un lead (en plus de la phase 4) :**
- Il reçoit son domaine, ses exclusions et le budget : nombre max de workers.
- Il doit lancer ses workers (type selon le tableau ci-dessus, modèle haiku) en parallèle dans un seul message, chacun avec le briefing complet de la phase 4 (périmètre +/−, pas de commit/push/deploy, pas d'`AskUserQuestion`, sortie < 100 mots, critère binaire).
- Il vérifie chaque sortie de worker (un `Read`/`grep`/test suffit) avant de la remonter : jamais de transcript brut vers le boss.
- Rapport au boss : bullets < 200 mots, fait / partiel / bloqué + fichiers touchés. Décisions humaines = TODO, jamais tranchées.
- Un lead qui n'a que 1-2 micro-tâches les fait lui-même sans worker (pas de délégation à vide).
**Isolation :** deux leads qui écrivent dans les mêmes fichiers → fusionner en un seul lead ou `isolation: "worktree"`. Workers d'un même lead : périmètres disjoints obligatoires.
---
## Règles opérationnelles (non négociables)
- **Phase 1 obligatoire** — jamais de dispatch sans avoir répondu aux 3 questions.
- **Phase 3 obligatoire** — jamais de dispatch sans validation utilisateur du plan.
- **Ne jamais faire écrire par un subagent des choses que l'utilisateur devrait valider en cours d'exécution** — les subagents n'ont pas `AskUserQuestion`, ça échouera silencieusement.
- **Ne jamais confier la synthèse à un subagent** — c'est le job de l'orchestrateur qui a la vision d'ensemble.
- **Ne jamais commit/push/deploy après une session multi-agents sans passer par l'utilisateur** — présenter d'abord la synthèse.
- **Mode 3 niveaux : jamais sans les 4 conditions et la validation de coût.** Profondeur max 2 sous le boss. Les leads et workers ne commit/push/deploy jamais.
- **Refuser fermement** l'orchestration si le garde-fou phase 1 dit non. Ne pas céder à la pression "vas-y quand même".
- **Fin d'orchestration (succès, abandon ou annulation)** : vider le graphe (`pipeline_graph` avec une liste vide) — sinon un `worker` lancé plus tard dans la session sera refusé sur des tâches périmées.
