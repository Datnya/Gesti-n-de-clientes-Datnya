import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {auth:{persistSession:false,autoRefreshToken:false}});
const response = (status: number, body: object) => Response.json(body, {status});
Deno.serve(async (request) => {
  if (request.method !== "POST") return response(405,{error:"Method"});
  const token=request.headers.get("x-reminder-worker");
  if (!token || token.length!==72) return response(403,{error:"Forbidden"});
  try {
    // The worker has an independent random token compared inside the private database.
    const candidate=webpush.generateVAPIDKeys();
    const {data:config,error:configError}=await client.rpc("mobile_push_worker_config",{p_token:token,p_public:candidate.publicKey,p_private:candidate.privateKey});
    if(configError || !config?.public_key || !config.private_key)return response(403,{error:"Forbidden"});
    webpush.setVapidDetails("https://gesti-n-de-clientes-datnya.vercel.app/", config.public_key, config.private_key);
    const {data:jobs,error}=await client.rpc("mobile_push_claim");
    if(error) throw error;
    const results=await Promise.allSettled((jobs??[]).map(async (job) => {
      let outcome="retry";
      try {
        const endpoint=new URL(job.endpoint);
        if(endpoint.protocol!=="https:" || endpoint.port || endpoint.username || endpoint.password ||
          !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-zA-Z0-9-]+\.push\.apple\.com|web\.push\.apple\.com|[a-zA-Z0-9-]+\.notify\.windows\.com)$/.test(endpoint.hostname)) {
          outcome="gone";
        } else {
          await webpush.sendNotification({endpoint:job.endpoint,keys:{p256dh:job.p256dh,auth:job.auth_secret}},JSON.stringify({title:job.title,body:job.body,date:job.event_day,tag:job.tag}),{TTL:job.ttl,urgency:"high",timeout:12000});
          outcome="sent";
        }
      } catch(err) { if(err && typeof err === "object" && "statusCode" in err && [404,410].includes(Number(err.statusCode)))outcome="gone"; }
      const {error:finishError}=await client.rpc("mobile_push_finish",{p_delivery:job.delivery_id,p_outcome:outcome});
      if(finishError)throw finishError;
      return outcome;
    }));
    return response(200,{sent:results.filter(r=>r.status==="fulfilled"&&r.value==="sent").length,attempted:results.length});
  } catch { return response(500,{error:"Reminder processing failed"}); }
});
