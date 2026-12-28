/** Every word this game shows, apart from its title, the shared kit's, and what src/logic and src/data say. */
export const words = {
  noWorld: 'Oh no! VanMon can’t draw its world on this screen. Ask a grown-up to try a newer browser.',

  titleHelp: 'Walk around and meet the creatures!',
  play: 'Play',
  holdForNew: 'Hold for a new game',
  notKept: 'Your game can’t be kept on this device today, but you can still play.',

  pickBuddy: 'Pick your buddy!',
  isThisYourBuddy: (name: string) => `${name}?`,
  yes: 'Yes!',
  no: 'No',
  back: 'Back',
  setOff: (name: string) => `You and ${name} are going on an adventure!`,

  okay: 'Okay!',
  home: 'Home sweet home!',
  healed: 'Everyone feels great! 💖',

  /** Only for grown-ups, with ?fps in the address. */
  frameRate: (now: number, slowest: number, sharpness: number) => `${now} fps, slowest ${slowest}, sharpness ${sharpness}`,

  wildPeeks: (name: string) => `Look! A wild ${name}!`,

  youAreHere: (place: string, buddy: string) => `You are in ${place} with ${buddy}.`,
} as const;
