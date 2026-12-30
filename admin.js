(() => {
 const cfg=window.WAJIHA_CONFIG||{},db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage,storageKey:'wf-admin-session-v1'}}),$=s=>document.querySelector(s);let cats=[],products=[],orders=[],bundles=[],bannerImage='',bannerImages=[],retainedProductPhotos=[],productCategoryFilter='all';let orderPollTimer=null,knownOrderIds=new Set(),unseenOrders=0;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const money=n=>'৳'+Number(n||0).toLocaleString('en-BD');
 function notify(m){const t=$('#adminToast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2500)}
 function setStatus(id,m){$(id).textContent=m}
 function authDiagnostic(message){const el=$('#loginError');if(el){el.textContent=message;el.setAttribute('role','status');el.style.display='block';el.style.minHeight='18px';}}
 async function adminCheck(){
  try{
   authDiagnostic('Checking saved Admin session…');
   if(window.location.hash.includes('type=recovery')){$('#dashboard').classList.add('hidden');$('#loginPanel').classList.add('hidden');$('#adminResetPanel').classList.remove('hidden');return}
   if(!db){showLogin('Admin connection failed: Supabase config or library did not load. Refresh the page and try again.');return}
   const {data:sessionData,error:sessionError}=await db.auth.getSession();
   if(sessionError){console.error('Admin session restore failed:',sessionError);showLogin('Session restore failed: '+(sessionError.message||'Unknown Supabase Auth error'));return}
   const session=sessionData?.session;
   if(!session){let saved=false;try{saved=!!window.localStorage.getItem('wf-admin-session-v1')}catch(e){}showLogin(saved?'Saved session data exists, but Supabase could not restore it. Please sign in again.':'No saved Admin session found in this browser storage. Please sign in again.');return}
   authDiagnostic('Saved session found. Checking Admin permission…');
   let permissionResult;
   try{
    permissionResult=await Promise.race([
     db.rpc('is_admin'),
     new Promise((_,reject)=>setTimeout(()=>reject(new Error('Admin permission check timed out after 12 seconds.')),12000))
    ]);
   }catch(permissionTimeout){
    console.error('Admin permission check did not finish:',permissionTimeout);
    showLogin('Admin permission check did not finish: '+(permissionTimeout?.message||'Please try again.'));
    return;
   }
   const {data,error}=permissionResult||{};
   if(error){console.error('Admin verification failed:',error);showLogin('Admin permission check failed: '+(error.message||'Please contact support.'));return}
   if(data!==true){showLogin('Session restored, but this account is not an authorized admin.');return}
   // Authentication and authorization succeeded. Do not send the user back to
   // Login if a secondary dashboard data request or notification setup fails.
   $('#loginPanel').classList.add('hidden');
   $('#adminResetPanel')?.classList.add('hidden');
   $('#dashboard').classList.remove('hidden');
   authDiagnostic('');
   try{
    await refresh();
    await startOrderNotifications();
    await loadDashboard();
   }catch(loadError){
    console.error('Admin dashboard data load failed:',loadError);
    notify('Dashboard opened, but some data could not load. Please refresh.');
   }
  }catch(err){
   console.error('Admin check failed:',err);
   showLogin('Admin check failed: '+(err?.message||'Unknown error'));
  }
 }
 function showLogin(msg=''){$('#dashboard').classList.add('hidden');$('#adminResetPanel')?.classList.add('hidden');$('#loginPanel').classList.remove('hidden');$('#loginError').textContent=msg}
 $('#adminForgotPassword')?.addEventListener('click',async()=>{const email=$('#email').value.trim(),msg=$('#loginError'),btn=$('#adminForgotPassword');if(!email){msg.textContent='আগে আপনার Admin email লিখুন।';$('#email').focus();return}btn.disabled=true;msg.textContent='Recovery email পাঠানো হচ্ছে…';try{const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});if(error)throw error;msg.textContent='Password reset link আপনার ইমেইলে পাঠানো হয়েছে।';}catch(err){msg.textContent=err.message||'Recovery email পাঠানো যায়নি।'}finally{btn.disabled=false}});
 $('#adminResetForm')?.addEventListener('submit',async e=>{e.preventDefault();const a=$('#adminNewPassword').value,b=$('#adminConfirmPassword').value,msg=$('#adminResetMessage'),btn=e.submitter;if(a.length<8){msg.textContent='Password কমপক্ষে ৮ অক্ষরের হতে হবে।';return}if(a!==b){msg.textContent='দুটি Password মিলছে না।';return}btn.disabled=true;msg.textContent='Password update হচ্ছে…';try{const {error}=await db.auth.updateUser({password:a});if(error)throw error;msg.textContent='Password সফলভাবে পরিবর্তন হয়েছে। এখন Login করুন।';$('#adminResetForm').reset();await db.auth.signOut();$('#adminResetPanel').classList.add('hidden');$('#loginPanel').classList.remove('hidden');$('#loginError').textContent='নতুন Password দিয়ে Login করুন।'}catch(err){msg.textContent=err.message||'Password update করা যায়নি।'}finally{btn.disabled=false}});
 db?.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){$('#dashboard').classList.add('hidden');$('#loginPanel').classList.add('hidden');$('#adminResetPanel').classList.remove('hidden');$('#adminResetMessage').textContent=''}}); 
 $('#loginForm').addEventListener('submit',async e=>{e.preventDefault();const msg=$('#loginError'),btn=$('#loginForm button[type=submit]')||$('#loginForm button');try{msg.textContent='Signing in…';if(!db){msg.textContent='Admin connection unavailable. Please refresh and try again.';return}if(btn){btn.disabled=true;btn.textContent='PLEASE WAIT…'}const {error}=await db.auth.signInWithPassword({email:$('#email').value.trim(),password:$('#password').value});if(error){msg.textContent=error.message;return}let savedSession=false;try{savedSession=!!window.localStorage.getItem('wf-admin-session-v1')}catch(storageError){console.error('Admin session storage unavailable:',storageError)}if(!savedSession){msg.textContent='Login successful, but this browser could not save the Admin session. Check Chrome site storage settings.';return}await adminCheck()}catch(err){console.error('Admin login failed:',err);msg.textContent='Login failed: '+(err?.message||'Please try again.')}finally{if(btn){btn.disabled=false;btn.textContent='SIGN IN'}}});$('#loginForm').dataset.handlerReady='1';$('#logoutBtn').addEventListener('click',async()=>{await db.auth.signOut();showLogin()});

 const wfVideoSelectedIds=new Set();
 function wfVideoFilteredRows(){const q=String($('#wfVideoSearch')?.value||'').trim().toLowerCase(),cat=$('#wfVideoCategory')?.value||'';return products.filter(p=>(!cat||String(p.category_id)===cat||String(p.category||'')===cat)&&(!q||String(p.name||'').toLowerCase().includes(q)||String(p.product_code||'').toLowerCase().includes(q)));}
 function wfVideoRender(){
  const sel=$('#wfVideoProduct'),current=sel?.value||'';
  if(!sel)return;
  const category=$('#wfVideoCategory');if(category){const oldCat=category.value;category.innerHTML='<option value="">All Categories</option>'+cats.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');if(cats.some(c=>String(c.id)===oldCat))category.value=oldCat;}
  const rows=wfVideoFilteredRows();
  sel.innerHTML='<option value="">Select a product</option>'+rows.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name||'Unnamed Product')+' · '+esc(p.product_code||'No code')+'</option>').join('');
  if(rows.some(p=>String(p.id)===current))sel.value=current;
  const host=$('#wfVideoProductList');
  if(host)host.innerHTML=rows.map(p=>{const img=(p.product_images||[])[0]||p.image_url||'https://placehold.co/88x104/171717/c8a45d?text=WF',catName=cats.find(c=>String(c.id)===String(p.category_id))?.name||p.category||'Uncategorized',regular=p.regular_price??p.price??'—',offer=p.special_price??p.offer_price??'—';return '<label class="wf-badge-product-row wf-video-select-row" style="display:flex;align-items:center;gap:12px;cursor:pointer;padding:12px"><input class="wf-video-product-check" type="checkbox" value="'+esc(p.id)+'" '+(wfVideoSelectedIds.has(String(p.id))?'checked':'')+' style="width:20px;height:20px;accent-color:#d4af37;flex:0 0 auto"><img src="'+esc(img)+'" alt="" loading="lazy" style="width:64px;height:76px;object-fit:cover;border-radius:9px;flex:0 0 auto;background:#24211b"><span style="min-width:0;display:block;flex:1"><strong style="display:block;line-height:1.3">'+esc(p.name||'Unnamed Product')+'</strong><small style="display:block;margin-top:4px;color:#d4af37">Code: '+esc(p.product_code||'No code')+'</small><small style="display:block;margin-top:3px;opacity:.8">Category: '+esc(catName)+'</small><small style="display:block;margin-top:3px;opacity:.8">Regular: '+esc(String(regular))+' · Offer: '+esc(String(offer))+'</small><small style="display:block;margin-top:3px">Video: '+(p.youtube_video_url?'<a href="'+esc(p.youtube_video_url)+'" target="_blank" rel="noopener">Link added</a>':'Not added')+'</small></span></label>'}).join('')||'<p class="muted">No products found.</p>';
  const count=$('#wfVideoSelectedCount');if(count)count.textContent=wfVideoSelectedIds.size+' selected';
 }
 $('#wfVideoSelectVisible')?.addEventListener('click',()=>{wfVideoFilteredRows().forEach(p=>wfVideoSelectedIds.add(String(p.id)));wfVideoRender()});
 $('#wfVideoClearSelection')?.addEventListener('click',()=>{wfVideoSelectedIds.clear();wfVideoRender()});
 $('#wfVideoProductList')?.addEventListener('change',e=>{const cb=e.target.closest('.wf-video-product-check');if(!cb)return;if(cb.checked)wfVideoSelectedIds.add(String(cb.value));else wfVideoSelectedIds.delete(String(cb.value));const count=$('#wfVideoSelectedCount');if(count)count.textContent=wfVideoSelectedIds.size+' selected'});
 $('#wfVideoBulkSave')?.addEventListener('click',async()=>{const ids=[...wfVideoSelectedIds],url=$('#wfVideoBulkUrl')?.value.trim()||'',btn=$('#wfVideoBulkSave');if(!ids.length)return $('#wfVideoStatus').textContent='আগে এক বা একাধিক Product select করুন।';if(!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url))return $('#wfVideoStatus').textContent='সঠিক YouTube URL দিন।';btn.disabled=true;try{const {error}=await db.from('products').update({youtube_video_url:url,updated_at:new Date().toISOString()}).in('id',ids);if(error)throw error;products.forEach(p=>{if(wfVideoSelectedIds.has(String(p.id)))p.youtube_video_url=url});wfVideoSelectedIds.clear();$('#wfVideoBulkUrl').value='';$('#wfVideoStatus').textContent=ids.length+'টি Product-এ video link save হয়েছে।';notify(ids.length+'টি product video link saved');wfVideoRender()}catch(e){$('#wfVideoStatus').textContent='Bulk save হয়নি: '+(e.message||e)}finally{btn.disabled=false}});
 $('#wfVideoSearch')?.addEventListener('input',wfVideoRender);
 $('#wfVideoCategory')?.addEventListener('change',wfVideoRender);
 $('#wfVideoProduct')?.addEventListener('change',()=>{const p=products.find(x=>String(x.id)===$('#wfVideoProduct').value);$('#wfVideoUrl').value=p?.youtube_video_url||'';$('#wfVideoStatus').textContent=''});
 $('#wfVideoSave')?.addEventListener('click',async()=>{const id=$('#wfVideoProduct').value,url=$('#wfVideoUrl').value.trim(),btn=$('#wfVideoSave');if(!id)return $('#wfVideoStatus').textContent='আগে Product নির্বাচন করুন।';if(!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url))return $('#wfVideoStatus').textContent='সঠিক YouTube URL দিন।';btn.disabled=true;try{const {error}=await db.from('products').update({youtube_video_url:url,updated_at:new Date().toISOString()}).eq('id',id);if(error)throw error;const p=products.find(x=>String(x.id)===id);if(p)p.youtube_video_url=url;$('#wfVideoStatus').textContent='Video link saved successfully.';wfVideoRender();notify('Product video link saved')}catch(e){$('#wfVideoStatus').textContent='Save হয়নি: '+(e.message||e)}finally{btn.disabled=false}});
 $('#wfVideoRemove')?.addEventListener('click',async()=>{const id=$('#wfVideoProduct').value,btn=$('#wfVideoRemove');if(!id)return $('#wfVideoStatus').textContent='আগে Product নির্বাচন করুন।';if(!confirm('এই Product-এর video link মুছে ফেলবেন?'))return;btn.disabled=true;try{const {error}=await db.from('products').update({youtube_video_url:null,updated_at:new Date().toISOString()}).eq('id',id);if(error)throw error;const p=products.find(x=>String(x.id)===id);if(p)p.youtube_video_url=null;$('#wfVideoUrl').value='';$('#wfVideoStatus').textContent='Video link removed.';wfVideoRender();notify('Video link removed')}catch(e){$('#wfVideoStatus').textContent='Remove হয়নি: '+(e.message||e)}finally{btn.disabled=false}});

 function wfActivateAdminTab(tab,addHistory=false){if(!tab)return;if(addHistory)history.pushState({...history.state,wfAdminTab:tab},'',location.pathname+location.search+'#'+tab);document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));['dashboard','products','productStats','duplicateProducts','badgeControl','wfBulkPrice','wfVideoManager','bundles','categories','banner','orders','supplier','reviews','referrals','marketingStudio'].forEach(k=>$('#'+k+'Tab')?.classList.toggle('hidden',k!==tab));if(tab==='dashboard')loadDashboard();if(tab==='productStats')loadProductStats();if(tab==='wfVideoManager')wfVideoRender();if(tab==='bundles')loadBundles();if(tab==='reviews')loadAdminReviews();if(tab==='referrals')loadReferralOverview();if(tab==='orders'){unseenOrders=0;updateOrderBadges();loadOrders()}}
 window.addEventListener('popstate',()=>{const tab=history.state?.wfAdminTab||'dashboard';wfActivateAdminTab(tab,false)});
 document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{wfActivateAdminTab(b.dataset.tab,true)}));
 document.querySelectorAll('[data-open-color-edit]').forEach(button=>button.addEventListener('click',()=>{
  const panel=$('#wfColorOnlyPanel');if(!panel)return;
  panel.classList.remove('hidden');
  const btn=$('#wfOpenColorOnly');if(btn)btn.textContent='CLOSE COLOR EDIT';
  wfColorOnlyRender();
  panel.scrollIntoView({behavior:'smooth',block:'start'});
 }));
 async function loadDashboard(){
 const host=$('#wfRecentOrders');if(!host)return;host.innerHTML='<p>Loading recent orders…</p>';
 const {data,error,count}=await db.from('customer_orders').select('*',{count:'exact'}).order('created_at',{ascending:false}).limit(200);
 if(error){host.innerHTML='<p class="muted">Orders load failed: '+esc(error.message)+'</p>';return}
 const rows=data||[],phones=new Set(rows.map(o=>String(o.customer_phone||'').trim()).filter(Boolean));
 $('#wfStatOrders').textContent=Number(count??rows.length).toLocaleString('en-BD');
 $('#wfStatSales').textContent=money(rows.reduce((s,o)=>s+Number(o.total||0),0));
 $('#wfStatCustomers').textContent=phones.size.toLocaleString('en-BD');
 const rev=await db.from('product_reviews').select('rating').limit(300),ratings=(rev.data||[]).map(x=>Number(x.rating)).filter(x=>x>0);
 $('#wfStatRating').textContent=ratings.length?(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1):'—';
 $('#wfStatReviews').textContent=ratings.length+' reviews loaded';
 const recent=rows.slice(0,5);
 host.innerHTML=recent.length?'<table><thead><tr><th>Order No</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead><tbody>'+recent.map(o=>'<tr><td>'+esc(o.order_number||'—')+'</td><td>'+esc(o.customer_name||'—')+'</td><td><b>'+money(o.total)+'</b></td><td><span class="wf-status '+String(o.status||'').toLowerCase().replace(/[^a-z]/g,'')+'">'+esc(o.status||'New')+'</span></td></tr>').join('')+'</tbody></table>':'<p class="muted">No orders yet.</p>';
 const now=Date.now(),days=Array.from({length:30},(_,i)=>{const d=new Date(now-(29-i)*86400000);return d.toISOString().slice(0,10)}),totals=days.map(d=>rows.filter(o=>String(o.created_at||'').slice(0,10)===d).reduce((s,o)=>s+Number(o.total||0),0)),max=Math.max(1,...totals),pts=totals.map((v,i)=>[18+i* (964/29),165-(v/max)*135]),path=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ');
 $('#wfSalesChart').innerHTML='<svg viewBox="0 0 1000 205" preserveAspectRatio="none" role="img" aria-label="Sales over recent 30 days"><defs><linearGradient id="wfGoldFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#d9ad37" stop-opacity=".42"/><stop offset="1" stop-color="#d9ad37" stop-opacity="0"/></linearGradient></defs>'+[35,75,115,155].map(y=>'<line x1="18" y1="'+y+'" x2="982" y2="'+y+'" stroke="#55431e" stroke-opacity=".55"/>').join('')+'<path d="'+path+' L982,180 L18,180 Z" fill="url(#wfGoldFill)"/><path d="'+path+'" fill="none" stroke="#f0c64d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'+pts.filter((p,i)=>i%5===0||i===29).map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4" fill="#f4d16b" stroke="#100d07" stroke-width="2"/>').join('')+'</svg>';
}

 async function loadProductStats(){
 const host=$('#productStatsContent');if(!host)return;
 host.innerHTML='<p class="muted">Loading product statistics…</p>';
 try{
  const [all,supplier,manual,hidden]=await Promise.all([
   db.from('products').select('id',{count:'exact',head:true}),
   db.from('products').select('id',{count:'exact',head:true}).eq('supplier_source','dropbazarbd'),
   db.from('products').select('id',{count:'exact',head:true}).is('supplier_source',null),
   db.from('products').select('id',{count:'exact',head:true}).eq('is_active',false)
  ]);
  const err=[all,supplier,manual,hidden].find(x=>x.error);if(err)throw err.error;
  const total=Number(all.count||0),sup=Number(supplier.count||0),man=Number(manual.count||0),hid=Number(hidden.count||0);
  const pct=total?Math.round(sup/total*100):0,manPct=total?Math.round(man/total*100):0;
  const fmt=n=>n.toLocaleString('en-BD');
  host.innerHTML=`
   <div class="wf-product-stat-grid">
    <article class="wf-product-stat total"><span>▦</span><strong>${fmt(total)}</strong><small>Total Products</small></article>
    <article class="wf-product-stat supplier"><span>⇩</span><strong>${fmt(sup)}</strong><small>DropBazar Products</small></article>
    <article class="wf-product-stat manual"><span>◇</span><strong>${fmt(man)}</strong><small>Manual Products</small></article>
    <article class="wf-product-stat hidden-products"><span>◌</span><strong>${fmt(hid)}</strong><small>Hidden Products</small></article>
   </div>
   <div class="wf-product-breakdown"><div class="wf-section-head"><h3>Product Breakdown</h3><span>${fmt(total)} total</span></div>
    <div class="wf-product-bar"><i style="width:${pct}%"></i></div>
    <div class="wf-product-legend"><span><i class="supplier-dot"></i>DropBazar ${pct}% · ${fmt(sup)}</span><span><i class="manual-dot"></i>Manual ${manPct}% · ${fmt(man)}</span></div>
   </div>`;
  $('#productStatsUpdated').textContent='Last updated: '+new Date().toLocaleString();
 }catch(err){host.innerHTML='<p class="order-error">Product statistics load failed: '+esc(err.message||err)+'</p>';}
 }
 $('#refreshProductStatsBtn')?.addEventListener('click',loadProductStats);
 function wfBadgeControlSelected(){return [...document.querySelectorAll('#badgeProductList [data-badge-product]:checked')].map(x=>x.value)}
 function wfBadgeControlRender(){const host=$('#badgeProductList');if(!host)return;const query=($('#badgeProductSearch')?.value||'').trim().toLowerCase(),sorted=[...products].sort((a,b)=>{const dateB=new Date(b.created_at||0).getTime(),dateA=new Date(a.created_at||0).getTime();return dateB-dateA||String(a.name||'').localeCompare(String(b.name||''))}),visible=sorted.filter(p=>!query||String(p.name||'').toLowerCase().includes(query)||String(p.product_code||'').toLowerCase().includes(query)),selected=new Set(wfBadgeControlSelected());host.innerHTML=visible.map(p=>{const currentBadge=p.badge_name|| (p.is_new_arrival?'NEW':'');return '<label class="wf-badge-product-row"><input type="checkbox" data-badge-product value="'+esc(p.id)+'" '+(selected.has(String(p.id))?'checked':'')+'><span class="wf-badge-product-copy"><strong>'+esc(p.name||'Unnamed Product')+'</strong><span class="wf-badge-product-meta">'+(p.product_code?'<span class="wf-badge-product-code">'+esc(p.product_code)+'</span>':'')+'<span class="wf-badge-current-label">বর্তমান Badge</span><span class="wf-badge-current-value '+(currentBadge?'is-set':'is-empty')+'">'+(currentBadge?esc(currentBadge):'নেই')+'</span></span></span><span class="wf-badge-checkmark" aria-hidden="true">✓</span></label>'}).join('')||'<p class="muted">কোনো Product পাওয়া যায়নি।</p>';host.querySelectorAll('[data-badge-product]').forEach(x=>x.addEventListener('change',wfBadgeControlCount));const all=$('#badgeSelectAll');if(all){const checks=[...host.querySelectorAll('[data-badge-product]')];all.checked=checks.length>0&&checks.every(x=>x.checked);all.indeterminate=checks.some(x=>x.checked)&&!all.checked}wfBadgeControlCount()}
 function wfBadgeControlCount(){const n=wfBadgeControlSelected().length,el=$('#badgeSelectedCount');if(el)el.textContent=n+'টি নির্বাচিত';const all=$('#badgeSelectAll');if(all){const checks=[...document.querySelectorAll('#badgeProductList [data-badge-product]')];all.checked=checks.length>0&&checks.every(x=>x.checked);all.indeterminate=checks.some(x=>x.checked)&&!all.checked}}
 $('#badgeProductSearch')?.addEventListener('input',wfBadgeControlRender);
 $('#badgeSelectAll')?.addEventListener('change',e=>{document.querySelectorAll('#badgeProductList [data-badge-product]').forEach(x=>x.checked=e.target.checked);wfBadgeControlCount()});
 $('#badgeControlRefresh')?.addEventListener('click',async()=>{await loadProducts();notify('Product list refreshed')});
 $('#badgeNameSave')?.addEventListener('click',async()=>{const ids=wfBadgeControlSelected(),btn=$('#badgeNameSave'),status=$('#badgeControlStatus');if(!ids.length){status.textContent='আগে অন্তত একটি Product নির্বাচন করুন।';return}const badge=$('#badgeNameInput').value.trim().slice(0,18);btn.disabled=true;status.textContent=ids.length+'টি Product-এ Badge Save হচ্ছে...';try{const {error}=await db.from('products').update({badge_name:badge,updated_at:new Date().toISOString()}).in('id',ids);if(error)throw error;products.forEach(p=>{if(ids.includes(String(p.id)))p.badge_name=badge});status.textContent=ids.length+'টি Product-এ Badge '+(badge?'Save হয়েছে।':'মুছে ফেলা হয়েছে।');wfBadgeControlRender();notify('Selected product badges updated');renderAdminProducts()}catch(err){status.textContent='Badge Save হয়নি: '+(err.message||err)}finally{btn.disabled=false}});



document.querySelectorAll('[data-quick]').forEach(b=>b.addEventListener('click',()=>{const k=b.dataset.quick;if(k==='add-product'){document.querySelector('[data-tab="products"]').click();setTimeout(()=>$('#newProductBtn')?.click(),100)}else document.querySelector('[data-tab="'+k+'"]')?.click()}));

 async function refresh(){await Promise.all([loadCats(),loadProducts(),loadBanner()]);await loadBundles()}
 async function loadCats(){const {data,error}=await db.from('categories').select('*').order('sort_order');if(error){notify('Category load failed: '+error.message);return}cats=data||[];const opts=cats.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');$('#pCategory').innerHTML=opts;$('#parentCategory').innerHTML='<option value="">Main category</option>'+cats.filter(c=>!c.parent_id).map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');$('#categoryList').innerHTML=cats.map(c=>`<div class="category-admin-row"><div class="category-admin-info">${c.image_url?`<img class="category-admin-thumb" src="${esc(c.image_url)}" alt="${esc(c.name)}">`:'<span class="category-admin-thumb category-admin-empty">✧</span>'}<div><strong>${esc(c.name)}</strong><small>${c.parent_id?'Subcategory':'Main category'} · Sizes: ${(c.sizes||[]).map(esc).join(', ')||'Not set'}</small><label class="category-change-photo">${c.image_url?'Change picture':'Add picture'}<input type="file" accept="image/png,image/jpeg,image/webp" data-cat-image="${esc(c.id)}"></label></div></div><button type="button" class="admin-icon-delete" data-cat-delete="${c.id}" title="Delete category" aria-label="Delete category"><img class="delete-icon-image" src="https://img.icons8.com/material-sharp/24/ffb4b4/delete.png" alt=""></button></div>`).join('');$('#categoryList').querySelectorAll('[data-cat-delete]').forEach(b=>b.addEventListener('click',()=>deleteCategory(b.dataset.catDelete)));$('#categoryList').querySelectorAll('[data-cat-image]').forEach(input=>input.addEventListener('change',async()=>{const file=input.files?.[0];if(!file)return;input.disabled=true;try{const [url]=await uploadFiles([file],'categories');const {error}=await db.from('categories').update({image_url:url}).eq('id',input.dataset.catImage);if(error)throw error;notify('Category picture updated');await loadCats()}catch(err){notify('ছবি আপডেট হয়নি: '+(err.message||err))}finally{input.disabled=false}}));wfBulkPriceRender();wfVideoRender()}
 async function loadProducts(){
  const host=$('#adminProductList');
  if(host)host.textContent='Loading all products…';
  try{
   const pageSize=500,all=[];
   for(let from=0;;from+=pageSize){
    const {data,error}=await db.from('products').select('*').order('created_at',{ascending:false}).range(from,from+pageSize-1);
    if(error)throw error;
    const page=data||[];
    all.push(...page);
    if(page.length<pageSize)break;
   }
   products=all;
   renderAdminProducts();
   wfColorOnlyRender();
   wfBadgeControlRender();
   wfMarketingPopulateProducts();
   // AI Color Detection was removed; no AI product population call is needed.
  }catch(error){
   if(host)host.textContent='Products load failed: '+(error.message||'Unknown error');
   console.error('Admin products load failed:',error);
  }
 }
 
  function bundleSelectedIds(){return [...$('#bundleProducts').selectedOptions].map(o=>o.value)}
  function bundleTotal(ids){return ids.reduce((sum,id)=>{const p=products.find(x=>String(x.id)===String(id));return sum+Number(p?.special_price||p?.regular_price||0)},0)}
  function renderBundlePricePreview(){const ids=bundleSelectedIds(),total=bundleTotal(ids),price=Number($('#bundlePrice').value||0),save=Math.max(0,total-price),pct=total?Math.round(save/total*1000)/10:0;$('#bundlePricePreview').textContent=ids.length?('Regular Total: '+money(total)+' · Combo Price: '+money(price)+' · Customer Saves: '+money(save)+' ('+pct+'% OFF)'):'পণ্য নির্বাচন করলে Regular Total ও Savings দেখা যাবে।'}
  function fillBundleProductOptions(selected=[]){
 const keep=new Set(selected.map(String)),picked=new Set(keep),available=products.filter(p=>p.is_active!==false),native=$('#bundleProducts'),catFilter=$('#bundleCategoryFilter');
 catFilter.innerHTML='<option value="">সব Category</option>'+cats.filter(c=>c.is_active!==false).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');
 native.innerHTML=available.map(p=>'<option value="'+esc(p.id)+'" '+(keep.has(String(p.id))?'selected':'')+'>'+esc(p.name)+'</option>').join('');
 const draw=()=>{const q=($('#bundleProductSearch')?.value||'').trim().toLowerCase(),catId=catFilter?.value||'',chosen=[...picked];$('#bundleProductOptions').innerHTML=available.filter(p=>(!catId||String(p.category_id||'')===catId||String(p.category||'')===String(cats.find(c=>String(c.id)===catId)?.name||''))&&(!q||String(p.name||'').toLowerCase().includes(q)||String(p.product_code||'').toLowerCase().includes(q))).map(p=>{const id=String(p.id),img=(p.product_images||[])[0]||p.image_url||'https://placehold.co/90x110/171717/c8a45d?text=WF';return '<label class="bundle-product-option"><input type="checkbox" data-bundle-pick value="'+esc(id)+'" '+(chosen.includes(id)?'checked':'')+'><img src="'+esc(img)+'" alt="" loading="lazy"><span class="bundle-product-option-copy"><strong>'+esc(p.name||'Product')+'</strong><small>'+money(p.special_price||p.regular_price)+'</small></span></label>'}).join('')||'<p class="muted">কোনো পণ্য পাওয়া যায়নি।</p>';
 $('#bundleProductOptions').querySelectorAll('[data-bundle-pick]').forEach(x=>x.addEventListener('change',()=>{if(x.checked)picked.add(x.value);else picked.delete(x.value);native.querySelectorAll('option').forEach(o=>o.selected=picked.has(o.value));drawSelected();renderBundlePricePreview()}));
 };
 const drawSelected=()=>{const ids=bundleSelectedIds(),host=$('#bundleSelectedProducts');host.innerHTML=ids.length?'<strong>Selected ('+ids.length+')</strong>'+ids.map(id=>{const p=available.find(x=>String(x.id)===id),img=(p?.product_images||[])[0]||p?.image_url||'https://placehold.co/60x70/171717/c8a45d?text=WF';return '<span class="bundle-selected-chip"><img src="'+esc(img)+'" alt=""><span>'+esc(p?.name||'Product')+'</span><button type="button" data-bundle-remove="'+esc(id)+'" aria-label="Remove">×</button></span>'}).join(''):'কোনো পণ্য নির্বাচন করা হয়নি';host.querySelectorAll('[data-bundle-remove]').forEach(b=>b.addEventListener('click',()=>{const o=native.querySelector('option[value="'+CSS.escape(b.dataset.bundleRemove)+'"]');if(o)o.selected=false;picked.delete(b.dataset.bundleRemove);draw();drawSelected();renderBundlePricePreview()}))};
 $('#bundleProductSearch')?.removeEventListener('input',draw);$('#bundleProductSearch')?.addEventListener('input',draw);catFilter?.removeEventListener('change',draw);catFilter?.addEventListener('change',draw);draw();drawSelected();
}
  function resetBundleForm(){const f=$('#bundleForm');f.reset();$('#bundleId').value='';$('#bundleActive').checked=true;fillBundleProductOptions([]);$('#bundleStatus').textContent='';renderBundlePricePreview()}
  async function loadBundles(){
    const host=$('#adminBundleList');if(!host)return;host.innerHTML='<p class="muted">Combo offers লোড হচ্ছে...</p>';
    try{
      const {data,error}=await db.from('product_bundles').select('*').order('created_at',{ascending:false});
      if(error)throw error;bundles=data||[];
      host.innerHTML=bundles.length?bundles.map(b=>{
        const ids=Array.isArray(b.product_ids)?b.product_ids.map(String):[],items=ids.map(id=>products.find(p=>String(p.id)===id)).filter(Boolean),total=bundleTotal(ids),price=Number(b.bundle_price||0),saving=Math.max(0,total-price);
        return '<article class="admin-bundle-card"><div class="admin-bundle-card-head"><div><strong>'+esc(b.name||'Combo Offer')+'</strong><small>'+items.map(p=>esc(p.name)).join(' + ')+'</small></div><span class="bundle-state '+(b.is_active?'active':'inactive')+'">'+(b.is_active?'ACTIVE':'INACTIVE')+'</span></div><div class="admin-bundle-prices"><span>Regular '+money(total)+'</span><b>Combo '+money(price)+'</b><em>Save '+money(saving)+'</em></div><div class="row-actions"><button type="button" data-bundle-edit="'+esc(b.id)+'">EDIT</button><button type="button" class="product-delete-text" data-bundle-delete="'+esc(b.id)+'">DELETE</button></div></article>'
      }).join(''):'<p class="muted">এখনো কোনো Combo তৈরি হয়নি। উপরে CREATE COMBO চাপুন।</p>';
      host.querySelectorAll('[data-bundle-edit]').forEach(btn=>btn.addEventListener('click',()=>editBundle(btn.dataset.bundleEdit)));
      host.querySelectorAll('[data-bundle-delete]').forEach(btn=>btn.addEventListener('click',()=>deleteBundle(btn.dataset.bundleDelete)));
    }catch(err){host.innerHTML='<p class="order-error">Combo Discount load হয়নি: '+esc(err.message||err)+'<br><small>Supabase SQL Editor-এ COMBO_DISCOUNT_SETUP.sql রান করুন।</small></p>'}
  }
  function editBundle(id){const b=bundles.find(x=>String(x.id)===String(id));if(!b)return;$('#bundleForm').classList.remove('hidden');$('#bundleId').value=b.id;$('#bundleName').value=b.name||'';$('#bundlePrice').value=b.bundle_price||'';$('#bundleActive').checked=!!b.is_active;fillBundleProductOptions(Array.isArray(b.product_ids)?b.product_ids:[]);renderBundlePricePreview();$('#bundleForm').scrollIntoView({behavior:'smooth',block:'start'})}
  async function deleteBundle(id){if(!confirm('এই Combo Offer স্থায়ীভাবে Delete করবেন?'))return;const {error}=await db.from('product_bundles').delete().eq('id',id);if(error)return notify('Combo delete হয়নি: '+error.message);notify('Combo deleted');await loadBundles()}
  $('#newBundleBtn')?.addEventListener('click',()=>{resetBundleForm();$('#bundleForm').classList.remove('hidden');$('#bundleForm').scrollIntoView({behavior:'smooth',block:'start'})});
  $('#cancelBundleBtn')?.addEventListener('click',()=>$('#bundleForm').classList.add('hidden'));
  $('#bundlePrice')?.addEventListener('input',renderBundlePricePreview);
  $('#bundleForm')?.addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter,ids=bundleSelectedIds(),name=$('#bundleName').value.trim(),price=Number($('#bundlePrice').value),total=bundleTotal(ids);if(ids.length<2){$('#bundleStatus').textContent='কমপক্ষে ২টি পণ্য নির্বাচন করুন।';return}if(!name||!Number.isFinite(price)||price<=0){$('#bundleStatus').textContent='Combo Name ও সঠিক Combo Price দিন।';return}if(price>=total){$('#bundleStatus').textContent='Combo Price অবশ্যই Regular Total-এর চেয়ে কম হতে হবে।';return}btn.disabled=true;$('#bundleStatus').textContent='Saving Combo...';try{const id=$('#bundleId').value,payload={name,product_ids:ids,bundle_price:price,is_active:$('#bundleActive').checked,updated_at:new Date().toISOString()};const result=id?await db.from('product_bundles').update(payload).eq('id',id):await db.from('product_bundles').insert(payload);if(result.error)throw result.error;$('#bundleStatus').textContent='Combo সফলভাবে Save হয়েছে।';notify('Combo saved');$('#bundleForm').classList.add('hidden');resetBundleForm();await loadBundles()}catch(err){$('#bundleStatus').textContent=err.message||'Combo Save হয়নি।'}finally{btn.disabled=false}});

  const wfBulkColorSelected=new Set();
 const WF_DELETED_COLOR_BUTTONS_KEY='wf_deleted_color_buttons_v1';
 function wfDeletedColorButtons(){try{const a=JSON.parse(localStorage.getItem(WF_DELETED_COLOR_BUTTONS_KEY)||'[]');return new Set(Array.isArray(a)?a.map(x=>String(x).toLowerCase()):[])}catch{return new Set()}}
 const wfDeletedColorNames=wfDeletedColorButtons();
 const wfBulkColorOptions=['Black','White','Red','Blue','Pink','Green','Purple','Yellow','Brown','Grey','Navy','Beige','Maroon','Orange'];
 function wfBulkColorUI(){const host=$('#wfBulkColorOptions');if(!host)return;const checked=new Set([...host.querySelectorAll('input:checked')].map(x=>x.value.toLowerCase()));host.innerHTML=wfBulkColorOptions.filter(c=>!wfDeletedColorNames.has(c.toLowerCase())).map(c=>'<label class="wf-bulk-color-option"><input type="checkbox" value="'+esc(c)+'" '+(checked.has(c.toLowerCase())?'checked':'')+'><span>'+esc(c)+'</span><button type="button" class="wf-color-button-delete" data-delete-color-button="'+esc(c)+'" title="Delete color button" aria-label="Delete '+esc(c)+'">×</button></label>').join('')}
 function wfSaveDeletedColorButtons(){try{localStorage.setItem(WF_DELETED_COLOR_BUTTONS_KEY,JSON.stringify([...wfDeletedColorNames]))}catch(e){wfBulkColorStatus('এই Browser-এ Color delete list Save করা যায়নি।',true)}}
 function wfDeleteColorButton(name){const key=String(name||'').trim().toLowerCase();if(!key)return;if(!confirm('"'+name+'" Color Button স্থায়ীভাবে Delete করবেন? এটি এই Browser-এ আর ফিরে আসবে না।'))return;wfDeletedColorNames.add(key);const i=wfBulkColorOptions.findIndex(x=>x.toLowerCase()===key);if(i>=0)wfBulkColorOptions.splice(i,1);wfSaveDeletedColorButtons();wfBulkColorUI();wfBulkColorStatus('"'+name+'" Color Button Delete হয়েছে। এটি আর স্বয়ংক্রিয়ভাবে ফিরে আসবে না।')}
 function wfSyncProductColorButtons(){let changed=false;for(const p of products){for(const c of (Array.isArray(p.colors)?p.colors:[])){const name=String(c||'').trim(),key=name.toLowerCase();if(name&&!wfDeletedColorNames.has(key)&&!wfBulkColorOptions.some(x=>x.toLowerCase()===key)){wfBulkColorOptions.push(name);changed=true}}}if(changed)wfBulkColorUI()}
 function wfCreateManualColorButtons(names){const clean=[...new Map(names.map(x=>String(x).trim()).filter(Boolean).map(x=>[x.toLowerCase(),x])).values()];if(!clean.length)return wfBulkColorStatus('Color Name লিখুন।',true);let added=0,existing=0;for(const name of clean){const key=name.toLowerCase();if(wfDeletedColorNames.has(key)){wfDeletedColorNames.delete(key);wfSaveDeletedColorButtons()}if(!wfBulkColorOptions.some(x=>x.toLowerCase()===key)){wfBulkColorOptions.push(name);added++}else existing++}wfBulkColorUI();$('#wfManualColorInput').value='';wfBulkColorStatus(added?added+'টি Color Button তৈরি/পুনরায় তৈরি হয়েছে। Product-এ যোগ করতে Product নির্বাচন করে Color বেছে ADD COLORS TO SELECTED চাপুন।':existing?'এই Color Button আগে থেকেই আছে। এখন Product নির্বাচন করে Color যোগ করতে পারবেন।':'Color Button তৈরি হয়েছে।')}
 function wfBulkColorStatus(message,error=false){const el=$('#wfBulkColorStatus');if(el){el.textContent=message;el.classList.toggle('error',error)}}

 const wfCategoryChangeSelected=new Set();
 let wfCategoryPickerPending='';
 function wfCategoryChangeStatus(message,error=false){const el=$('#wfCategoryChangeStatus');if(el){el.textContent=message;el.classList.toggle('error',error)}}
 function wfCategoryPickerImage(category,small=false){const url=category?.image_url;return url?'<img src="'+esc(url)+'" alt="" loading="lazy">':'<span aria-hidden="true">✧</span>'}
 function wfCategoryPickerSync(){const select=$('#wfCategoryChangeTarget'),category=cats.find(c=>String(c.id)===String(select?.value||'')),preview=$('#wfCategoryPickerPreview'),label=$('#wfCategoryPickerLabel');if(preview)preview.innerHTML=category?wfCategoryPickerImage(category):'✧';if(label)label.textContent=category?.name||'Choose a category'}
 function wfCategoryPickerRender(){const host=$('#wfCategoryPickerList');if(!host)return;const q=String($('#wfCategoryPickerSearch')?.value||'').trim().toLowerCase(),available=cats.filter(c=>c.is_active!==false&&(!q||String(c.name||'').toLowerCase().includes(q)));host.innerHTML=available.map(c=>{const id=String(c.id),selected=id===String(wfCategoryPickerPending);return '<button type="button" class="wf-category-picker-item '+(selected?'selected':'')+'" data-wf-category-choice="'+esc(id)+'"><span class="wf-category-picker-image">'+wfCategoryPickerImage(c)+'</span><span class="wf-category-picker-name">'+esc(c.name||'Category')+'</span><span class="wf-category-picker-radio">'+(selected?'✓':'')+'</span></button>'}).join('')||'<p class="muted">কোনো Category পাওয়া যায়নি।</p>';host.querySelectorAll('[data-wf-category-choice]').forEach(btn=>btn.addEventListener('click',()=>{wfCategoryPickerPending=String(btn.dataset.wfCategoryChoice);wfCategoryPickerRender();const c=available.find(x=>String(x.id)===wfCategoryPickerPending);const status=$('#wfCategoryPickerSelected');if(status)status.textContent=c?'Selected: '+c.name:'No category selected'}))}
 function wfCategoryPickerOpen(){wfCategoryPickerActiveSelect=null;const modal=$('#wfCategoryPickerModal'),select=$('#wfCategoryChangeTarget');if(!modal||!select)return;wfCategoryPickerPending=String(select.value||'');const search=$('#wfCategoryPickerSearch');if(search)search.value='';wfCategoryPickerRender();const c=cats.find(x=>String(x.id)===wfCategoryPickerPending),status=$('#wfCategoryPickerSelected');if(status)status.textContent=c?'Selected: '+c.name:'Choose one category';modal.classList.remove('hidden');modal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden'}
 function wfCategoryPickerClose(){wfCategoryPickerActiveSelect=null;const modal=$('#wfCategoryPickerModal');if(!modal)return;modal.classList.add('hidden');modal.setAttribute('aria-hidden','true');document.body.style.overflow=''}
 $('#wfCategoryPickerSearch')?.addEventListener('input',()=>{if(wfCategoryPickerActiveSelect)wfCategoryGenericRender();else wfCategoryPickerRender()});
 $('#wfCategoryPickerSearchClear')?.addEventListener('click',()=>{const search=$('#wfCategoryPickerSearch');if(search){search.value='';search.focus()}if(wfCategoryPickerActiveSelect)wfCategoryGenericRender();else wfCategoryPickerRender()});
 $('#wfCategoryPickerOpen')?.addEventListener('click',wfCategoryPickerOpen);
 $('#wfCategoryPickerClose')?.addEventListener('click',wfCategoryPickerClose);
 $('#wfCategoryPickerCancel')?.addEventListener('click',wfCategoryPickerClose);
 $('#wfCategoryPickerApply')?.addEventListener('click',()=>{if(wfCategoryPickerActiveSelect){const select=wfCategoryPickerActiveSelect;const chosenCategory=cats.find(c=>String(c.id)===String(wfCategoryPickerPending));if(chosenCategory&&!([...select.options].some(o=>String(o.value)===String(chosenCategory.id))))select.add(new Option(chosenCategory.name||'Category',String(chosenCategory.id)));if(![...select.options].some(o=>String(o.value)===String(wfCategoryPickerPending))){wfCategoryChangeStatus('একটি Category নির্বাচন করুন।',true);return}select.value=String(wfCategoryPickerPending);select.dispatchEvent(new Event('change',{bubbles:true}));wfCategoryPickerActiveSelect=null;wfCategoryPickerClose();return}const select=$('#wfCategoryChangeTarget'),category=cats.find(c=>String(c.id)===wfCategoryPickerPending);if(!category){wfCategoryChangeStatus('নতুন Category নির্বাচন করুন।',true);return}select.value=String(category.id);wfCategoryPickerSync();wfCategoryPickerClose()});
 $('#wfCategoryPickerModal')?.addEventListener('click',e=>{if(e.target?.id==='wfCategoryPickerModal')wfCategoryPickerClose()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#wfCategoryPickerModal')?.classList.contains('hidden'))wfCategoryPickerClose()});

 // Reuse the WF Signature category picker throughout Admin; supplier import stays native.
 const wfCategorySelectIds=['pCategory','parentCategory','wfProductCategoryFilter','wfCategoryChangeFilter','wfBulkPriceCategory','wfVideoCategory','bundleCategoryFilter']; // WF Signature picker for Admin category controls; Supplier Category remains native.
 let wfCategoryPickerActiveSelect=null;
 function wfCategoryGenericRender(){
  const host=$('#wfCategoryPickerList');if(!host||!wfCategoryPickerActiveSelect)return;
  const select=wfCategoryPickerActiveSelect,q=String($('#wfCategoryPickerSearch')?.value||'').trim().toLowerCase();
  const categoryRows=cats.filter(c=>c.is_active!==false&&(select.id!=='parentCategory'||(c.parent_id===null||c.parent_id===undefined||c.parent_id===''||c.parent_id===0||c.parent_id==='0'))&&(!q||String(c.name||'').toLowerCase().includes(q))).map(c=>({value:String(c.id),label:c.name||'Category',image:c.image_url||''}));
  const categoryIds=new Set(cats.map(c=>String(c.id)));
  const extraRows=[...select.options].filter(o=>!o.disabled&&!categoryIds.has(String(o.value))).map(o=>({value:String(o.value),label:o.textContent||'Category',image:''}));
  const available=[...extraRows.filter(o=>!q||String(o.label||'').toLowerCase().includes(q)),...categoryRows];
  host.innerHTML=available.map(o=>{const selected=o.value===String(wfCategoryPickerPending);return '<button type="button" class="wf-category-picker-item '+(selected?'selected':'')+'" data-wf-generic-choice="'+esc(o.value)+'"><span class="wf-category-picker-image">'+(o.image?'<img src="'+esc(o.image)+'" alt="" loading="lazy">':'<span aria-hidden="true">✧</span>')+'</span><span class="wf-category-picker-name">'+esc(o.label)+'</span><span class="wf-category-picker-radio">'+(selected?'✓':'')+'</span></button>'}).join('')||'<p class="muted">কোনো Category পাওয়া যায়নি।</p>';
  host.querySelectorAll('[data-wf-generic-choice]').forEach(btn=>btn.addEventListener('click',()=>{wfCategoryPickerPending=String(btn.dataset.wfGenericChoice);wfCategoryGenericRender();const option=available.find(o=>o.value===wfCategoryPickerPending),status=$('#wfCategoryPickerSelected');if(status)status.textContent=option?'Selected: '+option.label:'No category selected'}));
 }
 function wfCategoryGenericOpen(select,button){
  const modal=$('#wfCategoryPickerModal');
  if(!select||!modal)return;
  // Keep the picker outside labels/cards with overflow or stacking contexts.
  if(modal.parentElement!==document.body)document.body.appendChild(modal);
  wfCategoryPickerActiveSelect=select;
  wfCategoryPickerPending=String(select.value||'');
  const search=$('#wfCategoryPickerSearch');if(search)search.value='';
  wfCategoryGenericRender();
  const selected=[...select.options].find(o=>String(o.value)===wfCategoryPickerPending),status=$('#wfCategoryPickerSelected'),title=$('#wfCategoryPickerTitle'),subtitle=$('#wfCategoryPickerModal .wf-category-picker-heading p');
  if(status)status.textContent=selected?'Selected: '+selected.textContent:'Choose one category';
  if(title)title.textContent=select.id==='pCategory'?'Product Category':select.id==='parentCategory'?'Main Category':select.id==='wfBulkPriceCategory'?'Bulk Price Category':select.id==='wfVideoCategory'?'Video Category':select.id==='wfProductCategoryFilter'?'Product Filter':select.id==='wfCategoryChangeFilter'?'Category Filter':select.id==='bundleCategoryFilter'?'Combo Category':'Select Category';
  if(subtitle)subtitle.textContent='Choose a category from your Wajiha Fusion collection';
  modal.classList.remove('hidden');modal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
 }
 function wfCategorySelectEnhance(){
  wfCategorySelectIds.forEach(id=>{const select=$('#'+id);if(!select||select.dataset.wfCategoryEnhanced==='1')return;
   select.dataset.wfCategoryEnhanced='1';select.classList.add('wf-category-native-hidden');
   const button=document.createElement('button');button.type='button';button.className='wf-category-picker-trigger wf-category-generic-trigger';button.dataset.forSelect=id;
   button.innerHTML='<span class="wf-category-picker-preview">✧</span><span class="wf-category-generic-label">Choose a category</span><span class="wf-category-picker-chevron">⌄</span>';
   select.insertAdjacentElement('afterend',button);
   const sync=()=>{const option=select.options[select.selectedIndex],category=cats.find(c=>String(c.id)===String(select.value)),preview=button.querySelector('.wf-category-picker-preview'),label=button.querySelector('.wf-category-generic-label');if(preview)preview.innerHTML=category?.image_url?'<img src="'+esc(category.image_url)+'" alt="" loading="lazy">':'✧';if(label)label.textContent=option?.textContent||'Choose a category'};
   button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();wfCategoryGenericOpen(select,button)});select.addEventListener('change',sync);
   new MutationObserver(sync).observe(select,{childList:true,subtree:true,characterData:true});sync();
  });
 }
 // All Admin category selects are present in admin.html at startup.
 // Avoid observing the entire PWA document: frequent dashboard DOM updates
 // can otherwise trigger unnecessary repeated scans and cause mobile jank.
 wfCategorySelectEnhance();
 function wfCategoryChangeRender(){
  const host=$('#wfCategoryChangeList');if(!host)return;
  const filter=$('#wfCategoryChangeFilter'),target=$('#wfCategoryChangeTarget');
  const fill=(select,placeholder)=>{if(!select)return;const previous=select.value,signature=cats.map(c=>String(c.id)+':'+c.name).join('|');if(select.dataset.signature!==signature){select.innerHTML=placeholder+cats.filter(c=>c.is_active!==false).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name||'Category')+'</option>').join('')+(select.id==='wfCategoryChangeFilter'?'<option value="uncategorized">No Category</option>':'');select.dataset.signature=signature;if([...select.options].some(o=>o.value===previous))select.value=previous}};
  fill(filter,'<option value="all">All Categories</option>');fill(target,'<option value="">Select new category</option>');wfCategoryPickerSync();
  const cat=filter?.value||'all',q=String($('#wfCategoryChangeSearch')?.value||'').trim().toLowerCase();
  const rows=products.filter(p=>(cat==='all'||(cat==='uncategorized'?!wfProductCategoryId(p):wfProductCategoryId(p)===cat))&&(!q||String(p.name||'').toLowerCase().includes(q)||String(p.product_code||'').toLowerCase().includes(q)));
  host.innerHTML=rows.map(p=>{const id=String(p.id),img=(p.product_images||[])[0]||p.image_url||'https://placehold.co/88x104/171717/c8a45d?text=WF',current=cats.find(c=>String(c.id)===wfProductCategoryId(p))?.name||p.category||'No Category';return '<label class="wf-category-change-row"><input type="checkbox" data-category-change-product="'+esc(id)+'" '+(wfCategoryChangeSelected.has(id)?'checked':'')+'><img src="'+esc(img)+'" alt="" loading="lazy"><span><strong>'+esc(p.name||'Unnamed Product')+'</strong><small>Code: '+esc(p.product_code||'No code')+'</small><small>Current Category: '+esc(current)+'</small></span></label>'}).join('')||'<p class="muted">কোনো Product পাওয়া যায়নি।</p>';
  const count=$('#wfCategoryChangeCount');if(count)count.textContent=wfCategoryChangeSelected.size+' selected';
  host.querySelectorAll('[data-category-change-product]').forEach(input=>input.addEventListener('change',()=>{const id=String(input.dataset.categoryChangeProduct);if(input.checked)wfCategoryChangeSelected.add(id);else wfCategoryChangeSelected.delete(id);const n=$('#wfCategoryChangeCount');if(n)n.textContent=wfCategoryChangeSelected.size+' selected'}));
 }
 $('#wfOpenCategoryChange')?.addEventListener('click',()=>{const p=$('#wfCategoryChangePanel');p?.classList.toggle('hidden');if(!p?.classList.contains('hidden')){wfCategoryChangeRender();p.scrollIntoView({behavior:'smooth',block:'start'})}});
 $('#wfCategoryChangeSearch')?.addEventListener('input',wfCategoryChangeRender);
 $('#wfCategoryChangeFilter')?.addEventListener('change',wfCategoryChangeRender);
 $('#wfCategoryChangeSelectAll')?.addEventListener('click',()=>{const cat=$('#wfCategoryChangeFilter')?.value||'all',q=String($('#wfCategoryChangeSearch')?.value||'').trim().toLowerCase();products.filter(p=>(cat==='all'||(cat==='uncategorized'?!wfProductCategoryId(p):wfProductCategoryId(p)===cat))&&(!q||String(p.name||'').toLowerCase().includes(q)||String(p.product_code||'').toLowerCase().includes(q))).forEach(p=>wfCategoryChangeSelected.add(String(p.id)));wfCategoryChangeRender();wfCategoryChangeStatus('Matching Product নির্বাচন করা হয়েছে।')});
 $('#wfCategoryChangeClear')?.addEventListener('click',()=>{wfCategoryChangeSelected.clear();wfCategoryChangeRender();wfCategoryChangeStatus('Selection cleared.')});
 $('#wfCategoryChangeApply')?.addEventListener('click',async()=>{const ids=[...wfCategoryChangeSelected],catId=$('#wfCategoryChangeTarget')?.value||'',category=cats.find(c=>String(c.id)===catId);if(!ids.length)return wfCategoryChangeStatus('আগে Product নির্বাচন করুন।',true);if(!category)return wfCategoryChangeStatus('নতুন Category নির্বাচন করুন।',true);const targets=products.filter(p=>ids.includes(String(p.id)));if(!confirm(targets.length+'টি Product-এর Category "'+category.name+'" করতে চান?'))return;const btn=$('#wfCategoryChangeApply');btn.disabled=true;try{const {error}=await db.from('products').update({category_id:category.id,category:category.name,updated_at:new Date().toISOString()}).in('id',ids);if(error)throw error;targets.forEach(p=>{p.category_id=category.id;p.category=category.name});wfCategoryChangeSelected.clear();wfCategoryChangeRender();renderAdminProducts();wfCategoryChangeStatus('সফল! '+targets.length+'টি Product-এর Category পরিবর্তন হয়েছে।');notify(targets.length+' products category updated')}catch(e){wfCategoryChangeStatus('Category পরিবর্তন হয়নি: '+(e.message||e),true)}finally{btn.disabled=false}});
 function wfProductCategoryId(p){if(p.category_id!==undefined&&p.category_id!==null&&p.category_id!=='')return String(p.category_id);const name=String(p.category||'').trim().toLowerCase();return String(cats.find(c=>String(c.name||'').trim().toLowerCase()===name)?.id||'')}
 function wfRenderProductCategoryFilter(){const select=$('#wfProductCategoryFilter');if(!select)return;const counts=new Map();let uncategorized=0;for(const p of products){const id=wfProductCategoryId(p);if(id)counts.set(id,(counts.get(id)||0)+1);else uncategorized++}const options=[['all','All Products',products.length],...cats.filter(c=>c.is_active!==false).map(c=>[String(c.id),c.name||'Category',counts.get(String(c.id))||0])];if(uncategorized)options.push(['uncategorized','No Category',uncategorized]);select.innerHTML=options.map(([id,name,count])=>'<option value="'+esc(id)+'">'+esc(name)+' ('+count+')</option>').join('');if(!options.some(x=>x[0]===productCategoryFilter))productCategoryFilter='all';select.value=productCategoryFilter}
   let wfColorOnlyMode='color';
   const wfColorOnlySelected=new Set();
   function wfColorOnlyRender(){
    const host=$('#wfColorOnlyList');if(!host)return;
    const q=String($('#wfColorOnlySearch')?.value||'').trim().toLowerCase();
    const rows=products.filter(p=>{
     const hasColor=Array.isArray(p.colors)&&p.colors.some(x=>String(x||'').trim());
     return (wfColorOnlyMode==='color'?hasColor:!hasColor)&&(!q||String(p.name||'').toLowerCase().includes(q)||String(p.product_code||'').toLowerCase().includes(q));
    });
    const count=$('#wfColorOnlyCount');if(count)count.textContent=rows.length+' Products';
    const bulk=$('#wfColorOnlyBulk');if(bulk)bulk.classList.toggle('hidden',wfColorOnlyMode!=='none');
    const selectedCount=$('#wfColorOnlySelectedCount');if(selectedCount)selectedCount.textContent=wfColorOnlySelected.size+' selected';
    host.innerHTML=rows.map(p=>{
     const img=(Array.isArray(p.product_images)?p.product_images[0]:'')||p.image_url||'https://placehold.co/90x110/171717/c8a45d?text=WF';
     const colors=Array.isArray(p.colors)?p.colors.join(', '):'';
     return '<article class="wf-color-only-row" data-color-only-row="'+esc(p.id)+'"><img src="'+esc(img)+'" alt="'+esc(p.name||'Product')+'" loading="lazy"><div class="wf-color-only-copy">'+(wfColorOnlyMode==='none'?'<label class="wf-color-only-check"><input type="checkbox" data-color-only-select="'+esc(p.id)+'" '+(wfColorOnlySelected.has(String(p.id))?'checked':'')+'> SELECT</label>':'')+'<strong>'+esc(p.name||'Unnamed Product')+'</strong><small>Code: '+esc(p.product_code||'No code')+'</small><div class="wf-color-only-current">'+(colors?'Current: '+esc(colors):'No Color Added')+'</div><div class="wf-color-only-edit"><input type="text" data-color-only-input value="'+esc(colors)+'" placeholder="Black, Navy, Maroon" aria-label="Colors for '+esc(p.name||'product')+'"><button type="button" data-color-only-save="'+esc(p.id)+'">'+(colors?'UPDATE COLOR':'ADD COLOR')+'</button></div></div></article>';
    }).join('')||(wfColorOnlyMode==='color'?'<p class="muted">কোনো Color দেওয়া Product পাওয়া যায়নি।</p>':'<p class="muted">সব Product-এ Color দেওয়া আছে।</p>');
   }
   document.querySelectorAll('[data-color-list-tab]').forEach(tab=>tab.addEventListener('click',()=>{
    wfColorOnlyMode=tab.dataset.colorListTab==='none'?'none':'color';
    if(wfColorOnlyMode!=='none')wfColorOnlySelected.clear();
    document.querySelectorAll('[data-color-list-tab]').forEach(item=>{const active=item===tab;item.classList.toggle('active',active);item.setAttribute('aria-selected',String(active))});
    wfColorOnlyRender();
   }));
  $('#wfOpenColorOnly')?.addEventListener('click',()=>{
   const panel=$('#wfColorOnlyPanel');if(!panel)return;
   panel.classList.toggle('hidden');
   const open=!panel.classList.contains('hidden');
   $('#wfOpenColorOnly').textContent=open?'CLOSE COLOR EDIT':'COLOR EDIT';
   if(open){wfColorOnlyRender();$('#wfColorOnlySearch')?.focus();panel.scrollIntoView({behavior:'smooth',block:'start'});}
  });
  $('#wfColorOnlySearch')?.addEventListener('input',wfColorOnlyRender);
  $('#wfColorOnlyList')?.addEventListener('change',e=>{
   const box=e.target.closest('[data-color-only-select]');if(!box)return;
   const id=String(box.dataset.colorOnlySelect);
   if(box.checked)wfColorOnlySelected.add(id);else wfColorOnlySelected.delete(id);
   const count=$('#wfColorOnlySelectedCount');if(count)count.textContent=wfColorOnlySelected.size+' selected';
  });
  $('#wfColorOnlySelectAll')?.addEventListener('click',()=>{
   document.querySelectorAll('#wfColorOnlyList [data-color-only-select]').forEach(box=>{box.checked=true;wfColorOnlySelected.add(String(box.dataset.colorOnlySelect))});
   const count=$('#wfColorOnlySelectedCount');if(count)count.textContent=wfColorOnlySelected.size+' selected';
  });
  $('#wfColorOnlyClearSelection')?.addEventListener('click',()=>{
   wfColorOnlySelected.clear();document.querySelectorAll('#wfColorOnlyList [data-color-only-select]').forEach(box=>box.checked=false);
   const count=$('#wfColorOnlySelectedCount');if(count)count.textContent='0 selected';
  });
  $('#wfColorOnlyBulkSave')?.addEventListener('click',async()=>{
   const ids=[...wfColorOnlySelected],input=$('#wfColorOnlyBulkInput'),btn=$('#wfColorOnlyBulkSave'),status=$('#wfColorOnlyStatus');
   const colors=[...new Map(String(input?.value||'').split(/[，,;]+/).map(x=>x.trim()).filter(Boolean).map(x=>[x.toLowerCase(),x])).values()];
   if(!ids.length){if(status)status.textContent='আগে NO COLOR list থেকে Product select করুন।';return}
   if(!colors.length){if(status)status.textContent='এক বা একাধিক Color লিখুন।';input?.focus();return}
   if(wfColorOnlyMode!=='none'){if(status)status.textContent='Bulk Add শুধু NO COLOR list-এ ব্যবহার করুন।';return}
   btn.disabled=true;if(status)status.textContent=ids.length+'টি Product-এ Color যোগ হচ্ছে...';
   try{
    const {error}=await db.from('products').update({colors}).in('id',ids);
    if(error)throw error;
    products.forEach(p=>{if(ids.includes(String(p.id)))p.colors=colors});
    wfColorOnlySelected.clear();if(input)input.value='';
    if(status)status.textContent=ids.length+'টি Product-এ Color সফলভাবে যোগ হয়েছে।';
    notify(ids.length+'টি Product-এ Color যোগ হয়েছে');
    wfColorOnlyRender();renderAdminProducts();
   }catch(err){if(status)status.textContent='Bulk Color Save হয়নি: '+(err.message||err)}
   finally{btn.disabled=false}
  });
  $('#wfColorOnlyList')?.addEventListener('click',async e=>{
   const btn=e.target.closest('[data-color-only-save]');if(!btn)return;
   const id=String(btn.dataset.colorOnlySave),row=btn.closest('[data-color-only-row]'),input=row?.querySelector('[data-color-only-input]'),p=products.find(x=>String(x.id)===id);
   if(!p||!input)return;
   const colors=[...new Map(input.value.split(/[，,;]+/).map(x=>x.trim()).filter(Boolean).map(x=>[x.toLowerCase(),x])).values()];
   const status=$('#wfColorOnlyStatus');
   if(!colors.length){if(status)status.textContent='কমপক্ষে একটি Color লিখুন।';return}
   btn.disabled=true;if(status)status.textContent='শুধু Color Save হচ্ছে...';
   try{
    const {error}=await db.from('products').update({colors}).eq('id',id);
    if(error)throw error;
    p.colors=colors;
    if(status)status.textContent=(p.product_code||p.name)+' — Color সফলভাবে Update হয়েছে।';
    notify('শুধু Product Color Update হয়েছে');
    wfColorOnlyRender();renderAdminProducts();
   }catch(err){if(status)status.textContent='Color Save হয়নি: '+(err.message||err)}
   finally{btn.disabled=false}
  });
 
function renderAdminProducts(){const list=$('#adminProductList');const mode=list?.dataset.viewMode||'grid';list?.classList.toggle('wf-products-list-view',mode==='list');wfRenderProductCategoryFilter();const shown=products.filter(p=>productCategoryFilter==='all'||(productCategoryFilter==='uncategorized'?!wfProductCategoryId(p):wfProductCategoryId(p)===productCategoryFilter));$('#adminProductList').innerHTML=shown.map(p=>{const image=(p.product_images||[])[0]||p.image_url||'https://placehold.co/300x360/171717/c8a45d?text=WF',photos=Array.isArray(p.product_images)?p.product_images.length:(p.image_url?1:0);return `<article class="wf-admin-product-card" data-open-product="${esc(p.id)}" tabindex="0" role="button" aria-label="View all details for ${esc(p.name||'Product')}"><div class="wf-admin-product-image-wrap"><img class="wf-admin-product-image" src="${esc(image)}" alt="${esc(p.name||'Product')}" loading="lazy"><span class="wf-admin-product-photo-count">▧ ${photos} photos</span><label class="wf-bulk-product-check" title="Select product for bulk colors" onclick="event.stopPropagation()"><input type="checkbox" data-bulk-product="${esc(p.id)}" ${wfBulkColorSelected.has(String(p.id))?'checked':''}></label></div><div class="wf-admin-product-copy"><strong>${esc(p.name||'Product')}</strong><small>Code: ${esc(p.product_code||'No code')}</small><div class="wf-admin-product-meta"><b>${money(p.special_price||p.regular_price)}</b><span>${(p.colors||[]).length} colors · ${(p.sizes||[]).length} sizes</span></div><span class="wf-admin-product-status">${p.is_active?'Active':'Hidden'}</span><div class="row-actions"><button type="button" data-edit="${esc(p.id)}">EDIT / VIEW ALL</button><button type="button" class="product-delete-text" data-delete="${esc(p.id)}" title="Delete product" aria-label="Delete product">DELETE</button></div></div></article>`}).join('')||'<p class="muted">এই Category-তে কোনো Product নেই।</p>';$('#adminProductList').querySelectorAll('[data-open-product]').forEach(card=>{const open=()=>editProduct(card.dataset.openProduct);card.addEventListener('click',e=>{if(e.target.closest('button,label,input'))return;open()});card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}})});$('#adminProductList').querySelectorAll('[data-edit]').forEach(btn=>btn.addEventListener('click',()=>editProduct(btn.dataset.edit)));$('#adminProductList').querySelectorAll('[data-delete]').forEach(btn=>btn.addEventListener('click',()=>deleteProduct(btn.dataset.delete)));$('#adminProductList').querySelectorAll('[data-bulk-product]').forEach(input=>input.addEventListener('change',()=>{const id=String(input.dataset.bulkProduct);if(input.checked)wfBulkColorSelected.add(id);else wfBulkColorSelected.delete(id);wfBulkColorCount()}));wfBulkColorCount()}

  // Bulk price update is intentionally limited to one exact Product Name + Category group at a time.
  const wfBulkPriceSelected=new Set();let wfBulkPriceGroupKey='';
  const wfBulkPriceKey=p=>String(p.name||'').trim().toLocaleLowerCase()+'::'+wfProductCategoryId(p);
  const wfBulkPriceCategoryName=p=>cats.find(x=>String(x.id)===wfProductCategoryId(p))?.name||p.category||'No Category';
  function wfBulkPriceStatus(message,error=false){const el=$('#wfBulkPriceStatus');if(el){el.textContent=message;el.classList.toggle('error',error)}}
  function wfBulkPriceRender(){
    const host=$('#wfBulkPriceList');if(!host)return;
    const categorySelect=$('#wfBulkPriceCategory');
    const previousCategory=categorySelect?.value||'all';
    if(categorySelect){
      const categoryOptions='<option value="all">All Categories</option>'+cats.filter(x=>x.is_active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name||'Category')+'</option>').join('')+'<option value="uncategorized">No Category</option>';
      if(categorySelect.dataset.categorySignature!==String(cats.map(x=>x.id+':'+x.name).join('|'))){
        categorySelect.innerHTML=categoryOptions;
        categorySelect.dataset.categorySignature=String(cats.map(x=>x.id+':'+x.name).join('|'));
        if([...categorySelect.options].some(o=>o.value===previousCategory))categorySelect.value=previousCategory;
      }
    }
    const cat=categorySelect?.value||'all',q=String($('#wfBulkPriceSearch')?.value||'').trim().toLowerCase();
    const rows=products.filter(p=>(cat==='all'||(cat==='uncategorized'?!wfProductCategoryId(p):wfProductCategoryId(p)===cat))&&(!q||String(p.name||'').toLowerCase().includes(q)||String(p.product_code||'').toLowerCase().includes(q)));
    host.innerHTML=rows.map(p=>'<label class="wf-badge-product-row"><input type="checkbox" data-bulk-price-product="'+esc(p.id)+'" '+(wfBulkPriceSelected.has(String(p.id))?'checked':'')+'><span><strong>'+esc(p.name||'Unnamed Product')+'</strong><small>'+esc(wfBulkPriceCategoryName(p))+' · '+esc(p.product_code||'No code')+' · Regular ৳'+esc(p.regular_price??'—')+' · Offer ৳'+esc(p.special_price??'—')+'</small></span></label>').join('')||'<p class="muted">কোনো Product পাওয়া যায়নি।</p>';
    const count=$('#wfBulkPriceCount');if(count)count.textContent=wfBulkPriceSelected.size+' products selected';
    host.querySelectorAll('[data-bulk-price-product]').forEach(input=>input.addEventListener('change',()=>{
      const id=String(input.dataset.bulkPriceProduct),p=products.find(x=>String(x.id)===id);if(!p)return;
      const key=wfBulkPriceKey(p);
      if(input.checked){if(wfBulkPriceGroupKey&&wfBulkPriceGroupKey!==key){input.checked=false;wfBulkPriceStatus('একসঙ্গে শুধু একই Product Name ও Category-এর Product নির্বাচন করা যাবে।',true);return}wfBulkPriceGroupKey=key;wfBulkPriceSelected.add(id)}
      else{wfBulkPriceSelected.delete(id);if(!wfBulkPriceSelected.size)wfBulkPriceGroupKey=''}
      const n=$('#wfBulkPriceCount');if(n)n.textContent=wfBulkPriceSelected.size+' products selected';
    }));
  }
  $('#wfBulkPriceSearch')?.addEventListener('input',wfBulkPriceRender);
  $('#wfBulkPriceCategory')?.addEventListener('change',wfBulkPriceRender);
  $('#wfBulkPriceSelectVisible')?.addEventListener('click',()=>{
    const cat=$('#wfBulkPriceCategory')?.value||'all',q=String($('#wfBulkPriceSearch')?.value||'').trim().toLowerCase();
    const first=products.find(p=>(cat==='all'||(cat==='uncategorized'?!wfProductCategoryId(p):wfProductCategoryId(p)===cat))&&(!q||String(p.name||'').toLowerCase().includes(q)||String(p.product_code||'').toLowerCase().includes(q)));
    if(!first){wfBulkPriceStatus('কোনো Product পাওয়া যায়নি।',true);return}
    const key=wfBulkPriceGroupKey||wfBulkPriceKey(first);wfBulkPriceGroupKey=key;
    products.filter(p=>wfBulkPriceKey(p)===key).forEach(p=>wfBulkPriceSelected.add(String(p.id)));
    wfBulkPriceRender();wfBulkPriceStatus('একই নাম ও Category-এর '+wfBulkPriceSelected.size+'টি Product নির্বাচিত হয়েছে।');
  });
  $('#wfBulkPriceClear')?.addEventListener('click',()=>{wfBulkPriceSelected.clear();wfBulkPriceGroupKey='';wfBulkPriceRender();wfBulkPriceStatus('Selection cleared.')});
  $('#wfBulkPriceApply')?.addEventListener('click',async()=>{
    const targets=products.filter(p=>wfBulkPriceSelected.has(String(p.id))),regularRaw=$('#wfBulkRegularPrice')?.value.trim()||'',offerRaw=$('#wfBulkOfferPrice')?.value.trim()||'';
    if(!targets.length)return wfBulkPriceStatus('আগে একই নাম ও Category-এর Product নির্বাচন করুন।',true);
    if(regularRaw===''&&offerRaw==='')return wfBulkPriceStatus('Regular Price অথবা Offer Price—অন্তত একটি লিখুন।',true);
    const regular=regularRaw===''?null:Number(regularRaw),offer=offerRaw===''?null:Number(offerRaw);
    if((regular!==null&&(!Number.isFinite(regular)||regular<0))||(offer!==null&&(!Number.isFinite(offer)||offer<0)))return wfBulkPriceStatus('সঠিক Price লিখুন।',true);
    if(regular!==null&&offer!==null&&offer>0&&offer>=regular)return wfBulkPriceStatus('Offer Price, Regular Price-এর চেয়ে কম হতে হবে।',true);
    const group=targets[0].name+' · '+wfBulkPriceCategoryName(targets[0]);
    if(!confirm(group+' — '+targets.length+'টি Product-এর '+(regular!==null?'Regular ৳'+regular+' ':'')+(offer!==null?'Offer ৳'+(offer||'Remove'):'')+' আপডেট করবেন?'))return;
    const btn=$('#wfBulkPriceApply');btn.disabled=true;let done=0;const failed=[];
    try{for(const p of targets){const patch={updated_at:new Date().toISOString()};if(regular!==null)patch.regular_price=regular;if(offer!==null)patch.special_price=offer===0?null:offer;const {error}=await db.from('products').update(patch).eq('id',p.id);if(error)failed.push((p.product_code||p.name)+': '+error.message);else{if(regular!==null)p.regular_price=regular;if(offer!==null)p.special_price=offer===0?null:offer;done++}wfBulkPriceStatus('Updating '+(done+failed.length)+'/'+targets.length+'...')}
      if(failed.length)wfBulkPriceStatus(done+'টি Update হয়েছে, '+failed.length+'টি হয়নি: '+failed.slice(0,3).join(' | '),true);
      else{wfBulkPriceStatus('সফল! '+done+'টি Product-এর Price Update হয়েছে।');notify(done+' products prices updated');wfBulkPriceSelected.clear();wfBulkPriceGroupKey='';$('#wfBulkRegularPrice').value='';$('#wfBulkOfferPrice').value=''}
      wfBulkPriceRender();renderAdminProducts();
    }catch(err){wfBulkPriceStatus('Update হয়নি: '+(err.message||err),true)}finally{btn.disabled=false}
  });
  wfBulkPriceRender();
  // Keep the custom Category button synchronized after Bulk Price options refresh.
  wfCategorySelectEnhance();

 $('#wfProductCategoryFilter')?.addEventListener('change',e=>{productCategoryFilter=e.target.value;renderAdminProducts()});
 $('#wfProductsListView')?.addEventListener('click',()=>{const list=$('#adminProductList');list.dataset.viewMode='list';list.classList.add('wf-products-list-view');$('#wfProductsListView').classList.add('gold-btn');$('#wfProductsListView').classList.remove('outline-btn');$('#wfProductsListView').setAttribute('aria-pressed','true');$('#wfProductsGridView').classList.add('outline-btn');$('#wfProductsGridView').classList.remove('gold-btn');$('#wfProductsGridView').setAttribute('aria-pressed','false')});
 $('#wfProductsGridView')?.addEventListener('click',()=>{const list=$('#adminProductList');list.dataset.viewMode='grid';list.classList.remove('wf-products-list-view');$('#wfProductsGridView').classList.add('gold-btn');$('#wfProductsGridView').classList.remove('outline-btn');$('#wfProductsGridView').setAttribute('aria-pressed','true');$('#wfProductsListView').classList.add('outline-btn');$('#wfProductsListView').classList.remove('gold-btn');$('#wfProductsListView').setAttribute('aria-pressed','false')});
 function wfBulkColorCount(){const count=$('#wfBulkColorCount');if(count)count.textContent=wfBulkColorSelected.size+' products selected'}
 $('#wfBulkSelectVisible')?.addEventListener('click',()=>{products.filter(p=>productCategoryFilter==='all'||(productCategoryFilter==='uncategorized'?!wfProductCategoryId(p):wfProductCategoryId(p)===productCategoryFilter)).forEach(p=>wfBulkColorSelected.add(String(p.id)));renderAdminProducts()});
 $('#wfBulkClearSelection')?.addEventListener('click',()=>{wfBulkColorSelected.clear();renderAdminProducts();wfBulkColorStatus('Selection cleared.')});
 async function wfApplyBulkColorNames(colors,btn){const clean=[...new Map(colors.map(x=>String(x).trim()).filter(Boolean).map(x=>[x.toLowerCase(),x])).values()];const targets=products.filter(p=>wfBulkColorSelected.has(String(p.id)));if(!targets.length)return wfBulkColorStatus('আগে Product নির্বাচন করুন।',true);if(!clean.length)return wfBulkColorStatus('Color Name লিখুন বা নির্বাচন করুন।',true);if(!confirm(`${targets.length}টি Product-এর পুরোনো সব Color মুছে শুধু ${clean.join(', ')} Save করবেন?`))return;btn.disabled=true;wfBulkColorStatus('Saving 0/'+targets.length+'...');let done=0;const failed=[];try{for(const p of targets){const replacement=[...clean];const {error}=await db.from('products').update({colors:replacement,updated_at:new Date().toISOString()}).eq('id',p.id);if(error)failed.push((p.product_code||p.name)+': '+error.message);else{p.colors=replacement;done++}wfBulkColorStatus('Saving '+(done+failed.length)+'/'+targets.length+'...')}if(failed.length){wfBulkColorStatus(done+'টি Save হয়েছে, '+failed.length+'টি হয়নি: '+failed.slice(0,3).join(' | '),true)}else{wfBulkColorStatus('সফল! '+done+'টি Product-এর পুরোনো Color Replace হয়েছে।');wfBulkColorSelected.clear();$('#wfBulkColorOptions').querySelectorAll('input').forEach(x=>x.checked=false);$('#wfManualColorInput').value='';notify(done+' products colors replaced')}renderAdminProducts()}catch(err){wfBulkColorStatus('Save হয়নি: '+(err.message||err),true)}finally{btn.disabled=false}}
 $('#wfBulkColorOptions')?.addEventListener('click',e=>{const b=e.target.closest('[data-delete-color-button]');if(!b)return;e.preventDefault();e.stopPropagation();wfDeleteColorButton(b.dataset.deleteColorButton)});
 $('#wfBulkApplyColors')?.addEventListener('click',()=>wfApplyBulkColorNames([...($('#wfBulkColorOptions')?.querySelectorAll('input:checked')||[])].map(x=>x.value),$('#wfBulkApplyColors')));
 $('#wfManualColorToggle')?.addEventListener('click',()=>{const panel=$('#wfManualColorPanel');panel.classList.toggle('hidden');if(!panel.classList.contains('hidden'))$('#wfManualColorInput').focus()});
 $('#wfManualColorApply')?.addEventListener('click',()=>{const names=$('#wfManualColorInput').value.split(/[，,;]+|\r?\n+/).map(x=>x.trim()).filter(Boolean);wfCreateManualColorButtons(names)});
 $('#wfManualColorAddSelected')?.addEventListener('click',async()=>{const names=$('#wfManualColorInput').value.split(/[，,;]+|\\r?\\n+/).map(x=>x.trim()).filter(Boolean);const clean=[...new Map(names.map(x=>[x.toLowerCase(),x])).values()];const targets=products.filter(p=>wfBulkColorSelected.has(String(p.id)));const btn=$('#wfManualColorAddSelected');if(!targets.length)return wfBulkColorStatus('আগে এক বা একাধিক Product select করুন।',true);if(!clean.length)return wfBulkColorStatus('Manual Color Name লিখুন।',true);btn.disabled=true;let done=0;const failed=[];try{for(const p of targets){const existing=Array.isArray(p.colors)?p.colors:[];const merged=[...existing];for(const name of clean)if(!merged.some(c=>String(c).trim().toLowerCase()===name.toLowerCase()))merged.push(name);const {error}=await db.from('products').update({colors:merged,updated_at:new Date().toISOString()}).eq('id',p.id);if(error)failed.push((p.product_code||p.name)+': '+error.message);else{p.colors=merged;done++}}if(failed.length){wfBulkColorStatus(done+'টি Product-এ Color যোগ হয়েছে, '+failed.length+'টি হয়নি: '+failed.slice(0,3).join(' | '),true)}else{wfBulkColorStatus('সফল! '+done+'টি Selected Product-এ '+clean.join(', ')+' যোগ হয়েছে।');wfBulkColorSelected.clear();$('#wfManualColorInput').value='';wfCreateManualColorButtons(clean);notify(done+' products manual colors added')}renderAdminProducts()}catch(err){wfBulkColorStatus('Save হয়নি: '+(err.message||err),true)}finally{btn.disabled=false}});
 wfBulkColorUI();
 $('#newProductBtn').addEventListener('click',()=>{resetProduct();$('#productForm').classList.remove('hidden')});$('#cancelProductBtn').addEventListener('click',()=>$('#productForm').classList.add('hidden'));
 function renderExistingPhotos(){$('#existingPhotos').innerHTML=retainedProductPhotos.map((u,i)=>`<div class="product-photo-item"><img src="${esc(u)}" alt="Product photo ${i+1}"><button type="button" class="product-photo-remove" data-photo-remove="${i}" aria-label="Remove product photo" title="Remove photo">×</button></div>`).join('');$('#existingPhotos').querySelectorAll('[data-photo-remove]').forEach(b=>b.addEventListener('click',()=>{const i=Number(b.dataset.photoRemove);if(!Number.isInteger(i)||i<0||i>=retainedProductPhotos.length)return;retainedProductPhotos.splice(i,1);renderExistingPhotos()}))}
 function resetProduct(){ $('#productForm').reset();$('#productId').value='';$('#pCode').value='';$('#pYoutubeVideo').value='';retainedProductPhotos=[];renderExistingPhotos();setStatus('#productStatus','') }
 function editProduct(id){const p=products.find(x=>x.id===id);if(!p)return;$('#productForm').classList.remove('hidden');$('#productId').value=p.id;$('#pName').value=p.name;$('#pCode').value=p.product_code||'';$('#pCategory').value=p.category_id||'';$('#pRegular').value=p.regular_price||'';$('#pSpecial').value=p.special_price||'';$('#pManualCost').value=p.manual_purchase_cost??'';$('#pDescription').value=p.description||'';$('#pYoutubeVideo').value=p.youtube_video_url||'';$('#pColors').value=(p.colors||[]).join(', ');$('#pSizes').value=(p.sizes||[]).join(', ');$('#pNewArrival').checked=!!p.is_new_arrival;retainedProductPhotos=[...(p.product_images||[])];renderExistingPhotos();$('#productForm').scrollIntoView({behavior:'smooth'})}
 async function uploadFiles(files,folder){let urls=[];for(const f of files){const safe=f.name.replace(/[^a-zA-Z0-9._-]/g,'_');const path=`${folder}/${Date.now()}_${Math.random().toString(36).slice(2,8)}_${safe}`;const {error}=await db.storage.from('product-images').upload(path,f,{upsert:false,contentType:f.type});if(error)throw error;const {data}=db.storage.from('product-images').getPublicUrl(path);urls.push(data.publicUrl)}return urls}
 $('#productForm').addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;setStatus('#productStatus','Saving...');try{const id=$('#productId').value,old=products.find(p=>p.id===id),newUrls=await uploadFiles([...$('#pPhotos').files],'products'),imgs=[...retainedProductPhotos,...newUrls];const category=cats.find(c=>c.id===$('#pCategory').value);const payload={name:$('#pName').value.trim(),category_id:category?.id||null,category:category?.name||'',regular_price:Number($('#pRegular').value),special_price:$('#pSpecial').value?Number($('#pSpecial').value):null,manual_purchase_cost:$('#pManualCost').value.trim()===''?null:Number($('#pManualCost').value),description:$('#pDescription').value.trim(),youtube_video_url:$('#pYoutubeVideo').value.trim()||null,colors:$('#pColors').value.split(',').map(x=>x.trim()).filter(Boolean),sizes:$('#pSizes').value.split(',').map(x=>x.trim()).filter(Boolean),is_new_arrival:$('#pNewArrival').checked,product_images:imgs,image_url:imgs[0]||'',is_active:true,updated_at:new Date().toISOString()};const enteredCode=$('#pCode').value.trim();if(enteredCode)payload.product_code=enteredCode;const res=id?await db.from('products').update(payload).eq('id',id):await db.from('products').insert(payload);if(res.error)throw res.error;notify('Product saved');$('#productForm').classList.add('hidden');resetProduct();await loadProducts()}catch(err){setStatus('#productStatus',err.message||'Could not save product');}finally{btn.disabled=false}});
 async function deleteProduct(id){if(!confirm('Delete this product?'))return;const {error}=await db.from('products').delete().eq('id',id);if(error)return notify(error.message);notify('Product deleted');await loadProducts()}
 $('#categoryImageFile')?.addEventListener('change',()=>{const f=$('#categoryImageFile').files?.[0],host=$('#categoryImagePreview');if(!f){host.textContent='ছবি নির্বাচন করলে Preview দেখা যাবে।';return}const url=URL.createObjectURL(f);host.innerHTML='<img src="'+url+'" alt="Category preview"><span>'+esc(f.name)+'</span>'});$('#categoryForm').addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;try{const name=$('#categoryName').value.trim(),parent=$('#parentCategory').value||null,sizes=$('#categorySizes').value.split(',').map(x=>x.trim()).filter(Boolean),file=$('#categoryImageFile').files?.[0];let image_url='';if(file)[image_url]=await uploadFiles([file],'categories');const {error}=await db.from('categories').insert({name,parent_id:parent,sizes,image_url,is_active:true,sort_order:cats.length});if(error)throw error;$('#categoryForm').reset();$('#categoryImagePreview').textContent='ছবি নির্বাচন করলে Preview দেখা যাবে।';notify('Category added');await loadCats()}catch(err){notify('Category save হয়নি: '+(err.message||err))}finally{btn.disabled=false}});
 async function deleteCategory(id){if(!confirm('Delete category? Products assigned to it may need reassignment.'))return;const {error}=await db.from('categories').delete().eq('id',id);if(error)return notify(error.message);notify('Category deleted');await loadCats()}
 function renderBannerPreview(){const pending=[...$('#bannerPhoto').files];$('#bannerPreview').innerHTML=bannerImages.map((u,i)=>`<div class="banner-preview-item"><img src="${esc(u)}" alt="Banner ${i+1}"><button type="button" class="admin-icon-delete banner-delete-btn" data-banner-delete="${i}" title="Remove banner image" aria-label="Remove banner image"><img class="delete-icon-image" src="https://img.icons8.com/material-sharp/24/ffb4b4/delete.png" alt=""></button></div>`).join('')+pending.map(f=>`<span class="muted">${esc(f.name)} (not uploaded yet)</span>`).join('');$('#bannerPreview').querySelectorAll('[data-banner-delete]').forEach(b=>b.addEventListener('click',()=>{const i=Number(b.dataset.bannerDelete);if(!Number.isInteger(i)||i<0||i>=bannerImages.length)return;if(!confirm('এই Banner ছবিটি মুছে ফেলবেন?'))return;bannerImages.splice(i,1);bannerImage=bannerImages[0]||'';renderBannerPreview();setStatus('#bannerStatus','ছবিটি সরানো হয়েছে। স্থায়ী করতে SAVE BANNER চাপুন।')}))}
 async function loadBanner(){const {data,error}=await db.from('storefront_settings').select('*').eq('id',1).maybeSingle();if(error){console.warn(error.message);return}if(!data)return;$('#bannerText').value=data.banner_text||'';$('#bannerEnabled').checked=!!data.banner_enabled;bannerImage=data.banner_image_url||'';bannerImages=Array.isArray(data.banner_images)?data.banner_images.slice():[];if(!bannerImages.length&&bannerImage)bannerImages=[bannerImage];renderBannerPreview()}
 $('#bannerPhoto').addEventListener('change',renderBannerPreview);$('#bannerForm').addEventListener('submit',async e=>{e.preventDefault();setStatus('#bannerStatus','Saving...');try{if($('#bannerPhoto').files.length)bannerImages=[...bannerImages,...await uploadFiles([...$('#bannerPhoto').files],'banners')];bannerImage=bannerImages[0]||'';const {error}=await db.from('storefront_settings').upsert({id:1,banner_text:$('#bannerText').value,banner_enabled:$('#bannerEnabled').checked,banner_image_url:bannerImage,banner_images:bannerImages,updated_at:new Date().toISOString()});if(error)throw error;$('#bannerPhoto').value='';setStatus('#bannerStatus','Saved successfully');renderBannerPreview();notify('Banner saved')}catch(err){setStatus('#bannerStatus',err.message)}});


 const orderEsc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 async function loadOrders(){
   $('#adminOrdersList').textContent='Loading orders...';
   const {data,error}=await db.from('customer_orders').select('*').order('created_at',{ascending:false}).limit(200);
   if(error){$('#adminOrdersList').innerHTML='<p class="order-error">Orders load failed: '+orderEsc(error.message)+'</p>';return}
   orders=data||[];renderOrders();
 }
  function orderItemWithProductImage(item){
   const x=item||{},pid=x.product_id??x.productId??x.id,code=x.product_code??x.productCode;
   const p=products.find(v=>pid!=null&&String(v.id)===String(pid))||products.find(v=>code&&String(v.product_code)===String(code))||products.find(v=>String(v.name||'').trim().toLowerCase()===String(x.name||x.product_name||'').trim().toLowerCase());
   const collect=v=>{if(!v)return[];if(Array.isArray(v))return v.flatMap(collect);if(typeof v==='object')return [v.url,v.src,v.image_url,v.publicUrl,v.path,v.name].filter(Boolean);if(typeof v==='string'){const t=v.trim();if(t.startsWith('[')||t.startsWith('{')){try{return collect(JSON.parse(t))}catch{}}return[t]}return[]};
   const candidates=[...collect(x.image),...collect(x.image_url),...collect(x.product_image),...collect(x.product_images),...collect(x.photo),...collect(p?.product_images),...collect(p?.images),...collect(p?.image),...collect(p?.image_url)];
   const clean=s=>String(s||'').trim();
   let image=candidates.map(clean).find(v=>/^https?:\/\//i.test(v)||/^data:image\//i.test(v)||/^blob:/i.test(v))||'';
   if(!image){const path=candidates.map(clean).find(Boolean)||'';if(path){if(path.startsWith('/storage/v1/object/public/'))image=location.origin+path;else{const key=path.replace(/^\/?product-images\//,'').replace(/^\//,'');try{image=db.storage.from('product-images').getPublicUrl(key).data.publicUrl||''}catch(e){console.warn('Could not resolve product image path',e)}}}}
   return {...x,name:x.name||x.product_name||p?.name||'Product',product_code:x.product_code||p?.product_code||'',image,image_url:image};
  }
 function renderOrders(){
   const q=($('#orderSearch').value||'').trim().toLowerCase();
   const shown=orders.filter(o=>[o.order_number,o.customer_name,o.customer_phone,o.status].join(' ').toLowerCase().includes(q));
   $('#adminOrdersList').innerHTML=shown.map(o=>{
     const items=Array.isArray(o.items)?o.items:[];
     const lines=items.map((raw,i)=>{const x=orderItemWithProductImage(raw);const photo=x.image?'<img class="admin-order-product-image" src="'+orderEsc(x.image)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':'<span class="admin-order-product-placeholder">WF</span>';return `<div class="admin-order-item"><span class="admin-order-product-info">${photo}<span class="admin-order-product-copy"><strong>${i+1}. ${orderEsc(x.name)}</strong><small>${orderEsc(x.product_code||'')} ${x.color?'· '+orderEsc(x.color):''} ${x.size?'· '+orderEsc(x.size):''}</small></span></span><b>${money(x.price)}</b></div>`}).join('');
     const status=String(o.status||'New');
     return `<article class="admin-order-card">
       <div class="admin-order-head"><div><strong>${orderEsc(o.order_number||'No order number')}</strong><small>${orderEsc(o.customer_name)} · ${orderEsc(o.customer_phone)}</small><small>${o.created_at?new Date(o.created_at).toLocaleString():''}</small></div><b class="admin-order-total">${money(o.total)}</b></div>
       <div class="admin-order-items">${lines||'<small>No product details</small>'}</div>
       <div class="admin-order-foot"><label>Status <select data-order-status="${orderEsc(o.id)}">${['New','Pending','Confirmed','Processing','Shipped','Delivered','Partially Delivered','Returned','Refunded','Cancelled'].map(s=>`<option value="${s}" ${status.toLowerCase()===s.toLowerCase()?'selected':''}>${s}</option>`).join('')}</select></label><button type="button" class="outline-btn" data-order-invoice="${orderEsc(o.id)}">INVOICE / PRINT</button><button type="button" class="admin-icon-delete" data-order-delete="${orderEsc(o.id)}" title="Delete order" aria-label="Delete order"><img class="delete-icon-image" src="https://img.icons8.com/material-sharp/24/ffb4b4/delete.png" alt=""></button></div>
       <small class="admin-order-address">${orderEsc([o.address,o.thana,o.district,o.delivery_area].filter(Boolean).join(', '))}</small>
     </article>`;
   }).join('')||'<p class="muted">No orders found.</p>';
   $('#adminOrdersList').querySelectorAll('[data-order-status]').forEach(el=>el.addEventListener('change',async()=>{
     const {error}=await db.from('customer_orders').update({status:el.value}).eq('id',el.dataset.orderStatus);
     if(error){notify('Status update failed: '+error.message);return}
     const found=orders.find(o=>o.id===el.dataset.orderStatus);if(found)found.status=el.value;notify('Order status updated');
   }));
   $('#adminOrdersList').querySelectorAll('[data-order-invoice]').forEach(b=>b.addEventListener('click',()=>printOrderInvoice(b.dataset.orderInvoice)));
   $('#adminOrdersList').querySelectorAll('[data-order-delete]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.orderDelete;const order=orders.find(o=>String(o.id)===String(id));if(!order)return;if(!confirm('এই অর্ডারটি স্থায়ীভাবে Delete করবেন?'))return;b.disabled=true;b.textContent='…';const {error}=await db.from('customer_orders').delete().eq('id',id);if(error){notify('অর্ডার Delete হয়নি: '+error.message);b.disabled=false;b.innerHTML='<img class="delete-icon-image" src="https://img.icons8.com/material-sharp/24/ffb4b4/delete.png" alt="">';return}orders=orders.filter(o=>String(o.id)!==String(id));knownOrderIds.delete(String(id));renderOrders();notify('অর্ডার Delete হয়েছে')}));
   
 }
  function printOrderInvoice(id){const o=orders.find(x=>String(x.id)===String(id));if(!o){notify('Order পাওয়া যায়নি। Orders refresh করুন।');return}if(typeof window.WFInvoice?.open!=='function'){notify('Invoice module load হয়নি। Admin page refresh করুন।');return}try{const invoiceOrder={...o,items:(Array.isArray(o.items)?o.items:[]).map(orderItemWithProductImage)};window.WFInvoice.open(invoiceOrder)}catch(err){console.error('Invoice open failed:',err);notify('Invoice খুলতে সমস্যা হয়েছে: '+(err.message||'Please refresh'))}}

 async function loadReferralOverview(){
  const host=$('#adminReferralSummary');host.textContent='Referral ও Wallet তথ্য লোড হচ্ছে...';
  const {data,error}=await db.rpc('wf_admin_referral_overview');
  if(error){host.textContent='তথ্য লোড হয়নি: '+error.message+' (Supabase migration চালানো হয়েছে কি না দেখুন।)';return}
  const referrals=Array.isArray(data?.referrals)?data.referrals:[],wallets=Array.isArray(data?.wallets)?data.wallets:[];
  host.innerHTML='<h3>Referral History</h3>'+(referrals.length?'<div class="admin-referral-table">'+referrals.map(r=>`<article><b>${esc(r.referral_code||'')}</b><span>যিনি Referral দিয়েছেন: ${esc(r.referrer_phone||'—')}</span><span>নতুন কাস্টমার: ${esc(r.referred_phone||'—')}</span><strong>${esc(r.status||'pending')}</strong><small>${r.rewarded_at?'Bonus দেওয়া হয়েছে: '+new Date(r.rewarded_at).toLocaleString():'তৈরি: '+new Date(r.created_at).toLocaleString()}</small></article>`).join('')+'</div>':'<p class="muted">এখনো কোনো Referral নেই।</p>')+'<h3>Wallet Balances</h3>'+(wallets.length?'<div class="admin-referral-table">'+wallets.map(w=>`<article><b>${esc(w.phone||'Customer')}</b><strong>${money(w.balance)}</strong></article>`).join('')+'</div>':'<p class="muted">কোনো Wallet Balance নেই।</p>');
 }
 $('#refreshReferralsBtn')?.addEventListener('click',loadReferralOverview);
 async function loadAdminReviews(){
   $('#adminReviewsList').textContent='রিভিউ লোড হচ্ছে...';
   const {data,error}=await db.from('product_reviews').select('id,product_id,order_number,reviewer_name,rating,review,admin_reply,admin_replied_at,created_at').order('created_at',{ascending:false}).limit(300);
   if(error){$('#adminReviewsList').textContent='রিভিউ লোড হয়নি: '+error.message;return}
   const rows=data||[];
   $('#adminReviewsList').innerHTML=rows.map(r=>{const p=products.find(x=>String(x.id)===String(r.product_id));return `<article class="admin-review-card"><div class="admin-review-head"><div><strong>${esc(p?.name||'Product')}</strong><small>${esc(r.reviewer_name||'Verified Buyer')} · ${esc(r.order_number||'')}</small></div><b class="review-admin-stars">${'★'.repeat(Number(r.rating))}${'☆'.repeat(5-Number(r.rating))}</b></div><p class="admin-review-text">${esc(r.review)}</p><label>আপনার উত্তর<textarea rows="3" maxlength="1000" data-review-reply="${esc(r.id)}" placeholder="কাস্টমারকে উত্তর লিখুন...">${esc(r.admin_reply||'')}</textarea></label><div class="admin-review-actions"><small>${r.admin_replied_at?'উত্তর দেওয়া হয়েছে':'এখনো উত্তর দেওয়া হয়নি'}</small><div class="admin-review-buttons"><button type="button" class="gold-btn" data-review-save="${esc(r.id)}">উত্তর প্রকাশ করুন</button><button type="button" class="admin-icon-delete review-delete-btn" data-review-delete="${esc(r.id)}" title="রিভিউ মুছুন" aria-label="রিভিউ মুছুন"><img class="delete-icon-image" src="https://img.icons8.com/material-sharp/24/ffb4b4/delete.png" alt=""></button></div></div></article>`}).join('')||'<p class="muted">এখনো কোনো রিভিউ নেই।</p>';
   $('#adminReviewsList').querySelectorAll('[data-review-save]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.reviewSave,field=$('[data-review-reply="'+id+'"]'),reply=field.value.trim();if(!reply)return notify('আগে উত্তর লিখুন।');b.disabled=true;b.textContent='SAVING...';const {error}=await db.from('product_reviews').update({admin_reply:reply,admin_replied_at:new Date().toISOString()}).eq('id',id);if(error){notify('উত্তর প্রকাশ হয়নি: '+error.message);b.disabled=false;b.textContent='উত্তর প্রকাশ করুন';return}notify('উত্তর প্রকাশ হয়েছে');await loadAdminReviews()}));
   $('#adminReviewsList').querySelectorAll('[data-review-delete]').forEach(b=>b.addEventListener('click',async()=>{const id=b.dataset.reviewDelete;if(!confirm('এই Customer Review স্থায়ীভাবে মুছে ফেলবেন? এটি আর ফেরত আনা যাবে না।'))return;b.disabled=true;b.textContent='DELETING...';const {error}=await db.from('product_reviews').delete().eq('id',id);if(error){notify('রিভিউ মুছে ফেলা যায়নি: '+error.message);b.disabled=false;b.innerHTML='<img class="delete-icon-image" src="https://img.icons8.com/material-sharp/24/ffb4b4/delete.png" alt="">';return}notify('রিভিউ মুছে ফেলা হয়েছে');await loadAdminReviews()}));
 }
 $('#refreshReviewsBtn').addEventListener('click',loadAdminReviews);
 $('#orderSearch').addEventListener('input',renderOrders);
 $('#refreshOrdersBtn').addEventListener('click',loadOrders);  function updateOrderBadges(){document.querySelectorAll('.orders-tab-badge').forEach(b=>{b.textContent=String(unseenOrders);b.classList.toggle('hidden',unseenOrders===0)})}
  async function pollNewOrders(initial=false){try{const {data,error}=await db.from('customer_orders').select('id,order_number,customer_name').order('created_at',{ascending:false}).limit(100);if(error){console.error('Order notification check failed:',error);if(!initial)notify('অর্ডার নোটিফিকেশন সমস্যা: '+error.message);return}const rows=data||[];if(initial){knownOrderIds=new Set(rows.map(o=>String(o.id)));return}const fresh=rows.filter(o=>!knownOrderIds.has(String(o.id)));rows.forEach(o=>knownOrderIds.add(String(o.id)));if(fresh.length){unseenOrders+=fresh.length;updateOrderBadges();const names=fresh.map(o=>o.order_number||o.customer_name||'New order').join(', ');notify('🔔 নতুন অর্ডার এসেছে: '+names);if(!$('#ordersTab').classList.contains('hidden'))await loadOrders()}}catch(e){console.error('Order notification polling error:',e);if(!initial)notify('নোটিফিকেশন চেক করা যাচ্ছে না')}}
  async function startOrderNotifications(){if(orderPollTimer)clearInterval(orderPollTimer);knownOrderIds=new Set();await pollNewOrders(true);orderPollTimer=setInterval(()=>pollNewOrders(false),10000);}


  // Premium notification center
 const WF_NOTICE_KEY='wf_admin_notifications_v1';let wfNotices=[],wfSeen={orders:new Set(),reviews:new Set(),messages:new Set(),registrations:new Set()},wfTimer=null;
 const wfLoadNotices=()=>{try{const x=JSON.parse(localStorage.getItem(WF_NOTICE_KEY)||'[]');return Array.isArray(x)?x:[]}catch{return []}};
 function wfSaveNotices(){try{localStorage.setItem(WF_NOTICE_KEY,JSON.stringify(wfNotices.slice(0,100)))}catch(e){console.warn(e)}}
 function wfRenderNotices(){const n=wfNotices.filter(x=>!x.read).length,b=$('#wfNoticeBadge'),list=$('#wfNoticeList');if(b){b.textContent=n>99?'99+':String(n);b.classList.toggle('hidden',!n)}if(!list)return;list.innerHTML=wfNotices.length?wfNotices.slice(0,50).map(x=>'<button type="button" class="wf-notice-item '+(x.read?'is-read':'is-unread')+'" data-notice-id="'+esc(x.id)+'"><span class="wf-notice-symbol">'+(x.type==='order'?'▣':(x.type==='customer'||x.type==='registration')?'♙':x.type==='review'?'★':'✉')+'</span><span class="wf-notice-copy"><strong>'+esc(x.title)+'</strong><small>'+esc(x.body)+'</small><time>'+esc(new Date(x.created_at).toLocaleString())+'</time></span><i class="wf-notice-dot"></i></button>').join(''):'<p class="wf-notice-empty">No notifications yet</p>';list.querySelectorAll('[data-notice-id]').forEach(x=>x.onclick=()=>wfOpenNotice(x.dataset.noticeId))}
 function wfAddNotice(x){if(wfNotices.some(n=>n.id===x.id))return;wfNotices.unshift({...x,read:false,created_at:x.created_at||new Date().toISOString()});wfNotices=wfNotices.slice(0,100);wfSaveNotices();wfRenderNotices();const t=$('#adminToast');if(t){t.textContent='🔔 '+x.title;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}}
 function wfOpenNotice(id){const n=wfNotices.find(x=>x.id===id);if(!n)return;n.read=true;wfSaveNotices();wfRenderNotices();$('#wfNoticePanel')?.classList.add('hidden');const tab=n.type==='registration'?'dashboard':n.type==='order'||n.type==='customer'?'orders':n.type==='review'?'reviews':'faqhelp';document.querySelector('[data-tab="'+tab+'"]')?.click();setTimeout(()=>{const sel=n.type==='order'?'[data-order-invoice="'+CSS.escape(String(n.target))+'"]':n.type==='review'?'[data-review-save="'+CSS.escape(String(n.target))+'"]':n.type==='message'?'[data-thread="'+CSS.escape(String(n.target))+'"]':null;const el=sel?document.querySelector(sel):null;if(el){el.scrollIntoView({behavior:'smooth',block:'center'});el.classList.add('wf-notice-highlight');setTimeout(()=>el.classList.remove('wf-notice-highlight'),2000)}},500)}
 async function wfPollNotices(initial=false){
  try{
   const [a,b,c,d]=await Promise.all([
    db.from('customer_orders').select('id,order_number,customer_name,customer_phone,user_id,created_at').order('created_at',{ascending:false}).limit(100),
    db.from('product_reviews').select('id,reviewer_name,review,created_at').order('created_at',{ascending:false}).limit(100),
    db.from('wf_help_messages').select('id,user_id,thread_id,sender,message,created_at').eq('sender','customer').order('created_at',{ascending:false}).limit(100),
    db.from('wf_customer_signup_events').select('id,user_id,created_at').order('created_at',{ascending:false}).limit(100)
   ]);
   if(a.error)console.warn(a.error.message);if(b.error)console.warn(b.error.message);if(c.error)console.warn(c.error.message);if(d.error)console.warn('Customer registration notifications unavailable:',d.error.message);
   const os=a.data||[],rs=b.data||[],ms=c.data||[],us=d.data||[];
   if(initial){wfSeen.orders=new Set(os.map(x=>String(x.id)));wfSeen.reviews=new Set(rs.map(x=>String(x.id)));wfSeen.messages=new Set(ms.map(x=>String(x.id)));wfSeen.registrations=new Set(us.map(x=>String(x.id)));return}
   for(const o of os){const id=String(o.id);if(wfSeen.orders.has(id))continue;wfSeen.orders.add(id);wfAddNotice({id:'order:'+id,type:'order',target:id,title:'নতুন অর্ডার এসেছে',body:(o.order_number||'Order')+' · '+(o.customer_name||o.customer_phone||'Customer'),created_at:o.created_at});if(o.user_id){const q=await db.from('customer_orders').select('id',{count:'exact',head:true}).eq('user_id',o.user_id);if(!q.error&&q.count===1)wfAddNotice({id:'customer:'+id,type:'customer',target:id,title:'নতুন Customer-এর প্রথম অর্ডার',body:(o.customer_name||'Customer')+' প্রথমবার অর্ডার করেছেন',created_at:o.created_at})}}
   for(const x of us){const id=String(x.id);if(wfSeen.registrations.has(id))continue;wfSeen.registrations.add(id);wfAddNotice({id:'registration:'+id,type:'registration',target:id,title:'নতুন Customer Registration',body:'নতুন Customer account তৈরি হয়েছে',created_at:x.created_at})}
   for(const x of rs){const id=String(x.id);if(wfSeen.reviews.has(id))continue;wfSeen.reviews.add(id);wfAddNotice({id:'review:'+id,type:'review',target:id,title:'নতুন Product Review',body:(x.reviewer_name||'Customer')+' · '+String(x.review||'').slice(0,100),created_at:x.created_at})}
   for(const x of ms){const id=String(x.id);if(wfSeen.messages.has(id))continue;wfSeen.messages.add(id);wfAddNotice({id:'message:'+id,type:'message',target:x.thread_id,title:'FAQ-তে নতুন Customer Message',body:String(x.message||'').slice(0,100),created_at:x.created_at})}
  }catch(e){console.warn('Notification polling failed',e)}
 }
 $('#wfNoticeToggle')?.addEventListener('click',()=>{const p=$('#wfNoticePanel'),t=$('#wfNoticeToggle'),open=p.classList.toggle('hidden')===false;t.setAttribute('aria-expanded',String(open));if(open&&window.matchMedia('(max-width:650px)').matches){const r=t.getBoundingClientRect(),w=Math.min(420,window.innerWidth-24),left=Math.max(12,Math.min(r.right-w,window.innerWidth-w-12));p.style.position='fixed';p.style.left=left+'px';p.style.right='auto';p.style.top=(r.bottom+10)+'px';p.style.width=w+'px';p.style.maxHeight='min(68vh,560px)';p.style.zIndex='99999'}else{p.style.removeProperty('position');p.style.removeProperty('left');p.style.removeProperty('right');p.style.removeProperty('top');p.style.removeProperty('width');p.style.removeProperty('max-height')}});
 $('#wfNoticeMarkAll')?.addEventListener('click',()=>{wfNotices=wfNotices.map(x=>({...x,read:true}));wfSaveNotices();wfRenderNotices()});
 document.addEventListener('click',e=>{if(!e.target.closest('.wf-notice-wrap'))$('#wfNoticePanel')?.classList.add('hidden')});
 async function wfStartNotices(){wfNotices=wfLoadNotices();wfRenderNotices();if(wfTimer)clearInterval(wfTimer);await wfPollNotices(true);wfTimer=setInterval(()=>wfPollNotices(false),10000)}
 const wfStartWait=setInterval(()=>{if(!$('#dashboard')?.classList.contains('hidden')){clearInterval(wfStartWait);wfStartNotices()}},500);


 // Marketing Studio: product-aware AI captions via the authenticated Admin Worker endpoint.
 function wfMarketingPopulateProducts(){
  const select=$('#msProduct');if(!select)return;
  const previous=select.value;
  const sorted=[...products].sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  select.innerHTML='<option value="">পণ্য নির্বাচন করুন</option>'+sorted.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name||'Unnamed product')+(p.product_code?' · '+esc(p.product_code):'')+'</option>').join('');
  if(previous&&sorted.some(p=>String(p.id)===previous))select.value=previous;
 }
 function wfMarketingSelectProduct(){
  const id=$('#msProduct')?.value;const p=products.find(x=>String(x.id)===String(id));
  const preview=$('#msProductPreview');if(!preview)return;
  if(!p){preview.textContent='পণ্য নির্বাচন করলে নাম, দাম ও বিবরণ এখানে আসবে।';return}
  const price=Number(p.special_price||p.regular_price||0);
  const regular=Number(p.regular_price||0);
  const desc=String(p.description||'').slice(0,900);
  const image=Array.isArray(p.product_images)?p.product_images[0]||p.image_url||'':p.image_url||'';preview.innerHTML=(image?'<img class="wf-ms-product-image" src="'+esc(image)+'" alt="'+esc(p.name||'Product')+'">':'')+'<strong>'+esc(p.name||'')+'</strong><span>'+(p.special_price&&Number(p.special_price)<regular?'<s>'+money(regular)+'</s> ':'')+money(price)+'</span>'+(desc?'<p>'+esc(desc)+'</p>':'');
  const details=$('#msDetails');if(details&&!details.value.trim())details.value=desc;
 }
 $('#msProduct')?.addEventListener('change',wfMarketingSelectProduct);
 $('#msGenerateBtn')?.addEventListener('click',async()=>{
  const btn=$('#msGenerateBtn'),status=$('#msStatus'),results=$('#msResults');
  const p=products.find(x=>String(x.id)===String($('#msProduct')?.value));
  if(!p){status.textContent='আগে একটি Product নির্বাচন করুন।';return}
  const {data:{session}}=await db.auth.getSession();
  if(!session?.access_token){status.textContent='Admin session পাওয়া যায়নি। আবার Login করুন।';return}
  const payload={product:{name:p.name||'',code:p.product_code||'',regularPrice:p.regular_price??null,offerPrice:p.special_price??null,description:p.description||''},details:$('#msDetails')?.value||'',contentType:$('#msType')?.value||'Facebook Post',language:$('#msLanguage')?.value||'Bangla',tone:$('#msTone')?.value||'Premium and elegant'};
  btn.disabled=true;btn.textContent='GENERATING…';status.textContent='Cloudflare AI লেখা তৈরি করছে…';results.classList.add('hidden');results.innerHTML='';
  try{
   const response=await fetch('/api/marketing-caption',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token},body:JSON.stringify(payload)});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||'AI request failed ('+response.status+')');
   const text=String(data.caption||'').trim();if(!text)throw new Error('AI কোনো লেখা ফেরত দেয়নি।');
   const parts=text.split(/(?=VERSION\s*[123]\s*[:：-])/i).map(x=>x.trim()).filter(Boolean);
   const cards=(parts.length?parts:[text]).slice(0,3);
   results.innerHTML=cards.map((value,i)=>'<article class="wf-ms-result"><div><strong>VERSION '+(i+1)+'</strong><span><button type="button" class="outline-btn wf-ms-copy" data-copy-index="'+i+'">COPY</button> <button type="button" class="outline-btn wf-ms-save" data-save-index="'+i+'">SAVE</button></span></div><p>'+esc(value.replace(/^VERSION\\s*[123]\\s*[:：-]?\\s*/i,''))+'</p></article>').join('');
   results.classList.remove('hidden');status.textContent='৩টি AI Caption তৈরি হয়েছে।';
   results.querySelectorAll('[data-copy-index]').forEach((copy,i)=>copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(cards[i].replace(/^VERSION\s*[123]\s*[:：-]?\s*/i,''));copy.textContent='COPIED ✓'}catch{status.textContent='Copy হয়নি—লেখা select করে copy করুন।'}}));
   results.querySelectorAll('[data-save-index]').forEach((save,i)=>save.addEventListener('click',()=>{wfMarketingSaveCaption({product:p.name||'',contentType:payload.contentType,language:payload.language,text:cards[i].replace(/^VERSION\\s*[123]\\s*[:：-]?\\s*/i,'')});save.textContent='SAVED ✓';wfMarketingRenderSaved()}));
  }catch(error){status.textContent=error.message||'AI লেখা তৈরি করা যায়নি।';}
  finally{btn.disabled=false;btn.textContent='✦ GENERATE WITH AI'}
 });


 function wfMarketingSaveCaption(item){
  try{const key='wf_marketing_saved_captions_v1',items=JSON.parse(localStorage.getItem(key)||'[]');items.unshift({...item,id:Date.now()+'-'+Math.random().toString(36).slice(2,7),savedAt:new Date().toISOString()});localStorage.setItem(key,JSON.stringify(items.slice(0,50)));}catch(e){notify('Caption Save করা যায়নি।')}
 }
 function wfMarketingRenderSaved(){
  const host=$('#msSavedList');if(!host)return;
  let items=[];try{items=JSON.parse(localStorage.getItem('wf_marketing_saved_captions_v1')||'[]')}catch(e){}
  if(!items.length){host.innerHTML='<p class="muted">এই ডিভাইসে এখনো কোনো Caption Save করা হয়নি।</p>';return}
  host.innerHTML=items.map(item=>'<article class="wf-ms-saved-item"><div><strong>'+esc(item.product||'Product')+'</strong><small>'+esc(item.contentType||'Caption')+' · '+new Date(item.savedAt).toLocaleString()+'</small></div><p>'+esc(item.text||'')+'</p><div><button type="button" class="outline-btn" data-saved-copy="'+esc(item.id)+'">COPY</button> <button type="button" class="outline-btn" data-saved-delete="'+esc(item.id)+'">DELETE</button></div></article>').join('');
  host.querySelectorAll('[data-saved-copy]').forEach(btn=>btn.addEventListener('click',async()=>{const item=items.find(x=>String(x.id)===btn.dataset.savedCopy);if(item){try{await navigator.clipboard.writeText(item.text);btn.textContent='COPIED ✓'}catch{notify('Copy হয়নি।')}}}));
  host.querySelectorAll('[data-saved-delete]').forEach(btn=>btn.addEventListener('click',()=>{const next=items.filter(x=>String(x.id)!==btn.dataset.savedDelete);localStorage.setItem('wf_marketing_saved_captions_v1',JSON.stringify(next));wfMarketingRenderSaved()}));
 }
 $('#msRefreshSaved')?.addEventListener('click',wfMarketingRenderSaved);
 wfMarketingRenderSaved();


 // Premium Dubai clock: 12-hour format with AM/PM
 function wfUpdateAdminClock(){
   const now=new Date();
   const timeEl=$('#wfAdminClock'),dateEl=$('#wfAdminDate'),greetingEl=$('#wfAdminGreeting');
   const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dubai',hour:'2-digit',hourCycle:'h23'}).format(now));
   if(greetingEl)greetingEl.textContent=(hour>=5&&hour<12?'Good Morning':hour>=12&&hour<17?'Good Afternoon':'Good Evening')+', Admin!';
   if(timeEl)timeEl.textContent=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dubai',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true}).format(now);
   if(dateEl)dateEl.textContent=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dubai',weekday:'short',day:'2-digit',month:'short',year:'numeric'}).format(now);
 }
 wfUpdateAdminClock();setInterval(wfUpdateAdminClock,1000);

  const wfDuplicateSelected=new Set();let wfDuplicateGroups=[];
  function wfDuplicateImage(p){return String([...(Array.isArray(p.product_images)?p.product_images:[]),p.image_url].find(Boolean)||'').trim()}
  async function wfDuplicateHash(url){if(!url)return null;let objectUrl='';try{const parsed=new URL(url,location.href),fetchUrl=parsed.origin===location.origin?parsed.pathname+parsed.search:'/api/admin-image-proxy?url='+encodeURIComponent(parsed.href),r=await fetch(fetchUrl,{credentials:'same-origin'});if(!r.ok)throw Error('Image fetch failed');objectUrl=URL.createObjectURL(await r.blob());const img=new Image();img.src=objectUrl;await new Promise((ok,no)=>{img.onload=ok;img.onerror=no});const c=document.createElement('canvas');c.width=9;c.height=8;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,9,8);const d=x.getImageData(0,0,9,8).data,g=[];for(let y=0;y<8;y++)for(let xx=0;xx<9;xx++){const i=(y*9+xx)*4;g.push(.299*d[i]+.587*d[i+1]+.114*d[i+2])}let bits='';for(let y=0;y<8;y++)for(let xx=0;xx<8;xx++)bits+=g[y*9+xx]>g[y*9+xx+1]?'1':'0';return bits}catch(e){return null}finally{if(objectUrl)URL.revokeObjectURL(objectUrl)}}
  function wfDuplicateDistance(a,b){let n=0;for(let i=0;i<64;i++)if(a[i]!==b[i])n++;return n}
  function wfDuplicateCounts(){const n=$('#wfDuplicateSelectedCount'),b=$('#wfDuplicateDelete');if(n)n.textContent=String(wfDuplicateSelected.size);if(b)b.disabled=!wfDuplicateSelected.size}
  function wfDuplicateRender(){const host=$('#wfDuplicateResults');if(!host)return;const groups=wfDuplicateGroups;$('#wfDuplicateGroupCount').textContent=groups.length.toLocaleString('en-BD');$('#wfDuplicateProductCount').textContent=groups.reduce((n,g)=>n+g.items.length-1,0).toLocaleString('en-BD');const nav=$('#wfDuplicateNavCount');if(nav){const count=groups.reduce((n,g)=>n+g.items.length-1,0);nav.textContent=String(count);nav.classList.toggle('hidden',!count)}if(!groups.length){host.innerHTML='<p class="muted">কোনো সম্ভাব্য Same Design Duplicate পাওয়া যায়নি। Image load না হলে সেটি Scan থেকে বাদ পড়তে পারে।</p>';wfDuplicateCounts();return}host.innerHTML=groups.map((g,gi)=>'<section class="wf-duplicate-group"><h3>DESIGN GROUP '+(gi+1)+' · '+g.items.length+' PRODUCTS</h3><div class="wf-duplicate-items">'+g.items.map((p,i)=>{const id=String(p.id),img=wfDuplicateImage(p)||'https://placehold.co/160x180/171717/c8a45d?text=No+Image';return '<article class="wf-duplicate-item '+(i===0?'original':'')+'"><img src="'+esc(img)+'" alt="" loading="lazy"><strong>'+esc(p.name||'Product')+'</strong><small>Code: '+esc(p.product_code||'—')+'</small><small>৳'+Number(p.special_price||p.regular_price||0).toLocaleString('en-BD')+' · '+esc(cats.find(c=>String(c.id)===wfProductCategoryId(p))?.name||p.category||'No Category')+'</small>'+(i===0?'<span class="wf-original-tag">KEEP · ORIGINAL</span>':'<label><input type="checkbox" data-wf-duplicate-id="'+esc(id)+'" '+(wfDuplicateSelected.has(id)?'checked':'')+'> Select to delete</label>')+'</article>'}).join('')+'</div></section>').join('');host.querySelectorAll('[data-wf-duplicate-id]').forEach(input=>input.addEventListener('change',()=>{const id=String(input.dataset.wfDuplicateId);if(input.checked)wfDuplicateSelected.add(id);else wfDuplicateSelected.delete(id);wfDuplicateCounts()}));wfDuplicateCounts()}
  async function wfDuplicateScan(){const btn=$('#wfDuplicateScan'),status=$('#wfDuplicateStatus');if(!btn||btn.disabled)return;btn.disabled=true;wfDuplicateSelected.clear();wfDuplicateGroups=[];wfDuplicateRender();const candidates=products.filter(p=>wfDuplicateImage(p));let cursor=0,hashes=[];status.textContent='Image scan চলছে: '+candidates.length+'টি Product...';const workers=Array.from({length:5},async()=>{while(true){const index=cursor++;if(index>=candidates.length)return;const p=candidates[index],hash=await wfDuplicateHash(wfDuplicateImage(p));if(hash)hashes.push({p,hash});if(index%5===0||index===candidates.length-1)status.textContent='Image scan চলছে: '+Math.min(index+1,candidates.length)+' / '+candidates.length}});try{await Promise.all(workers);const groups=[];for(const entry of hashes){let found=null;for(const group of groups){if(wfDuplicateDistance(entry.hash,group.hash)<=9){found=group;break}}if(found)found.items.push(entry.p);else groups.push({hash:entry.hash,items:[entry.p]})}wfDuplicateGroups=groups.filter(g=>g.items.length>1).map(g=>{g.items.sort((a,b)=>new Date(a.created_at||0)-new Date(b.created_at||0));return g});status.textContent='Scan complete · '+hashes.length+'টি image checked · '+wfDuplicateGroups.length+'টি সম্ভাব্য Same Design Group পাওয়া গেছে।';wfDuplicateRender()}catch(error){status.textContent='Scan failed: '+(error.message||error)}finally{btn.disabled=false}}
  $('#wfDuplicateScan')?.addEventListener('click',wfDuplicateScan);
  $('#wfDuplicateSelectAll')?.addEventListener('change',e=>{wfDuplicateSelected.clear();if(e.target.checked)wfDuplicateGroups.forEach(g=>g.items.slice(1).forEach(p=>wfDuplicateSelected.add(String(p.id))));wfDuplicateRender()});
  $('#wfDuplicateDelete')?.addEventListener('click',async()=>{const ids=[...wfDuplicateSelected];if(!ids.length)return;if(!confirm(ids.length+'টি selected Duplicate Product স্থায়ীভাবে Delete করবেন? Original Product রাখা হবে।'))return;const btn=$('#wfDuplicateDelete');btn.disabled=true;$('#wfDuplicateStatus').textContent=ids.length+'টি Product Delete হচ্ছে...';try{const {error}=await db.from('products').delete().in('id',ids);if(error)throw error;notify(ids.length+'টি Duplicate Product deleted');wfDuplicateSelected.clear();await loadProducts();await wfDuplicateScan()}catch(error){$('#wfDuplicateStatus').textContent='Delete হয়নি: '+(error.message||error);wfDuplicateCounts()}});


  const wfDuplicateSelected=new Set();let wfDuplicateGroups=[];
  function wfDuplicateImage(p){return String([...(Array.isArray(p.product_images)?p.product_images:[]),p.image_url].find(Boolean)||'').trim()}
  async function wfDuplicateHash(url){if(!url)return null;let objectUrl='';try{const u=new URL(url,location.href),path=u.origin===location.origin?u.pathname+u.search:'/api/admin-image-proxy?url='+encodeURIComponent(u.href),r=await fetch(path,{credentials:'same-origin'});if(!r.ok)throw Error();objectUrl=URL.createObjectURL(await r.blob());const img=new Image();img.src=objectUrl;await new Promise((a,b)=>{img.onload=a;img.onerror=b});const c=document.createElement('canvas');c.width=9;c.height=8;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,9,8);const d=x.getImageData(0,0,9,8).data,g=[];for(let y=0;y<8;y++)for(let z=0;z<9;z++){const i=(y*9+z)*4;g.push(.299*d[i]+.587*d[i+1]+.114*d[i+2])}let s='';for(let y=0;y<8;y++)for(let z=0;z<8;z++)s+=g[y*9+z]>g[y*9+z+1]?'1':'0';return s}catch(e){return null}finally{if(objectUrl)URL.revokeObjectURL(objectUrl)}}
  function wfDuplicateDistance(a,b){let n=0;for(let i=0;i<64;i++)if(a[i]!==b[i])n++;return n}
  function wfDuplicateCounts(){const n=$('#wfDuplicateSelectedCount'),b=$('#wfDuplicateDelete');if(n)n.textContent=String(wfDuplicateSelected.size);if(b)b.disabled=!wfDuplicateSelected.size}
  function wfDuplicateRender(){const host=$('#wfDuplicateResults');if(!host)return;const gs=wfDuplicateGroups;$('#wfDuplicateGroupCount').textContent=gs.length.toLocaleString('en-BD');$('#wfDuplicateProductCount').textContent=gs.reduce((n,g)=>n+g.items.length-1,0).toLocaleString('en-BD');const nav=$('#wfDuplicateNavCount');if(nav){const n=gs.reduce((v,g)=>v+g.items.length-1,0);nav.textContent=String(n);nav.classList.toggle('hidden',!n)}if(!gs.length){host.innerHTML='<p class="muted">কোনো সম্ভাব্য Same Design Duplicate পাওয়া যায়নি। কিছু Image load না হলে সেগুলো বাদ পড়তে পারে।</p>';wfDuplicateCounts();return}host.innerHTML=gs.map((g,k)=>'<section class="wf-duplicate-group"><h3>DESIGN GROUP '+(k+1)+' · '+g.items.length+' PRODUCTS</h3><div class="wf-duplicate-items">'+g.items.map((p,i)=>'<article class="wf-duplicate-item '+(!i?'original':'')+'"><img src="'+esc(wfDuplicateImage(p))+'" alt="" loading="lazy"><strong>'+esc(p.name||'Product')+'</strong><small>Code: '+esc(p.product_code||'—')+'</small><small>৳'+Number(p.special_price||p.regular_price||0).toLocaleString('en-BD')+'</small>'+(i===0?'<span class="wf-original-tag">KEEP · ORIGINAL</span>':'<label><input type="checkbox" data-wf-duplicate-id="'+esc(p.id)+'" '+(wfDuplicateSelected.has(String(p.id))?'checked':'')+'> Select to delete</label>')+'</article>').join('')+'</div></section>').join('');host.querySelectorAll('[data-wf-duplicate-id]').forEach(x=>x.addEventListener('change',()=>{x.checked?wfDuplicateSelected.add(String(x.dataset.wfDuplicateId)):wfDuplicateSelected.delete(String(x.dataset.wfDuplicateId));wfDuplicateCounts()}));wfDuplicateCounts()}
  async function wfDuplicateScan(){const btn=$('#wfDuplicateScan'),status=$('#wfDuplicateStatus');if(!btn||btn.disabled)return;btn.disabled=true;wfDuplicateSelected.clear();wfDuplicateGroups=[];wfDuplicateRender();const rows=products.filter(p=>wfDuplicateImage(p));let cursor=0,hashes=[];status.textContent='Scanning '+rows.length+' product images...';const jobs=Array.from({length:5},async()=>{while(true){const i=cursor++;if(i>=rows.length)return;const hash=await wfDuplicateHash(wfDuplicateImage(rows[i]));if(hash)hashes.push({p:rows[i],hash});if(i%5===0)status.textContent='Scanning '+Math.min(i+1,rows.length)+' / '+rows.length}});try{await Promise.all(jobs);const groups=[];for(const e of hashes){const g=groups.find(x=>wfDuplicateDistance(e.hash,x.hash)<=9);if(g)g.items.push(e.p);else groups.push({hash:e.hash,items:[e.p]})}wfDuplicateGroups=groups.filter(g=>g.items.length>1).map(g=>{g.items.sort((a,b)=>new Date(a.created_at||0)-new Date(b.created_at||0));return g});status.textContent='Scan complete · '+hashes.length+' images checked · '+wfDuplicateGroups.length+' possible duplicate groups.';wfDuplicateRender()}finally{btn.disabled=false}}
  $('#wfDuplicateScan')?.addEventListener('click',wfDuplicateScan);
  $('#wfDuplicateSelectAll')?.addEventListener('change',e=>{wfDuplicateSelected.clear();if(e.target.checked)wfDuplicateGroups.forEach(g=>g.items.slice(1).forEach(p=>wfDuplicateSelected.add(String(p.id))));wfDuplicateRender()});
  $('#wfDuplicateDelete')?.addEventListener('click',async()=>{const ids=[...wfDuplicateSelected];if(!ids.length||!confirm('Delete '+ids.length+' selected duplicate products? Original products will be kept.'))return;const b=$('#wfDuplicateDelete');b.disabled=true;try{const {error}=await db.from('products').delete().in('id',ids);if(error)throw error;notify(ids.length+' duplicate products deleted');wfDuplicateSelected.clear();await loadProducts();await wfDuplicateScan()}catch(e){$('#wfDuplicateStatus').textContent='Delete failed: '+(e.message||e);wfDuplicateCounts()}});

 $('#productSearch')?.addEventListener('input',renderAdminProducts);adminCheck();
})();
