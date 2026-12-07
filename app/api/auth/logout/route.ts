import {NextResponse} from "next/server";
export async function POST(req:Request){const url=new URL("/login",req.url);const r=NextResponse.redirect(url);r.cookies.set("avl_access","",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:0});return r}
