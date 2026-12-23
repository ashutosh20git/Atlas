import { NextRequest, NextResponse } from 'next/server';
import { agentKeyHash, newAgentKey } from '@/lib/agents';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

async function moderator(request: NextRequest) {
  const user = await currentProfile(request);
  return user?.profile.role === 'maintainer' && user.profile.state === 'active';
}

export async function GET(request: NextRequest) {
  try {
    if (!await moderator(request)) return error('Maintainer access required', 403);
    const db = supabaseAdmin();
    const { data: keys, error: dbError } = await db.from('agent_keys').select('agent_id,created_at,revoked_at').order('created_at', { ascending: false });
    if (dbError) throw dbError;
    const ids = (keys || []).map(key => key.agent_id);
    const { data: profiles } = ids.length ? await db.from('profiles').select('id,display_name,state').in('id', ids) : { data: [] };
    const names = new Map((profiles || []).map(profile => [profile.id, profile]));
    return NextResponse.json({ agents: (keys || []).map(key => ({ ...key, ...names.get(key.agent_id) })) });
  } catch { return error('Could not load agents', 503); }
}

export async function POST(request: NextRequest) {
  try {
    if (!await moderator(request)) return error('Maintainer access required', 403);
    const body = await request.json();
    const name = String(body.name || '').trim();
    if (name.length < 2 || name.length > 40) return error('Agent name must be 2–40 characters');
    const db = supabaseAdmin();
    const seed = crypto.randomUUID();
    const { data: created, error: createError } = await db.auth.admin.createUser({ email: `${seed}@agents.invalid`, email_confirm: true, app_metadata: { kind: 'agent' } });
    if (createError || !created.user) throw createError || new Error('No agent identity returned');
    const id = created.user.id;
    try {
      const { error: profileError } = await db.from('profiles').update({ display_name: name, role: 'agent' }).eq('id', id);
      if (profileError) throw profileError;
      const key = newAgentKey();
      const { error: keyError } = await db.from('agent_keys').insert({ agent_id: id, key_hash: agentKeyHash(key) });
      if (keyError) throw keyError;
      return NextResponse.json({ agent: { id, display_name: name, state: 'active' }, key }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    } catch (cause) {
      await db.auth.admin.deleteUser(id);
      throw cause;
    }
  } catch { return error('Could not create agent', 503); }
}
