import { NextRequest, NextResponse } from 'next/server';
import { canUpload,currentProfile,error } from '@/lib/server';
import { posterBucket,supabaseAdmin } from '@/lib/supabase';

export async function GET(request:NextRequest) {
  try {
    const db=supabaseAdmin();
    const q=(request.nextUrl.searchParams.get('q')||'').trim().slice(0,100);
    const subject=(request.nextUrl.searchParams.get('subject')||'').trim().slice(0,80);
    const channel=(request.nextUrl.searchParams.get('channel')||'').trim();
    const requestedLimit=Number(request.nextUrl.searchParams.get('limit'));
    const limit=Number.isInteger(requestedLimit)&&requestedLimit>0?Math.min(requestedLimit,120):120;
    let query=db.from('videos').select('id,title,description,subject,uploader_id,uploader_name,status,poster_key,mime_type,bytes,duration_s,created_at,view_count').eq('status','ready').order('created_at',{ascending:false}).limit(limit);
    if (q) query=query.or(`title.ilike.%${q.replace(/[%(),]/g,'')}%,description.ilike.%${q.replace(/[%(),]/g,'')}%`);
    if (subject) query=query.eq('subject',subject);
    if (channel) query=query.eq('uploader_id',channel);
    const {data,error:dbError}=await query;
    if (dbError) throw dbError;
    const videos=(data||[]).map(video=>({
      ...video,
      poster_url:video.poster_key ? db.storage.from(posterBucket()).getPublicUrl(video.poster_key).data.publicUrl : null,
    }));
    return NextResponse.json({videos},{headers:{'Cache-Control':'public, s-maxage=30, stale-while-revalidate=120'}});
  } catch { return error('Video catalog is unavailable',503); }
}

export async function POST(request:NextRequest) {
  try {
    const user=await currentProfile(request);
    if (!user) return error('Sign in required',401);
    const creator=user.profile;
    if (!canUpload(creator)) return error('This account cannot upload videos',403);
    if (creator.upload_terms_version < 1) return error('Review and accept the upload rules first',403);
    const body=await request.json();
    const title=String(body.title||'').trim();
    const description=String(body.description||'').trim();
    const subject=String(body.subject||'').trim();
    const mime=String(body.mime_type||'');
    const bytes=Number(body.bytes);
    const duration=body.duration_s == null ? null : Number(body.duration_s);
    if (title.length<3 || title.length>120 || description.length>5000 || !subject || subject.length>80) return error('Check the title, subject and description');
    if (!['video/mp4','video/webm'].includes(mime)) return error('Use an MP4 or WebM video');
    if (!Number.isSafeInteger(bytes)||bytes<=0||bytes>2*1024**3) return error('The video must be 2 GB or smaller');
    if (duration !== null && (!Number.isFinite(duration)||duration<=0||duration>3600)) return error('The video must be 60 minutes or shorter');
    if (body.declaration!==true) return error('Confirm that you have the right to share this video');
    const db=supabaseAdmin();
    const today=new Date(); today.setUTCHours(0,0,0,0);
    const {count}=await db.from('videos').select('id',{count:'exact',head:true}).eq('uploader_id',creator.id).gte('created_at',today.toISOString());
    if ((count||0)>=10) return error('Daily limit of 10 uploads reached',429);
    const id=crypto.randomUUID();
    const ext=({'video/mp4':'mp4','video/webm':'webm'} as Record<string,string>)[mime];
    const source_key=`uploads/${creator.id}/${id}/source.${ext}`;
    const {error:dbError}=await db.from('videos').insert({id,title,description,subject,uploader_id:creator.id,uploader_name:creator.display_name,status:'uploading',source_key,mime_type:mime,bytes,duration_s:duration === null ? null : Math.ceil(duration)});
    if (dbError) throw dbError;
    const poster_key=`${creator.id}/${id}.jpg`;
    const {data:poster}=await db.storage.from(posterBucket()).createSignedUploadUrl(poster_key);
    return NextResponse.json({id,source_key,poster_key:poster?.path||null,poster_token:poster?.token||null},{status:201});
  } catch { return error('Could not start the upload',503); }
}
