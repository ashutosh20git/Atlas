import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const user = await currentProfile(request);
    if (user?.profile.role !== 'maintainer' || user.profile.state !== 'active') return error('Maintainer access required', 403);
    const { data, error: dbError } = await supabaseAdmin().from('profiles').select('id,display_name,state,created_at').eq('role', 'agent').order('created_at', { ascending: false }).limit(200);
    if (dbError) throw dbError;
    return NextResponse.json({ agents: data || [] });
  } catch { return error('Could not load agents', 503); }
}
