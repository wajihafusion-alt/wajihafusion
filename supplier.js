(()=>{
 const $=s=>document.querySelector(s),cfg=window.WAJIHA_CONFIG||{},db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage,storageKey:'wf-admin-session-v1'}});
 let page=1,categoryId="",categories=[],lastType="products",lastQuery="";
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=n=>"৳"+Number(n||0).toLocaleString("en-BD");
 function selectedImportColors(){return [...new Set(String($("#supplierImportColors")?.value||"").split(/[,،;；\\n]+/).map(x=>x.trim()).filter(Boolean))];}
 function mergeColors(base,extra){return [...new Set([...(Array.isArray(base)?base:[]),...(Array.isArray(extra)?extra:[])].map(x=>String(x).trim()).filter(Boolean))];}
 const msg=s=>{$("#supplierMessage").textContent=s};
 async function api(path){
  const {data:{session}}=await db.auth.getSession();
  if(!session?.access_token)throw new Error("Admin login প্রয়োজন।");
  const r=await fetch(path,{headers:{Authorization:"Bearer "+session.access_token,Accept:"application/json"}});
  const raw=await r.text();
  let body={};
  try{body=raw?JSON.parse(raw):{};}catch{body={message:raw.slice(0,500)||"Empty response"};}
  const details=[];
  if(typeof body.message==="string")details.push(body.message);
  if(typeof body.error==="string")details.push(body.error);
  if(Array.isArray(body.errors))body.errors.forEach(x=>{if(typeof x==="string")details.push(x);else if(x?.message)details.push(x.message);else if(x?.detail)details.push(x.detail);});
  if(Array.isArray(body.messages))body.messages.forEach(x=>{if(typeof x==="string")details.push(x);else if(x?.message)details.push(x.message);});
  if(body.data?.message)details.push(body.data.message);
  const detail=[...new Set(details)].join(" | ")||raw.slice(0,500)||"No response details";
  if(!r.ok||body.success===false)throw new Error("HTTP "+r.status+" — "+detail.slice(0,700));
  return body.data??body;
 }
 function chooseCategory(localCats,title){
  return new Promise(resolve=>{
   if(!document.getElementById("wfSupplierCategoryPickerStyle")){
    const style=document.createElement("style");style.id="wfSupplierCategoryPickerStyle";style.textContent=`
    .wf-cat-picker-backdrop{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:14px;background:rgba(0,0,0,.78);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px)}
    .wf-cat-picker{width:min(100%,760px);max-height:min(92dvh,900px);display:flex;flex-direction:column;overflow:hidden;border:1px solid #c99d3c;border-radius:24px;background:radial-gradient(ellipse at 12% 0%,rgba(212,175,55,.12),transparent 42%),linear-gradient(155deg,#17130f,#090909 72%);box-shadow:0 24px 90px rgba(0,0,0,.65),0 0 24px rgba(212,175,55,.12);color:#f6efdf}
    .wf-cat-picker-head{display:flex;align-items:center;gap:12px;padding:18px 18px 14px;border-bottom:1px solid rgba(212,175,55,.16)}
    .wf-cat-picker-tag{display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;border-radius:13px;background:linear-gradient(135deg,#f3d27e,#b8872d);color:#1b1408;font-size:22px}
    .wf-cat-picker-title{flex:1;min-width:0}.wf-cat-picker-title strong{display:block;font:700 21px Georgia,serif;color:#f4d98f}.wf-cat-picker-title small{display:block;margin-top:4px;color:#bdb3a2;font-size:12px}
    .wf-cat-picker-close{width:38px;height:38px;border:1px solid rgba(212,175,55,.4);border-radius:50%;background:#17130f;color:#e7c56f;font-size:23px}
    .wf-cat-picker-search{position:relative;padding:14px 16px 10px}.wf-cat-picker-search input{box-sizing:border-box;width:100%;height:48px;padding:0 15px 0 43px;border:1px solid rgba(212,175,55,.28);border-radius:13px;background:#201b23;color:#fff;font-size:15px;outline:none}.wf-cat-picker-search input:focus{border-color:#d8b85f;box-shadow:0 0 0 3px rgba(212,175,55,.12)}.wf-cat-picker-search span{position:absolute;left:31px;top:26px;color:#d8bd78;font-size:19px}
    .wf-cat-picker-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:4px 16px 16px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#927137 #17130d}
    .wf-cat-picker-card{position:relative;display:flex;align-items:center;gap:10px;min-width:0;min-height:88px;padding:8px;border:1px solid rgba(212,175,55,.2);border-radius:15px;background:linear-gradient(125deg,#25212a,#151218);color:#f5eddf;text-align:left;cursor:pointer;transition:border-color .18s,background .18s,box-shadow .18s}
    .wf-cat-picker-card:active{transform:scale(.985)}.wf-cat-picker-card.is-selected{border:2px solid #e5bd59;padding:7px;background:linear-gradient(120deg,rgba(102,65,143,.48),rgba(212,175,55,.13));box-shadow:0 0 17px rgba(212,175,55,.19)}
    .wf-cat-picker-thumb{display:grid;place-items:center;flex:0 0 76px;width:76px;height:70px;overflow:hidden;border-radius:10px;background:linear-gradient(135deg,#493b29,#211a2a);color:#e4c16b;font-size:25px}.wf-cat-picker-thumb img{width:100%;height:100%;object-fit:cover}
    .wf-cat-picker-name{flex:1;min-width:0;font-size:13px;font-weight:700;line-height:1.3;overflow-wrap:anywhere}.wf-cat-picker-check{display:grid;place-items:center;flex:0 0 23px;width:23px;height:23px;border:2px solid #77717e;border-radius:50%;color:transparent;font-size:14px}.wf-cat-picker-card.is-selected .wf-cat-picker-check{border-color:#bd45ee;background:#bd45ee;color:white}
    .wf-cat-picker-empty{grid-column:1/-1;padding:28px 8px;text-align:center;color:#aaa}.wf-cat-picker-foot{display:flex;gap:10px;padding:12px 16px max(14px,env(safe-area-inset-bottom));border-top:1px solid rgba(212,175,55,.18);background:rgba(0,0,0,.24)}
    .wf-cat-picker-reset,.wf-cat-picker-confirm{min-height:48px;border-radius:13px;font-size:13px;font-weight:800}.wf-cat-picker-reset{flex:0 0 34%;border:1px solid rgba(188,74,225,.4);background:#1b1221;color:#dba2f3}.wf-cat-picker-confirm{flex:1;border:1px solid #f2d17b;background:linear-gradient(120deg,#f5d77e,#bf8d31);color:#171109;box-shadow:0 6px 18px rgba(191,141,49,.18)}
    @media(max-width:420px){.wf-cat-picker-backdrop{padding:8px}.wf-cat-picker{border-radius:19px;max-height:94dvh}.wf-cat-picker-head{padding:14px}.wf-cat-picker-title strong{font-size:18px}.wf-cat-picker-grid{gap:8px;padding:4px 10px 12px}.wf-cat-picker-card{min-height:76px;gap:7px;padding:6px;border-radius:12px}.wf-cat-picker-card.is-selected{padding:5px}.wf-cat-picker-thumb{flex-basis:58px;width:58px;height:62px}.wf-cat-picker-name{font-size:12px}.wf-cat-picker-check{width:20px;height:20px;flex-basis:20px}.wf-cat-picker-foot{padding-left:10px;padding-right:10px}}
    @media(prefers-reduced-motion:reduce){.wf-cat-picker-card{transition:none}}
    `;document.head.appendChild(style);
   }
   const backdrop=document.createElement("div");backdrop.className="wf-cat-picker-backdrop";const current={id:String(localCats[0]?.id??"")};
   const imageOf=c=>c.image_url||c.image||c.thumbnail||c.icon_url||c.photo||"";
   const grid=document.createElement("div");const searchInput=document.createElement("input");
   const finish=value=>{document.removeEventListener("keydown",onKey);backdrop.remove();document.body.style.overflow=oldOverflow;resolve(value)};
   const onKey=e=>{if(e.key==="Escape")finish(null)};const oldOverflow=document.body.style.overflow;
   backdrop.innerHTML='<section class="wf-cat-picker" role="dialog" aria-modal="true" aria-label="Select category"><header class="wf-cat-picker-head"><span class="wf-cat-picker-tag">◆</span><div class="wf-cat-picker-title"><strong>Select Category</strong><small>'+esc(title||"Choose a category for import")+'</small></div><button type="button" class="wf-cat-picker-close" aria-label="Close">×</button></header><label class="wf-cat-picker-search"><span>⌕</span><input type="search" placeholder="Search categories..." autocomplete="off"></label><div class="wf-cat-picker-grid"></div><footer class="wf-cat-picker-foot"><button type="button" class="wf-cat-picker-reset">↻ Reset</button><button type="button" class="wf-cat-picker-confirm">✓ Confirm Category</button></footer></section>';
   const panel=backdrop.querySelector(".wf-cat-picker-grid"),input=backdrop.querySelector("input");
   const render=()=>{const q=input.value.trim().toLowerCase(),found=localCats.filter(c=>String(c.name||"").toLowerCase().includes(q));panel.innerHTML=found.map(c=>{const selected=String(c.id)===current.id,img=imageOf(c);return '<button type="button" class="wf-cat-picker-card'+(selected?' is-selected':'')+'" data-category-id="'+esc(c.id)+'" aria-pressed="'+selected+'"><span class="wf-cat-picker-thumb">'+(img?'<img src="'+esc(img)+'" alt="" loading="lazy" onerror="this.remove()">':'♛')+'</span><span class="wf-cat-picker-name">'+esc(c.name)+'</span><span class="wf-cat-picker-check">✓</span></button>'}).join("")||'<div class="wf-cat-picker-empty">কোনো Category পাওয়া যায়নি।</div>';panel.querySelectorAll("[data-category-id]").forEach(btn=>btn.addEventListener("click",()=>{current.id=btn.dataset.categoryId;render()}));backdrop.querySelector(".wf-cat-picker-confirm").disabled=!current.id;};
   backdrop.addEventListener("click",e=>{if(e.target===backdrop)finish(null)});backdrop.querySelector(".wf-cat-picker-close").addEventListener("click",()=>finish(null));
   backdrop.querySelector(".wf-cat-picker-reset").addEventListener("click",()=>{current.id="";render();backdrop.querySelector(".wf-cat-picker-confirm").disabled=true});
   backdrop.querySelector(".wf-cat-picker-confirm").addEventListener("click",()=>{const cat=localCats.find(c=>String(c.id)===current.id);if(cat)finish(cat)});
   input.addEventListener("input",render);document.addEventListener("keydown",onKey);document.body.style.overflow="hidden";document.body.appendChild(backdrop);render();input.focus();
  });
 }
 function priceEditor({subtitle,regular="",automaticCost=null,showCost=true}){
 return new Promise(resolve=>{
 if(!document.getElementById("wfPriceEditorStyle")){const st=document.createElement("style");st.id="wfPriceEditorStyle";st.textContent=`.wf-price-bg{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:12px;background:#000c;backdrop-filter:blur(9px)}.wf-price-box{width:min(100%,520px);max-height:92dvh;overflow:auto;border:1px solid #c9a34e;border-radius:22px;background:radial-gradient(ellipse at 10% 0%,#d4af3722,transparent 45%),linear-gradient(155deg,#19150f,#090909 75%);color:#f7efdf;box-shadow:0 24px 80px #000b}.wf-price-head{padding:19px;border-bottom:1px solid #c9a34e33}.wf-price-head strong{display:block;color:#f0d28a;font:700 22px Georgia,serif}.wf-price-head small{display:block;color:#b9b0a0;margin-top:6px;font-size:12px}.wf-price-fields{display:grid;gap:12px;padding:18px}.wf-price-field{display:grid;gap:7px}.wf-price-field label{font-size:11px;font-weight:800;letter-spacing:.08em;color:#d8bd78}.wf-price-field input{box-sizing:border-box;width:100%;height:49px;border:1px solid #c9a34e66;border-radius:12px;background:#211c23;color:white;padding:0 14px;font-size:17px;font-weight:700;outline:none}.wf-price-field input:focus{border-color:#e5c36c;box-shadow:0 0 0 3px #d4af371f}.wf-price-auto{display:flex;justify-content:space-between;padding:12px 14px;border:1px solid #c9a34e33;border-radius:12px;background:#d4af3710;color:#c8bead;font-size:12px}.wf-price-auto b{color:#f2d58c;font-size:15px}.wf-price-hint{font-size:11px;color:#aaa092;line-height:1.5}.wf-price-actions{display:flex;gap:10px;padding:0 18px 18px}.wf-price-actions button{height:48px;border-radius:12px;font-weight:800}.wf-price-cancel{flex:1;border:1px solid #b56bd455;background:#21172a;color:#d9a7ed}.wf-price-save{flex:1.5;border:1px solid #f0d28a;background:linear-gradient(120deg,#f5dc91,#bd8b32);color:#1b1408}`;document.head.appendChild(st)}
 const bg=document.createElement("div");bg.className="wf-price-bg";bg.innerHTML='<section class="wf-price-box" role="dialog" aria-modal="true"><header class="wf-price-head"><strong>◆ Product Pricing</strong><small>'+esc(subtitle||"Set product prices before import")+'</small></header><div class="wf-price-fields"><div class="wf-price-field"><label>REGULAR PRICE (৳)</label><input id="wf-pr" type="number" min="0" step="1" inputmode="numeric" placeholder="Enter regular price"></div><div class="wf-price-field"><label>OFFER PRICE (৳)</label><input id="wf-of" type="number" min="0" step="1" inputmode="numeric" placeholder="Optional — leave blank if none"></div>'+(showCost?'<div class="wf-price-field"><label>MANUAL PURCHASE COST (৳)</label><input id="wf-mc" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Optional — use supplier cost"></div>':'')+(automaticCost!==null?'<div class="wf-price-auto"><span>Automatic Supplier Cost</span><b>'+esc(money(automaticCost))+'</b></div>':'')+'<div class="wf-price-hint">Offer ফাঁকা রাখলে Offer থাকবে না। Manual Cost ফাঁকা রাখলে Automatic Supplier Cost ব্যবহার হবে।</div></div><footer class="wf-price-actions"><button type="button" class="wf-price-cancel">CANCEL</button><button type="button" class="wf-price-save">CONFIRM PRICES</button></footer></section>';
 const reg=bg.querySelector("#wf-pr"),off=bg.querySelector("#wf-of"),mc=bg.querySelector("#wf-mc");reg.value=regular??"";const old=document.body.style.overflow,close=v=>{document.removeEventListener("keydown",key);bg.remove();document.body.style.overflow=old;resolve(v)},key=e=>{if(e.key==="Escape")close(null)};
 bg.addEventListener("click",e=>{if(e.target===bg)close(null)});bg.querySelector(".wf-price-cancel").onclick=()=>close(null);bg.querySelector(".wf-price-save").onclick=()=>{const r=Number(reg.value),o=off.value.trim()===""?null:Number(off.value),m=!mc||mc.value.trim()===""?null:Number(mc.value);if(!Number.isInteger(r)||r<0){msg("সঠিক Regular Price দিন।");reg.focus();return}if(o!==null&&(!Number.isInteger(o)||o<0||o>r)){msg("Offer Price ০ থেকে Regular Price-এর মধ্যে হতে হবে।");off.focus();return}if(m!==null&&(!Number.isFinite(m)||m<0)){msg("সঠিক Manual Purchase Cost দিন।");mc.focus();return}close({regular:r,offer:o,manualCost:m})};document.addEventListener("keydown",key);document.body.style.overflow="hidden";document.body.appendChild(bg);reg.focus();
 });
}
 function outOfStock(value){
  if(value===false||value===0)return true;
  const v=String(value??"").trim().toLowerCase();
  return ["false","0","no","out","out of stock","out_of_stock","unavailable"].includes(v);
 }
 function dataArray(x){if(Array.isArray(x))return x;if(Array.isArray(x?.data))return x.data;if(Array.isArray(x?.items))return x.items;if(Array.isArray(x?.categories))return x.categories;if(Array.isArray(x?.products))return x.products;if(Array.isArray(x?.posts))return x.posts;return []}
 async function loadCategories(){
  try{const data=await api("/api/dropbazar/catalog/categories");categories=dataArray(data);const opts=['<option value="">All categories</option>'];const walk=items=>items.forEach(c=>{opts.push('<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>');if(Array.isArray(c.children))walk(c.children)});walk(categories);$("#supplierCategory").innerHTML=opts.join("")}
  catch(e){msg("Category list: "+e.message)}
 }
 function render(items){
  const type=lastType;
  const cards=items.map(item=>{
   const title=item.title||"Untitled product",image=item.thumbnail||item.images?.[0]||"",price=item.price??item.products?.[0]?.price??0,suggested=item.suggested_price??item.products?.[0]?.suggested_price??0,stock=item.stock??item.products?.some(p=>p.stock);
   const count=Array.isArray(item.products)?item.products.length:0;
   const id=type==="posts"?(item.group_id??item.id):item.id;
   return '<article class="supplier-item"><label class="supplier-select"><input type="checkbox" data-supplier-select="'+esc(id)+'" data-kind="'+type+'"> Select</label><img src="'+esc(image||"https://placehold.co/500x400/171717/c8a45d?text=Supplier")+'" alt=""><div class="supplier-item-body"><h3>'+esc(title)+'</h3><p>'+(stock?'স্টক আছে':'স্টক নেই')+(count?' · '+count+'টি পণ্য':'')+'</p><div class="supplier-prices"><span>Cost: '+money(price)+'</span><span>Suggested: '+money(suggested)+'</span></div><button class="gold-btn" type="button" data-supplier-import="'+esc(id)+'" data-kind="'+type+'">IMPORT</button></div></article>';
  }).join("");
  $("#supplierResults").innerHTML='<div class="supplier-bulk-bar"><label class="supplier-select"><input id="supplierSelectAll" type="checkbox"> Select All</label><strong>Selected Products</strong><button id="supplierBulkImport" class="gold-btn" type="button">BULK ADD SELECTED</button></div>'+(cards||'<p class="muted">কোনো Product পাওয়া যায়নি।</p>');
  $("#supplierResults").querySelectorAll("[data-supplier-import]").forEach(b=>b.addEventListener("click",()=>importItem(b.dataset.kind,b.dataset.supplierImport)));
  $("#supplierBulkImport").addEventListener("click",bulkImport);
  const selectAll=$("#supplierSelectAll"),itemChecks=[...$("#supplierResults").querySelectorAll("[data-supplier-select]")];
  selectAll.addEventListener("change",()=>{itemChecks.forEach(c=>{c.checked=selectAll.checked;});selectAll.indeterminate=false;});
  itemChecks.forEach(c=>c.addEventListener("change",()=>{const checked=itemChecks.filter(x=>x.checked).length;selectAll.checked=itemChecks.length>0&&checked===itemChecks.length;selectAll.indeterminate=checked>0&&checked<itemChecks.length;}));
 }
 async function search(){
  lastType=$("#supplierType").value;lastQuery=$("#supplierSearch").value.trim();categoryId=$("#supplierCategory").value;page=Math.max(1,page);msg("Loading supplier products...");
  try{
   const p=new URLSearchParams({page:String(page),per_page:lastType==="posts"?"20":"30"});if(lastQuery)p.set("search",lastQuery);if(categoryId)p.set("category_id",categoryId);
   const result=await api("/api/dropbazar/catalog/"+lastType+"?"+p.toString());const rows=dataArray(result);
   render(rows);$("#supplierPage").textContent="Page "+page;$("#supplierPrev").disabled=page<=1;$("#supplierNext").disabled=rows.length===0;msg(rows.length+"টি ফলাফল পাওয়া গেছে।");
  }catch(e){$("#supplierResults").innerHTML='<p class="order-error">'+esc(e.message)+'</p>';msg("Search failed")}
 }
 async function importItem(kind,id,sharedPrices=null,silent=false){
  let imported=0,skippedExisting=0,skippedOutOfStock=0;
  try{
   msg("Product details loading...");
   const detail=await api("/api/dropbazar/catalog/"+(kind==="posts"?"posts/":"products/")+encodeURIComponent(id));
   const group=kind==="posts"?detail:null,items=kind==="posts"?(detail.products||[]):[detail];
   if(!items.length)throw new Error("এই Group-এ কোনো Product নেই।");
   const catsResult=await db.from("categories").select("*").order("sort_order");if(catsResult.error)throw catsResult.error;
   const localCats=catsResult.data||[];if(!localCats.length)throw new Error("আগে Wajiha Fusion-এ অন্তত একটি Category তৈরি করুন।");
   for(const product of items){
    const variantStock=Array.isArray(product.variants)&&product.variants.length?product.variants.some(v=>!outOfStock(v?.stock)):undefined;
    const stockValue=product.stock??group?.stock??detail.stock??variantStock;
    if(outOfStock(stockValue)){skippedOutOfStock++;continue;}
    const already=await db.from("products").select("id").eq("supplier_source","dropbazarbd").eq("supplier_product_id",product.id).maybeSingle();
    if(already.error)throw new Error("Supplier metadata SQL এখনো চালানো হয়নি। Supabase-এ DROPBAZAR_SUPPLIER_SETUP.sql চালান।");
    if(already.data){skippedExisting++;continue;}
    const automaticCost=Number(product.price??detail.price??0)||0;
    let regular,offer,manualCost=null,cat;
    if(sharedPrices){
     regular=sharedPrices.regular;offer=sharedPrices.offer;manualCost=sharedPrices.manualCost??null;
     cat=localCats.find(c=>String(c.id)===String(sharedPrices.categoryId));
     if(!cat)throw new Error("Bulk Add-এর জন্য নির্বাচিত Category পাওয়া যায়নি।");
    }else{
     const pricing=await priceEditor({subtitle:product.title||detail.title,regular:product.suggested_price||detail.suggested_price||product.price||0,automaticCost});
     if(!pricing)return;regular=pricing.regular;offer=pricing.offer;manualCost=pricing.manualCost;
     cat=await chooseCategory(localCats,"এই Product-এর Category নির্বাচন করুন");if(!cat)return;
    }
    const variants=Array.isArray(product.variants)?product.variants:[];
    const sizes=[...new Set(variants.filter(v=>/size/i.test(v.unit||"")).map(v=>String(v.attribute||"")).filter(Boolean))];
    const supplierColors=[...new Set(variants.filter(v=>/colou?r/i.test(v.unit||"")).map(v=>String(v.attribute||"")).filter(Boolean))];
    const colors=mergeColors(supplierColors,sharedPrices?.colors||selectedImportColors());
    const firstImage=product.thumbnail||product.images?.[0]||product.gallery?.[0]||group?.images?.[0]||"";const images=firstImage?[firstImage]:[];
    const rawDescription=String(product.description||detail.description||detail.note||"");
    const cleanDescription=rawDescription
      .split(/\\r?\\n/)
      .filter(line=>!/^\\s*(supplier\\s*:?|supplier\\s*name\\s*:?|supplier\\s*cost\\s*:?|সরবরাহকারী\\s*:?|সরবরাহকারীর\\s*নাম\\s*:?|সাপ্লায়ার\\s*:?|সাপ্লায়ার\\s*কস্ট\\s*:?)/i.test(line))
      .join("\\n").replace(/\\n{3,}/g,"\\n\\n").trim();
    const payload={name:product.title||detail.title,category_id:cat.id,category:cat.name,regular_price:regular,special_price:offer,description:cleanDescription,colors,sizes,product_images:images,image_url:images[0]||"",is_active:true,updated_at:new Date().toISOString(),supplier_source:"dropbazarbd",supplier_product_id:product.id,supplier_group_id:group?.group_id||null,supplier_cost_price:automaticCost,supplier_suggested_price:Number(product.suggested_price||detail.suggested_price||0),manual_purchase_cost:manualCost,supplier_variants:variants};
    const inserted=await db.from("products").insert(payload);if(inserted.error)throw inserted.error;imported++;
   }
   const summary={imported,skippedExisting,skippedOutOfStock};
   if(!silent)msg(imported+"টি Product যোগ হয়েছে; "+skippedExisting+"টি আগে থেকেই ছিল; "+skippedOutOfStock+"টি stock নেই। Admin Products Refresh করুন।");
   return summary;
  }catch(e){const error=e.message||"Import failed";if(!silent)msg(error);return {error,imported,skippedExisting,skippedOutOfStock};}
 }
 async function bulkImport(){
  const selected=[...$("#supplierResults").querySelectorAll("[data-supplier-select]:checked")];
  if(!selected.length){msg("আগে অন্তত একটি Supplier Product Select করুন।");return;}
  const pricing=await priceEditor({subtitle:selected.length+"টি Product-এর জন্য Common Price সেট করুন"});
  if(!pricing)return;const {regular,offer,manualCost}=pricing;
  const catsResult=await db.from("categories").select("*").order("sort_order");if(catsResult.error){msg(catsResult.error.message);return;}
  const localCats=catsResult.data||[];if(!localCats.length){msg("আগে Wajiha Fusion-এ অন্তত একটি Category তৈরি করুন।");return;}
  const cat=await chooseCategory(localCats,"নির্বাচিত সব Product-এর জন্য Category নির্বাচন করুন");
  if(!cat)return;
  const shared={regular,offer,manualCost,categoryId:cat.id,colors:selectedImportColors()};let done=0,imported=0,skippedExisting=0,skippedOutOfStock=0;
  for(const checkbox of selected){
   checkbox.disabled=true;
   msg("Bulk Add চলছে: "+(done+1)+"/"+selected.length+" selected item...");
   const result=await importItem(checkbox.dataset.kind,checkbox.dataset.supplierSelect,shared,true);
   if(!result||result.error){const partial=result?.imported?(" আগে "+result.imported+"টি Product যোগ হয়েছে।"):"";msg("Bulk Add থেমে গেছে: "+(result?.error||"Import failed")+"।"+partial+" আগে যোগ হওয়া Product গুলো থাকবে।");return;}
   done++;imported+=result.imported||0;skippedExisting+=result.skippedExisting||0;skippedOutOfStock+=result.skippedOutOfStock||0;
  }
  msg("Bulk Add সম্পন্ন: "+imported+"টি নতুন Product যোগ হয়েছে; "+skippedExisting+"টি আগে থেকেই ছিল; "+skippedOutOfStock+"টি stock নেই। প্রতিটি Product আলাদা দেখাবে।");
 }
 async function wallet(){
  try{const w=await api("/api/dropbazar/wallet");$("#supplierWallet").classList.remove("hidden");$("#supplierWallet").innerHTML='<div><b>'+money(w.balance)+'</b><small>Total Balance</small></div><div><b>'+money(w.available_balance)+'</b><small>Available Balance</small></div><div><b>'+money(w.pending_balance)+'</b><small>Pending Balance</small></div><div><b>'+esc(w.status||"—")+'</b><small>Wallet Status</small></div>'}
  catch(e){msg("Wallet: "+e.message)}
 }
 $("#supplierSearchBtn").addEventListener("click",()=>{page=1;search()});
 $("#supplierSearch").addEventListener("keydown",e=>{if(e.key==="Enter"){page=1;search()}});
 $("#supplierType").addEventListener("change",()=>{page=1;search()});
 $("#supplierCategory").addEventListener("change",()=>{page=1;search()});
 $("#supplierPrev").addEventListener("click",()=>{if(page>1){page--;search()}});
 $("#supplierNext").addEventListener("click",()=>{page++;search()});
 $("#supplierWalletBtn").addEventListener("click",wallet);
 document.querySelectorAll('[data-tab="supplier"]').forEach(b=>b.addEventListener("click",()=>{if(!categories.length)loadCategories()}));
})();