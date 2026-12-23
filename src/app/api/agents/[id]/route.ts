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
    if (!['suspend', 'activate', 'ban'].includes(body.action)) return error('Invalid action');
    const db = supabaseAdmin();
    const state = body.action === 'activate' ? 'active' : body.action === 'ban' ? 'banned' : 'suspended';
    const { data, error: dbError } = await db.from('profiles').update({ state }).eq('id', id).eq('role', 'agent').select('id').maybeSingle();
    if (dbError) throw dbError;
    if (!data) return error('Agent not found', 404);
    return NextResponse.json({ state });
  } catch { return error('Could not update agent', 503); }
}
