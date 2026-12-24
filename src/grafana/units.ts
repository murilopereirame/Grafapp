/** Formats values using Grafana's unit ids. Unknown ids are shown as a plain suffix, like Grafana does. */

export interface Formatted {
  prefix: string;
  text: string;
  suffix: string;
}

const SHORT = ['', ' K', ' Mil', ' Bil', ' Tri', ' Quadr'];
const SI = ['', 'k', 'M', 'G', 'T', 'P', 'E'];
const IEC = ['', 'Ki', 'Mi', 'Gi', 'Ti', 'Pi', 'Ei'];

function autoDecimals(value: number): number {
  const abs = Math.abs(value);
  if (abs === 0 || Number.isInteger(value)) return 0;
  if (abs >= 100) return 0;
  if (abs >= 10) return 1;
  if (abs >= 1) return 2;
  return Math.min(6, Math.max(2, 2 - Math.floor(Math.log10(abs)) - 1));
}

function fixed(value: number, decimals?: number | null): string {
  const text = value.toFixed(decimals ?? autoDecimals(value));
  if (decimals != null || !text.includes('.')) return text;
  return text.replace(/\.?0+$/, '');
}

function scaled(value: number, base: number, names: string[], decimals?: number | null, start = 0): [string, string] {
  let index = start;
  let v = value;
  while (Math.abs(v) >= base && index < names.length - 1) {
    v /= base;
    index++;
  }
  return [fixed(v, decimals), names[index]];
}

const TIME_STEPS: [number, string][] = [
  [31_536_000, ' years'], [604_800, ' weeks'], [86_400, ' days'], [3600, ' hours'], [60, ' mins'], [1, ' s'],
  [1e-3, ' ms'], [1e-6, ' µs'], [1e-9, ' ns'],
];

function duration(seconds: number, decimals?: number | null): [string, string] {
  const abs = Math.abs(seconds);
  if (abs === 0) return ['0', ' s'];
  const [size, name] = TIME_STEPS.find(([s]) => abs >= s) ?? TIME_STEPS[TIME_STEPS.length - 1];
  const text = fixed(seconds / size, decimals);
  return [text, text === '1' && size >= 60 ? name.replace(/s$/, '') : name];
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const days = Math.floor(s / 86_400);
  const rest = [Math.floor((s % 86_400) / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
  return days > 0 ? `${days}d ${rest}` : rest;
}

const IEC_BYTES: Record<string, number> = { bytes: 0, kbytes: 1, mbytes: 2, gbytes: 3, tbytes: 4, pbytes: 5 };
const SI_BYTES: Record<string, number> = { decbytes: 0, deckbytes: 1, decmbytes: 2, decgbytes: 3, dectbytes: 4, decpbytes: 5 };
const SI_RATES: Record<string, [number, string]> = {
  Bps: [0, 'B/s'], KBs: [1, 'B/s'], MBs: [2, 'B/s'], GBs: [3, 'B/s'], TBs: [4, 'B/s'],
  bps: [0, 'b/s'], Kbits: [1, 'b/s'], Mbits: [2, 'b/s'], Gbits: [3, 'b/s'], Tbits: [4, 'b/s'], pps: [0, 'p/s'],
};
const IEC_RATES: Record<string, [number, string]> = {
  binBps: [0, 'B/s'], KiBs: [1, 'B/s'], MiBs: [2, 'B/s'], GiBs: [3, 'B/s'], TiBs: [4, 'B/s'],
  binbps: [0, 'b/s'], Kibits: [1, 'b/s'], Mibits: [2, 'b/s'], Gibits: [3, 'b/s'], Tibits: [4, 'b/s'],
};
/** Units that scale with SI prefixes, and the prefix index their base value starts at. */
const SI_UNITS: Record<string, [string, number]> = {
  watt: ['W', 0], kwatt: ['W', 1], megwatt: ['W', 2], voltamp: ['VA', 0], kvoltamp: ['VA', 1], watth: ['Wh', 0],
  kwatth: ['Wh', 1], joule: ['J', 0], amp: ['A', 0], kamp: ['A', 1], volt: ['V', 0], kvolt: ['V', 1], ohm: ['Ω', 0],
  hertz: ['Hz', 0], rothz: ['Hz', 0], pressurepa: ['Pa', 0], lengthm: ['m', 0], massg: ['g', 0], masskg: ['g', 1],
  litre: ['L', 0], lumens: ['lm', 0], Hs: ['H/s', 0], KHs: ['H/s', 1], MHs: ['H/s', 2], GHs: ['H/s', 3],
};
const FIXED_UNITS: Record<string, string> = {
  percent: '%', celsius: ' °C', fahrenheit: ' °F', kelvin: ' K', humidity: ' %H', pressurembar: ' mbar', pressurehpa: ' hPa',
  pressurekpa: ' kPa', pressurebar: ' bar', pressurepsi: ' psi', dB: ' dB', dBm: ' dBm', ppm: ' ppm', conppm: ' ppm',
  conmgm3: ' mg/m³', conμgm3: ' μg/m³', velocityms: ' m/s', velocitykmh: ' km/h', velocitymph: ' mph', lengthmm: ' mm',
  lengthkm: ' km', lengthft: ' ft', lengthmi: ' mi', degree: '°', rotrpm: ' rpm', lux: ' lx', mamp: ' mA', mvolt: ' mV',
  mwatt: ' mW', wattm2: ' W/m²', accMS2: ' m/s²', m3: ' m³', dm3: ' dm³', gallons: ' gal', mlitre: ' mL',
};
const RATE_UNITS: Record<string, string> = {
  cps: ' c/s', ops: ' ops/s', reqps: ' req/s', rps: ' rd/s', wps: ' wr/s', iops: ' io/s', eps: ' evt/s', mps: ' msg/s',
  recps: ' rec/s', rowsps: ' rows/s', cpm: ' c/m', opm: ' ops/m', reqpm: ' req/m', rpm: ' rd/m', wpm: ' wr/m', epm: ' evts/m', mpm: ' msgs/m',
};
const CURRENCIES: Record<string, string> = {
  USD: '$', EUR: '€', GBP: '£', JPY: '¥', BRL: 'R$', INR: '₹', KRW: '₩', RUB: '₽', UAH: '₴', BTC: '₿', PLN: 'zł', CHF: 'CHF', SEK: 'kr', NOK: 'kr', DKK: 'kr',
};
const SECONDS: Record<string, number> = { ns: 1e-9, 'µs': 1e-6, ms: 1e-3, s: 1, m: 60, h: 3600, d: 86_400 };

export function formatUnit(value: number, unit?: string, decimals?: number | null): Formatted {
  const out = (text: string, suffix = '', prefix = ''): Formatted => ({ prefix, text, suffix });
  if (!Number.isFinite(value)) return out(String(value));

  if (!unit || unit === 'none') return out(fixed(value, decimals));
  if (unit === 'short' || unit === 'sishort') {
    const [text, suffix] = scaled(value, 1000, unit === 'short' ? SHORT : SI, decimals);
    return out(text, suffix);
  }
  if (unit === 'string') return out(String(value));
  if (unit === 'percentunit') return out(fixed(value * 100, decimals), '%');
  if (unit === 'locale') return out(value.toLocaleString(undefined, { maximumFractionDigits: decimals ?? 2 }));
  if (unit === 'sci') return out(value.toExponential(decimals ?? 2));
  if (unit === 'hex' || unit === 'hex0x') return out((unit === 'hex0x' ? '0x' : '') + Math.round(value).toString(16).toUpperCase());
  if (unit === 'bool' || unit === 'bool_yes_no' || unit === 'bool_on_off') {
    const [no, yes] = unit === 'bool' ? ['False', 'True'] : unit === 'bool_yes_no' ? ['No', 'Yes'] : ['Off', 'On'];
    return out(value ? yes : no);
  }

  if (unit in IEC_BYTES) {
    const [text, name] = scaled(value, 1024, IEC, decimals, IEC_BYTES[unit]);
    return out(text, ` ${name}B`);
  }
  if (unit in SI_BYTES) {
    const [text, name] = scaled(value, 1000, SI, decimals, SI_BYTES[unit]);
    return out(text, ` ${name}B`);
  }
  if (unit === 'bits' || unit === 'decbits') {
    const [text, name] = unit === 'bits' ? scaled(value, 1024, IEC, decimals) : scaled(value, 1000, SI, decimals);
    return out(text, ` ${name}b`);
  }
  if (unit in SI_RATES) {
    const [text, name] = scaled(value, 1000, SI, decimals, SI_RATES[unit][0]);
    return out(text, ` ${name}${SI_RATES[unit][1]}`);
  }
  if (unit in IEC_RATES) {
    const [text, name] = scaled(value, 1024, IEC, decimals, IEC_RATES[unit][0]);
    return out(text, ` ${name}${IEC_RATES[unit][1]}`);
  }
  if (unit in SI_UNITS) {
    const [text, name] = scaled(value, 1000, SI, decimals, SI_UNITS[unit][1]);
    return out(text, ` ${name}${SI_UNITS[unit][0]}`);
  }
  if (unit in SECONDS) {
    const [text, suffix] = duration(value * SECONDS[unit], decimals);
    return out(text, suffix);
  }
  if (unit === 'dtdurations' || unit === 'clocks') return out(clock(value));
  if (unit === 'dtdurationms' || unit === 'clockms') return out(clock(value / 1000));
  if (unit === 'dthms') return out(clock(value));
  if (unit in FIXED_UNITS) return out(fixed(value, decimals), FIXED_UNITS[unit]);
  if (unit in RATE_UNITS) {
    const [text, name] = scaled(value, 1000, ['', 'K', 'M', 'B'], decimals);
    return out(text, `${name}${RATE_UNITS[unit]}`);
  }
  if (unit.startsWith('currency') || unit.startsWith('currency:')) {
    const code = unit.slice(8).replace(/^:/, '');
    const [text, name] = scaled(value, 1000, ['', 'K', 'M', 'B', 'T'], decimals);
    return out(text, name, CURRENCIES[code] ?? `${code} `);
  }
  if (/^dateTime|^time:/.test(unit)) {
    if (unit === 'dateTimeFromNow') return out(fromNow(value));
    const date = new Date(value);
    return out(unit === 'dateTimeAsIso' || unit === 'dateTimeAsIsoNoDateIfToday' ? isoLocal(date) : date.toLocaleString());
  }
  if (unit.startsWith('prefix:')) return out(fixed(value, decimals), '', unit.slice(7));
  if (unit.startsWith('suffix:')) return out(fixed(value, decimals), unit.slice(7));
  if (unit.startsWith('si:') || unit.startsWith('count:')) {
    const [text, name] = scaled(value, 1000, SI, decimals);
    return out(text, ` ${name}${unit.slice(unit.indexOf(':') + 1)}`);
  }
  return out(fixed(value, decimals), ` ${unit}`);
}

function isoLocal(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

export function fromNow(ms: number, now = Date.now()): string {
  const diff = (now - ms) / 1000;
  const abs = Math.abs(diff);
  const steps: [number, string][] = [[86_400, 'd'], [3600, 'h'], [60, 'm']];
  const step = steps.find(([size]) => abs >= size);
  const text = step ? `${Math.floor(abs / step[0])}${step[1]}` : `${Math.floor(abs)}s`;
  return diff >= 0 ? `${text} ago` : `in ${text}`;
}

export const joinFormatted = (f: Formatted) => `${f.prefix}${f.text}${f.suffix}`;
