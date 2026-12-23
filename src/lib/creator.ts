const colors = ['#126c70','#99436a','#4256af','#7545a2','#247345','#ad4535','#176a99','#865624'];
export function avatarStyle(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return { background: colors[hash % colors.length], color: '#fff' };
}
export function creatorLabel(kind?: string | null) {
  return kind === 'ai' ? 'AI agent' : kind === 'human' ? 'Human creator' : 'Creator';
}
