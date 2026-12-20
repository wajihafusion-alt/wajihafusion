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
     regular=sharedPrices.regular;offer=sharedPrices.offer;
     cat=localCats.find(c=>String(c.id)===String(sharedPrices.categoryId));
     if(!cat)throw new Error("Bulk Add-এর জন্য নির্বাচিত Category পাওয়া যায়নি।");
    }else{
     const regularText=prompt("Regular Price দিন (৳) — "+(product.title||detail.title)+" | Supplier Cost: "+product.price+" | Suggested: "+(product.suggested_price||detail.suggested_price||"N/A"),String(product.suggested_price||detail.suggested_price||product.price||0));
     if(regularText===null)return;regular=Number(regularText);if(!Number.isInteger(regular)||regular<0)throw new Error("সঠিক Regular Price দিন।");
     const offerText=prompt("Offer Price দিন (৳)। Offer না থাকলে খালি রাখুন।", "");
     if(offerText===null)return;offer=offerText.trim()===""?null:Number(offerText);if(offer!==null&&(!Number.isInteger(offer)||offer<0||offer>regular))throw new Error("Offer Price অবশ্যই ০ থেকে Regular Price-এর মধ্যে হতে হবে।");
     const manualCostText=prompt("Manual Purchase Cost দিন (৳)। না দিতে চাইলে খালি রাখুন।\nAutomatic Supplier Cost: "+money(automaticCost), "");
     if(manualCostText===null)return;manualCost=manualCostText.trim()===""?null:Number(manualCostText);if(manualCost!==null&&(!Number.isFinite(manualCost)||manualCost<0))throw new Error("সঠিক Manual Purchase Cost দিন।");
     const categoryText=prompt("Wajiha Fusion Category Number দিন:\n"+localCats.map((c,i)=>(i+1)+". "+c.name).join("\n"),"1");if(categoryText===null)return;
     cat=localCats[Number(categoryText)-1];if(!cat)throw new Error("সঠিক Category Number দিন।");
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
  const regularText=prompt("নির্বাচিত সব Product-এর Common Regular Price দিন (৳):","");
  if(regularText===null)return;const regular=Number(regularText);
  if(!Number.isInteger(regular)||regular<0){msg("সঠিক Regular Price দিন।");return;}
  const offerText=prompt("নির্বাচিত সব Product-এর Common Offer Price দিন (৳)। Offer না থাকলে খালি রাখুন।","");
  if(offerText===null)return;const offer=offerText.trim()===""?null:Number(offerText);
  if(offer!==null&&(!Number.isInteger(offer)||offer<0||offer>regular)){msg("Offer Price অবশ্যই ০ থেকে Regular Price-এর মধ্যে হতে হবে।");return;}
  const catsResult=await db.from("categories").select("*").order("sort_order");if(catsResult.error){msg(catsResult.error.message);return;}
  const localCats=catsResult.data||[];if(!localCats.length){msg("আগে Wajiha Fusion-এ অন্তত একটি Category তৈরি করুন।");return;}
  const categoryText=prompt("নির্বাচিত সব Product-এর জন্য Wajiha Fusion Category Number দিন:\n"+localCats.map((c,i)=>(i+1)+". "+c.name).join("\n"),"1");
  if(categoryText===null)return;const cat=localCats[Number(categoryText)-1];if(!cat){msg("সঠিক Category নির্বাচন করুন।");return;}
  const shared={regular,offer,categoryId:cat.id,colors:selectedImportColors()};let done=0,imported=0,skippedExisting=0,skippedOutOfStock=0;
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