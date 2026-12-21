import { NextRequest,NextResponse } from 'next/server';
import { currentProfile,error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';
type Context={params:Promise<{id:string}>};
export async function GET(request:NextRequest,{params}:Context) {
  try {
    const {id}=await params; const db=supabaseAdmin();
    const {data}=await db.from('videos').select('*').eq('id',id).single();
    if (!data) return error('Video not found',404);
    if (data.status!=='ready') {
      const user=await currentProfile(request);
      const maintainer=user?.profile.role==='maintainer' && user.profile.state==='active';
      const owner=user?.profile.id===data.uploader_id && ['uploading','failed'].includes(data.status);
      if (data.status==='removed' || (!maintainer && !owner)) return error('Video not found',404);
    }
    return NextResponse.json({video:data});
  } catch { return error('Video is unavailable',503); }
}
