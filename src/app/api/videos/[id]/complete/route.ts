import { NextRequest,NextResponse } from 'next/server';
import { canUpload,currentProfile,error } from '@/lib/server';
import { posterBucket,supabaseAdmin,videoBucket } from '@/lib/supabase';
import { sendNewUploadPush } from '@/lib/push';
import { currentAgent } from '@/lib/agents';
type Context={params:Promise<{id:string}>};
export async function POST(request:NextRequest,{params}:Context) {
  try {
    const agent=await currentAgent(request);
    const user=agent ? null : await currentProfile(request);
    const creator=agent || user?.profile;
    if (!creator || (!agent && creator.role!=='maintainer')) return error('Agent key or maintainer sign-in required',401);
    if (!canUpload(creator)) return error('Your account cannot upload videos',403);
    const {id}=await params; const db=supabaseAdmin();
    const {data:video}=await db.from('videos').select('id,uploader_id,status,source_key,bytes').eq('id',id).single();
    if (!video || video.uploader_id!==creator.id || video.status!=='uploading') return error('Upload not found',404);
    const path=video.source_key.split('/'); const name=path.pop()!;
    const {data:files,error:storageError}=await db.storage.from(videoBucket()).list(path.join('/'),{search:name,limit:1});
    if (storageError || !files?.some(file=>file.name===name && Number(file.metadata?.size)===video.bytes)) return error('Upload has not finished or its size differs',409);
    const poster_key=`${creator.id}/${id}.jpg`;
    const {data:posters}=await db.storage.from(posterBucket()).list(creator.id,{search:`${id}.jpg`,limit:1});
    const hasPoster=posters?.some(file=>file.name===`${id}.jpg`);
    const {error:dbError}=await db.from('videos').update({status:'ready',poster_key:hasPoster?poster_key:null}).eq('id',id).eq('status','uploading');
    if (dbError) throw dbError;
    await sendNewUploadPush('video', id).catch(() => {});
    return NextResponse.json({status:'ready'});
  } catch { return error('Could not complete the upload',503); }
}
