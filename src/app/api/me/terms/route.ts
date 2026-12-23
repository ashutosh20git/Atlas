import { NextRequest, NextResponse } from 'next/server';
import { currentProfile, error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const user = await currentProfile(request);
    if (!user || user.profile.state !== 'active') return error('Sign in required', 401);
    const { error: dbError } = await supabaseAdmin().from('profiles').update({ upload_terms_version: 1 }).eq('id', user.profile.id);
    if (dbError) throw dbError;
    return NextResponse.json({ upload_terms_version: 1 });
  } catch { return error('Could not save your agreement', 503); }
}
