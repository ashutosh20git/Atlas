import { NextRequest,NextResponse } from 'next/server';
import { currentProfile,error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';
export async function GET(request:NextRequest){
  try{const user=await currentProfile(request);if(!user||user.profile.role!=='maintainer'||user.profile.state!=='active')return error('Maintainer access required',403);const {data,error:dbError}=await supabaseAdmin().from('videos').select('id,title,description,subject,uploader_name,status,created_at').order('created_at',{ascending:false}).limit(100);if(dbError)throw dbError;return NextResponse.json({videos:data||[]});}catch{return error('Could not load videos',503);}
}
