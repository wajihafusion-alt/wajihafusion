const SUPABASE_URL = "https://bvijessvvuaeehjqfkce.supabase.co";
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"===".slice((s.length+3)%4)),c=>c.charCodeAt(0));
const json = (x,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{"content-type":"application/json","cache-control":"no-store","access-control-allow-origin":"*","access-control-allow-headers":"authorization,content-type,x-wf-push-secret","access-control-allow-methods":"GET,POST,OPTIONS"}});
async function adminUser(request,env){const a=request.headers.get("authorization")||"";if(!a.startsWith("Bearer "))return null;const headers={apikey:env.SUPABASE_ANON_KEY||"sb_publishable_8eOJ4p2Llr1yOtRa5bPrMQ_FVf0drf-",authorization:a};const u=await fetch(SUPABASE_URL+"/auth/v1/user",{headers});if(!u.ok)return null;const user=await u.json();const r=await fetch(SUPABASE_URL+"/rest/v1/rpc/is_admin",{method:"POST",headers:{...headers,"content-type":"application/json"},body:"{}"});if(!r.ok||await r.json()!==true)return null;return user;}
async function vapidToken(endpoint,env){const aud=new URL(endpoint).origin;const head=b64u(new TextEncoder().encode(JSON.stringify({typ:"JWT",alg:"ES256"})));const now=Math.floor(Date.now()/1000);const body=b64u(new TextEncoder().encode(JSON.stringify({aud,exp:now+43200,sub:"mailto:support@wajihafusion.com"})));const input=head+"."+body;const key=await crypto.subtle.importKey("jwk",JSON.parse(env.VAPID_PRIVATE_JWK),{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(input));const pub=await crypto.subtle.importKey("raw",unb64u(env.VAPID_PUBLIC_KEY),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);const valid=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},pub,sig,new TextEncoder().encode(input));if(!valid)throw new Error("VAPID private/public key mismatch: JWT signature does not verify");return input+"."+b64u(sig);}
async function hmac(keyBytes,data){const key=await crypto.subtle.importKey("raw",keyBytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",key,data));}
async function hkdfExtract(salt,ikm){return hmac(salt,ikm)}
async function hkdfExpand(prk,info,length){let out=new Uint8Array(0),last=new Uint8Array(0),counter=1;while(out.length<length){const input=new Uint8Array(last.length+info.length+1);input.set(last);input.set(info,last.length);input[input.length-1]=counter++;last=await hmac(prk,input);const next=new Uint8Array(out.length+last.length);next.set(out);next.set(last,out.length);out=next;}return out.slice(0,length);}
async function encryptPayload(sub,payload){const ua=unb64u(sub.p256dh),auth=unb64u(sub.auth);const clientKey=await crypto.subtle.importKey("raw",ua,{name:"ECDH",namedCurve:"P-256"},false,[]);const server=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);const asPub=new Uint8Array(await crypto.subtle.exportKey("raw",server.publicKey));const shared=new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH",public:clientKey},server.privateKey,256));const authPrk=await hkdfExtract(auth,shared);const info=new Uint8Array([...new TextEncoder().encode("WebPush: info\0"),...ua,...asPub]);const ikm=await hkdfExpand(authPrk,info,32);const salt=crypto.getRandomValues(new Uint8Array(16));const prk=await hkdfExtract(salt,ikm);const cek=await hkdfExpand(prk,new TextEncoder().encode("Content-Encoding: aes128gcm\0"),16);const nonce=await hkdfExpand(prk,new TextEncoder().encode("Content-Encoding: nonce\0"),12);const plain=new Uint8Array([...new TextEncoder().encode(JSON.stringify(payload)),2]);const key=await crypto.subtle.importKey("raw",cek,{name:"AES-GCM"},false,["encrypt"]);const cipher=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce},key,plain));const head=new Uint8Array(21+asPub.length);head.set(salt,0);new DataView(head.buffer).setUint32(16,4096);head[20]=asPub.length;head.set(asPub,21);const out=new Uint8Array(head.length+cipher.length);out.set(head);out.set(cipher,head.length);return out;}
async function sendOne(row,env,payload){const endpoint=row.endpoint;const body=await encryptPayload(row,payload);const jwt=await vapidToken(endpoint,env);return fetch(endpoint,{method:"POST",headers:{"Authorization":"vapid t="+jwt+", k="+env.VAPID_PUBLIC_KEY,"TTL":"60","Urgency":"high","Content-Encoding":"aes128gcm","Content-Type":"application/octet-stream"},body});}

function pemBytes(pem){const b64=pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\\s/g,"");return Uint8Array.from(atob(b64),c=>c.charCodeAt(0))}
async function firebaseAccessToken(env){
 const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON||"{}");
 if(!sa.client_email||!sa.private_key)throw new Error("Firebase service account secret is incomplete");
 const now=Math.floor(Date.now()/1000),head=b64u(new TextEncoder().encode(JSON.stringify({alg:"RS256",typ:"JWT"})));
 const claim=b64u(new TextEncoder().encode(JSON.stringify({iss:sa.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:sa.token_uri||"https://oauth2.googleapis.com/token",iat:now,exp:now+3600})));
 const input=head+"."+claim;
 const key=await crypto.subtle.importKey("pkcs8",pemBytes(sa.private_key),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
 const sig=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(input));
 const assertion=input+"."+b64u(sig);
 const response=await fetch(sa.token_uri||"https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});
 const data=await response.json();if(!response.ok||!data.access_token)throw new Error("Google OAuth token error: "+JSON.stringify(data).slice(0,350));
 return {accessToken:data.access_token,projectId:sa.project_id};
}
async function sendFirebase(env,payload){
 const {accessToken,projectId}=await firebaseAccessToken(env);
 if(projectId!=="wajiha-fusion-8f325")throw new Error("Firebase service account project_id does not match configured project");
 const q=await fetch(SUPABASE_URL+"/rest/v1/admin_fcm_tokens?select=id,token",{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY}});
 if(!q.ok)throw new Error("FCM token lookup failed: "+(await q.text()).slice(0,250));
 const tokens=await q.json();let sent=0,failed=0,removed=0;const diagnostics=[];
 for(const row of tokens){
  const r=await fetch("https://fcm.googleapis.com/v1/projects/"+projectId+"/messages:send",{method:"POST",headers:{authorization:"Bearer "+accessToken,"content-type":"application/json"},body:JSON.stringify({message:{token:row.token,notification:{title:payload.title||"Wajiha Fusion Admin",body:payload.body||"নতুন আপডেট এসেছে"},data:{url:"https://wajihafusion-admin.wajiha-fusion.workers.dev/",tag:payload.tag||"wf-admin"},webpush:{headers:{Urgency:"high"},notification:{icon:"https://wajihafusion-admin.wajiha-fusion.workers.dev/icons/admin-192.png",badge:"https://wajihafusion-admin.wajiha-fusion.workers.dev/icons/admin-192.png",tag:payload.tag||"wf-admin"}}}})});
  const body=await r.json().catch(()=>({}));
  if(r.ok)sent++;else{failed++;diagnostics.push({status:r.status,detail:body.error?.message||"FCM send failed"});if(r.status===404||(body.error?.details||[]).some(x=>x.errorCode==="UNREGISTERED")){await fetch(SUPABASE_URL+"/rest/v1/admin_fcm_tokens?id=eq."+row.id,{method:"DELETE",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY}});removed++;}}
 }
 return {ok:failed===0,sent,failed,removed,diagnostics};
}


async function telegramApi(env,method,body){
 const r=await fetch("https://api.telegram.org/bot"+env.TELEGRAM_BOT_TOKEN+"/"+method,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 const d=await r.json().catch(()=>({}));
 if(!r.ok||!d.ok)throw new Error("Telegram "+method+" failed: "+(d.description||r.status));
 return d.result;
}
async function telegramWebhookSecret(env){
 if(!env.PUSH_WEBHOOK_SECRET)throw new Error("Push webhook secret is not configured");
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.PUSH_WEBHOOK_SECRET));
 return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/=/g,"").replace(/\\+/g,"-").replace(/\\//g,"_");
}
async function ensureTelegramWebhook(env){
 const secret=await telegramWebhookSecret(env);
 return telegramApi(env,"setWebhook",{url:"https://wajihafusion-admin-push.wajiha-fusion.workers.dev/api/telegram/webhook",secret_token:secret,allowed_updates:["message","callback_query"],drop_pending_updates:false});
}
async function telegramSend(env,text,reply_markup){
 return telegramApi(env,"sendMessage",{chat_id:env.TELEGRAM_CHAT_ID,text,disable_web_page_preview:true,...(reply_markup?{reply_markup}:{})});
}
async function orderButtons(env,record){
 if(!record?.id)return null;
 return {inline_keyboard:[
  [{text:"✅ Confirm",callback_data:"wf:ask:Confirmed:"+record.id},{text:"❌ Cancel",callback_data:"wf:ask:Cancelled:"+record.id}],
  [{text:"📦 Mark Delivered",callback_data:"wf:ask:Delivered:"+record.id}]
 ]};
}
async function sendTelegram(env,payload){
 const token=env.TELEGRAM_BOT_TOKEN,chatId=env.TELEGRAM_CHAT_ID;
 if(!token||!chatId)throw new Error("Telegram secrets are not configured");
 await ensureTelegramWebhook(env);
 const record=payload.record||payload.new||payload;
 const type=String(payload.type||payload.table||"order").toLowerCase();
 let title="🔔 Wajiha Fusion — নতুন আপডেট",lines=[],keyboard=null;
 if(type.includes("review")){title="⭐ Wajiha Fusion — নতুন Review";lines=["Customer: "+(record.reviewer_name||"Customer"),"Order: "+(record.order_number||"N/A"),"Rating: "+(record.rating?("⭐".repeat(Math.max(1,Math.min(5,Number(record.rating))))):"N/A"),"Review: "+String(record.review||"").slice(0,500)];}
 else if(type.includes("order")||record.order_number||record.customer_name){title="🛍️ Wajiha Fusion — নতুন অর্ডার";lines=["Order: "+(record.order_number||record.id||"New"),"Customer: "+(record.customer_name||"N/A"),"Phone: "+(record.customer_phone||"N/A"),"Total: "+(record.total_amount??record.total??"N/A"),"Status: "+(record.status||"New")];keyboard=await orderButtons(env,record);}
 else if(type.includes("signup")||type.includes("customer")){title="👤 Wajiha Fusion — নতুন Customer";lines=["Customer ID: "+(record.user_id||record.id||"N/A")];}
 else if(type.includes("message")||type.includes("help")){title="✉️ Wajiha Fusion — নতুন FAQ Message";lines=["Message: "+String(record.message||"").slice(0,500)];}
 else {lines=[String(payload.message||"Telegram test successful").slice(0,800)];}
 const text=[title,...lines,"","Admin: https://wajihafusion-admin.wajiha-fusion.workers.dev/"].join("\n");
 const result=await telegramSend(env,text,keyboard);
 return {ok:true,message_id:result?.message_id,webhook:"configured"};
}
async function supabaseOrderRequest(env,path,method="GET",body){
 const headers={apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"content-type":"application/json"};
 if(method==="PATCH")headers.Prefer="return=representation";
 const r=await fetch(SUPABASE_URL+"/rest/v1/"+path,{method,headers, ...(body?{body:JSON.stringify(body)}:{})});
 const raw=await r.text();let data=[];try{data=raw?JSON.parse(raw):[]}catch{}
 if(!r.ok)throw new Error("Order database error: "+raw.slice(0,250));
 return data;
}
function allowedOrderTransition(current,target){
 const s=String(current||"").toLowerCase();
 if(["delivered","cancelled","returned","refunded"].includes(s))return false;
 if(target==="Confirmed")return ["new","pending"].includes(s);
 if(target==="Cancelled")return true;
 if(target==="Delivered")return ["confirmed","processing","shipped","partially delivered"].includes(s);
 return false;
}
async function handleTelegramUpdate(env,update){
 const cb=update.callback_query, msg=cb?.message||update.message;
 const chatId=String(msg?.chat?.id||"");
 if(!chatId||chatId!==String(env.TELEGRAM_CHAT_ID))return {ok:false,ignored:true};
 if(cb){
  await telegramApi(env,"answerCallbackQuery",{callback_query_id:cb.id});
  const parts=String(cb.data||"").split(":");
  const action=parts[1],status=parts[2],id=parts[3];
  if(action==="ask"&&id&&["Confirmed","Cancelled","Delivered"].includes(status)){
   return telegramSend(env,"আপনি কি Order "+id+"-এর Status "+status+" করতে চান?",{inline_keyboard:[[{text:"হ্যাঁ, Confirm",callback_data:"wf:do:"+status+":"+id},{text:"না",callback_data:"wf:no:"+id}]]});
  }
  if(action==="no")return telegramSend(env,"পরিবর্তন বাতিল করা হয়েছে।");
  if(action==="do"&&id&&["Confirmed","Cancelled","Delivered"].includes(status)){
   const rows=await supabaseOrderRequest(env,"customer_orders?id=eq."+encodeURIComponent(id)+"&select=id,order_number,status");
   const order=rows?.[0];
   if(!order)return telegramSend(env,"Order পাওয়া যায়নি।");
   if(!allowedOrderTransition(order.status,status))return telegramSend(env,"এই Status পরিবর্তন অনুমোদিত নয়। বর্তমান Status: "+order.status);
   const updated=await supabaseOrderRequest(env,"customer_orders?id=eq."+encodeURIComponent(id)+"&select=id,order_number,status","PATCH",{status});
   if(!updated?.length)return telegramSend(env,"Status Update হয়নি। আবার চেষ্টা করুন।");
   return telegramSend(env,"✅ Order "+(order.order_number||id)+" সফলভাবে "+status+" করা হয়েছে।");
  }
  return telegramSend(env,"এই Actionটি চিনতে পারিনি।");
 }
 const text=String(msg?.text||"").trim().toLowerCase();
 if(!text.startsWith("/"))return {ok:true,ignored:true};
 if(text.startsWith("/start")||text.startsWith("/help"))return telegramSend(env,"🛍️ Wajiha Fusion Admin\n\n/orders — সাম্প্রতিক Order\n/pending — Pending Order\n/today — আজকের Sales Report");
 const select="id,order_number,customer_name,customer_phone,total,status,created_at";
 if(text.startsWith("/orders")||text.startsWith("/pending")){
  const filter=text.startsWith("/pending")?"&status=in.(New,Pending,Confirmed,Processing,Shipped)":"";
  const rows=await supabaseOrderRequest(env,"customer_orders?select="+select+"&order=created_at.desc&limit=5"+filter);
  if(!rows.length)return telegramSend(env,"কোনো Order পাওয়া যায়নি।");
  for(const o of rows){
   const body="📦 "+(o.order_number||o.id)+"\nCustomer: "+(o.customer_name||"N/A")+"\nPhone: "+(o.customer_phone||"N/A")+"\nTotal: ৳"+(o.total??0)+"\nStatus: "+(o.status||"New");
   await telegramSend(env,body,await orderButtons(env,o));
  }
  return {ok:true,count:rows.length};
 }
 if(text.startsWith("/today")){
  const dhakaDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const from=new Date(dhakaDate+"T00:00:00+06:00").toISOString();
  const rows=await supabaseOrderRequest(env,"customer_orders?select=total,status,created_at&created_at=gte."+encodeURIComponent(from)+"&order=created_at.desc&limit=1000");
  const revenue=rows.reduce((sum,o)=>sum+Number(o.total||0),0);
  const delivered=rows.filter(o=>String(o.status||"").toLowerCase()==="delivered").length;
  return telegramSend(env,"📊 আজকের Sales Report\nOrders: "+rows.length+"\nRevenue: ৳"+revenue.toLocaleString("en-BD")+"\nDelivered: "+delivered);
 }
 return telegramSend(env,"Command বুঝতে পারিনি। /start লিখুন।");
}

export default {async fetch(request,env){if(request.method==="OPTIONS")return new Response(null,{headers:{"access-control-allow-origin":"*","access-control-allow-headers":"authorization,content-type,x-wf-push-secret","access-control-allow-methods":"GET,POST,OPTIONS"}});const url=new URL(request.url);if(url.pathname==="/api/push/fcm-status"&&request.method==="GET"){const user=await adminUser(request,env);if(!user)return json({error:"Unauthorized admin"},401);const q=await fetch(SUPABASE_URL+"/rest/v1/admin_fcm_tokens?select=id&admin_user_id=eq."+encodeURIComponent(user.id),{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY}});if(!q.ok)return json({error:"Could not check notification status",detail:(await q.text()).slice(0,250)},502);const rows=await q.json();return json({enabled:rows.length>0});}if(url.pathname==="/api/push/fcm-unsubscribe"&&request.method==="POST"){const user=await adminUser(request,env);if(!user)return json({error:"Unauthorized admin"},401);let d;try{d=await request.json()}catch{return json({error:"Invalid JSON"},400)}if(typeof d.token!=="string"||d.token.length<40)return json({error:"Invalid FCM token"},400);const del=await fetch(SUPABASE_URL+"/rest/v1/admin_fcm_tokens?admin_user_id=eq."+encodeURIComponent(user.id)+"&token=eq."+encodeURIComponent(d.token),{method:"DELETE",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY}});if(!del.ok)return json({error:"Could not disable FCM token",detail:(await del.text()).slice(0,250)},502);return json({ok:true});}if(url.pathname==="/api/push/send-admin"&&request.method==="POST"){const user=await adminUser(request,env);if(!user)return json({error:"Unauthorized admin"},401);let payload;try{payload=await request.json()}catch{return json({error:"Invalid JSON"},400)}try{return json(await sendFirebase(env,payload))}catch(e){return json({error:"Firebase push failed",detail:String(e).slice(0,500)},502)}}if(url.pathname==="/api/push/fcm-subscribe"&&request.method==="POST"){const user=await adminUser(request,env);if(!user)return json({error:"Unauthorized admin"},401);let d;try{d=await request.json()}catch{return json({error:"Invalid JSON"},400)}if(typeof d.token!=="string"||d.token.length<40)return json({error:"Invalid FCM token"},400);const res=await fetch(SUPABASE_URL+"/rest/v1/admin_fcm_tokens?on_conflict=token",{method:"POST",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"content-type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({admin_user_id:user.id,token:d.token,user_agent:request.headers.get("user-agent")||null,updated_at:new Date().toISOString()})});if(!res.ok)return json({error:"Could not save FCM token",detail:(await res.text()).slice(0,300)},502);return json({ok:true});}if(url.pathname==="/api/push/public-key"&&request.method==="GET")return json({publicKey:env.VAPID_PUBLIC_KEY});if(url.pathname==="/api/push/subscribe"&&request.method==="POST"){const user=await adminUser(request,env);if(!user)return json({error:"Unauthorized admin"},401);let d;try{d=await request.json()}catch{return json({error:"Invalid JSON"},400)}if(!d.endpoint||!d.keys?.p256dh||!d.keys?.auth)return json({error:"Invalid subscription"},400);const res=await fetch(SUPABASE_URL+"/rest/v1/admin_push_subscriptions?on_conflict=endpoint",{method:"POST",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"content-type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({admin_user_id:user.id,endpoint:d.endpoint,p256dh:d.keys.p256dh,auth:d.keys.auth,expiration_time:d.expirationTime||null,user_agent:request.headers.get("user-agent")||null,updated_at:new Date().toISOString()})});if(!res.ok)return json({error:"Could not save subscription",detail:await res.text()},502);return json({ok:true});}if(url.pathname==="/api/push/send"&&request.method==="POST"){if(!env.PUSH_WEBHOOK_SECRET||request.headers.get("x-wf-push-secret")!==env.PUSH_WEBHOOK_SECRET)return json({error:"Forbidden"},403);let payload;try{payload=await request.json()}catch{return json({error:"Invalid JSON"},400)}try{return json(await sendFirebase(env,payload))}catch(e){return json({error:"Firebase push failed",detail:String(e).slice(0,500)},502)}}if(url.pathname==="/api/telegram/test"&&request.method==="POST"){const user=await adminUser(request,env);if(!user)return json({error:"Unauthorized admin"},401);try{return json(await sendTelegram(env,{type:"test",message:"Telegram test successful"}));}catch(e){return json({error:"Telegram test failed",detail:String(e).slice(0,300)},502)}}if(url.pathname==="/api/telegram/webhook"&&request.method==="POST"){let payload;try{payload=await request.json()}catch{return json({error:"Invalid JSON"},400)}if(env.PUSH_WEBHOOK_SECRET&&request.headers.get("x-telegram-bot-api-secret-token")===await telegramWebhookSecret(env)){try{return json(await handleTelegramUpdate(env,payload))}catch(e){return json({error:"Telegram update failed",detail:String(e).slice(0,400)},500)}}if(!env.PUSH_WEBHOOK_SECRET||request.headers.get("x-wf-push-secret")!==env.PUSH_WEBHOOK_SECRET)return json({error:"Forbidden"},403);try{return json(await sendTelegram(env,payload))}catch(e){return json({error:"Telegram send failed",detail:String(e).slice(0,300)},502)}}return json({error:"Not found"},404);}};