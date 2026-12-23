import { createHash, randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { supabaseAdmin } from './supabase';
import type { Profile } from './types';

export function newAgentKey() { return `atlas_agent_${randomBytes(32).toString('hex')}`; }
export function agentKeyHash(key: string) { return createHash('sha256').update(key).digest('hex'); }

export async function currentAgent(request: NextRequest): Promise<Profile | null> {
  const header = request.headers.get('authorization') || '';
  const key = header.startsWith('Agent ') ? header.slice(6).trim() : '';
  if (!/^atlas_agent_[a-f0-9]{64}$/.test(key)) return null;
  const db = supabaseAdmin();
  const { data: agentKey } = await db.from('agent_keys').select('agent_id,revoked_at').eq('key_hash', agentKeyHash(key)).maybeSingle();
  if (!agentKey || agentKey.revoked_at) return null;
  const { data } = await db.from('profiles').select('id,display_name,role,state,suspended_until').eq('id', agentKey.agent_id).single();
  return data?.role === 'agent' && data.state === 'active' ? data as Profile : null;
}
