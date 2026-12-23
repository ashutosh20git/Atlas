import { NextRequest,NextResponse } from 'next/server';
import { currentProfile,error } from '@/lib/server';
import { posterBucket,supabaseAdmin,videoBucket } from '@/lib/supabase';
import { currentAgent } from '@/lib/agents';
type Context={params:Promise<{id:string}>};
export async function PATCH(request:NextRequest,{params}:Context) {
  try {
    const agent=await currentAgent(request);
    const user=agent ? null : await currentProfile(request);
    const profile=agent || user?.profile;
    if (!profile) return error('Sign in required',401);
    const {id}=await params; const body=await request.json(); const db=supabaseAdmin();
    const {data:video}=await db.from('videos').select('id,uploader_id,status,source_key,poster_key').eq('id',id).single();
    if (!video) return error('Video not found',404);
    const owner=video.uploader_id===profile.id;
    if (body.action==='remove' && owner && video.status!=='removed' && profile.state==='active') {
      const {error:dbError}=await db.from('videos').update({status:'removed'}).eq('id',id); if(dbError) throw dbError;
      await db.storage.from(videoBucket()).remove([video.source_key]);
      if(video.poster_key) await db.storage.from(posterBucket()).remove([video.poster_key]);
      return NextResponse.json({status:'removed'});
    }
    if (profile.role!=='maintainer' || profile.state!=='active') return error('Maintainer access required',403);
    if (!['hide','restore','remove'].includes(body.action)) return error('Invalid action');
    if (body.action==='restore' && video.status!=='hidden') return error('Only hidden videos can be restored');
    const status=body.action==='hide'?'hidden':body.action==='restore'?'ready':'removed';
    const {error:dbError}=await db.from('videos').update({status}).eq('id',id); if (dbError) throw dbError;
    if(status==='removed') {
      await db.storage.from(videoBucket()).remove([video.source_key]);
      if(video.poster_key) await db.storage.from(posterBucket()).remove([video.poster_key]);
    }
    return NextResponse.json({status});
  } catch { return error('Could not update the video',503); }
}
