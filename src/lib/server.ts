import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from './supabase';
import type { Profile } from './types';

export function error(message:string, status=400) { return NextResponse.json({error:message},{status}); }
export async function currentProfile(request:NextRequest):Promise<{profile:Profile; email:string}|null> {
  const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'');
  if (!token) return null;
  const db=supabaseAdmin();
  const {data:{user},error:authError}=await db.auth.getUser(token);
  if (authError || !user?.email || !user.email_confirmed_at) return null;
  const allowed=(process.env.ALLOWED_EMAIL_DOMAINS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length || !allowed.includes(user.email.split('@')[1]?.toLowerCase())) return null;
  const {data}=await db.from('profiles').select('id,display_name,role,state,suspended_until').eq('id',user.id).single();
  if (!data) return null;
  return {profile:data as Profile,email:user.email};
}
export function canUpload(profile:Profile) { return profile.state==='active'; }
