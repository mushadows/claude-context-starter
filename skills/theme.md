---
description: "Crée ou met à jour un thème animé (mod) pour l'app desktop Claude, à partir d'une description"
---
# /theme — Thème animé pour l'app desktop Claude (de A à Z)

Transforme une description libre (« une forêt d'automne en pixel art où Claude est un renard bibliothécaire »)
en un **mod Claude Code** : couleurs de l'app + scène animée derrière la conversation, où Claude et ses
sous-agents bougent selon ce qu'ils font. Le mod de référence, testé et en production, est
`$CTX/mods/nuit-bleue/` (`CTX` = dossier du repo context, `cat ~/.claude/context-dir`) : s'en servir comme modèle de code, pas le réécrire de mémoire.

**Arguments :** `$ARGUMENTS`
- `<description>` → nouveau thème (mode **création**)
- `maj [nom]` → resynchronise un thème existant avec les skills, agents et outils actuels (mode **mise à jour**, `nuit-bleue` par défaut)

---

## Règles communes (les deux modes)

1. **Charger le skill `plugin-authoring` d'abord** (outil Skill) : il donne le chemin des types de ce build,
   les règles du moteur, et lance le rechargement à chaud. Lire `look.md` qu'il cite pour `$.theme.set`.
2. Lire `nuit-bleue` avant d'écrire quoi que ce soit : `hooks/register.tsx`, `world.ts`, `scene.ts`,
   `art.ts`, `skills.ts`, `types/index.d.ts`, `test/world.test.ts`.
3. Langue : commentaires de code en anglais (comme nuit-bleue), échanges avec l'utilisateur en français.
4. Commit/push du repo context : selon les règles d.autonomie de `core.md`.

---

## Mode création

### Phase 0 — Brief (une seule question groupée)
À partir de la description, proposer en ≤ 8 lignes, puis attendre le feu vert :
- nom du mod (kebab-case) et ambiance (palette de 5-6 teintes, jour/nuit, style : pixel art, flat, néon…) ;
- le décor (un lieu, 3 plans : ciel, fond, sol) et **où se trouvent les postes** : lecture, écriture/réflexion,
  recherche, terminal, MCP, web — chacun un objet du décor (bureau, établi, radio, télescope…) ;
- la jauge de contexte (lune, sablier, bougie, niveau d'eau…) et la position du tableau (% + label) ;
- ce qui est hors scope pour cette première version.

Ne pas demander ce qui a un défaut évident (taille, surfaces, emplacement du dossier).

### Phase 1 — Squelette (copier la structure de nuit-bleue)
Dossier : `$CTX/mods/<nom>/` (sans repo context : le dossier de mods que
`plugin-authoring` indique). Fichiers, chacun avec un seul rôle :

| Fichier | Rôle |
|---|---|
| `.claude-plugin/plugin.json` | nom, version, description, `"types": "./types/index.d.ts"` |
| `hooks/hooks.json` | `{ "modules": ["./register.tsx"] }` |
| `types/index.d.ts` | `World` et ses types, déclarés dans `PluginState` sous le nom du mod |
| `hooks/world.ts` | état pur : stations, marche, tours, agents, skills, pipeline (testable sans moteur) |
| `hooks/art.ts` | décor statique, palette `PAL`, calculé une seule fois |
| `hooks/scene.ts` | couche vivante : Claude, jauge, tableau, postes actifs, agents ; `renderNight` + `describeNight` |
| `hooks/skills.ts` | une animation par famille de skills + constellation du pipeline |
| `hooks/pixel.ts`, `make-colors.js/.d.ts` | outils de dessin et couleurs de l'app : copier de nuit-bleue |
| `hooks/register.tsx` | branchement des hooks, file d'attente des changements, horloge 1 s |
| `test/world.test.ts` | logique + taille du SVG + collisions de classes |
| `.gitignore` | `.claude-plugin/types/` |

### Phase 2 — Décor responsive
- SVG `viewBox` serré sur la scène utile, `preserveAspectRatio="xMidYMid meet" overflow="visible"`, fond = teinte
  du ciel, et **décor prolongé au-delà du cadre** (`PAD_X≈140`, `PAD_Y≈60`) : rien n'est coupé sur un écran
  ultrawide ni sur un portable.
- Le centre de l'écran est sous la conversation : poser ce qui compte (cabane, tableau, constellation) sur
  les côtés.
- Formes organiques : piles de blocs qui se chevauchent + masse de fond (jamais de trous), un peu de
  végétation, rester minimaliste.

### Phase 3 — Couche vivante
- Claude marche vers le poste de chaque outil (`actOf`), avec demi-tour en cours de route ; outils internes
  ignorés (`ToolSearch`, `advisor`, `mcp__ccd_*`, `mcp__orchestre-guard__*`, `mcp__plugin-authoring__*`).
- Début de tour → réflexion ; fin de tour → repos ; 3 min d'inactivité → sommeil ; compaction → effet sur la
  jauge puis remise à ~15 % ; `git commit`/`git push` → événement visuel (étoile filante…).
- Contexte relu toutes les 3 s pendant un tour, 15 s sinon, mesuré contre la fenêtre de compaction.

### Phase 4 — Sous-agents (`agent.spawn`, `turn.complete` avec `agentId`, `agent.report`)
Un look par type (`kindOf`) : un chapeau + un accessoire au repos + un accessoire par poste. Types à couvrir
au minimum : chaque fichier de `$CTX/agents/` + `Explore`, `Plan`, `general-purpose`, `fork`,
`web-fetch`, `claude-code-guide`. Max 6 à l'écran, entrée par un côté, retour au poste puis départ.

### Phase 5 — Skills (`skill.prompt`)
Lister `$CTX/skills/*.md` et les skills de plugins actifs, les regrouper en familles (`skillKind`,
regex sur le nom sans préfixe `plugin:`) et donner **une animation par famille** dans le décor (voir le
tableau de nuit-bleue : refresh, today, bilan, deploy, infra, security, finance, prof, orchestre, autre).
L'animation dure jusqu'à 15 s après la fin du tour ; le tableau affiche le nom du skill.

### Phase 6 — Pipeline `/orchestre`
Trois hooks `tool.call` à matcher **littéral** sur `mcp__orchestre-guard__pipeline_graph|_start|_done`, lus
après `await next(e)`, ignorés si le résultat a `deny` ou `isError`. Rendu : une forme par tâche (à faire /
en cours / faite), colonnes par profondeur de dépendances, liens entre tâches ; tableau `faites/total`.

### Phase 7 — Vérifier
1. `claude plugin validate <dossier>`, `tsc -p <dossier>`, `claude plugin test <dossier>` : tout vert.
2. Aperçu hors app : script `node --experimental-strip-types` qui appelle `renderNight` sur des états
   choisis (chaque pose, équipe complète, chaque skill, pipeline) et écrit des pages HTML **< 200 Ko chacune**
   dans le dossier de session, ouvertes dans le navigateur intégré (`file://`) ; zoom via `document.body.style.zoom`.
3. En vrai : faire jouer chaque événement dans la session (Read, Edit, Grep, Bash, un MCP, un web, un
   sous-agent, un skill, un petit graphe `pipeline_graph` puis `pipeline_done`, puis vider le graphe) et
   demander à l'utilisateur ce qu'il voit. Itérer sur ses retours visuels.

### Phase 8 — Intégrer
- `install.sh` : ajouter le nom du mod à la liste `MODS` (il l'inscrit dans `env.CLAUDE_CODE_PLUGIN_DIRS` de
  `settings.json`, séparateur de la plateforme). Un seul thème actif à la fois : retirer l'ancien.
- `README.md` (arbo `mods/`), `etat/<nom>.md` (état + idées).
- `bash "$CTX/install.sh" --quiet`, puis vérifier `jq .env.CLAUDE_CODE_PLUGIN_DIRS ~/.claude/settings.json`.
- Le mod se charge à la **session suivante**. Proposer commit + push.
- Une fois que l'utilisateur l'a vu tourner : proposer une fois, en une ligne, de le partager (dépôt GitHub).

---

## Mode mise à jour (`/theme maj [nom]`)

À lancer après toute création ou modification de skill, d'agent, d'outil MCP maison ou de procédure
(règle dans `core.md`). Diff à faire, puis tests :

| Source | Où le refléter dans le mod |
|---|---|
| `skills/*.md` (nom) | `skillKind` dans `world.ts` : le skill tombe-t-il dans la bonne famille ? Sinon ajuster la regex ou créer une famille (type `SkillKind`, animation dans `skills.ts`, test) |
| `agents/*.md` (nom) | `kindOf` dans `world.ts` + `HAT` / `IDLE_GEAR` dans `scene.ts` si nouveau type |
| nouvel outil (MCP maison, nouvel outil natif) | `actOf` / `IGNORED` dans `world.ts` |
| nouvel outil d'orchestre-guard | hooks `tool.call` littéraux dans `register.tsx` |
| nouveau champ de `World` | changer le tag `shape` de l'atome (`world-N` → `world-N+1`) |

Pour vérifier la correspondance des skills :
```bash
cd "$CTX/mods/<nom>" && for s in ../../skills/*.md; do n=$(basename "$s" .md); \
  node --experimental-strip-types -e "import('./hooks/world.ts').then(m=>console.log('$n', m.skillKind('$n')))"; done
```
Tout skill classé `other` alors qu'une famille lui irait → corriger. Ajouter le nom au test des familles.
Finir par `claude plugin test` + `claude plugin validate`, puis proposer commit + push.

---

## Pièges connus (tous rencontrés sur nuit-bleue)

- **Taille** : la source du `<Svg>` est limitée à 131 072 caractères. Viser < 100 k avec équipe complète +
  skill. Leviers : un `path` par classe de couleur, `<use href>` pour les formes répétées (définies une fois),
  keyframes CSS inline, chemins en escalier pour les crêtes.
- **Classes CSS** : une classe de couleur ne doit jamais porter le nom d'une classe d'animation (test dédié).
- **Ordre de peinture** : des objets qui se chevauchent avec la même classe perdent leur profondeur → un
  groupe (ou une `<use>`) par objet.
- **Animations** : garder la phase entre deux rendus avec `animation-delay: -(since % durée)ms`.
- **Validateur** : deux `tool.call` sans matcher sont refusés ; un matcher doit être un littéral (sinon
  `tool=?`) ; `$` ne se passe qu'à des fonctions de premier niveau du module.
- **Après `next(e)`** : le code du hook ne doit jamais lever (le `.catch(… next(e))` relancerait l'outil) →
  try/catch autour de tout traitement post-appel.
- `agent.report` n'est pas levé pour les agents de workflow : utiliser aussi `turn.complete` avec `agentId`.
- `pipeline_start` est réservé aux sous-agents : en démo depuis l'agent principal, n'utiliser que `pipeline_done`.
- Le navigateur intégré refuse les pages HTML trop lourdes (~770 k refusé) : découper.
- `CLAUDE_CODE_PLUGIN_DIRS` : `~` accepté, séparateur de la plateforme, lu au démarrage de session.

---

## Évolutions envisagées (pas encore faites)

- Variantes selon l'**heure** (aube, jour, crépuscule, nuit) et la **saison** (neige, feuilles, lucioles d'été) :
  `$.clock.now()` est déjà lu à chaque rendu ; garder le décor statique précalculé par variante pour rester
  sous la limite de taille.
- Ambiance sonore légère (`$.audio.play` sur quelques événements), désactivable.
- Plusieurs thèmes installés, choix via une commande `/theme-switch`.
