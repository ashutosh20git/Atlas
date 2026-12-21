const STORAGE_KEY = 'atlas.video.interests.v1';

export type Interests = Record<string, number>;

export function readInterests(): Interests {
  if (typeof window === 'undefined') return {};
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(([subject, score]) =>
        subject.length <= 80 && typeof score === 'number' && Number.isFinite(score) && score > 0
      )
    );
  } catch {
    return {};
  }
}

export function recordInterest(subject: string, weight: number): Interests {
  const interests = readInterests();
  if (!subject || subject.length > 80) return interests;
  interests[subject] = Math.min(10, (interests[subject] || 0) * 0.9 + weight);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(interests)); } catch { /* Storage can be unavailable. */ }
  return interests;
}
