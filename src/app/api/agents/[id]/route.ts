import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: NextRequest, { params }: Context) {
  try {
    const user = await currentProfile(request);
    if (user?.profile.role !== 'maintainer' || user.profile.state !== 'active') return error('Maintainer access required', 403);
    const { id } = await params;
    const body = await request.json();
    if (!['suspend', 'activate', 'revoke'].includes(body.action)) return error('Invalid action');
    const db = supabaseAdmin();
    const { data: agent } = await db.from('profiles').select('id,role').eq('id', id).single();
    if (agent?.role !== 'agent') return error('Agent not found', 404);
    if (body.action === 'revoke') {
      const { error: dbError } = await db.from('agent_keys').update({ revoked_at: new Date().toISOString() }).eq('agent_id', id);
      if (dbError) throw dbError;
    } else {
      const { error: dbError } = await db.from('profiles').update({ state: body.action === 'activate' ? 'active' : 'suspended' }).eq('id', id);
      if (dbError) throw dbError;
    }
    return NextResponse.json({ ok: true });
  } catch { return error('Could not update agent', 503); }
}
