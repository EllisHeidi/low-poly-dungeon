// Change these numbers to change how the game feels. Distances are metres, times are seconds.
export const TUNE = {
  sneak: 1.35,
  walk: 2.5,
  run: 4.7,
  noiseSneak: 2,
  noiseWalk: 8,
  noiseRun: 19, // how far each footstep carries
  noiseScrape: 20,
  noiseChest: 13,
  noiseStone: 24,
  noiseGasp: 12,
  noiseGate: 99,
  noiseDoor: [3, 9], // opening a door while sneaking, and while standing
  noiseBar: 12,
  noiseFall: 11, // a stone that drops from the ceiling by itself
  noiseVoice: [4, 14, 32], // your real voice: whispering, talking, shouting
  crawlerSpeed: 4,
  crawlerEars: 1, // 2 = hears twice as far
  crawlerRest: 14, // after a bite it leaves you alone for a while
  waterSlow: 0.7,
  waterLoud: 1.6, // steps in deep water are this much louder
  monsterRoam: 1.5,
  monsterCheck: 2.7,
  monsterChase: 4.25,
  sneakUp: 1.5, // when it does not want to be heard
  seeTorch: 9,
  seeDark: 2.6, // how close you must be before it notices you
  torchSeconds: 260,
  oilSeconds: 100,
  staminaSeconds: 5,
  pinWidth: [9, 7, 5.5], // lock sweet spot, degrees to each side
  breathSeconds: 7,
  sniffSeconds: [3, 4.8], // hiding: your air, and how long it sniffs
  sniffChance: 0.75,
  quietSeconds: 100, // the monster stays asleep at first
  huntedRoam: 1.9,
  huntedCheck: 3.1, // after you take the key it moves faster and stays closer
  huntedLight: 0.5, // how much of the corridor light comes back
  // It has one of these four minds each game, and the game never tells you which. One page in the prison cells hints at them. Chances are 0 to 1.
  // stalk: follow you unseen instead of attacking. search: go through the room and its cabinets.
  // fake: pretend to leave. lurk: wait without a sound near your hiding place.
  minds: {
    watcher: { stalk: 0.25, search: 0.5, fake: 0.3, lurk: 0.65, roam: 1.4, lurkFor: [12, 22] },
    shadow: { stalk: 0.9, search: 0.4, fake: 0.3, lurk: 0.4, roam: 1.5, lurkFor: [6, 12] },
    searcher: { stalk: 0, search: 1, fake: 0.15, lurk: 0.15, roam: 1.9, lurkFor: [4, 7] },
    deceiver: { stalk: 0.35, search: 0.6, fake: 0.85, lurk: 0.4, roam: 1.5, lurkFor: [7, 13] },
  },
  stalkFor: [16, 38],
  // sweat, in seconds from dry to soaked and back
  sweatTorch: 210,
  sweatRun: 16,
  sweatDry: 45,
  sweatWash: 7,
  smellFar: 13, // how far it smells you when you are soaked, in metres along the corridors
  torchOut: 0.9,
  torchLight: 1.8,
  noiseTorch: [6, 9], // putting it out, lighting it
  noisePant: 6,
  helpSeconds: 3.5, // helping your friend up, when you play with two
  voiceFar: 26, // your friend's real voice is gone after this many metres of corridor
  // the waves of fear, in seconds (js/dread.js)
  quietSpell: [22, 38],
  smallEvery: [7, 15],
  reliefSpell: [28, 55],
  bigChance: 0.6, // otherwise it builds up and nothing happens
};
