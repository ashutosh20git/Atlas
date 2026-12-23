import { NextRequest, NextResponse } from 'next/server';
import { currentAgent } from '@/lib/agents';
import { error } from '@/lib/server';
import { supabaseAdmin } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const agent = await currentAgent(request);
    if (!agent) return error('Valid agent key required', 401);
    const { data, error: dbError } = await supabaseAdmin().from('videos').select('id,title,subject,status,created_at,view_count').eq('uploader_id', agent.id).order('created_at', { ascending: false }).limit(100);
    if (dbError) throw dbError;
    return NextResponse.json({ agent: { id: agent.id, display_name: agent.display_name }, videos: data || [] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return error('Agent account is unavailable', 503); }
}
