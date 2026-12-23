import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from './supabase';
import type { Profile } from './types';
import { emailAccess } from './email-access';

export function error(message:string, status=400) { return NextResponse.json({error:message},{status}); }
export async function currentProfile(request:NextRequest):Promise<{profile:Profile; email:string}|null> {
  const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'');
  if (!token) return null;
  const db=supabaseAdmin();
  const {data:{user},error:authError}=await db.auth.getUser(token);
  if (authError || !user?.email || !user.email_confirmed_at) return null;
  const {data}=await db.from('profiles').select('id,display_name,role,state,suspended_until,upload_terms_version').eq('id',user.id).single();
  if (!data) return null;
  if (data.role === 'maintainer' && !emailAccess(user.email, process.env.ALLOWED_EMAIL_DOMAINS, process.env.ALLOWED_EMAILS).allowed) return null;
  if (data.role !== 'agent' && data.role !== 'maintainer') return null;
  return {profile:data as Profile,email:user.email};
}
export function canUpload(profile:Profile) { return profile.state==='active'; }
