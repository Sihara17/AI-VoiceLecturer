import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export async function GET(){return NextResponse.json({services:{openai:!!process.env.OPENAI_API_KEY,elevenlabs:!!process.env.ELEVENLABS_API_KEY,heygen:!!process.env.HEYGEN_API_KEY,auth:!!process.env.APP_ACCESS_PASSWORD,database:true},database:{projects:db.prepare("SELECT COUNT(*) AS n FROM projects").get(),voices:db.prepare("SELECT COUNT(*) AS n FROM voices").get(),assets:db.prepare("SELECT COUNT(*) AS n FROM assets").get()}})}
