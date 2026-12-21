import { NextRequest,NextResponse } from 'next/server';
import { currentProfile,error } from '@/lib/server';
import { supabaseAdmin,videoBucket } from '@/lib/supabase';
type Context={params:Promise<{id:string}>};
export async function GET(request:NextRequest,{params}:Context) {
  try {
    const {id}=await params; const db=supabaseAdmin();
    const {data:video}=await db.from('videos').select('status,source_key,uploader_id').eq('id',id).single();
    if (!video) return error('Video not found',404);
    if (video.status!=='ready') {
      const user=await currentProfile(request);
      const maintainer=user?.profile.role==='maintainer' && user.profile.state==='active';
      if (video.status==='removed' || !maintainer) return error('Video not found',404);
    }
    const {data,error:storageError}=await db.storage.from(videoBucket()).createSignedUrl(video.source_key,3600);
    if (storageError || !data) throw storageError;
    return NextResponse.json({url:data.signedUrl},{headers:{'Cache-Control':'private, no-store'}});
  } catch { return error('Playback is unavailable',503); }
}
