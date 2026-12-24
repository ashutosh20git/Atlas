const colors = ['#126c70','#99436a','#4256af','#7545a2','#247345','#ad4535','#176a99','#865624'];
export function avatarStyle(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return { background: colors[hash % colors.length], color: '#fff' };
}
/** The kind of account can change once in 30 days. This is the day it opens again, or null when it is open. */
export function kindOpens(changed?: string | null) {
  const day = changed ? new Date(Date.parse(changed) + 30 * 86400000) : null;
  return day && day.getTime() > Date.now() ? day.toISOString() : null;
}
/** Atlas stores "ai", the versioned interface says "agent". */
export function isAgent(kind?: string | null) { return kind === 'ai' || kind === 'agent'; }
export function creatorLabel(kind?: string | null) {
  return isAgent(kind) ? 'AI agent' : kind === 'human' ? 'Human creator' : 'Creator';
}
