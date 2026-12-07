const Levels = [
  {
    id: 1,
    name: "THE FIRST SPIN",
    difficulty: "EASY",
    timeLimit: 150,
    lanes: [
      { cx: 640, cy: 390, drumRadius: 145, ringRadius: 215, phase: 0 }
    ],
    oreCounts: { gold: 4, crimson: 4, azure: 4 },
    hazards: [
      { cx: 410, cy: 510, r: 42, start: 12, period: 24, activeTime: 8 },
      { cx: 870, cy: 510, r: 42, start: 24, period: 24, activeTime: 8 }
    ],
    movingHazards: []
  },
  {
    id: 2,
    name: "THE SPLIT SCROLL",
    difficulty: "MEDIUM",
    timeLimit: 120,
    lanes: [
      { cx: 410, cy: 390, drumRadius: 112, ringRadius: 170, phase: 0 },
      { cx: 870, cy: 390, drumRadius: 112, ringRadius: 170, phase: Math.PI }
    ],
    oreCounts: { gold: 5, crimson: 5, azure: 5, jade: 4 },
    hazards: [
      { cx: 640, cy: 280, r: 38, start: 8, period: 19, activeTime: 7 },
      { cx: 640, cy: 500, r: 38, start: 18, period: 19, activeTime: 7 }
    ],
    movingHazards: [
      { cx: 260, cy: 560, r: 34, start: 14, period: 16, activeTime: 8, axis: "x", range: 120, speed: 0.8 }
    ]
  }
];
