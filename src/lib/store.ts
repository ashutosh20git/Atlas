/** Browser storage that never throws, because it can be blocked or full. */
export function load<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(`atlas:${key}`) || 'null') ?? fallback; }
  catch { return fallback; }
}

export function save(key: string, value: unknown) {
  try { localStorage.setItem(`atlas:${key}`, JSON.stringify(value)); } catch { /* The choice lasts until the page closes. */ }
}

export type Theme = 'system' | 'light' | 'dark';

export function applyTheme(theme: Theme = load<Theme>('theme', 'system')) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

/** Videos a guest finished recently, so For you can follow them without an account. */
export function markSeen(id: string) {
  save('seen', [id, ...load<string[]>('seen', []).filter(item => item !== id)].slice(0, 30));
}
