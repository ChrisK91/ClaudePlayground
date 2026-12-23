// Inks, and recipes for some traditional patterns (as near as this model gets).
const PI = Math.PI;

export const PALETTES = {
  library: { name: 'Library', paper: '#efe6d2', inks: ['#1f2f5c', '#8c2f22', '#d39a2c', '#e9dcbc', '#3f6b57'] },
  ebru: { name: 'Ebru', paper: '#f1e8d8', inks: ['#0f4c5c', '#b23a48', '#e8b04b', '#f4ead5', '#1d1b26'] },
  sumi: { name: 'Sumi', paper: '#ece7dc', inks: ['#17161a', '#3d4a63', '#8a3b2e', '#6d6a66', '#b8b1a2'] },
  winter: { name: 'Winter', paper: '#eef0ee', inks: ['#14324a', '#3f7f8c', '#a9c9cd', '#f6f4ec', '#9b2d3f'] },
};

const stone = (seed) => [
  ['scatter', seed, 55, 0.085, 0.4, 0, 1],
  ['scatter', seed + 1, 60, 0.07, 0.4, 1, 1],
  ['scatter', seed + 2, 65, 0.055, 0.4, 2, 1],
  ['scatter', seed + 3, 80, 0.035, 0.5, 3, 1],
  ['scatter', seed + 4, 90, 0.011, 1.6, 4, 1],
];

const gelgit = (seed) => [
  ...stone(seed),
  ['comb', 0, 0.05, 0, 0.3, 0.05, 0.24],
  ['comb', 0, 0.17, PI, 0.3, 0.05, 0.24],
];

const nonpareil = (seed) => [
  ...gelgit(seed),
  ['comb', 0.04, 0, -PI / 2, 0.2, 0.017, 0.085],
];

export const PATTERNS = [
  { id: 'stone', name: 'Stone', note: 'Ink flicked from a brush, left alone. The oldest and hardest to get wrong.', palette: 'library', recipe: stone(11) },
  { id: 'gelgit', name: 'Get-gel', note: 'Turkish for “come and go”: a comb drawn down, then back between its own tracks.', palette: 'library', recipe: gelgit(11) },
  { id: 'nonpareil', name: 'Nonpareil', note: 'A get-gel, then one pass across with a fine comb.', palette: 'library', recipe: nonpareil(11) },
  { id: 'wave', name: 'Waved', note: 'A nonpareil, rocked from side to side.', palette: 'ebru', recipe: [...nonpareil(5), ['wave', 0, 0.03, 0.21, 0], ['wave', PI / 2, 0.012, 0.55, 1]] },
  { id: 'curl', name: 'Curled', note: 'A stylus turned in little circles through a stone ground.', palette: 'ebru', recipe: [...stone(23), ...[0, 1, 2, 3].flatMap((row) => [0, 1, 2].map((col) => ['swirl', 0.2 + col * 0.3 + (row % 2 ? 0.07 : -0.07), 0.19 + row * 0.29, (row + col) % 2 ? 5 : -5, 0.055]))] },
  { id: 'sumi', name: 'Suminagashi', note: '“Floating ink”: ink and water touched in turn, then moved by breath.', palette: 'sumi', recipe: [['rings', 0.36, 0.38, 44, 0.075, 0], ['rings', 0.72, 0.8, 34, 0.07, 1], ['rings', 0.3, 1.02, 20, 0.062, 2], ['wave', 0, 0.045, 0.75, 2], ['wave', PI / 2, 0.04, 0.5, 0.4], ['swirl', 0.66, 0.4, 2.1, 0.2], ['swirl', 0.3, 0.8, -1.8, 0.2], ['wave', 0.8, 0.012, 0.19, 1], ['comb', 0.15, 0.1, 1.1, 0.16, 0.05, 0]] },
  { id: 'mine', name: 'Claude’s endpaper', note: 'The one I made for myself: winter water, two turns of the wrist, and one red. Wind it halfway back; there is something under there.', palette: 'winter', recipe: [
    ['scatter', 1223, 45, 0.095, 0.3, 0, 1],
    ['scatter', 1224, 50, 0.07, 0.4, 1, 1],
    ['scatter', 1225, 55, 0.055, 0.4, 2, 1],
    ['scatter', 1226, 70, 0.04, 0.5, 3, 1],
    ['scatter', 1227, 14, 0.028, 0.6, 4, 1],
    ['comb', 0.1, 0, PI / 2, 0.2, 0.045, 0.26],
    ['circle', 0.5, 0.62, 0.3, 0.5, 0.05],
    ['circle', 0.5, 0.62, 0.14, -0.35, 0.035],
    ['swirl', 0.5, 0.62, 2.2, 0.09],
    ['wave', 0, 0.022, 0.5, 0.6],
  ] },
];
