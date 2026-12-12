// Fictional products and hand-written reviews for the offline demo.
const items = [
  [
    "Amazon",
    "Summit Travel Mug",
    [
      "The lid leaks in my work bag even when I close it firmly.",
      "The plastic hinge snapped in the second week.",
      "Too wide for my car cup holder.",
      "My coffee was lukewarm by the time I got to work.",
      "The gasket traps a musty smell.",
      "The seal fails whenever I tip it sideways.",
      "The paint chipped within days.",
      "The handle is comfortable.",
      "Love the matte finish.",
      "Exactly what I needed for my commute.",
    ],
  ],
  [
    "Etsy",
    "Clayline Studio Cup",
    [
      "The glaze cracked after a few uses.",
      "The lid drips every time I take a sip.",
      "Much smaller than I expected from the photos.",
      "The box arrived crushed and the handle was in pieces.",
      "The rim chipped the first morning.",
      "It leaks around the drinking slot.",
      "The rubber ring is impossible to clean.",
      "Beautiful gift wrapping.",
      "The engraving is perfect.",
      "My favorite handmade cup.",
    ],
  ],
  [
    "Amazon",
    "Orbit Commuter",
    [
      "My backpack was soaked after a five-minute walk.",
      "Water spills around the straw hole.",
      "The base does not fit in either cup holder.",
      "Ice melted completely before lunch.",
      "The straw broke after a week.",
      "It leaks from the seam on the side.",
      "Coffee goes cold in an hour.",
      "Great color selection.",
      "Nice balance and weight.",
      "I use it every morning.",
    ],
  ],
  [
    "Etsy",
    "Fieldwork Tumbler",
    [
      "The press-on lid leaks when tilted.",
      "The lettering started peeling on day two.",
      "Too tall to fit under my espresso machine.",
      "The gasket is difficult to clean.",
      "The cup arrived with a dent near the base.",
      "It drips down the front of my shirt.",
      "The handle feels flimsy.",
      "The design is gorgeous.",
      "The monogram looks great.",
      "Bought a second one for my sister.",
    ],
  ],
];
export function sample(source) {
  return {
    query: "Travel mugs",
    reviews: items
      .filter(([s]) => !source || s === source)
      .flatMap(([source, product, texts], i) =>
        texts.map((text, j) => ({
          text,
          product,
          source,
          rating: j < 7 ? [1, 2, 3, 1, 2, 1, 2][(i + j) % 7] : [4, 5, 5][j - 7],
        })),
      ),
    signals: [
      {
        source: "YouTube",
        negative: true,
        product: "Orbit Commuter",
        title: "Lid test",
        text: "Mine spills even when the slider is shut.",
      },
      {
        source: "Reddit",
        negative: true,
        product: "Fieldwork Tumbler",
        title: "Handle issue",
        text: "Two weeks in and the handle snapped right off.",
      },
      {
        source: "Reddit",
        negative: true,
        product: "Summit Travel Mug",
        title: "Commute with a full mug",
        text: "I carry mine in a zip bag ever since it soaked my backpack.",
      },
      {
        source: "YouTube",
        title: "Replacing a travel mug gasket",
        text: "A demonstration of how to swap a worn lid seal.",
      },
      {
        source: "Etsy",
        title: "Custom silicone seals for travel cups",
        text: "A seller offers replacement rings in three widths.",
      },
      {
        source: "Meta Ad Library",
        title: "Take it anywhere",
        text: "A competing brand advertises a leakproof locking lid.",
      },
    ],
    keywords: [
      { term: "leakproof travel mug", volume: 8200 },
      { term: "dishwasher safe travel mug", volume: 3100 },
      { term: "travel mug for cup holder", volume: 1600 },
    ],
  };
}
