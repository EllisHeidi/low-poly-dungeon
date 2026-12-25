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
  monsterRoam: 1.5,
  monsterCheck: 2.7,
  monsterChase: 4.25,
  seeTorch: 9,
  seeDark: 2.6, // how close you must be before it notices you
  torchSeconds: 210,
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
  scareEvery: [22, 45],
};
