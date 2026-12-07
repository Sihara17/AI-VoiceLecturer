import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export async function GET(){return NextResponse.json({voices:db.prepare("SELECT id,name,provider,provider_voice_id AS voice_id,status,created_at FROM voices ORDER BY created_at DESC").all()})}
