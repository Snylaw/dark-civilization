# Dark Civilization

Stratégie 1v1 dans le navigateur, inspirée des jeux d'« âges » : fais évoluer ta lignée à travers
**cinq âges du folklore**, choisis ton peuple à chaque âge et détruis la base adverse.

| Âge | Peuple A | Peuple B |
|---|---|---|
| I · Terriers | **Gobelins** : Gobelin, Frondeur kobold, Troll des cavernes | **Korrigans** : Korrigan, Feu follet, Menhir vivant |
| II · Forges | **Nains** : Hache-nain, Arbalétrier, Golem runique | **Orcs** : Écorcheur orc, Chaman des os, Ogre |
| III · Sylves | **Elfes** : Lame sylvestre, Archère de lune, Gardien sylvain | **Bêtes d'Arcadie** : Satyre, Centaure, Minotaure |
| IV · Cryptes | **Vampires** : Goule, Comtesse sanglante, Loup-garou | **Sabbat** : Diablotin, Sorcière, Bouc du Sabbat |
| V · Mythe | **Dragons & Spectres** : Chevalier spectral, Liche, Dragon ancien | **Yōkai** : Oni, Kitsune, Gashadokuro |

Chaque créature a 2 à 4 pouvoirs issus de son mythe (et de la fiction moderne). Dans chaque peuple, les
trois créatures forment un pierre-feuille-ciseaux (mêlée > tir > colosse > mêlée), et des contres
traversent les âges : armure, feu contre la régénération, magie contre les spectres, argent contre les
loups-garous, brise-armure, malédictions…

## Mécaniques

- **Lignée à embranchements** : au début, puis à chaque évolution, choix entre deux peuples.
- **Héritier** : un héros par joueur, qui grandit à chaque âge. Clic droit pour le diriger, `H` pour qu'il
  suive l'armée. Deux sorts : *Cri de ralliement* (`F`) et *Frappe ancestrale* (`G`). Il renaît après 25 s.
- **Postures** : Charger (`C`), Tenir la ligne (`V`), Se replier sous les tourelles (`B`).
- **Sanctuaires** : trois autels à capturer. Ils rapportent or, expérience et vision.
- **Crépuscule** : après 20 min, chaque sanctuaire tenu draine la citadelle adverse. C'est ce qui empêche
  les sièges sans fin.
- **Brouillard de guerre** : on ne voit que ce que voient sa base, ses créatures, son héros et ses
  sanctuaires. L'âge ennemi reste inconnu tant qu'aucune de ses créatures n'a été vue.
- **Rituel de lignée** (renforce les futures recrues), **tourelles** (3 emplacements) et **pouvoir d'âge**.

## Multijoueur

- **Partie classée** : Elo (départ 1200, K=40 pendant les 10 parties de placement, puis K=32).
  - Le matchmaking cherche un adversaire à ±100 Elo. La fenêtre s'élargit jusqu'à ±400 à 30 s d'attente, puis tous niveaux après 90 s.
  - Les deux clients déclarent le résultat ; il n'est compté que s'ils concordent. Quitter une partie en cours compte comme un abandon.
  - **Saisons de deux mois** : elles commencent le 1er janvier, mars, mai, juillet, septembre et novembre. Chaque nouvelle saison applique une réinitialisation douce vers 1200 et archive l'historique.
  - Paliers : Ombre, Gobelin (900+), Nain (1100+), Elfe (1300+), Vampire (1500+), Dragon (1700+).
  - Classement : top 50 de la saison et position du joueur.
- **Partie rapide** et **salon privé** (code à 5 caractères) : non classés.
- **Identité** : un pseudo et un jeton aléatoire stockés dans le navigateur. Le serveur garde le classement dans
  `data/ranked.json` (chemin modifiable avec `RANKED_FILE`).

### Anti-triche

Le serveur simule lui-même chaque partie en ligne ; les navigateurs n'envoient que des ordres.
- Chaque ordre est revalidé (types, coût, cooldowns) et limité à 25 par seconde.
- Chaque joueur reçoit un instantané filtré par **son** brouillard : les unités cachées, l'or, l'XP, la file
  de recrutement et le choix de peuple adverses ne quittent jamais le serveur.
- Le résultat classé vient de la simulation du serveur ; quitter ou perdre la connexion vaut abandon.
- Deux comptes du même réseau ne peuvent pas s'affronter en classé, et un réseau ne peut créer que 6
  identités par heure.

Test de bout en bout (serveur lancé) : `npm run test:cheat`.

## Lancer

```bash
npm install
npm run dev        # jeu sur http://localhost:5173 + serveur multijoueur sur :8787
```

Production (un seul process sert le jeu, le WebSocket et le classement) :

```bash
npm run build
npm start          # http://localhost:8787  (PORT configurable)
```

## Déploiement

Le jeu (statique) va sur **Vercel** ; le serveur de jeu doit tourner sur un hébergeur de process Node
permanent (Railway, Render, Fly.io…), car une partie dure ~17 min et garde son état en mémoire.

Variables : voir `.env.example`.
- Vercel : `VITE_GAME_SERVER=wss://<serveur>/ws`.
- Serveur : `RANKED_FILE` sur un volume persistant, `ALLOWED_ORIGINS=https://<jeu>.vercel.app`.

## Commandes

| Touche | Action |
|---|---|
| `1` `2` `3` | recruter (et choisir un peuple quand le choix est ouvert) |
| `T` | tourelle |
| `R` | rituel |
| `E` | évoluer (ouvre le choix du peuple) |
| `Espace` | pouvoir d'âge |
| `C` `V` `B` | postures |
| `F` `G` | sorts du héros |
| clic droit | diriger le héros |
| `H` | rappeler le héros |
| `X` | annuler le dernier recrutement |
| `A`/`D`, molette ou glisser | caméra |
| `Échap` | pause |

## Architecture

```
src/game/data.ts       âges, peuples, unités, héros, sanctuaires, équilibrage
src/game/sim.ts        simulation déterministe à pas fixe (30 Hz), sérialisable ; vision
src/game/ai.ts         IA (Facile / Normal / Cauchemar) : peuples, postures, héros, sorts
src/render/            art procédural, ciel, parallaxe, brouillard, sanctuaires, effets
src/audio.ts           sons et ambiances procéduraux (WebAudio)
src/rank.ts            Elo, paliers, saisons (partagé client/serveur)
src/net.ts + server/   serveur de jeu autoritaire (match.ts), matchmaking classé, classement
scripts/balance.ts     parties IA contre IA headless (taux de victoire par peuple)
scripts/matchups.ts    duels à or égal : triangles internes et peuple contre peuple
```
