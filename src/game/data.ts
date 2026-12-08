// ─────────────────────────────────────────────────────────────
//  Dark Civilization — game data
//  Five ages, each one a folklore people.
// ─────────────────────────────────────────────────────────────

export type UnitKind = 'melee' | 'ranged' | 'heavy';
export type ProjKind =
  | 'stone' | 'bolt' | 'arrow' | 'blood' | 'soul' | 'fire'
  | 'rock' | 'rune' | 'star' | 'bat' | 'meteor' | 'wisp' | 'hex' | 'foxfire';

export type HeadStyle =
  | 'goblin' | 'kobold' | 'troll' | 'dwarf' | 'dwarfHood' | 'golem'
  | 'elf' | 'elfHood' | 'tree' | 'ghoul' | 'vampire' | 'wolf'
  | 'knight' | 'lich' | 'skull'
  | 'korrigan' | 'menhir' | 'orc' | 'ogre' | 'satyr' | 'bull' | 'imp' | 'witch' | 'goat'
  | 'oni' | 'fox' | 'giantSkull' | 'crown';

export type Weapon =
  | 'club' | 'sling' | 'bigClub' | 'axe' | 'crossbow' | 'fists'
  | 'sword' | 'bow' | 'branch' | 'claws' | 'staffBlood' | 'lance' | 'staffSoul' | 'none'
  | 'sickle' | 'staffHex' | 'kanabo';

export interface Rig {
  h: number;        // total height
  bulk: number;     // shoulder width
  hunch: number;    // forward lean (radians)
  head: HeadStyle;
  weapon: Weapon;
  cape?: boolean;
  tail?: boolean;
  wings?: boolean;
  stride?: number;  // walk swing amplitude
  tails?: number;   // kitsune
}

export type AbilityId =
  | 'pickpocket' | 'horde' | 'slowShot' | 'elusive' | 'regen' | 'sunstone'
  | 'armor' | 'stubborn' | 'pierce' | 'silver' | 'unstoppable' | 'clay'
  | 'dodge' | 'firstStrike' | 'elfshot' | 'pin' | 'roots' | 'bark'
  | 'devour' | 'paralyze' | 'lifesteal' | 'bleed' | 'frenzy' | 'silverBane'
  | 'ethereal' | 'charge' | 'shield' | 'hunter' | 'raise' | 'phylactery' | 'burn' | 'hoard' | 'fear' | 'undead'
  | 'ronde' | 'lure' | 'standingStone' | 'bloodlust' | 'sunder' | 'mend' | 'hex' | 'stomp'
  | 'panic' | 'kite' | 'volley' | 'gore' | 'sulfur' | 'explode' | 'curse' | 'toad' | 'sabbath'
  | 'illusion' | 'grasp' | 'bonepile' | 'hero';

export interface AbilityDef { name: string; desc: string; tag: 'passif' | 'impact' | 'mort' | 'faiblesse' | 'aura' }

/** Projectile kinds that count as magic (ignore dodge & ethereal). */
export const MAGIC: ReadonlySet<string> = new Set(['soul', 'blood', 'fire', 'rune', 'star', 'meteor', 'bat', 'wisp', 'hex', 'foxfire', 'sulfur']);
/** Projectile kinds that count as fire (stop regeneration, burn bark). */
export const FIRE: ReadonlySet<string> = new Set(['fire', 'meteor', 'rune', 'foxfire', 'sulfur']);

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  pickpocket: { name: 'Chapardage', tag: 'impact', desc: 'Chaque coup vole 3 or à l’adversaire.' },
  horde: { name: 'Horde', tag: 'aura', desc: '+10 % de dégâts par gobelin proche (max +50 %).' },
  slowShot: { name: 'Caillou vicieux', tag: 'impact', desc: 'Ralentit la cible de 40 % pendant 1,5 s.' },
  elusive: { name: 'Esprit des mines', tag: 'passif', desc: '20 % de chances d’esquiver une attaque physique.' },
  regen: { name: 'Régénération', tag: 'passif', desc: 'Régénère ses PV en continu. Le feu et le saignement l’en empêchent.' },
  sunstone: { name: 'Pétrification', tag: 'passif', desc: 'Sous 30 % de PV, se change en pierre 3 s : invulnérable mais inerte. Une fois.' },
  armor: { name: 'Armure', tag: 'passif', desc: 'Réduit les dégâts de chaque coup d’une valeur fixe. Excellent contre les petites frappes.' },
  shield: { name: 'Bouclier de forge', tag: 'passif', desc: 'Réduit de 45 % les dégâts des projectiles.' },
  hunter: { name: 'Chasse sauvage', tag: 'impact', desc: 'Dégâts ×2,5 contre les créatures à distance.' },
  stubborn: { name: 'Tête de mule', tag: 'passif', desc: 'Insensible aux ralentissements et aux entraves.' },
  pierce: { name: 'Carreau perforant', tag: 'impact', desc: 'Ignore l’armure et traverse : 50 % des dégâts à l’ennemi suivant.' },
  silver: { name: 'Pointes d’argent', tag: 'impact', desc: 'Dégâts ×2,5 contre les loups-garous.' },
  unstoppable: { name: 'Inarrêtable', tag: 'passif', desc: 'Insensible aux ralentissements, entraves, étourdissements et à la peur.' },
  clay: { name: 'Emet → Met', tag: 'mort', desc: 'À sa mort, s’effondre en argile qui ralentit les ennemis 4 s.' },
  dodge: { name: 'Grâce elfique', tag: 'passif', desc: '30 % de chances d’esquiver une attaque physique.' },
  firstStrike: { name: 'Première lame', tag: 'impact', desc: 'Le premier coup porté à chaque nouvelle cible inflige double dégâts.' },
  elfshot: { name: 'Trait d’elfe', tag: 'impact', desc: 'La flèche rend malade : 50 % de dégâts en plus sur 4 s.' },
  pin: { name: 'Clouage', tag: 'impact', desc: '20 % de chances d’immobiliser la cible 1 s.' },
  roots: { name: 'Racines', tag: 'impact', desc: 'Tous les ennemis frappés sont immobilisés 1,2 s.' },
  bark: { name: 'Écorce', tag: 'faiblesse', desc: 'Armure épaisse, mais subit +60 % de dégâts de feu.' },
  devour: { name: 'Charognard', tag: 'passif', desc: 'Chaque mort à proximité lui rend 15 % de ses PV.' },
  paralyze: { name: 'Griffes paralysantes', tag: 'impact', desc: '20 % de chances d’étourdir la cible 1 s.' },
  lifesteal: { name: 'Soif de sang', tag: 'impact', desc: 'Se soigne de 40 % des dégâts infligés.' },
  bleed: { name: 'Hémorragie', tag: 'impact', desc: 'Fait saigner sur 3 s (plus la cible est grande, plus elle saigne) et bloque la régénération.' },
  frenzy: { name: 'Frénésie', tag: 'passif', desc: 'Plus il est blessé, plus il frappe fort et vite (jusqu’à +70 %).' },
  silverBane: { name: 'Malédiction de l’argent', tag: 'faiblesse', desc: 'Subit ×2,5 dégâts des pointes d’argent.' },
  ethereal: { name: 'Éthéré', tag: 'passif', desc: '40 % des attaques physiques le traversent. La magie le touche toujours.' },
  charge: { name: 'Charge', tag: 'impact', desc: 'Le premier coup après avoir marché inflige ×2,5 dégâts.' },
  raise: { name: 'Nécromancie', tag: 'mort', desc: 'Relève les ennemis tombés près d’elle en squelettes (toutes les 8 s).' },
  phylactery: { name: 'Phylactère', tag: 'mort', desc: 'La première fois qu’elle meurt, renaît à la base avec la moitié de ses PV.' },
  burn: { name: 'Terre brûlée', tag: 'impact', desc: 'Son souffle embrase le sol pendant 3 s.' },
  hoard: { name: 'Trésor', tag: 'aura', desc: 'Tant qu’au moins un dragon vit, rapporte +6 or par seconde (non cumulable).' },
  fear: { name: 'Terreur', tag: 'aura', desc: 'Les ennemis proches infligent 25 % de dégâts en moins.' },
  undead: { name: 'Mort-vivant', tag: 'passif', desc: 'Relevé par une liche. Ne coûte rien, ne rapporte presque rien.' },
  ronde: { name: 'Ronde des korrigans', tag: 'impact', desc: '15 % de chances d’entraîner la cible dans une danse sans fin : étourdie 1 s.' },
  lure: { name: 'Égarement', tag: 'impact', desc: 'La cible, égarée, inflige 30 % de dégâts en moins pendant 3 s.' },
  standingStone: { name: 'Pierre levée', tag: 'passif', desc: '+50 % de dégâts et armure doublée près d’un sanctuaire allié.' },
  bloodlust: { name: 'Soif de carnage', tag: 'passif', desc: 'Chaque victime lui donne +50 % de dégâts pendant 5 s.' },
  sunder: { name: 'Fendoir', tag: 'impact', desc: 'Brise l’armure : la cible perd la moitié de son armure 5 s.' },
  mend: { name: 'Totem de soin', tag: 'impact', desc: 'Chaque sort soigne l’allié le plus blessé à portée (30 % des dégâts).' },
  hex: { name: 'Mauvais œil', tag: 'impact', desc: 'La cible inflige 30 % de dégâts en moins pendant 3 s.' },
  stomp: { name: 'Piétinement', tag: 'impact', desc: 'Ses coups étourdissent 0,6 s les créatures de mêlée et de tir.' },
  panic: { name: 'Flûte de Pan', tag: 'impact', desc: '20 % de chances de semer la panique : la cible fuit 1,5 s.' },
  kite: { name: 'Harceleur', tag: 'passif', desc: 'Recule d’un bond quand un ennemi l’atteint au corps à corps (toutes les 6 s).' },
  volley: { name: 'Volée', tag: 'impact', desc: 'Chaque tir touche aussi un second ennemi (60 % des dégâts).' },
  gore: { name: 'Encornement', tag: 'impact', desc: 'Projette la cible en arrière et l’étourdit 0,5 s.' },
  sulfur: { name: 'Griffes de soufre', tag: 'impact', desc: 'Ses coups sont du feu : ils bloquent la régénération et brûlent l’écorce.' },
  explode: { name: 'Pacte rompu', tag: 'mort', desc: 'À sa mort, explose en soufre autour de lui.' },
  curse: { name: 'Malédiction', tag: 'impact', desc: 'La cible subit 30 % de dégâts en plus pendant 4 s.' },
  toad: { name: 'Crapaud !', tag: 'impact', desc: '12 % de chances de changer la cible en crapaud 2 s : elle ne peut plus attaquer.' },
  sabbath: { name: 'Sabbat', tag: 'aura', desc: 'Les alliés proches régénèrent 2 % de leurs PV par seconde.' },
  illusion: { name: 'Illusion', tag: 'passif', desc: '25 % de chances d’esquiver n’importe quelle attaque, même magique.' },
  grasp: { name: 'Étreinte d’os', tag: 'impact', desc: 'Saisit sa cible : immobilisée 2 s (sauf les inarrêtables).' },
  bonepile: { name: 'Ossuaire', tag: 'mort', desc: 'À sa mort, se disloque en trois squelettes.' },
  hero: { name: 'Héritier', tag: 'passif', desc: 'Unique. Tu le diriges toi-même. Renaît 25 s après sa mort.' },
};

export interface UnitDef {
  id: string;
  age: number;
  name: string;
  kind: UnitKind;
  cost: number;
  hp: number;
  dmg: number;
  range: number;    // attack reach in world px (beyond contact)
  rate: number;     // seconds between attacks
  speed: number;    // px / s
  train: number;    // seconds
  width: number;
  splash?: number;
  projectile?: ProjKind;
  rig: Rig | 'dragon' | 'wisp' | 'centaur';
  people?: 0 | 1;   // which people of the age (default 0)
  desc: string;
  abilities: AbilityId[];
  armor?: number;
  hidden?: boolean; // not trainable
}

export interface TurretDef {
  name: string;
  cost: number;
  dmg: number;
  rate: number;
  range: number;
  projectile: ProjKind;
  splash?: number;
}

export interface Palette {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  moon: string;
  glow: string;
  far: string;
  mid: string;
  near: string;
  ground: string;
  fog: string;
  rim: string;
  accent: string;
}

export interface PeopleDef { name: string; tagline: string; style: string }

export interface AgeDef {
  numeral: string;
  name: string;
  people: string;
  peoples: [PeopleDef, PeopleDef];
  tagline: string;
  xpToNext: number; // cumulative XP required to leave this age
  baseHp: number;
  particle: 'firefly' | 'ember' | 'spore' | 'ash' | 'void';
  palette: Palette;
  special: { name: string; desc: string; dmg: number; count: number; radius: number; proj: ProjKind };
  turret: TurretDef;
}

export const WORLD_W = 2600;
export const BASE_FRONT = [210, WORLD_W - 210] as const;
export const SLOT_COSTS = [0, 1200, 4000];
export const SPECIAL_COOLDOWN = 50;
export const QUEUE_MAX = 5;
export const PASSIVE_INCOME = 2.2; // gold / s
export const START_GOLD = 175;
export const RITUAL_MAX = 30;
export const RITUAL_BONUS = 0.12;
export const ritualCost = (lvl: number) => Math.round(400 * Math.pow(1.22, lvl) / 10) * 10;

// ── Sanctuaries, hero, stances ──
export const SHRINES = [Math.round(WORLD_W * 0.31), Math.round(WORLD_W * 0.5), Math.round(WORLD_W * 0.69)];
export const SHRINE_RADIUS = 90;
export const SHRINE_CAPTURE = 7; // seconds to flip a neutral shrine
export const SHRINE_GOLD = [0.8, 1.3, 0.8]; // per second, × (1 + age·0.6)
export const SHRINE_XP = [0.0006, 0.001, 0.0006]; // fraction of the current age's XP goal, per second
export const HERO_RESPAWN = 25;
export const HERO_SPELLS = [
  { name: 'Cri de ralliement', key: 'F', cd: 30, desc: 'Les alliés proches récupèrent 20 % de leurs PV et frappent 35 % plus fort pendant 6 s.' },
  { name: 'Frappe ancestrale', key: 'G', cd: 20, desc: 'Un coup qui fend la terre : lourds dégâts autour du héros et étourdissement 1,5 s.' },
] as const;
export const heroScale = (age: number) => Math.pow(2.0, age);
export type Stance = 0 | 1 | 2; // charger, tenir, repli
export const STANCES = [
  { name: 'Charger', key: 'C', desc: 'Tes créatures avancent et attaquent tout ce qu’elles croisent.' },
  { name: 'Tenir', key: 'V', desc: 'Tes créatures tiennent la ligne actuelle et laissent l’ennemi venir.' },
  { name: 'Repli', key: 'B', desc: 'Tes créatures reculent sous la protection des tourelles.' },
] as const;
export const VISION = { base: 520, unit: 300, hero: 380, shrine: 260 };
export const PEOPLE_PICK_TIME = 20; // seconds to choose the first people
/** Crépuscule des âges: past this time, each held sanctuary drains the enemy citadel and siege damage grows. */
export const DUSK_T = 20 * 60;
export const DUSK_DRAIN = 0.0012; // fraction of the enemy base max HP per second, per held sanctuary (grows over time)
export const duskDrain = (t: number) => (t > DUSK_T ? DUSK_DRAIN * (1 + (t - DUSK_T) / 300) : 0);
export const duskBase = (t: number) => (t > DUSK_T ? 1 + ((t - DUSK_T) / 60) * 0.3 : 1);

export const AGES: AgeDef[] = [
  {
    numeral: 'I',
    name: 'Âge des Terriers',
    people: 'Gobelins',
    peoples: [
      { name: 'Gobelins', tagline: 'Nombreux, voleurs, affamés.', style: 'Horde & chapardage' },
      { name: 'Korrigans', tagline: 'Ils dansent. Toi aussi, bientôt.', style: 'Fées bretonnes, contrôle & sanctuaires' },
    ],
    tagline: 'Sous la racine, la faim.',
    xpToNext: 1500,
    baseHp: 600,
    particle: 'firefly',
    palette: {
      skyTop: '#05110f', skyMid: '#0f2a24', skyLow: '#3d5a3a',
      moon: '#e9f2c9', glow: 'rgba(196,230,140,0.35)',
      far: '#1b3530', mid: '#11221f', near: '#0a1513', ground: '#060c0b',
      fog: 'rgba(120,170,130,0.10)', rim: '#9fd38a', accent: '#c8f27a',
    },
    special: { name: 'Éboulement', desc: 'La montagne déverse ses pierres sur l’ennemi.', dmg: 70, count: 22, radius: 60, proj: 'rock' },
    turret: { name: 'Fronde-totem', cost: 140, dmg: 14, rate: 1.1, range: 330, projectile: 'stone' },
  },
  {
    numeral: 'II',
    name: 'Âge des Forges',
    people: 'Nains',
    peoples: [
      { name: 'Nains', tagline: 'Le fer se souvient.', style: 'Armures & carreaux perforants' },
      { name: 'Orcs', tagline: 'Le sang appelle le sang.', style: 'Brutalité, brise-armure & chamans' },
    ],
    tagline: 'Le fer se souvient de chaque coup.',
    xpToNext: 5600,
    baseHp: 1300,
    particle: 'ember',
    palette: {
      skyTop: '#0d0604', skyMid: '#2e1208', skyLow: '#8a3a12',
      moon: '#ffd9a0', glow: 'rgba(255,140,60,0.35)',
      far: '#3a1a10', mid: '#22100a', near: '#140906', ground: '#0a0504',
      fog: 'rgba(255,120,60,0.08)', rim: '#ffb36b', accent: '#ff9a3c',
    },
    special: { name: 'Salve runique', desc: 'Des runes incandescentes explosent en chaîne.', dmg: 150, count: 24, radius: 70, proj: 'rune' },
    turret: { name: 'Baliste de Khaz', cost: 420, dmg: 36, rate: 1.2, range: 360, projectile: 'bolt', splash: 30 },
  },
  {
    numeral: 'III',
    name: 'Âge des Sylves',
    people: 'Elfes',
    peoples: [
      { name: 'Elfes', tagline: 'La forêt chante, et tue.', style: 'Esquive, poison & racines' },
      { name: 'Bêtes d’Arcadie', tagline: 'Les dieux ont des bêtes.', style: 'Vitesse, panique & charges' },
    ],
    tagline: 'La forêt chante, et la forêt tue.',
    xpToNext: 15000,
    baseHp: 2400,
    particle: 'spore',
    palette: {
      skyTop: '#04061a', skyMid: '#141a45', skyLow: '#3c4f8a',
      moon: '#e6ecff', glow: 'rgba(150,180,255,0.35)',
      far: '#1c2552', mid: '#111838', near: '#0a0e24', ground: '#060816',
      fog: 'rgba(160,190,255,0.09)', rim: '#a8c4ff', accent: '#8ff0e0',
    },
    special: { name: 'Pluie d’étoiles', desc: 'Les étoiles tombent comme des flèches d’argent.', dmg: 300, count: 26, radius: 70, proj: 'star' },
    turret: { name: 'Œil du Sylvain', cost: 950, dmg: 70, rate: 0.9, range: 380, projectile: 'arrow' },
  },
  {
    numeral: 'IV',
    name: 'Âge des Cryptes',
    people: 'Vampires',
    peoples: [
      { name: 'Vampires', tagline: 'Le sang est une dette.', style: 'Vol de vie & frénésie' },
      { name: 'Sabbat', tagline: 'Minuit, la lune, le bouc.', style: 'Malédictions, soufre & métamorphoses' },
    ],
    tagline: 'Le sang est une dette éternelle.',
    xpToNext: 38000,
    baseHp: 4000,
    particle: 'ash',
    palette: {
      skyTop: '#0a0206', skyMid: '#2a0612', skyLow: '#6e1023',
      moon: '#ff6b6b', glow: 'rgba(255,40,70,0.38)',
      far: '#2c0a14', mid: '#1a050c', near: '#100308', ground: '#080104',
      fog: 'rgba(200,60,90,0.09)', rim: '#ff7a8a', accent: '#ff3355',
    },
    special: { name: 'Nuée nocturne', desc: 'Mille chauves-souris dévorent les vivants.', dmg: 560, count: 30, radius: 75, proj: 'bat' },
    turret: { name: 'Gargouille', cost: 2100, dmg: 140, rate: 1.0, range: 390, projectile: 'blood', splash: 40 },
  },
  {
    numeral: 'V',
    name: 'Âge du Mythe',
    people: 'Dragons & Spectres',
    peoples: [
      { name: 'Dragons & Spectres', tagline: 'La légende redevient chair.', style: 'Feu, trésor & nécromancie' },
      { name: 'Yōkai', tagline: 'Cent démons défilent la nuit.', style: 'Illusions, kitsunebi & ossuaires' },
    ],
    tagline: 'Ce qui fut légende redevient chair.',
    xpToNext: Infinity,
    baseHp: 6500,
    particle: 'void',
    palette: {
      skyTop: '#010308', skyMid: '#06142a', skyLow: '#0f3a4a',
      moon: '#d9fff6', glow: 'rgba(90,255,220,0.30)',
      far: '#0c2430', mid: '#07151e', near: '#040b10', ground: '#020508',
      fog: 'rgba(80,220,200,0.08)', rim: '#7dfff0', accent: '#f6d27a',
    },
    special: { name: 'Chute des astres', desc: 'Le ciel se brise. Le monde brûle.', dmg: 1100, count: 32, radius: 90, proj: 'meteor' },
    turret: { name: 'Œil du Néant', cost: 4800, dmg: 280, rate: 1.0, range: 420, projectile: 'soul', splash: 50 },
  },
];

export const UNITS: UnitDef[] = [
  // ── I · Gobelins ──────────────────────────────
  {
    id: 'goblin', age: 0, name: 'Gobelin', kind: 'melee', cost: 15, hp: 60, dmg: 11, range: 6, rate: 0.9,
    speed: 58, train: 1.0, width: 22,
    rig: { h: 38, bulk: 12, hunch: 0.25, head: 'goblin', weapon: 'club', stride: 0.7 },
    desc: 'Petit, vicieux, toujours affamé. Il frappe en premier et réfléchit jamais.',
    abilities: ['pickpocket', 'horde'],
  },
  {
    id: 'kobold', age: 0, name: 'Frondeur kobold', kind: 'ranged', cost: 25, hp: 42, dmg: 9, range: 170, rate: 1.25,
    speed: 54, train: 1.4, width: 20, projectile: 'stone',
    rig: { h: 36, bulk: 10, hunch: 0.15, head: 'kobold', weapon: 'sling', tail: true, stride: 0.6 },
    desc: 'Rapide à la fronde, lent à la bravoure.',
    abilities: ['slowShot', 'elusive'],
  },
  {
    id: 'troll', age: 0, name: 'Troll des cavernes', kind: 'heavy', cost: 110, hp: 340, dmg: 38, range: 10, rate: 1.7,
    speed: 34, train: 3.5, width: 44, splash: 30,
    rig: { h: 74, bulk: 30, hunch: 0.35, head: 'troll', weapon: 'bigClub', stride: 0.45 },
    desc: 'Une montagne qui a appris à marcher — et à écraser.',
    abilities: ['regen', 'sunstone'],
  },
  // ── II · Nains ────────────────────────────────
  {
    id: 'axedwarf', age: 1, name: 'Hache-nain', kind: 'melee', cost: 45, hp: 170, dmg: 26, range: 6, rate: 1.0,
    speed: 48, train: 1.3, width: 26,
    rig: { h: 42, bulk: 18, hunch: 0.05, head: 'dwarf', weapon: 'axe', stride: 0.5 },
    desc: 'Taillé dans le granit, trempé dans la bière.',
    abilities: ['armor', 'shield', 'stubborn'], armor: 6,
  },
  {
    id: 'xbowdwarf', age: 1, name: 'Arbalétrier', kind: 'ranged', cost: 65, hp: 110, dmg: 22, range: 200, rate: 1.4,
    speed: 46, train: 1.8, width: 24, projectile: 'bolt',
    rig: { h: 41, bulk: 17, hunch: 0.0, head: 'dwarfHood', weapon: 'crossbow', stride: 0.5 },
    desc: 'Chaque carreau est gravé du nom de sa cible.',
    abilities: ['pierce', 'silver'],
  },
  {
    id: 'golem', age: 1, name: 'Golem runique', kind: 'heavy', cost: 280, hp: 880, dmg: 80, range: 10, rate: 1.8,
    speed: 30, train: 4.5, width: 52, splash: 35,
    rig: { h: 84, bulk: 36, hunch: 0.08, head: 'golem', weapon: 'fists', stride: 0.35 },
    desc: 'La pierre obéit aux runes. Les runes obéissent aux nains.',
    abilities: ['armor', 'unstoppable', 'clay'], armor: 12,
  },
  // ── III · Elfes ───────────────────────────────
  {
    id: 'blade', age: 2, name: 'Lame sylvestre', kind: 'melee', cost: 100, hp: 330, dmg: 54, range: 8, rate: 0.75,
    speed: 64, train: 1.6, width: 22,
    rig: { h: 56, bulk: 13, hunch: 0.05, head: 'elf', weapon: 'sword', cape: true, stride: 0.75 },
    desc: 'Danse entre les coups. Ne danse jamais deux fois.',
    abilities: ['dodge', 'firstStrike'],
  },
  {
    id: 'archer', age: 2, name: 'Archère de lune', kind: 'ranged', cost: 140, hp: 210, dmg: 46, range: 240, rate: 1.2,
    speed: 58, train: 2.0, width: 20, projectile: 'arrow',
    rig: { h: 54, bulk: 12, hunch: 0.0, head: 'elfHood', weapon: 'bow', cape: true, stride: 0.7 },
    desc: 'Sa flèche part avant que tu ne la voies. Elle arrive avant que tu ne la sentes.',
    abilities: ['elfshot', 'pin'],
  },
  {
    id: 'ent', age: 2, name: 'Gardien sylvain', kind: 'heavy', cost: 600, hp: 1900, dmg: 160, range: 14, rate: 2.0,
    speed: 26, train: 5.5, width: 60, splash: 45,
    rig: { h: 112, bulk: 34, hunch: 0.06, head: 'tree', weapon: 'branch', stride: 0.3 },
    desc: 'Mille ans de patience, une seconde de colère.',
    abilities: ['roots', 'bark'], armor: 10,
  },
  // ── IV · Vampires ─────────────────────────────
  {
    id: 'ghoul', age: 3, name: 'Goule', kind: 'melee', cost: 220, hp: 720, dmg: 110, range: 6, rate: 0.8,
    speed: 70, train: 1.8, width: 26,
    rig: { h: 50, bulk: 16, hunch: 0.55, head: 'ghoul', weapon: 'claws', stride: 0.8 },
    desc: 'Ce qui reste quand la faim survit à l’âme.',
    abilities: ['devour', 'paralyze'],
  },
  {
    id: 'bloodmage', age: 3, name: 'Comtesse sanglante', kind: 'ranged', cost: 330, hp: 470, dmg: 104, range: 230, rate: 1.3,
    speed: 52, train: 2.4, width: 22, projectile: 'blood',
    rig: { h: 60, bulk: 14, hunch: 0.0, head: 'vampire', weapon: 'staffBlood', cape: true, stride: 0.45 },
    desc: 'Elle ne lance pas de sorts. Elle rappelle ton sang à elle.',
    abilities: ['lifesteal', 'bleed'],
  },
  {
    id: 'werewolf', age: 3, name: 'Loup-garou', kind: 'heavy', cost: 1300, hp: 3500, dmg: 330, range: 10, rate: 0.95,
    speed: 50, train: 6, width: 58,
    rig: { h: 98, bulk: 30, hunch: 0.5, head: 'wolf', weapon: 'claws', tail: true, stride: 0.9 },
    desc: 'La lune ne le change pas. Elle le libère.',
    abilities: ['frenzy', 'regen', 'silverBane'],
  },
  // ── V · Mythe ─────────────────────────────────
  {
    id: 'wraith', age: 4, name: 'Chevalier spectral', kind: 'melee', cost: 480, hp: 1650, dmg: 230, range: 10, rate: 0.9,
    speed: 76, train: 2.0, width: 28,
    rig: { h: 66, bulk: 18, hunch: 0.05, head: 'knight', weapon: 'lance', cape: true, stride: 0.55 },
    desc: 'Son serment a survécu à sa chair.',
    abilities: ['ethereal', 'charge', 'hunter'],
  },
  {
    id: 'lich', age: 4, name: 'Liche', kind: 'ranged', cost: 700, hp: 980, dmg: 210, range: 260, rate: 1.3,
    speed: 48, train: 2.8, width: 24, projectile: 'soul',
    rig: { h: 64, bulk: 15, hunch: 0.12, head: 'lich', weapon: 'staffSoul', cape: true, stride: 0.4 },
    desc: 'Elle a troqué la mort contre l’éternité. Mauvais marché.',
    abilities: ['raise', 'phylactery'],
  },
  {
    id: 'dragon', age: 4, name: 'Dragon ancien', kind: 'heavy', cost: 2800, hp: 8600, dmg: 520, range: 90, rate: 1.6,
    speed: 40, train: 8, width: 110, splash: 90, projectile: 'fire',
    rig: 'dragon',
    desc: 'Le dernier mot de toute guerre.',
    abilities: ['burn', 'hoard', 'fear', 'armor'], armor: 20,
  },
  // ══ Second peoples ══════════════════════════════
  // ── I · Korrigans ─────────────────────────────
  {
    id: 'korrigan', age: 0, people: 1, name: 'Korrigan', kind: 'melee', cost: 16, hp: 52, dmg: 10, range: 6, rate: 0.8,
    speed: 64, train: 1.0, width: 18,
    rig: { h: 32, bulk: 10, hunch: 0.12, head: 'korrigan', weapon: 'sickle', stride: 0.85 },
    desc: 'Petit lutin des landes. Celui qui entre dans sa ronde danse jusqu’à l’aube — ou jusqu’à la mort.',
    abilities: ['ronde', 'elusive'],
  },
  {
    id: 'wisp', age: 0, people: 1, name: 'Feu follet', kind: 'ranged', cost: 30, hp: 31, dmg: 9, range: 180, rate: 1.3,
    speed: 56, train: 1.4, width: 18, projectile: 'wisp',
    rig: 'wisp',
    desc: 'Une lueur dans le marais. Ceux qui la suivent ne rentrent jamais.',
    abilities: ['lure', 'elusive'],
  },
  {
    id: 'menhir', age: 0, people: 1, name: 'Menhir vivant', kind: 'heavy', cost: 120, hp: 360, dmg: 34, range: 10, rate: 1.8,
    speed: 28, train: 3.6, width: 44, splash: 25,
    rig: { h: 76, bulk: 30, hunch: 0.0, head: 'menhir', weapon: 'fists', stride: 0.3 },
    desc: 'La nuit de Noël, dit-on, les pierres levées vont boire à la rivière. Ne te trouve pas sur leur chemin.',
    abilities: ['armor', 'standingStone'], armor: 4,
  },
  // ── II · Orcs ─────────────────────────────────
  {
    id: 'orc', age: 1, people: 1, name: 'Écorcheur orc', kind: 'melee', cost: 42, hp: 225, dmg: 28, range: 6, rate: 0.95,
    speed: 62, train: 1.3, width: 26,
    rig: { h: 48, bulk: 18, hunch: 0.22, head: 'orc', weapon: 'axe', stride: 0.6 },
    desc: 'Il ne connaît qu’une prière : le bruit d’une armure qui cède.',
    abilities: ['sunder', 'bloodlust'],
  },
  {
    id: 'shaman', age: 1, people: 1, name: 'Chaman des os', kind: 'ranged', cost: 66, hp: 95, dmg: 19, range: 180, rate: 1.4,
    speed: 46, train: 1.8, width: 22, projectile: 'hex',
    rig: { h: 46, bulk: 14, hunch: 0.25, head: 'orc', weapon: 'staffHex', cape: true, stride: 0.45 },
    desc: 'Il lit l’avenir dans les entrailles. L’avenir est toujours rouge.',
    abilities: ['mend', 'hex'],
  },
  {
    id: 'ogre', age: 1, people: 1, name: 'Ogre', kind: 'heavy', cost: 270, hp: 930, dmg: 82, range: 10, rate: 1.7,
    speed: 32, train: 4.5, width: 54, splash: 38,
    rig: { h: 88, bulk: 38, hunch: 0.3, head: 'ogre', weapon: 'kanabo', stride: 0.35 },
    desc: 'Les contes disent qu’il mange les enfants. Les contes sont optimistes.',
    abilities: ['stomp', 'devour'],
  },
  // ── III · Bêtes d'Arcadie ─────────────────────
  {
    id: 'satyr', age: 2, people: 1, name: 'Satyre', kind: 'melee', cost: 95, hp: 380, dmg: 62, range: 8, rate: 0.8,
    speed: 76, train: 1.6, width: 22,
    rig: { h: 54, bulk: 13, hunch: 0.12, head: 'satyr', weapon: 'club', tail: true, stride: 0.85 },
    desc: 'Sa flûte ne joue qu’une mélodie : celle qui fait fuir les armées.',
    abilities: ['panic', 'elusive'],
  },
  {
    id: 'centaur', age: 2, people: 1, name: 'Centaure', kind: 'ranged', cost: 150, hp: 260, dmg: 42, range: 230, rate: 1.15,
    speed: 78, train: 2.0, width: 40, projectile: 'arrow',
    rig: 'centaur',
    desc: 'Mi-homme, mi-cheval, entièrement hors de portée.',
    abilities: ['volley', 'kite'],
  },
  {
    id: 'minotaur', age: 2, people: 1, name: 'Minotaure', kind: 'heavy', cost: 620, hp: 2000, dmg: 150, range: 12, rate: 1.6,
    speed: 32, train: 5.5, width: 58, splash: 32,
    rig: { h: 104, bulk: 36, hunch: 0.25, head: 'bull', weapon: 'axe', stride: 0.4 },
    desc: 'Le labyrinthe n’était pas sa prison. C’était votre protection.',
    abilities: ['charge', 'gore'],
  },
  // ── IV · Sabbat ───────────────────────────────
  {
    id: 'imp', age: 3, people: 1, name: 'Diablotin', kind: 'melee', cost: 210, hp: 720, dmg: 108, range: 6, rate: 0.7,
    speed: 80, train: 1.8, width: 22,
    rig: { h: 44, bulk: 12, hunch: 0.35, head: 'imp', weapon: 'claws', tail: true, wings: true, stride: 0.9 },
    desc: 'Signé de sang, payé en soufre. Il tient toujours ses contrats — à la lettre.',
    abilities: ['sulfur', 'explode'],
  },
  {
    id: 'witch', age: 3, people: 1, name: 'Sorcière', kind: 'ranged', cost: 320, hp: 450, dmg: 92, range: 230, rate: 1.3,
    speed: 50, train: 2.4, width: 22, projectile: 'hex',
    rig: { h: 58, bulk: 13, hunch: 0.15, head: 'witch', weapon: 'staffHex', cape: true, stride: 0.45 },
    desc: 'Elle connaît ton nom. Elle connaît celui de ta mère. Et elle connaît une formule pour les crapauds.',
    abilities: ['curse', 'toad'],
  },
  {
    id: 'baphomet', age: 3, people: 1, name: 'Bouc du Sabbat', kind: 'heavy', cost: 1250, hp: 3700, dmg: 340, range: 12, rate: 1.2,
    speed: 44, train: 6, width: 60, splash: 40,
    rig: { h: 102, bulk: 32, hunch: 0.2, head: 'goat', weapon: 'staffHex', tail: true, stride: 0.45 },
    desc: 'À minuit, sous la lune noire, le bouc préside. Ses fidèles ne meurent pas tant qu’il les regarde.',
    abilities: ['sabbath', 'fear'],
  },
  // ── V · Yōkai ─────────────────────────────────
  {
    id: 'oni', age: 4, people: 1, name: 'Oni', kind: 'melee', cost: 470, hp: 2400, dmg: 270, range: 10, rate: 0.9,
    speed: 66, train: 2.0, width: 32,
    rig: { h: 72, bulk: 22, hunch: 0.15, head: 'oni', weapon: 'kanabo', stride: 0.55 },
    desc: 'Un ogre de l’enfer, armé d’une massue de fer. « Donner un kanabō à un oni » : rendre le fort invincible.',
    abilities: ['sunder', 'stomp', 'armor'], armor: 14,
  },
  {
    id: 'kitsune', age: 4, people: 1, name: 'Kitsune', kind: 'ranged', cost: 690, hp: 1000, dmg: 172, range: 260, rate: 1.2,
    speed: 54, train: 2.8, width: 24, projectile: 'foxfire',
    rig: { h: 62, bulk: 13, hunch: 0.05, head: 'fox', weapon: 'none', tail: true, tails: 9, stride: 0.5 },
    desc: 'Neuf queues, neuf siècles, neuf mensonges. Ses flammes bleues ne brûlent que ce qu’elle désire.',
    abilities: ['illusion', 'volley'],
  },
  {
    id: 'gashadokuro', age: 4, people: 1, name: 'Gashadokuro', kind: 'heavy', cost: 2750, hp: 11500, dmg: 660, range: 24, rate: 1.5,
    speed: 36, train: 8, width: 100, splash: 80,
    rig: { h: 150, bulk: 50, hunch: 0.35, head: 'giantSkull', weapon: 'fists', stride: 0.3 },
    desc: 'Un squelette géant, fait des os de ceux morts de faim sur le champ de bataille. On entend ses dents claquer avant de le voir.',
    abilities: ['grasp', 'bonepile', 'unstoppable'],
  },
  // ── summoned ─────────────────────────────────
  {
    id: 'skeleton', age: 4, name: 'Squelette relevé', kind: 'melee', cost: 30, hp: 300, dmg: 70, range: 6, rate: 1.0,
    speed: 56, train: 0, width: 20, hidden: true,
    rig: { h: 50, bulk: 11, hunch: 0.1, head: 'skull', weapon: 'sword', stride: 0.6 },
    desc: 'Il ne se souvient plus de son nom. Seulement de sa colère.',
    abilities: ['undead'],
  },
];

export const UNIT_BY_ID: Record<string, UnitDef> = Object.fromEntries(UNITS.map((u) => [u.id, u]));
/** Visual height of a creature (sprite space). */
export const rigH = (def: UnitDef) =>
  def.rig === 'dragon' ? 110 : def.rig === 'wisp' ? 44 : def.rig === 'centaur' ? 72 : def.rig.h;

export const unitsOfAge = (age: number, people = 0) => UNITS.filter((u) => u.age === age && !u.hidden && (u.people ?? 0) === people);
export const peopleOf = (age: number, people: number) => AGES[age].peoples[people] ?? AGES[age].peoples[0];

/** The lineage hero; stats scale with the owner's age (see heroScale). */
export const HERO: UnitDef = {
  id: 'hero', age: 0, name: 'L’Héritier', kind: 'melee', cost: 120, hp: 360, dmg: 26, range: 8, rate: 0.75,
  speed: 72, train: 0, width: 24, hidden: true,
  rig: { h: 62, bulk: 16, hunch: 0.02, head: 'crown', weapon: 'sword', cape: true, stride: 0.65 },
  desc: 'Le dernier sang pur de ta lignée. Il grandit avec elle.',
  abilities: ['hero'],
};
UNIT_BY_ID.hero = HERO;

export const killGold = (u: UnitDef) => Math.round(u.cost * 1.35);
export const killXp = (u: UnitDef) => Math.round(u.cost * 2.2);
