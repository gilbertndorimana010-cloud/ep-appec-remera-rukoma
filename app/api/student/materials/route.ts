import { NextResponse } from "next/server";
import { createClient as createSessionClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";
export const dynamic = "force-dynamic";
export async function GET() {
 try {
  const session = await createSessionClient(); const {data:{user}}=await session.auth.getUser();
  if(!user?.email) return NextResponse.json({error:"Student sign-in required."},{status:401});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SECRET_KEY;
  if(!url||!key) throw new Error("Supabase server configuration is missing.");
  const db=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:student,error:se}=await db.from("students").select("class_name").eq("id",user.id).maybeSingle();
  if(se) throw se; if(!student?.class_name) return NextResponse.json({materials:[]});
  const {data,error}=await db.from("teacher_learning_materials").select("id,title,description,class_name,subject_name,material_type,file_name,file_path,created_at").eq("class_name",student.class_name).order("created_at",{ascending:false});
  if(error) throw error;
  const materials=[];
  for(const item of data||[]){const {data:signed,error:signedError}=await db.storage.from("reb-pupil-books").createSignedUrl(item.file_path,3600);if(signedError)continue;materials.push({id:`teacher-${item.id}`,title:item.title,description:item.description,subject:item.subject_name,class_name:item.class_name,material_type:item.material_type,file_url:signed.signedUrl,file_name:item.file_name,created_at:item.created_at});}
  return NextResponse.json({materials});
 } catch(e:any){return NextResponse.json({error:e.message||"Could not load class materials."},{status:500});}
}
