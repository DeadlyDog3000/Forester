// ===========================================================================
//  FORESTER: RECKONING — Copyright (c) 2026 Roan Fraese / DeadlyDog Productions
// ===========================================================================

// THE RULES OF A MULTIPLAYER GAME: what can be built and what it costs, how hard things are to break, how far an
// axe reaches. The server and every player read the same rules, so the server can check what it's told.

export const PROTOCOL = 2;

// what you can build: logs and stone; how much of a beating it takes; how much room it needs (a circle about it,
// or for walls a length); `claim`, the ground round it that becomes yours
export const BUILD = {
  hearth:    { name: "Town hall",   wood: 10, stone: 0,  hp: 320, r: 5.2, w: 9.6, d: 10, claim: 32, note: "The heart of your homestead: its store, and its fire in front to roast what you catch. The ground round it is yours — no one else can build there — and you wake here after a fall. Rebuild it grander to claim more ground." },
  cabin:     { name: "Cabin",       wood: 24, stone: 0,  hp: 420, r: 4.2, w: 5.2, d: 6.2, model: "cabin", beds: 2, note: "A log cabin: beds for two settlers, who come to live in it and work for you." },
  shed:      { name: "Woodshed",    wood: 18, stone: 0,  hp: 300, r: 3.0, w: 4.4, d: 3.0, model: "woodshed", store: true, note: "Where your logs and stone are kept. Break someone's woodshed and half of what they have is yours." },
  house:     { name: "House",       wood: 45, stone: 10, hp: 600, r: 5.0, w: 7.0, d: 6.0, model: "town/house_2", beds: 4, note: "A timber house, plastered: beds for four settlers." },
  field:     { name: "Field",       wood: 6,  stone: 0,  hp: 120, r: 3.6, w: 6.6, d: 7.4, field: true, note: "Three strips of rye. A settler farms it, and each harvest feeds the homestead. Settlers eat, and with no food they won't stay." },
  well:      { name: "Well",        wood: 4,  stone: 12, hp: 380, r: 1.8, model: "well", note: "Water for the homestead." },
  wall:      { name: "Palisade",    wood: 4,  stone: 0,  hp: 160, len: 4, r: 0.6, wall: true, note: "Four metres of sharpened stakes. R turns it." },
  gate:      { name: "Gate",        wood: 8,  stone: 0,  hp: 220, len: 4, r: 0.6, wall: true, gate: true, note: "A palisade with a gate in it: it opens for you and your allies." },
  tower:     { name: "Watchtower",  wood: 24, stone: 6,  hp: 420, r: 2.2, note: "A lookout over the trees. With one, two of your settlers keep watch, and go for anyone hostile on your ground." },
  forge:     { name: "Forge",       wood: 20, stone: 16, hp: 520, r: 4.4, w: 8, d: 6, model: "town/forge_1", note: "A smith's forge: with one, your axe bites deeper — trees fall and walls break a blow sooner." },
  rowboat:   { name: "Rowboat",     wood: 6,  stone: 0,  hp: 90,  r: 1.4, w: 1.4, d: 3.6, boat: "rowboat", note: "A clinker-built rowing boat with a pair of oars: lay it on the water by the shore, and row across lakes and along the coast. F to get in and out." },
  shipyard:  { name: "Shipyard",    wood: 90, stone: 30, hp: 900, r: 9,   w: 14, d: 24, shore: true, note: "A great slipway running down into the water, with a crane and a timber shed: at it, ships are built for the open sea. Lay it at the water's edge, its front to the water." },
  stable:    { name: "Stable",      wood: 16, stone: 4,  hp: 320, r: 3.4, w: 6.4, d: 4.2, note: "Stalls and hay for your horses. Take one out at the stable's front (F) and ride — better than twice as fast as walking, and a great deal quicker over a big land. X gets you down anywhere, and the horse finds its own way home." },
  market:    { name: "Market",      wood: 30, stone: 8,  hp: 480, r: 5.2, w: 8.6, d: 10, model: "town/market_1", note: "A market stall: trade logs for stone and stone for logs." },
};
// the town hall, level by level: what each rebuilding costs (from the store), and how much more ground it claims
export const HALL = [null, { wood: 10, stone: 0, name: "a log hall" }, { wood: 40, stone: 15, name: "a timber hall" }, { wood: 80, stone: 40, name: "a hall of timber and plaster" }, { wood: 130, stone: 70, name: "a brick town hall" }];
export const claimOf = b => { const d = BUILD[b.type]; return d && d.claim ? d.claim + ((b.level || 1) - 1) * 10 : 0; };
export const BUILD_ORDER = ["hearth", "cabin", "field", "shed", "wall", "gate", "tower", "well", "house", "stable", "forge", "market", "rowboat", "shipyard"];
// a ship, built at a shipyard: what it takes from the store, and how many it carries besides the one at the helm
export const SHIP = { wood: 120, stone: 20, crew: 7 };
// how fast they go on the water, metres a second, and how they turn
export const BOATS = { rowboat: { speed: 3.4, turn: 1.1, draft: 0.35, seats: 1, len: 3.6 }, ship: { speed: 9, turn: 0.45, draft: 1.6, seats: 8, len: 20 } };

export const START_STOCK = { wood: 12, stone: 0, food: 24 };
export const TREE_HITS = { spruce: 4, pine: 4, birch: 3, oak: 5, palm: 3, acacia: 3, jungle: 6, scrub: 1 };
export const LOGS_PER_TREE = { spruce: 5, pine: 5, birch: 3, oak: 6, palm: 4, acacia: 4, jungle: 8, scrub: 2 };
export const ROCK_HITS = 5, STONE_PER_ROCK = 4;
export const REGROW_MS = 12 * 60 * 1000;          // a felled tree, a broken rock: back after this, out of sight
export const REACH = 3.6;                         // how far a blow reaches (with a little slack for the lag)
export const BLOW = { player: 17, building: 12 }; // what an axe does
export const MAX_HP = 100;
export const RESPAWN_MS = 6000;
export const SPAWN_SHIELD_MS = 45 * 1000;         // a fresh arrival can't be hurt for a while
export const DAY_MS = 24 * 60 * 1000;             // a whole day and night
export const SIZES = { s: 420, m: 650, l: 950 };
export const EARTH_SIZES = { s: 4000, m: 6000, l: 9000 };  // the same, for a game on the Earth (twelve kilometres across, middling)  // half the width of a game's island, in metres
export const WORLD_HALF = 20000;                  // the wide world: the Earth at its full scale, forty kilometres across
export const MODES = { coop: "Frontier", pvp: "Frontier rivals" };
// Classic, on the real game: what one nation can trade or send another (as each game's stores keep it), and its name
export const NATION_GOODS = { store: "logs", stone: "stone", planks: "planks", bricks: "bricks", ore: "ore", iron: "iron", tools: "tools", rye: "rye", bread: "bread", coin: "DM" };
export const MODE_NOTES = { coop: "One colony, built together: one store, one town hall, and no harm between you.", pvp: "A nation each: build your own, trade and make treaties — or make war on your neighbours." };
export const GROUP_MAX = 8;

// settlers: who comes to live in what you build, and what they do
export const SETTLER = {
  max: 12,                      // to a colony or a nation
  arriveMs: 50 * 1000,          // one more, this often, while there's a bed
  speed: 1.7,                   // walking, metres a second
  chopMs: 9000, mineMs: 10000,  // a tree, a rock
  logs: 4, stone: 3,            // what one carries home
  reach: 70,                    // how far from the town hall they'll go for work
  hp: 60, guardHit: 9, guardsPerTower: 2,
};
export const SETTLER_NAMES = {
  m: ["Hinrich", "Jürgen", "Claus", "Marten", "Hans", "Detlef", "Peter", "Jochim", "Berend", "Carsten", "Tönnies", "Lütke", "Gerd", "Harm", "Asmus", "Eggert", "Reimer", "Wolter", "Ties", "Matthias"],
  f: ["Anneke", "Grete", "Metta", "Trina", "Elsabe", "Lene", "Becke", "Abel", "Wiebke", "Gesche", "Tibke", "Dorthe", "Engel", "Marike", "Hille", "Alheid", "Talke", "Imke", "Geske", "Ilsabe"],
};
export const JOB_NAME = { wood: "woodcutter", stone: "quarryman", watch: "watchman", farm: "farmer", merc: "hired man" };
// food: what a settler eats, and what a field gives
export const FOOD = { eatMs: 150 * 1000, harvest: 16, wellBonus: 4, growMs: 140 * 1000, reapMs: 6000, hungryLeaveMs: 200 * 1000 };

// THE TRIBES OF THE WOODS: the Wendish folk at the edge of the forest, each under its lord, whose men are for hire —
// in the story's free play for DM from the treasury, in Frontier for stone from the store and their keep in food
export const TRIBES = [
  { id: "drawehn", name: "the Drawehn tribe", short: "Drawehn", lord: "Lord Pribislaw", coat: 0x2e4a6a, trim: 0xe4dcc4, legs: 0x2a2a26, beard: 0x8a7a68, hair: 0x9a8c78,
    arm: "spear", kind: "spearmen", one: "spearman", price: 12, wage: 2, fight: [18, 34], shoot: [4, 10],
    blurb: "Heath folk out of the Drawehn, who still keep their own tongue, and their own lord, as they did before the Saxons came. Steady men with the long spear.",
    men: ["Radim", "Bogusz", "Stanko", "Lutek", "Tesko", "Woislaw", "Jarek", "Dobeš", "Mirko", "Budiwoj"] },
  { id: "wagria", name: "the Wagrian tribe", short: "Wagrian", lord: "Lord Niklot", coat: 0x6a2a20, trim: 0xd8b04a, legs: 0x3a2a20, beard: 0x5a3a26, hair: 0x4a3020,
    arm: "battleaxe", kind: "axemen", one: "axeman", price: 17, wage: 3, fight: [28, 46], shoot: [2, 6],
    blurb: "The Wagrians of the lake country behind Lübeck: forest men, broad in the shoulder, who go into a fight with the bearded axe their fathers carried.",
    men: ["Ratibor", "Kruto", "Wartislaw", "Bratko", "Sobek", "Dragan", "Witko", "Pribko", "Zelko", "Goslaw"] },
  { id: "jeetzel", name: "the Jeetzel tribe", short: "Jeetzel", lord: "Lord Jaromar", coat: 0x3e5230, trim: 0xb8a070, legs: 0x2e2a22, beard: 0x3a2a1e, hair: 0x2a2018,
    arm: "musket", kind: "musketeers", one: "musketeer", price: 24, wage: 4, fight: [12, 24], shoot: [30, 50],
    blurb: "Marsh folk from the Jeetzel's reed country, who came back from the long wars with the Swedes' muskets and kept them. Dear, and worth it at range.",
    men: ["Mstislaw", "Domasch", "Nedel", "Chotek", "Pribin", "Zemko", "Ludek", "Wenzko", "Borko", "Jaksa"] },
];
export const MERC = {
  // (Frontier: what a man costs in stone to hire, and how many rations he eats for one of a settler's — his wage)
  hire: { drawehn: 8, wagria: 12, jeetzel: 18 }, eats: { drawehn: 2, wagria: 3, jeetzel: 4 },
  max: 8,                       // hired men to a homestead at once
  hp: 90,                       // tougher than a settler: they're fighting men
  hit: { spear: 11, battleaxe: 14, musket: 7 }, reach: { spear: 2.6, battleaxe: 1.9, musket: 1.8 },
  shot: 24, shotRange: 17, shotMs: 5200, blowMs: 1300,
  sight: 22,                    // how near a foe must come before they go for him
  campCell: 700,                // (a camp, or none, to each square this wide of the map)
  rollMs: [3, 6],               // the lord changes his mind every few days (in game days)
};

// claim wars: one homestead against another (Classic). The attacker takes the ground by holding the town hall.
export const WAR = { captureMs: 75 * 1000, radius: 9, lastsMs: 20 * 60 * 1000, cooldownMs: 10 * 60 * 1000, decay: 1.5 };
