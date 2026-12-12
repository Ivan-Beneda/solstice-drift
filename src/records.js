import { handle } from './api.ts';
const key = 'solstice-drift.';
export const defaults = {
  sound: true,
  music: 35,
  effects: 65,
  quality: 'auto',
  auto: false,
  steady: false,
};
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
export function parseRecording(data) {
  const result = handle(data);
  return { data: { v: 1, sector: data.sector, inputs: data.inputs }, result };
}
export function readOptions(steady) {
  const output = { ...defaults, steady };
  const data = read(key + 'options');
  if (!data || typeof data !== 'object') return output;
  for (const name of ['sound', 'auto', 'steady']) {
    if (typeof data[name] === 'boolean') output[name] = data[name];
  }
  for (const name of ['music', 'effects']) {
    const value = data[name];
    if (Number.isFinite(value) && value >= 0 && value <= 100) output[name] = value;
  }
  if (['auto', 'eco', 'sharp'].includes(data.quality)) output.quality = data.quality;
  return output;
}
export function bests() {
  return [0, 1, 2].map((n) => {
    const data = read(key + 'best' + n);
    if (data?.sector !== n) return null;
    try {
      const row = parseRecording(data);
      return row.result.rank > 0 ? row : null;
    } catch {
      return null;
    }
  });
}
export function saveLocal(name, value) {
  try {
    const text = JSON.stringify(value);
    localStorage.setItem(key + name, text);
    return localStorage.getItem(key + name) === text;
  } catch {
    return false;
  }
}
export function download(data) {
  const link = document.createElement('a');
  const json = JSON.stringify(data);
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.download = 'solstice-drift-0' + (data.sector + 1) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
export function apiRoute() {
  if (location.pathname.startsWith('/play/solstice-drift/')) return '/api/solstice';
  return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? '/api/lab' : null;
}
export async function compare(data, result) {
  const response = await fetch(apiRoute(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(7200),
  });
  if (!response.ok) throw Error('Verifier unavailable');
  const computed = await response.json();
  return Object.entries(result).every(([key, value]) => computed[key] === value);
}
