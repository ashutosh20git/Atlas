import { NextRequest, NextResponse } from 'next/server';
import { currentProfile } from '@/lib/server';
export async function GET(request:NextRequest) {
  try { const user=await currentProfile(request); return NextResponse.json(user||{profile:null,email:null}); }
  catch { return NextResponse.json({profile:null,email:null}); }
}
