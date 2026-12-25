/** Grafana's named colors and classic palette, so that cards match the dashboards they come from. */
const NAMED: Record<string, string> = {
  'super-light-red': '#FFA6B0', 'light-red': '#FF7383', red: '#F2495C', 'semi-dark-red': '#E02F44', 'dark-red': '#C4162A',
  'super-light-orange': '#FFCB7D', 'light-orange': '#FFB357', orange: '#FF9830', 'semi-dark-orange': '#FF780A', 'dark-orange': '#FA6400',
  'super-light-yellow': '#FFF899', 'light-yellow': '#FFEE52', yellow: '#FADE2A', 'semi-dark-yellow': '#F2CC0C', 'dark-yellow': '#E0B400',
  'super-light-green': '#C8F2C2', 'light-green': '#96D98D', green: '#73BF69', 'semi-dark-green': '#56A64B', 'dark-green': '#37872D',
  'super-light-blue': '#C0D8FF', 'light-blue': '#8AB8FF', blue: '#5794F2', 'semi-dark-blue': '#3274D9', 'dark-blue': '#1F60C4',
  'super-light-purple': '#DEB6F2', 'light-purple': '#CA95E5', purple: '#B877D9', 'semi-dark-purple': '#A352CC', 'dark-purple': '#8F3BB8',
  transparent: 'transparent', white: '#FFFFFF', black: '#000000', gray: '#8E8E8E', text: '#8E8E8E',
};

export const CLASSIC_PALETTE = [
  '#7EB26D', '#EAB839', '#6ED0E0', '#EF843C', '#E24D42', '#1F78C1', '#BA43A9', '#705DA0', '#508642', '#CCA300',
  '#447EBC', '#C15C17', '#890F02', '#0A437C', '#6D1F62', '#584477', '#B7DBAB', '#F4D598', '#70DBED', '#F9BA8F',
  '#F29191', '#82B5D8', '#E5A8E2', '#AEA2E0', '#629E51', '#E5AC0E', '#64B0C8', '#E0752D', '#BF1B00', '#0A50A1',
  '#962D82', '#614D93', '#9AC48A', '#F2C96D', '#65C5DB', '#F9934E', '#EA6460', '#5195CE', '#D683CE', '#806EB7',
];

const GRADIENTS: Record<string, string[]> = {
  'continuous-GrYlRd': ['green', 'yellow', 'red'],
  'continuous-RdYlGr': ['red', 'yellow', 'green'],
  'continuous-BlYlRd': ['dark-blue', 'super-light-yellow', 'dark-red'],
  'continuous-YlRd': ['super-light-yellow', 'dark-red'],
  'continuous-BlPu': ['blue', 'purple'],
  'continuous-YlBl': ['yellow', 'blue'],
  'continuous-blues': ['#D5E4FC', 'dark-blue'],
  'continuous-reds': ['#FBD5DA', 'dark-red'],
  'continuous-greens': ['#D9F2D6', 'dark-green'],
  'continuous-purples': ['#EBD8F5', 'dark-purple'],
};

export function resolveColor(color: string | undefined | null, fallback = '#73BF69'): string {
  if (!color) return fallback;
  return NAMED[color] ?? (/^(#|rgb|hsl)/.test(color) ? color : fallback);
}

function channels(hex: string): [number, number, number] | null {
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(hex);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  let h = hex.replace('#', '');
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}/i.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** `#rrggbb` for any color that Grafana saves, for drawing code that reads nothing else. */
export function hexColor(color: string): string {
  const rgb = channels(color);
  return rgb ? `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}` : '#8e8e8e';
}

export function gradientColor(mode: string, ratio: number): string | null {
  const stops = GRADIENTS[mode]?.map((c) => channels(resolveColor(c))!);
  if (!stops) return null;
  const position = Math.min(1, Math.max(0, ratio)) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(position));
  const mix = stops[index].map((c, i) => Math.round(c + (stops[index + 1][i] - c) * (position - index)));
  return `#${mix.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Black or white, whichever is readable on `background`. */
export function contrastText(background: string): string {
  const rgb = channels(background);
  if (!rgb) return '#FFFFFF';
  const [r, g, b] = rgb.map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? '#111217' : '#FFFFFF';
}
