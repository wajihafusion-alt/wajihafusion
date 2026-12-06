const SUPABASE_URL = "https://bvijessvvuaeehjqfkce.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_8eOJ4p2Llr1yOtRa5bPrMQ_FVf0drf-";
const DROPBAZAR_BASE = "https://dropbazarbd.com/api/v1";
const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
async function isAdmin(request){
 const auth=request.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return false;
 const headers={"apikey":SUPABASE_ANON_KEY,"Authorization":auth,"content-type":"application/json"};
 const user=await fetch(SUPABASE_URL+"/auth/v1/user",{headers});if(!user.ok)return false;
 const rpc=await fetch(SUPABASE_URL+"/rest/v1/rpc/is_admin",{method:"POST",headers,body:"{}"});if(!rpc.ok)return false;
 return (await rpc.json())===true;
}
async function verifyWebhook(request,env,rawBody){
 if(!env.DROPBAZAR_WEBHOOK_SECRET)return false;
 const header=request.headers.get("X-Webhook-Signature")||"";
 const parts=Object.fromEntries(header.split(",").map(part=>{const i=part.indexOf("=");return i<0?["",""]:[part.slice(0,i).trim(),part.slice(i+1).trim()]}));
 const timestamp=parts.t||"",given=(parts.v1||"").toLowerCase();
 if(!/^\d{1,20}$/.test(timestamp)||!/^[a-f0-9]{64}$/.test(given))return false;
 const ts=Number(timestamp);if(!Number.isSafeInteger(ts)||Math.abs(Date.now()/1000-ts)>600)return false;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.DROPBAZAR_WEBHOOK_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(timestamp+"."+rawBody));
 const expected=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
 let mismatch=expected.length^given.length;for(let i=0;i<Math.min(expected.length,given.length);i++)mismatch|=expected.charCodeAt(i)^given.charCodeAt(i);
 return mismatch===0;
}
async function supabase(path,options={},env){
 return fetch(SUPABASE_URL+"/rest/v1/"+path,{...options,headers:{"apikey":env.SUPABASE_SERVICE_ROLE_KEY,"Authorization":"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"content-type":"application/json",...(options.headers||{})}});
}
async function handleDropbazar(request,env,url){
 if(!env.DROPBAZAR_API_TOKEN)return json({error:"DropBazarBD API Token is not configured in Cloudflare Secret DROPBAZAR_API_TOKEN."},503);
 if(request.method!=="GET")return json({error:"Method not allowed."},405);
 let endpoint="",allowedQuery=[];
 const p=url.pathname;
 if(p==="/api/dropbazar/catalog/categories")endpoint="/categories";
 else if(p==="/api/dropbazar/catalog/products"){endpoint="/products";allowedQuery=["category_id","search","updated_since","page","per_page"]}
 else if(p==="/api/dropbazar/catalog/posts"){endpoint="/posts";allowedQuery=["category_id","search","boost","updated_since","page","per_page"]}
 else if(/^\/api\/dropbazar\/catalog\/products\/\d+$/.test(p))endpoint="/products/"+p.split("/").pop();
 else if(/^\/api\/dropbazar\/catalog\/posts\/\d+$/.test(p))endpoint="/posts/"+p.split("/").pop();
 else if(p==="/api/dropbazar/wallet")endpoint="/wallet";
 else if(p==="/api/dropbazar/locations/districts")endpoint="/districts";
 else if(/^\/api\/dropbazar\/locations\/districts\/\d+\/thanas$/.test(p))endpoint="/districts/"+p.split("/")[5]+"/thanas";
 else return json({error:"Unknown DropBazarBD endpoint."},404);
 const qs=new URLSearchParams();for(const key of allowedQuery){const value=url.searchParams.get(key);if(value!==null&&value!=="")qs.set(key,value)}
 try{
  const upstream=await fetch(DROPBAZAR_BASE+endpoint+(qs.size?"?"+qs.toString():""),{headers:{"Authorization":"Bearer "+env.DROPBAZAR_API_TOKEN,"Accept":"application/json"}});
  const body=await upstream.text();let data;try{data=JSON.parse(body)}catch{data={message:"Supplier returned a non-JSON response."}}
  return json(data,upstream.status);
 }catch(e){return json({error:"Could not connect to DropBazarBD. Please try again."},502)}
}

async function verifySupabaseSmsHook(request,env,rawBody){
 if(!env.SEND_SMS_HOOK_SECRET)return false;
 const id=request.headers.get("webhook-id")||"",timestamp=request.headers.get("webhook-timestamp")||"",signature=request.headers.get("webhook-signature")||"";
 if(!id||!/^\d{1,20}$/.test(timestamp)||!signature)return false;
 const ts=Number(timestamp);if(!Number.isSafeInteger(ts)||Math.abs(Date.now()/1000-ts)>300)return false;
 const secrets=String(env.SEND_SMS_HOOK_SECRET).split("|").map(s=>s.trim()).filter(Boolean);
 const signed=id+"."+timestamp+"."+rawBody;
 for(const secret of secrets){
  try{
   const encoded=secret.replace(/^v1,whsec_/,"");
   const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
   const key=await crypto.subtle.importKey("raw",raw,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
   const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(signed));
   const expected=btoa(String.fromCharCode(...new Uint8Array(digest)));
   for(const item of signature.split(" ")){
    const parts=item.split(",");if(parts.length!==2||parts[0]!=="v1")continue;
    const given=parts[1];if(given.length!==expected.length)continue;
    let mismatch=0;for(let i=0;i<given.length;i++)mismatch|=given.charCodeAt(i)^expected.charCodeAt(i);
    if(mismatch===0)return true;
   }
  }catch(e){}
 }
 return false;
}
async function handleSupabaseSendSms(request,env){
 if(request.method!=="POST")return json({error:"Method not allowed."},405);
 if(!env.SENDMYSMS_API_KEY||!String(env.SENDMYSMS_API_KEY).trim())return json({error:"SendMySMS API key is not configured in Cloudflare Secret SENDMYSMS_API_KEY."},503);
 if(!env.SENDMYSMS_USERNAME||!String(env.SENDMYSMS_USERNAME).trim())return json({error:"SendMySMS username is not configured in Cloudflare Secret SENDMYSMS_USERNAME."},503);
 if(!env.SEND_SMS_HOOK_SECRET||!String(env.SEND_SMS_HOOK_SECRET).trim())return json({error:"SMS hook secret is not configured."},503);
 const rawBody=await request.text();
 if(!await verifySupabaseSmsHook(request,env,rawBody))return json({error:"Invalid SMS hook signature."},401);
 let payload;try{payload=JSON.parse(rawBody)}catch{return json({error:"Invalid request body."},400)}
 const phoneInput=String(payload.user?.phone||"").trim();
 const otp=String(payload.sms?.otp||"").trim();
 const phoneDigits=phoneInput.replace(/\D/g,"");
 const bdPhone=phoneDigits.startsWith("880")?phoneDigits:(phoneDigits.startsWith("0")?"88"+phoneDigits:"880"+phoneDigits);
 const phoneValid=/^8801[3-9]\d{8}$/.test(bdPhone);
 const otpValid=/^\d{4,10}$/.test(otp);
 console.log("SMS payload validation:",{phonePresent:Boolean(phoneInput),phoneLength:phoneDigits.length,phoneValid,otpPresent:Boolean(otp),otpLength:otp.length,otpValid});
 if(!phoneValid||!otpValid)return json({error:"Invalid phone number or OTP format."},400);
 const message="Your Wajiha Fusion verification code is "+otp+". Valid for 5 minutes. Do not share this code.";
 try{
  const form=new URLSearchParams({user:String(env.SENDMYSMS_USERNAME).trim(),key:String(env.SENDMYSMS_API_KEY).trim(),to:"0"+bdPhone.slice(3),msg:message});
  const response=await fetch("https://sendmysms.net/api.php",{
   method:"POST",
   headers:{"Content-Type":"application/x-www-form-urlencoded","Accept":"application/json"},
   body:form.toString()
  });
  const responseText=await response.text();
  let result;try{result=JSON.parse(responseText)}catch{result=null}
  if(!response.ok||result?.status!=="OK"){
   console.log("SendMySMS request failed:",response.status,String(result?.response||responseText).slice(0,300));
   return json({error:"SendMySMS could not accept the SMS request."},502);
  }
  console.log("SendMySMS API accepted request.");
  return json({},200);
 }catch(e){
  console.log("Could not connect to SendMySMS.");
  return json({error:"Could not connect to SendMySMS provider."},502);
 }
}


const wfEmailCheckHits=new Map();
async function handleEmailExists(request,env){
 if(request.method!=="POST")return json({error:"Method not allowed."},405);
 if(!env.SUPABASE_SERVICE_ROLE_KEY)return json({error:"Email verification service is not configured."},503);
 const ip=request.headers.get("CF-Connecting-IP")||"unknown",now=Date.now(),bucket=wfEmailCheckHits.get(ip)||{count:0,start:now};
 if(now-bucket.start>60000){bucket.count=0;bucket.start=now}
 bucket.count++;wfEmailCheckHits.set(ip,bucket);
 if(bucket.count>12)return json({error:"অনেকবার চেষ্টা করা হয়েছে। এক মিনিট পর আবার চেষ্টা করুন।"},429);
 let input;try{input=await request.json()}catch{return json({error:"Invalid request."},400)}
 const email=String(input.email||"").trim().toLowerCase();
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:"সঠিক Email দিন।"},400);
 try{
  for(let page=1;page<=20;page++){
   const response=await fetch(SUPABASE_URL+"/auth/v1/admin/users?page="+page+"&per_page=1000",{headers:{"apikey":env.SUPABASE_SERVICE_ROLE_KEY,"Authorization":"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY}});
   if(!response.ok)return json({error:"Email check করা যাচ্ছে না। কিছুক্ষণ পর চেষ্টা করুন।"},502);
   const data=await response.json(),users=Array.isArray(data)?data:(data.users||[]);
   if(users.some(user=>String(user.email||"").trim().toLowerCase()===email))return json({exists:true});
   if(users.length<1000)return json({exists:false});
  }
  return json({error:"অনেক Account রয়েছে; Email check সম্পন্ন হয়নি।"},503);
 }catch{return json({error:"Email check service unavailable."},502)}
}

const wfEscape = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const wfSlug = value => String(value ?? "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90) || "item";
async function wfStoreRows(table, params=""){
 const response=await fetch(SUPABASE_URL+"/rest/v1/"+table+"?"+params,{headers:{"apikey":SUPABASE_ANON_KEY,"Authorization":"Bearer "+SUPABASE_ANON_KEY}});
 if(!response.ok)throw new Error("Store catalog unavailable");
 return response.json();
}
function wfSeoHead(page,title,description,image,schema){
 const canonical="https://wajihafusion.com"+page;
 const tags=['<title>'+wfEscape(title)+'</title>','<meta name="description" content="'+wfEscape(description)+'">','<link rel="canonical" href="'+canonical+'">','<meta name="robots" content="index,follow,max-image-preview:large">','<meta property="og:type" content="'+(page.startsWith("/product/")?"product":"website")+'">','<meta property="og:site_name" content="Wajiha Fusion">','<meta property="og:title" content="'+wfEscape(title)+'">','<meta property="og:description" content="'+wfEscape(description)+'">','<meta property="og:url" content="'+canonical+'">',image?'<meta property="og:image" content="'+wfEscape(image)+'">':"",'<meta name="twitter:card" content="summary_large_image">','<script type="application/ld+json">'+JSON.stringify(schema).replace(/</g,"\\u003c")+'</script>'].filter(Boolean).join("\n  ");
 return tags;
}
async function wfSeoRoute(request,env,url){
 const path=url.pathname;
 if(path==="/sitemap.xml"){
  const base="https://wajihafusion.com";
  let entries=[base+"/"];
  try{
   const [products,categories]=await Promise.all([
    wfStoreRows("products","select=id,name&is_active=eq.true&limit=1000"),
    wfStoreRows("categories","select=id,name&is_active=eq.true&limit=500")
   ]);
   entries=entries.concat(
    categories.map(item=>base+"/category/"+encodeURIComponent(item.id)+"/"+wfSlug(item.name)),
    products.map(item=>base+"/product/"+encodeURIComponent(item.id)+"/"+wfSlug(item.name))
   );
  }catch(error){
   console.warn("Sitemap catalog lookup failed; serving homepage sitemap:",String(error));
  }
  const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+entries.map(loc=>"<url><loc>"+wfEscape(loc)+"</loc></url>").join("")+"</urlset>";
  return new Response(xml,{headers:{"content-type":"application/xml; charset=utf-8","cache-control":"public, max-age=1800"}});
 }
 const match=path.match(/^\/(product|category)\/([^/]+)\/([^/]+)\/?$/);
 if(!match)return null;
 const kind=match[1],id=decodeURIComponent(match[2]);
 let item;
 try{const rows=await wfStoreRows(kind==="product"?"products":"categories","select=*&id=eq."+encodeURIComponent(id)+"&is_active=eq.true&limit=1");item=rows[0];}
 catch(e){return new Response("Store temporarily unavailable",{status:503,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}})}
 if(!item)return new Response("Not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8"}});
 let title,description,image="",schema,globalKey,globalId;
 if(kind==="product"){
  title=(item.name||"Fashion Product")+" | Wajiha Fusion Bangladesh";
  description=String(item.description||("Shop "+(item.name||"this fashion item")+" at Wajiha Fusion. Online fashion shopping in Bangladesh with Cash on Delivery.")).replace(/\s+/g," ").slice(0,300);
  image=(Array.isArray(item.product_images)?item.product_images[0]:"")||item.image_url||"";
  const price=Number(item.special_price||item.regular_price||0);
  schema={"@context":"https://schema.org","@type":"Product","name":item.name||"Wajiha Fusion Product","description":description,"image":Array.isArray(item.product_images)?item.product_images:(image?[image]:[]),"sku":item.product_code||String(item.id),"brand":{"@type":"Brand","name":"Wajiha Fusion"},"offers":{"@type":"Offer","url":url.origin+path,"priceCurrency":"BDT","price":price,"availability":Number(item.stock_quantity??1)>0?"https://schema.org/InStock":"https://schema.org/OutOfStock","itemCondition":"https://schema.org/NewCondition"}};
  globalKey="WF_SEO_PRODUCT_ID";globalId=String(item.id);
 }else{
  title=(item.name||"Fashion")+" Collection | Wajiha Fusion Bangladesh";
  description="Explore "+(item.name||"fashion")+" collection at Wajiha Fusion. Shop clothing online in Bangladesh with Cash on Delivery.";
  schema={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":url.origin+path,"isPartOf":{"@type":"WebSite","name":"Wajiha Fusion","url":url.origin+"/"}};
  globalKey="WF_SEO_CATEGORY_ID";globalId=String(item.id);
 }
 const asset=await env.ASSETS.fetch(new Request(url.origin+"/"));if(!asset.ok)return asset;
 let page=await asset.text();
 page=page.replace(/<title>[\s\S]*?<\/title>/i,"").replace(/<meta name="description"[^>]*>/gi,"").replace(/<link rel="canonical"[^>]*>/gi,"");
 page=page.replace("</head>","  "+wfSeoHead(path,title,description,image,schema)+"\n</head>");
 page=page.replace("</body>","<script>window."+globalKey+"="+JSON.stringify(globalId)+";</script></body>");
 return new Response(page,{headers:new Headers(asset.headers)});
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.pathname==="/api/auth/email-exists")return handleEmailExists(request,env);
 if(request.method==="GET"&&url.pathname==="/my-orders.js")return new Response("(() => {\n const cfg=window.WAJIHA_CONFIG||{},db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);\n const $=s=>document.querySelector(s),money=n=>'৳'+Number(n||0).toLocaleString('en-BD');\n const esc=s=>String(s??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\n const attr=esc;\n let orders=[],filter='all';\n const labels={new:'নতুন অর্ডার',pending:'অপেক্ষমাণ',confirmed:'নিশ্চিত',processing:'প্রসেসিং',shipped:'পাঠানো হয়েছে',delivered:'ডেলিভারি সম্পন্ন','partially delivered':'আংশিক ডেলিভারি',returned:'রিটার্ন হয়েছে',refunded:'রিফান্ড হয়েছে',cancelled:'বাতিল',canceled:'বাতিল'};\n function group(s){s=String(s||'new').toLowerCase();if(['new','pending'].includes(s))return'pending';if(s==='confirmed')return'confirmed';if(['processing','to ship','to_ship'].includes(s))return'processing';if(['shipped','to receive','to_receive'].includes(s))return'shipped';if(s==='delivered')return'delivered';if(['cancelled','canceled','returned','refunded'].includes(s))return'cancelled';return'pending'}\n function render(){const host=$('#myOrdersList'),rows=orders.filter(o=>filter==='all'||group(o.status)===filter);if(!rows.length){host.innerHTML='<div class=\"orders-empty\"><strong>কোনো অর্ডার পাওয়া যায়নি</strong><p>এই ক্যাটাগরিতে এখনো কোনো অর্ডার নেই।</p></div>';return}\n host.innerHTML=rows.map(o=>{let items=Array.isArray(o.items)?o.items:[],itemRows=items.map(it=>'<div class=\"orders-item\">'+(it.image?'<img src=\"'+attr(it.image)+'\" alt=\"\">':'<div class=\"orders-item-placeholder\">WF</div>')+'<div class=\"orders-item-info\"><strong>'+esc(it.name||'পণ্য')+'</strong><small>'+[it.color,it.size].filter(Boolean).map(esc).join(' · ')+'</small><span>'+money(it.price||0)+(Number(it.quantity||it.qty||1)>1?' × '+Number(it.quantity||it.qty):'')+'</span></div></div>').join(''),st=String(o.status||'new').toLowerCase(),date=o.created_at?new Date(o.created_at).toLocaleString('bn-BD',{dateStyle:'medium',timeStyle:'short'}):'—';\n return '<article class=\"orders-card\"><div class=\"orders-card-top\"><div><small>ORDER ID</small><strong>'+esc(o.order_number||'—')+'</strong></div><span class=\"orders-status status-'+group(st)+'\">'+esc(labels[st]||st)+'</span></div><p class=\"orders-date\">অর্ডার করা হয়েছে: '+date+'</p><div class=\"orders-items\">'+(itemRows||'<p class=\"orders-no-items\">পণ্যের বিবরণ পাওয়া যায়নি।</p>')+'</div><div class=\"orders-card-bottom\"><span>সর্বমোট</span><strong>'+money(o.total)+'</strong></div></article>'}).join('');\n }\n async function init(){const host=$('#myOrdersList');try{if(!db)throw new Error('সাইটের সংযোগ পাওয়া যায়নি।');const {data,error}=await db.auth.getSession();if(error)throw error;const user=data?.session?.user;if(!user){host.innerHTML='<div class=\"orders-empty\"><strong>আপনাকে Login করতে হবে</strong><p>অর্ডার দেখতে স্টোরে ফিরে গিয়ে আপনার অ্যাকাউন্টে Login করুন।</p><a href=\"index.html\">স্টোরে ফিরে Login করুন</a></div>';return}\n const {data:settings}=await db.from('storefront_settings').select('theme_config').eq('id',1).maybeSingle();const t=settings?.theme_config||{},root=document.documentElement.style;root.setProperty('--black',t.bg||'#f7f6fc');root.setProperty('--panel',t.panel||'#fff');root.setProperty('--gold',t.accent||'#7772b9');root.setProperty('--gold2',t.primary||'#7772b9');root.setProperty('--cream',t.text||'#292840');root.setProperty('--line',(t.bg||'#f7f6fc')==='#070707'?'#39332a':'#e5e3f0');\n const result=await db.from('customer_orders').select('*').eq('user_id',user.id).order('created_at',{ascending:false});if(result.error)throw result.error;orders=result.data||[];render()\n }catch(e){host.innerHTML='<div class=\"orders-empty\"><strong>অর্ডার লোড করা যায়নি</strong><p>'+esc(e.message||'আবার চেষ্টা করুন।')+'</p><a href=\"index.html\">স্টোরে ফিরে যান</a></div>'}}\n $('#myOrdersTabs').addEventListener('click',e=>{const b=e.target.closest('[data-order-filter]');if(!b)return;filter=b.dataset.orderFilter;$('#myOrdersTabs').querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));render()});\n init();\n})();",{headers:{"content-type":"application/javascript; charset=utf-8","cache-control":"no-store"}});
 if(request.method==="GET"&&url.pathname==="/wf-invoice.js")return new Response("(() => {\n  const esc = s => String(s ?? '').replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));\n  const money = n => '৳ ' + Number(n || 0).toLocaleString('en-BD', {minimumFractionDigits:2, maximumFractionDigits:2});\n  const loadScript = src => new Promise((resolve,reject) => {\n    const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.appendChild(s);\n  });\n  function open(order) {\n    const o=order||{}, id=String(o.order_number||o.id||'WF-ORDER');\n    const items=Array.isArray(o.items)?o.items:[];\n    const date=o.created_at?new Date(o.created_at).toLocaleString('en-US',{month:'short',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';\n    const address=[o.address,o.thana,o.district,o.delivery_area].filter(Boolean).join(', ');\n    const rows=items.map((x,i)=>{\n      const qty=Number(x.quantity||x.qty||1),price=Number(x.price||0),img=x.image_url||x.image||x.product_image||x.photo||'';\n      return '<tr><td class=\"idx\">'+(i+1)+'</td><td><div class=\"product\">'+(img?'<img src=\"'+esc(img)+'\" crossorigin=\"anonymous\" alt=\"\">':'')+'<div><b>'+esc(x.name||'Product')+'</b><small>'+esc([x.color?'Color: '+x.color:'',x.size?'Size: '+x.size:''].filter(Boolean).join(' | '))+'</small></div></div></td><td class=\"num\">'+qty+'</td><td class=\"num\">'+money(price)+'</td><td class=\"num strong\">'+money(price*qty)+'</td></tr>';\n    }).join('');\n    const subtotal=Number(o.subtotal ?? items.reduce((s,x)=>s+Number(x.price||0)*Number(x.quantity||x.qty||1),0));\n    const delivery=Number(o.delivery_charge??o.delivery_fee??o.shipping_fee??0),discount=Number(o.discount??o.discount_amount??0)+Number(o.wallet_used||0)+Number(o.lucky_wheel_discount||0);\n    const total=Number(o.total||Math.max(0,subtotal+delivery-discount));\n    const payment=String(o.payment_method||'cod').toLowerCase().includes('cod')?'Cash on Delivery (COD)':String(o.payment_method||'Cash on Delivery (COD)');\n    const html='<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>'+esc(id)+' | Wajiha Fusion</title>'+\n    '<link href=\"https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Playfair+Display:wght@600;700&display=swap\" rel=\"stylesheet\">'+\n    '<style>'+\n    '*{box-sizing:border-box}body{margin:0;background:#f3eff7;color:#351047;font:14px/1.45 \"DM Sans\",Arial,sans-serif}.sheet{position:relative;width:100%;max-width:900px;margin:18px auto;background:#fff;border:1px solid #eadcf2;overflow:hidden;box-shadow:0 15px 45px #39104a18}.hero{position:relative;min-height:175px;padding:24px 34px;display:flex;align-items:center;justify-content:space-between;gap:18px;background:linear-gradient(112deg,#fbf5ff 0%,#f0dcfa 56%,#d5a6e8 57%,#7a078d 68%,#3b0052 100%);color:#42065c;isolation:isolate}.hero:after{content:\"\";position:absolute;z-index:-1;right:17%;top:-72px;width:230px;height:300px;border-radius:50%;border-right:25px solid #f8eaff;border-left:12px solid #c47add;transform:rotate(24deg);opacity:.8}.hero:before{content:\"\";position:absolute;z-index:-1;right:0;top:0;width:39%;height:100%;background:linear-gradient(125deg,#76058b,#3c0055);clip-path:ellipse(82% 120% at 100% 50%)}.brand{display:flex;align-items:center;gap:16px}.wfmark{width:112px;height:104px;display:grid;place-items:center;border-right:3px solid #4c0b67;padding-right:15px}.wfmark svg{width:96px;height:92px}.brandname{font:700 clamp(26px,4vw,42px) \"Playfair Display\",Georgia,serif;line-height:1.05}.tag{font:600 16px \"Playfair Display\",Georgia,serif;text-align:center;margin-top:9px}.thanksTop{color:white;text-align:center;font:italic 27px \"Playfair Display\",Georgia,serif;max-width:210px}.thanksTop svg{display:block;width:58px;height:58px;margin:0 auto 2px}.thanksTop span{display:block;font-family:cursive;font-size:39px;font-weight:400}.thanksTop small{display:block;font-size:14px;margin-top:2px}.meta{display:grid;grid-template-columns:1fr 1fr 1fr;background:#f4e7fb;margin:0 26px;padding:20px 18px;border-radius:18px;gap:12px}.metaItem{display:flex;gap:12px;align-items:center;padding:0 12px;border-right:1px solid #d5b3e8;min-width:0}.metaItem:last-child{border:0}.mi{font-size:27px;color:#650c7b}.meta small{display:block;color:#6f5578;font-size:11px}.meta strong{display:block;font-size:14px;overflow-wrap:anywhere;color:#4d075f}.rule{height:2px;background:#b97bd0;margin:0 26px 24px}.tableWrap{padding:0 26px}table{width:100%;border-collapse:separate;border-spacing:0;border:1px solid #e5c9f0;border-radius:16px;overflow:hidden}thead{background:linear-gradient(90deg,#4d0064,#79068d);color:#fff}th{padding:14px 12px;text-align:left;font-size:13px}th.num,td.num{text-align:right}td{padding:12px;border-bottom:1px solid #ead9f1;color:#351047}tbody tr:last-child td{border-bottom:0}.idx{width:42px;text-align:center}.product{display:flex;align-items:center;gap:12px}.product img{width:72px;height:78px;object-fit:contain;border-radius:12px;background:#f1e1f8}.product b{font-size:14px}.product small{display:block;color:#745d7d;font-size:11px;margin-top:5px}.strong{font-weight:800}.details{display:grid;grid-template-columns:1.1fr .9fr;gap:24px;padding:22px 26px 12px}.ship,.totals,.pay{background:#f3e3fb;border-radius:18px;padding:18px 20px}.ship h3,.pay h3{margin:0 0 13px;font-size:16px;color:#4e0866}.ship p{margin:8px 0;color:#442251}.totals{padding:17px 20px}.totalrow{display:flex;justify-content:space-between;gap:14px;padding:6px 2px;color:#351047}.totalrow.discount span{color:#16813b}.totalrow.grand{margin:7px -20px -17px;padding:13px 20px;background:linear-gradient(90deg,#51006b,#7c078f);color:white;border-radius:0 0 18px 18px;font-size:19px;font-weight:800}.pay{display:inline-block;margin:0 26px 10px;min-width:270px;padding:12px 18px}.pay h3{margin-bottom:4px}.pay p{margin:0;color:#432052}.barcode{text-align:center;padding:5px 26px 12px}.barcode svg{width:min(520px,90%);height:76px}.barcode strong{display:block;letter-spacing:3px;font-size:15px;color:#32113d}.closing{position:relative;z-index:2;margin:5px 56px 12px;padding:15px 20px;border-radius:18px;background:#f1def9;text-align:center;color:#4a075f;font:italic 19px \"Playfair Display\",Georgia,serif}.closing small{display:block;font:600 11px \"DM Sans\",Arial,sans-serif;margin-top:5px}.floral{position:absolute;z-index:1;bottom:54px;width:110px;height:155px;pointer-events:none;opacity:.92}.floral.left{left:-5px}.floral.right{right:-5px;transform:scaleX(-1)}.footer{position:relative;z-index:3;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:20px 18px;background:linear-gradient(90deg,#4a0062,#700783);color:#fff;text-align:center;font-size:12px}.footer span{border-right:1px solid #d4a4e3}.footer span:last-child{border:0}.actions{display:flex;justify-content:center;gap:10px;padding:16px;flex-wrap:wrap}.actions button{border:0;border-radius:24px;padding:12px 20px;background:#65077c;color:#fff;font-weight:700;cursor:pointer}.actions button.alt{background:#8d54a2}.note{font-size:10px;color:#896f91;text-align:center;margin:0 0 14px}@media(max-width:650px){.hero{padding:18px 14px;min-height:140px}.wfmark{width:66px;height:70px;padding-right:7px}.wfmark svg{width:62px;height:65px}.brand{gap:8px}.brandname{font-size:22px}.tag{font-size:10px}.thanksTop{font-size:17px;max-width:110px}.thanksTop svg{width:34px;height:34px}.thanksTop span{font-size:25px}.thanksTop small{font-size:10px}.meta{margin:0 10px;padding:13px 6px;gap:3px}.metaItem{padding:0 5px;gap:5px}.mi{font-size:17px}.meta small{font-size:8px}.meta strong{font-size:9px}.rule{margin:0 10px 15px}.tableWrap{padding:0 10px}th,td{padding:8px 5px;font-size:9px}.product{gap:5px}.product img{width:38px;height:44px}.product b{font-size:9px}.product small{font-size:8px}.details{grid-template-columns:1fr;gap:10px;padding:14px 10px 8px}.ship,.totals{padding:13px}.ship h3{font-size:13px}.ship p,.totalrow{font-size:11px}.totalrow.grand{margin:7px -13px -13px;padding:11px 13px}.pay{margin:0 10px 8px;min-width:0}.barcode{padding:4px 10px 9px}.barcode svg{height:55px}.barcode strong{font-size:11px;letter-spacing:2px}.closing{margin:4px 18px 10px;padding:12px;font-size:14px}.floral{width:62px;height:92px;bottom:48px}.footer{padding:14px 5px;font-size:8px}.actions button{font-size:11px;padding:11px 14px}}@media print{body{background:#fff}.sheet{max-width:none;margin:0;border:0;box-shadow:none}.actions,.note{display:none}@page{size:A4;margin:0}}'+\n    '</style></head><body><main class=\"sheet\" id=\"wfInvoice\">'+\n    '<header class=\"hero\"><div class=\"brand\"><div class=\"wfmark\"><svg viewBox=\"0 0 100 100\" aria-hidden=\"true\"><path d=\"M13 37Q50 3 87 37M50 9q-8 0-8 9t8 9\" fill=\"none\" stroke=\"#4b075e\" stroke-width=\"3\" stroke-linecap=\"round\"/><path d=\"M18 38l32 14 32-14\" fill=\"none\" stroke=\"#4b075e\" stroke-width=\"2\"/><text x=\"50\" y=\"82\" text-anchor=\"middle\" font-family=\"Georgia\" font-size=\"49\" font-weight=\"bold\" fill=\"#5b0875\">WF</text></svg></div><div><div class=\"brandname\">Wajiha Fusion</div><div class=\"tag\">Fashion for Every You</div></div></div><div class=\"thanksTop\"><svg viewBox=\"0 0 80 82\" aria-hidden=\"true\"><path d=\"M18 27V18a22 22 0 0 1 44 0v9\" fill=\"none\" stroke=\"white\" stroke-width=\"4\" stroke-linecap=\"round\"/><path d=\"M12 27h56l-5 48H17z\" fill=\"#f6e6ff\" stroke=\"white\" stroke-width=\"2\"/><path d=\"M40 63C13 46 27 31 40 43c13-12 27 3 0 20Z\" fill=\"#69077d\"/></svg><span>Thank You</span><small>for Shopping with us! ♡</small></div></header>'+\n    '<section class=\"meta\"><div class=\"metaItem\"><span class=\"mi\">▤</span><div><small>Invoice No:</small><strong>'+esc(id)+'</strong></div></div><div class=\"metaItem\"><span class=\"mi\">▦</span><div><small>Order Date:</small><strong>'+esc(date)+'</strong></div></div><div class=\"metaItem\"><span class=\"mi\">🛒</span><div><small>Order ID:</small><strong>'+esc(id)+'</strong></div></div></section><div class=\"rule\"></div>'+\n    '<div class=\"tableWrap\"><table><thead><tr><th>#</th><th>Product</th><th class=\"num\">Qty</th><th class=\"num\">Unit Price</th><th class=\"num\">Total</th></tr></thead><tbody>'+ (rows||'<tr><td colspan=\"5\">No product details available</td></tr>')+'</tbody></table></div>'+\n    '<section class=\"details\"><div class=\"ship\"><h3>🚚 &nbsp; Delivery Information</h3><p>⌖ &nbsp; '+esc(address||'Address not provided')+'</p><p>☎ &nbsp; '+esc(o.customer_phone||'')+'</p></div><div class=\"totals\"><div class=\"totalrow\"><span>Subtotal</span><b>'+money(subtotal)+'</b></div><div class=\"totalrow\"><span>Delivery Charge</span><b>'+money(delivery)+'</b></div><div class=\"totalrow discount\"><span>Discount</span><b>− '+money(discount)+'</b></div><div class=\"totalrow grand\"><span>Total Amount</span><b>'+money(total)+'</b></div></div></section>'+\n    '<section class=\"pay\"><h3>✓ &nbsp; Payment Method</h3><p>'+esc(payment)+'</p></section>'+\n    '<section class=\"barcode\"><svg id=\"wfBarcode\"></svg><strong>'+esc(id)+'</strong></section>'+\n    '<svg class=\"floral left\" viewBox=\"0 0 120 170\" aria-hidden=\"true\"><g fill=\"#b86bd2\" stroke=\"#8c36a8\" stroke-width=\"1.5\"><path d=\"M8 166Q8 90 48 18Q53 90 8 166Z\"/><path d=\"M15 160Q28 75 91 39Q74 115 15 160Z\"/><path d=\"M7 150Q-2 83 10 48Q37 105 7 150Z\"/><path d=\"M17 164Q62 83 111 83Q74 145 17 164Z\"/><path d=\"M9 166Q-5 125 2 100Q25 127 9 166Z\"/></g><path d=\"M9 168Q28 93 49 24M15 163Q52 103 105 84\" fill=\"none\" stroke=\"#f2d9ff\" stroke-width=\"2\"/></svg><svg class=\"floral right\" viewBox=\"0 0 120 170\" aria-hidden=\"true\"><g fill=\"#b86bd2\" stroke=\"#8c36a8\" stroke-width=\"1.5\"><path d=\"M8 166Q8 90 48 18Q53 90 8 166Z\"/><path d=\"M15 160Q28 75 91 39Q74 115 15 160Z\"/><path d=\"M7 150Q-2 83 10 48Q37 105 7 150Z\"/><path d=\"M17 164Q62 83 111 83Q74 145 17 164Z\"/><path d=\"M9 166Q-5 125 2 100Q25 127 9 166Z\"/></g><path d=\"M9 168Q28 93 49 24M15 163Q52 103 105 84\" fill=\"none\" stroke=\"#f2d9ff\" stroke-width=\"2\"/></svg><section class=\"closing\">♡ &nbsp; Thank you for being a part of Wajiha Fusion!<small>Shop Smart &nbsp; • &nbsp; Shop Better &nbsp; • &nbsp; Shop with Wajiha Fusion</small></section>'+\n    '<footer class=\"footer\"><span>🚚 &nbsp; Free Shipping</span><span>✓ &nbsp; Secure Shopping</span><span>↻ &nbsp; Easy Returns</span><span>◇ &nbsp; Premium Quality</span></footer></main>'+\n    '<div class=\"actions\"><button id=\"downloadPng\">DOWNLOAD IMAGE</button><button id=\"downloadPdf\">DOWNLOAD PDF</button><button class=\"alt\" onclick=\"window.print()\">PRINT</button><button class=\"alt\" onclick=\"window.close()\">CLOSE</button></div><p class=\"note\">Barcode encodes this order ID for quick lookup in the admin order list.</p>'+\n    '<script src=\"https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js\"><\\/script><script src=\"https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js\"><\\/script><script src=\"https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js\"><\\/script>'+\n    '<script>const node=document.getElementById(\"wfInvoice\");function ready(){if(window.JsBarcode){try{JsBarcode(\"#wfBarcode\",'+JSON.stringify(id)+',{format:\"CODE128\",lineColor:\"#171019\",width:2,height:64,displayValue:false,margin:0});}catch(e){console.warn(e)}}}ready();async function capture(){await document.fonts.ready;await Promise.all(Array.from(document.images).map(i=>i.complete?Promise.resolve():new Promise(r=>{i.onload=r;i.onerror=r})));return html2canvas(node,{scale:2,backgroundColor:\"#ffffff\",useCORS:true,logging:false})}document.getElementById(\"downloadPng\").onclick=async function(){const b=this;b.disabled=true;b.textContent=\"PREPARING...\";try{const c=await capture(),a=document.createElement(\"a\");a.download='+JSON.stringify(\"Wajiha-Fusion-Invoice-\"+id.replace(/[^a-zA-Z0-9_-]/g,\"\")+\".png\")+' ;a.href=c.toDataURL(\"image/png\");a.click()}catch(e){alert(\"Image download failed. Please try Print.\");console.error(e)}finally{b.disabled=false;b.textContent=\"DOWNLOAD IMAGE\"}};document.getElementById(\"downloadPdf\").onclick=async function(){const b=this;b.disabled=true;b.textContent=\"PREPARING...\";try{const c=await capture(),img=c.toDataURL(\"image/png\"),{jsPDF}=window.jspdf,pdf=new jsPDF({orientation:\"portrait\",unit:\"mm\",format:\"a4\"}),w=210,h=c.height*w/c.width;let y=0;while(y<h){if(y>0)pdf.addPage();pdf.addImage(img,\"PNG\",0,-y,w,h,undefined,\"FAST\");y+=297}pdf.save('+JSON.stringify(\"Wajiha-Fusion-Invoice-\"+id.replace(/[^a-zA-Z0-9_-]/g,\"\")+\".pdf\")+' )}catch(e){alert(\"PDF download failed. Please try Print.\");console.error(e)}finally{b.disabled=false;b.textContent=\"DOWNLOAD PDF\"}};<\\/script></body></html>';\n    const w=window.open('','_blank');if(!w){alert('Please allow pop-ups to open the invoice.');return;}w.document.open();w.document.write(html);w.document.close();\n  }\n  window.WFInvoice={open};\n})();",{headers:{"content-type":"application/javascript; charset=utf-8","cache-control":"no-store"}});
 if(request.method==="GET"&&(url.pathname==="/sitemap.xml"||url.pathname.startsWith("/product/")||url.pathname.startsWith("/category/"))){const seo=await wfSeoRoute(request,env,url);if(seo)return seo;}
 if(url.pathname==="/api/turnstile/verify"&&request.method==="POST"){
  try{
   if(!env.TURNSTILE_SECRET_KEY)return json({success:false,error:"Turnstile is not configured."},503);
   const input=await request.json().catch(()=>({})),token=String(input.token||"").trim();
   if(!token||token.length>2048)return json({success:false,error:"Verification token is missing."},400);
   const form=new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token});
   const ip=request.headers.get("CF-Connecting-IP");if(ip)form.set("remoteip",ip);
   const check=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:form.toString()});
   const result=await check.json().catch(()=>({success:false,"error-codes":["invalid-json-response"]}));
   if(!check.ok){
    const codes=Array.isArray(result["error-codes"])?result["error-codes"].join(", "):"no-error-code-returned";
    console.warn("Turnstile Siteverify HTTP error:",check.status,codes);
    return json({success:false,error:"Cloudflare Siteverify HTTP "+check.status+" ("+codes+")."},502);
   }
   if(!result.success){
    const codes=Array.isArray(result["error-codes"])?result["error-codes"].join(", "):"unknown-error";
    console.warn("Turnstile verification rejected:",codes);
    return json({success:false,error:"Cloudflare verification rejected the token ("+codes+"). আবার নতুন করে verify করুন।"},403);
   }
   if(result.hostname!==url.hostname){
    console.warn("Turnstile hostname mismatch:",{tokenHostname:result.hostname,requestHostname:url.hostname});
    return json({success:false,error:"Verification hostname mismatch. Sitekey-এর allowed hostname ও website hostname মিলিয়ে দেখুন।"},403);
   }
   return json({success:true});
  }catch(e){console.error("Turnstile verification error:",e?.message||e);return json({success:false,error:"Verification service unavailable."},502)}
 }
 if(url.pathname==="/api/auth/send-sms")return handleSupabaseSendSms(request,env);

 if(url.pathname==="/api/webhooks/dropshipping/dropbazar"&&request.method==="POST"){
  try{
   if(!env.DROPBAZAR_WEBHOOK_SECRET||!env.SUPABASE_SERVICE_ROLE_KEY)return json({error:"Webhook is not configured."},503);
   const rawBody=await request.text();
   if(!await verifyWebhook(request,env,rawBody))return json({error:"Invalid webhook signature."},401);
   const payload=JSON.parse(rawBody),event=String(payload.event||""),data=payload.data||{},deliveryId=String(payload.delivery_id||"");
   if(!["order.placed","order.status_changed","order.payment_status_changed"].includes(event))return json({received:true,ignored:true});
   if(!deliveryId)return json({error:"Missing delivery_id."},400);
   const seen=await supabase("dropbazar_webhook_deliveries?delivery_id=eq."+encodeURIComponent(deliveryId)+"&select=delivery_id",{},env);
   if(!seen.ok)throw new Error("Could not check webhook delivery.");
   if((await seen.json()).length)return json({received:true,duplicate:true});
   const orderNumber=String(data.external_order_id||"").trim();
   if(!/^WF-[A-Za-z0-9-]{6,40}$/.test(orderNumber))return json({error:"Missing or invalid external_order_id."},400);
   const process=String(data.order_process||"").toLowerCase(),status=String(data.status||"").toLowerCase();
   const map={accepted:"Processing",collected:"Processing",booked:"Processing",packed:"Processing",courier_pending:"Shipped",delivered:"Delivered",courier_delivered:"Delivered",partial_delivered:"Partially Delivered",courier_returned:"Returned",cancelled:"Cancelled",courier_cancelled:"Cancelled",refunded:"Refunded",pending:"Pending",processing:"Processing",shipped:"Shipped",returned:"Returned"};
   const patch={supplier_order_id:data.id??null,supplier_order_number:data.order_number??null,supplier_status:data.status??null,supplier_order_process:data.order_process??null,supplier_payment_status:data.payment_status??null,supplier_courier:data.courier??null,supplier_last_delivery_id:deliveryId};
   if(event==="order.status_changed"){const next=map[process]||map[status];if(next)patch.status=next}
   const q="customer_orders?order_number=eq."+encodeURIComponent(orderNumber);
   const response=await supabase(q,{method:"PATCH",headers:{"Prefer":"return=representation"},body:JSON.stringify(patch)},env);
   if(!response.ok)throw new Error("Could not update the matching store order. Check the Supplier migration SQL.");
   const updated=await response.json();if(!updated.length)return json({error:"Matching Wajiha Fusion order not found."},404);
   const mark=await supabase("dropbazar_webhook_deliveries",{method:"POST",headers:{"Prefer":"return=minimal"},body:JSON.stringify({delivery_id:deliveryId,event,occurred_at:payload.occurred_at||null})},env);
   if(mark.status===409)return json({received:true,duplicate:true});
   if(!mark.ok)throw new Error("Could not record webhook delivery.");
   return json({received:true,order_number:orderNumber,event});
  }catch(e){return json({error:e.message||"Webhook processing failed."},500)}
 }
 if(url.pathname==="/api/order-status"&&request.method==="POST"){
  try{
   if(!env.SUPABASE_SERVICE_ROLE_KEY)return json({error:"Order lookup is temporarily unavailable."},500);
   const input=await request.json().catch(()=>({})),orderNumber=String(input.order_number||"").trim(),phone=String(input.phone||"").trim(),digits=phone.replace(/[^0-9]/g,"");
   if(!/^WF-[0-9]{10,16}$/.test(orderNumber)||digits.length<10||digits.length>13)return json({error:"সঠিক Order ID ও মোবাইল নম্বর দিন।"},400);
   let local=digits;
   if(local.startsWith("00880"))local=local.slice(2);
   if(local.startsWith("8801")&&local.length===13)local="0"+local.slice(3);
   if(local.startsWith("01")&&local.length===11){
    const variants=[local,"+88"+local,"88"+local];
    let rows=[];
    for(const candidate of variants){
     const q=SUPABASE_URL+"/rest/v1/customer_orders?order_number=eq."+encodeURIComponent(orderNumber)+"&customer_phone=eq."+encodeURIComponent(candidate)+"&select=order_number,status,total,created_at&limit=1";
     const r=await fetch(q,{headers:{"apikey":env.SUPABASE_SERVICE_ROLE_KEY,"Authorization":"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY}});
     if(!r.ok)throw new Error("Order lookup failed.");
     rows=await r.json();
     if(rows.length)break;
    }
    if(!rows.length)return json({error:"এই Order ID ও মোবাইল নম্বর দিয়ে অর্ডার পাওয়া যায়নি।"},404);
    const o=rows[0];return json({order_number:o.order_number,status:o.status||"New",total:o.total,created_at:o.created_at});
   }
   return json({error:"সঠিক বাংলাদেশি মোবাইল নম্বর দিন।"},400);
  }catch(e){return json({error:e.message||"Order lookup failed."},500)}
 }
 if(url.pathname.startsWith("/api/")){
  if(!await isAdmin(request))return json({error:"Admin access required."},401);
  if(url.pathname.startsWith("/api/dropbazar/"))return handleDropbazar(request,env,url);
  return json({error:"Not found."},404);
 }

 const assetResponse=await env.ASSETS.fetch(request);
 if(request.method!=="GET"||!["/","/index.html"].includes(url.pathname)||!assetResponse.ok)return assetResponse;
 let page=await assetResponse.text();
 const verificationTag='<meta name="google-site-verification" content="HfrEUhkcJdrzSWSBHIedf03WQ-A-iMOIqaUqLlOatcM" />';
 if(!page.includes('google-site-verification'))page=page.replace('</head>',verificationTag+'</head>');
 if(!page.includes('id="specialOffers"')){
  const offers=`
  <section id="specialOffers" class="special-offers" aria-label="Special offers">
   <div class="special-offers-heading"><p class="eyebrow">EXCLUSIVE REWARDS</p><h2>Special Offers</h2><p>More reasons to enjoy shopping with Wajiha Fusion</p></div>
   <div class="special-offer-grid">
    <a class="special-offer-card referral-offer-card" href="#account" id="homeReferralOffer"><span class="offer-card-kicker">SHARE THE LOVE</span><span class="offer-art referral-art" aria-hidden="true"><i>✦</i><b>🎁</b><em>৳</em></span><span class="offer-card-title">REFER &amp; EARN</span><strong class="offer-card-amount">৳৫০ + ৳৫০</strong><span class="offer-card-copy">বন্ধুর প্রথম অর্ডার Delivered হলে দুজনেই পাবেন ৳৫০ করে বোনাস।</span><span class="offer-card-cta">GET YOUR REFERRAL CODE <b>→</b></span></a>
    <a class="special-offer-card mystery-offer-card" href="#shop" id="homeMysteryOffer"><span class="offer-card-kicker">A LITTLE MAGIC FOR YOU</span><span class="offer-art mystery-art" aria-hidden="true"><i>✦</i><b>🎁</b><em>✧</em></span><span class="offer-card-title">MYSTERY BOX</span><strong class="offer-card-amount">OPEN YOUR SURPRISE</strong><span class="offer-card-copy">লগইন করে checkout-এ ৳৫০ বা তার বেশি পণ্যের অর্ডারে খুলুন Mystery Box। জিততে পারেন ৳০–৳৭০ Discount!</span><span class="offer-card-cta">EXPLORE COLLECTION <b>→</b></span></a>
   </div>
  </section>`;
  const styles=`<style id="wf-special-offers-style">
  .special-offers{padding:76px 6vw 82px;background:var(--black);color:var(--cream)}.special-offers-heading{text-align:center;margin:0 auto 30px;max-width:560px}.special-offers-heading .eyebrow{margin:0 0 10px}.special-offers-heading h2{font:600 clamp(28px,3.5vw,42px)/1.15 'Playfair Display',serif;margin:0 0 9px;color:var(--cream)}.special-offers-heading>p:last-child{margin:0;color:var(--muted);font-size:13px}
  .special-offer-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;max-width:1120px;margin:auto}.special-offer-card{position:relative;isolation:isolate;overflow:hidden;min-height:310px;border-radius:20px;padding:28px 30px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;text-decoration:none;box-shadow:0 16px 38px rgba(0,0,0,.16);transition:transform .25s,box-shadow .25s}.special-offer-card:hover{transform:translateY(-4px);box-shadow:0 22px 44px rgba(0,0,0,.24)}
  .referral-offer-card{background:linear-gradient(120deg,#f2e9fb,#e8d9f7 58%,#d7c0ed);color:#39214e;border:1px solid #e1d0f2}.mystery-offer-card{background:radial-gradient(circle at 78% 18%,rgba(199,158,83,.22),transparent 32%),linear-gradient(125deg,#241532,#3d2454 58%,#21132e);color:#fff;border:1px solid rgba(226,196,135,.48)}
  .offer-card-kicker{font-size:9px;font-weight:800;letter-spacing:.2em;opacity:.78;position:relative;z-index:1}.offer-card-title{font:700 14px 'Manrope',sans-serif;letter-spacing:.16em;margin-top:18px;position:relative;z-index:1}.offer-card-amount{font:700 clamp(22px,2.6vw,31px)/1.2 'Playfair Display',serif;margin:5px 0 9px;position:relative;z-index:1;color:inherit}.mystery-offer-card .offer-card-amount{font-size:clamp(17px,2vw,25px);color:#f3d99f}.offer-card-copy{font-family:'Hind Siliguri','DM Sans',sans-serif;font-size:13px;line-height:1.75;max-width:390px;position:relative;z-index:1;opacity:.88}.offer-card-cta{font-size:9px;font-weight:800;letter-spacing:.13em;margin-top:19px;display:flex;align-items:center;gap:10px;position:relative;z-index:1}.offer-card-cta b{font-size:17px;transition:transform .2s}.special-offer-card:hover .offer-card-cta b{transform:translateX(4px)}
  .offer-art{position:absolute;right:28px;top:50%;transform:translateY(-50%);width:148px;height:148px;border-radius:50%;display:grid;place-items:center;z-index:0}.offer-art b{font-size:76px;filter:drop-shadow(0 12px 12px rgba(0,0,0,.18));transform:rotate(-7deg)}.offer-art i,.offer-art em{position:absolute;font-style:normal;font-size:24px;color:#9b70bd}.offer-art i{top:9px;right:17px}.offer-art em{bottom:14px;left:8px;font-size:30px}.referral-art{background:radial-gradient(circle,#fff9ff,rgba(255,255,255,.22) 68%,transparent 70%)}.mystery-art{background:radial-gradient(circle,rgba(229,193,121,.22),rgba(229,193,121,.04) 66%,transparent 68%)}.mystery-art i,.mystery-art em{color:#e8c77f}
  @media(max-width:700px){.special-offers{padding:48px 16px 54px}.special-offers-heading{margin-bottom:22px}.special-offer-grid{grid-template-columns:1fr;gap:14px}.special-offer-card{min-height:270px;padding:23px 22px;border-radius:16px}.offer-art{right:13px;width:116px;height:116px;opacity:.9}.offer-art b{font-size:62px}.offer-card-copy{max-width:75%;font-size:12px}.offer-card-title{margin-top:14px}.offer-card-cta{margin-top:15px}}@media(max-width:390px){.special-offer-card{min-height:286px}.offer-art{top:24px;right:8px;transform:none;width:94px;height:94px}.offer-art b{font-size:52px}.offer-card-copy{max-width:100%;padding-right:35px}}
  </style>`;
  page=page.replace('<section class="editorial-banners">',offers+'<section class="editorial-banners">').replace('</head>',styles+'</head>');
  page=page.replace('</body>','<script>document.getElementById("homeReferralOffer")?.addEventListener("click",function(e){e.preventDefault();document.getElementById("accountToggle")?.click()});</script></body>');
 }
 if(url.pathname==="/"||url.pathname==="/index.html"){
  const comboSwipeStyle=`<style id="wf-mobile-combo-swipe">@media(max-width:650px){#bundleOffersGrid{display:flex;gap:14px;overflow-x:auto;overflow-y:hidden;padding:2px 4vw 14px;margin:0 -4vw;scroll-snap-type:x mandatory;scroll-padding-inline:4vw;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;scrollbar-width:none}#bundleOffersGrid::-webkit-scrollbar{display:none}#bundleOffersGrid>.wf-combo-card{flex:0 0 min(86vw,360px);min-width:0;scroll-snap-align:start}}</style>`;
  if(!page.includes('id="wf-mobile-combo-swipe"'))page=page.replace("</head>",comboSwipeStyle+"</head>");
 }
 return new Response(page,{status:assetResponse.status,statusText:assetResponse.statusText,headers:new Headers(assetResponse.headers)});
}};