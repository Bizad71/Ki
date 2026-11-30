(() => {
  "use strict";
  const STORAGE_KEY = "realEstateNetwork.records.v1";
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const fa = n => new Intl.NumberFormat("fa-IR").format(Number(n)||0);
  const money = n => n ? `${fa(n)} تومان` : "—";
  const today = () => new Date().toISOString();
  let records = loadRecords();
  let activeType = "building";
  let editingId = null;
  let sortReversed = false;
  let toastTimer;

  const buildingFields = [
    {name:"seller",label:"نام و نام خانوادگی فروشنده",placeholder:"نام فروشنده",type:"text",required:true,full:true},
    {name:"phone",label:"شماره تماس",type:"tel",placeholder:"مثلاً 0912..."},
    {name:"area",label:"مساحت ملک (متر مربع)",type:"number",placeholder:"مثلاً ۲۵۰",min:0},
    {name:"length",label:"طول ملک (متر)",type:"number",placeholder:"طول",min:0},
    {name:"width",label:"عرض ملک (متر)",type:"number",placeholder:"عرض",min:0},
    {name:"builtArea",label:"مساحت زیربنا (متر مربع)",type:"number",placeholder:"متراژ زیربنا",min:0},
    {name:"structure",label:"نوع سازه",type:"select",options:[["full","تمام شناژ"],["semi","نیمه اسکلت"]]},
    {name:"floors",label:"تعداد طبقات",type:"number",min:0,placeholder:"تعداد طبقات"},
    {name:"deed",label:"وضعیت سند",type:"select",options:[["yes","سند دارد"],["no","سند ندارد"]]},
    {name:"address",label:"آدرس دقیق",type:"textarea",full:true,placeholder:"استان، شهر، خیابان، کوچه و پلاک"},
    {name:"media",label:"لینک عکس‌ها و فیلم‌های ملک",type:"textarea",full:true,placeholder:"هر لینک را در یک خط وارد کن",hint:"لینک‌ها هنگام مشاهده جزئیات به شکل دکمه باز می‌شوند."},
    {name:"price",label:"قیمت کل (تومان)",type:"number",min:0,placeholder:"قیمت کل",full:true},
    {name:"description",label:"توضیحات",type:"textarea",full:true,placeholder:"توضیحات تکمیلی"}
  ];
  const landFields = [
    {name:"plot",label:"شماره قطعه",type:"text",placeholder:"شماره قطعه",required:true},
    {name:"block",label:"بلوک",type:"text",placeholder:"شماره بلوک"},
    {name:"phone",label:"شماره تماس",type:"tel",placeholder:"مثلاً 0912..."},
    {name:"dealAmount",label:"مبلغ مورد معامله (تومان)",type:"number",min:0,placeholder:"مبلغ معامله"},
    {name:"lastPrice",label:"قیمت آخر (تومان)",type:"number",min:0,placeholder:"قیمت نهایی"},
    {name:"person",label:"نام و نام خانوادگی",type:"text",placeholder:"نام شخص"},
    {name:"area",label:"متراژ ملک (متر مربع)",type:"number",min:0,placeholder:"متراژ"},
    {name:"region",label:"منطقه مورد معامله",type:"text",placeholder:"نام منطقه"},
    {name:"alley",label:"اسم کوچه",type:"text",placeholder:"نام کوچه"},
    {name:"description",label:"توضیحات",type:"textarea",full:true,placeholder:"توضیحات تکمیلی"}
  ];

  function loadRecords(){
    try { const v=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]"); return Array.isArray(v)?v.filter(x=>x&&x.id&&["building","land"].includes(x.type)):[]; }
    catch(e){ return []; }
  }
  function persist(){ try{localStorage.setItem(STORAGE_KEY,JSON.stringify(records));}catch(e){showToast("ذخیره‌سازی انجام نشد؛ فضای مرورگر را بررسی کن.");} }
  function showToast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600);}
  function openModal(id){$("#"+id).hidden=false;document.body.style.overflow="hidden";}
  function closeModal(id){$("#"+id).hidden=true;if(!$$(".modal-backdrop:not([hidden])").length)document.body.style.overflow="";}
  function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function safeUrl(raw){try{const u=new URL(raw);return ["http:","https:"].includes(u.protocol)?u.href:null;}catch{return null;}}
  function normalizePhone(raw){return String(raw??"").replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g,d=>String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[^\d+]/g,"");}
  function fieldValue(record,key){return record[key]??"";}
  function renderStats(){
    const b=records.filter(x=>x.type==="building").length,l=records.length-b;
    $("#totalCount").textContent=fa(records.length);$("#buildingCount").textContent=fa(b);$("#landCount").textContent=fa(l);
    $("#buildingTabCount").textContent=fa(b);$("#landTabCount").textContent=fa(l);
  }
  function setActiveType(type){
    activeType=type;$$(".view-tab").forEach(b=>b.classList.toggle("active",b.dataset.type===type));
    $("#searchInput").value="";renderSort();renderFilters();renderCards();
  }
  function renderSort(){
    const opts=[["new","جدیدترین"],["price","قیمت"],["area","متراژ"]];
    $("#sortSelect").innerHTML=opts.map(o=>`<option value="${o[0]}">${o[1]}</option>`).join("");
    sortReversed=false;updateSortButton();
  }
  function updateSortButton(){
    const btn=$("#sortReverseBtn");
    btn.classList.toggle("reversed",sortReversed);
    btn.title=sortReversed?"نمایش ترتیب اصلی":"برعکس کردن ترتیب";
    btn.setAttribute("aria-label",btn.title);
  }
  function renderFilters(){
    const row=$("#filterRow");
    if(activeType==="building"){
      row.innerHTML=`<label class="filter-chip">سند <select id="deedFilter"><option value="">همه</option><option value="yes">سند دارد</option><option value="no">سند ندارد</option></select></label><label class="filter-chip">سازه <select id="structureFilter"><option value="">همه</option><option value="full">تمام شناژ</option><option value="semi">نیمه اسکلت</option></select></label>`;
    }else{
      row.innerHTML=`<label class="filter-chip">منطقه <input id="regionFilter" placeholder="نام منطقه" style="width:105px;background:transparent;border:0;color:#dceaff;outline:0;font:10px Vazirmatn"></label>`;
    }
    row.addEventListener("change",renderCards);
    const textFilter=$("#regionFilter");if(textFilter)textFilter.addEventListener("input",renderCards);
  }
  function searchable(r){return activeType==="building"?[r.seller,r.phone,r.address,r.description,r.area,r.price,r.structure,r.deed].join(" ").toLowerCase():[r.person,r.phone,r.region,r.alley,r.plot,r.block,r.description].join(" ").toLowerCase();}
  function getFiltered(){
    const q=$("#searchInput").value.trim().toLowerCase();
    let list=records.filter(r=>r.type===activeType);
    if(q)list=list.filter(r=>searchable(r).toLowerCase().includes(q));
    if(activeType==="building"){
      const deed=$("#deedFilter")?.value||"",structure=$("#structureFilter")?.value||"";
      if(deed)list=list.filter(r=>r.deed===deed);if(structure)list=list.filter(r=>r.structure===structure);
    }else{
      const region=$("#regionFilter")?.value.trim().toLowerCase()||"";
      if(region)list=list.filter(r=>(r.region||"").toLowerCase().includes(region));
    }
    const sort=$("#sortSelect").value;
    const numeric=(a,b,k)=>((Number(a[k])||0)-(Number(b[k])||0));
    list.sort((a,b)=>{
      let result=0;
      if(sort==="price") result=(activeType==="building"?(Number(a.price)||0)-(Number(b.price)||0):((Number(a.lastPrice)||Number(a.dealAmount)||0)-(Number(b.lastPrice)||Number(b.dealAmount)||0)));
      else if(sort==="area") result=numeric(a,b,"area");
      else result=new Date(a.createdAt||0)-new Date(b.createdAt||0);
      // ترتیب پیش‌فرض: جدیدترین، گران‌ترین و متراژ بیشتر در ابتدا
      return sortReversed?result:-result;
    });
    return list;
  }
  function renderCards(){
    const list=getFiltered(),grid=$("#cardsGrid");grid.innerHTML="";
    $("#resultsLabel").textContent=`${fa(list.length)} فایل پیدا شد`;
    $("#emptyState").hidden=list.length!==0;
    if(!list.length)return;
    list.forEach(r=>{
      const isB=r.type==="building",title=isB?(r.address||"ساختمان ثبت‌شده"):`قطعه ${r.plot||"—"} · بلوک ${r.block||"—"}`;
      const person=isB?r.seller:r.person;
      const status=isB?(r.deed==="yes"?"سنددار":"بدون سند"):"قطعه زمین";
      const statusClass=isB&&r.deed!=="yes"?"no":"";
      const details=isB?[[ "مساحت",r.area?`${fa(r.area)} متر`:"—"],["طبقات",r.floors?fa(r.floors):"—"]]:[["منطقه",r.region||"—"],["متراژ",r.area?`${fa(r.area)} متر`:"—"]];
      const price=isB?money(r.price):money(r.lastPrice||r.dealAmount);
      const card=document.createElement("article");card.className=`property-card ${isB?"":"land-card"}`;
      card.innerHTML=`<div class="card-head"><span class="card-kind">${isB?"▦ ساختمان":"◇ قطعه زمین"}</span><span class="card-status ${statusClass}">${escapeHtml(status)}</span></div>
      <h3 class="card-name" title="${escapeHtml(title)}">${escapeHtml(title)}</h3><div class="card-person">${escapeHtml(person||"نام ثبت نشده")}</div>
      <div class="card-details">${details.map(d=>`<div class="card-detail"><small>${d[0]}</small><b>${escapeHtml(d[1])}</b></div>`).join("")}</div>
      <div class="card-price"><small>${isB?"قیمت کل":"قیمت آخر / معامله"}</small><b>${escapeHtml(price)}</b></div>
      <div class="card-foot"><span>${isB?(r.phone?`<a class="phone-link" href="tel:${escapeHtml(normalizePhone(r.phone))}">☎ ${escapeHtml(r.phone)}</a>`:(r.structure==="full"?"تمام شناژ":r.structure==="semi"?"نیمه اسکلت":"نوع سازه نامشخص")):(r.phone?`<a class="phone-link" href="tel:${escapeHtml(normalizePhone(r.phone))}">☎ ${escapeHtml(r.phone)}</a>`:"بدون شماره تماس")}</span><span>مشاهده جزئیات ←</span></div>`;
      card.addEventListener("click",()=>showDetails(r.id));
      card.querySelectorAll(".phone-link").forEach(a=>a.addEventListener("click",e=>e.stopPropagation()));
      grid.appendChild(card);
    });
  }
  function renderForm(type,record=null){
    editingId=record?.id||null;const fields=type==="building"?buildingFields:landFields;
    $("#formTitle").textContent=(record?"ویرایش ":"ثبت ")+(type==="building"?"ساختمان":"قطعه زمین");
    $("#formEyebrow").textContent=record?"EDIT PROPERTY RECORD":"NEW PROPERTY RECORD";
    $("#formFields").innerHTML=fields.map(f=>{
      const val=fieldValue(record||{},f.name);
      let control="";
      if(f.type==="select")control=`<select name="${f.name}" ${f.required?"required":""}>${f.options.map(o=>`<option value="${o[0]}" ${String(val)===o[0]?"selected":""}>${o[1]}</option>`).join("")}</select>`;
      else if(f.type==="textarea")control=`<textarea name="${f.name}" placeholder="${f.placeholder||""}">${escapeHtml(val)}</textarea>`;
      else control=`<input name="${f.name}" type="${f.type||"text"}" value="${escapeHtml(val)}" placeholder="${f.placeholder||""}" ${f.min!==undefined?`min="${f.min}"`:""} ${f.required?"required":""}>`;
      return `<div class="field ${f.full?"full":""}"><label>${f.label}${f.required?" *":""}</label>${control}${f.hint?`<small class="field-hint">${f.hint}</small>`:""}</div>`;
    }).join("");
    $("#propertyForm").dataset.type=type;openModal("formModal");
  }
  function showDetails(id){
    const r=records.find(x=>x.id===id);if(!r)return;
    const isB=r.type==="building";
    const fields=isB?[
      ["نام فروشنده",r.seller],["شماره تماس",r.phone,"phone"],["مساحت ملک",r.area?`${fa(r.area)} متر مربع`:""],["ابعاد",r.length||r.width?`${r.length||"—"} × ${r.width||"—"} متر`:""],["مساحت زیربنا",r.builtArea?`${fa(r.builtArea)} متر مربع`:""],["نوع سازه",r.structure==="full"?"تمام شناژ":r.structure==="semi"?"نیمه اسکلت":""],["تعداد طبقات",r.floors],["وضعیت سند",r.deed==="yes"?"دارد":r.deed==="no"?"ندارد":""],["قیمت کل",money(r.price)],["آدرس دقیق",r.address,"full"],["توضیحات",r.description,"full"]
    ]:[
      ["شماره قطعه",r.plot],["بلوک",r.block],["شماره تماس",r.phone,"phone"],["مبلغ مورد معامله",money(r.dealAmount)],["قیمت آخر",money(r.lastPrice)],["نام و نام خانوادگی",r.person],["متراژ ملک",r.area?`${fa(r.area)} متر مربع`:""],["منطقه مورد معامله",r.region],["اسم کوچه",r.alley],["توضیحات",r.description,"full"]
    ];
    const title=isB?(r.address||"ساختمان"):`قطعه ${r.plot||"—"} · بلوک ${r.block||"—"}`;
    const media=isB?(r.media||"").split(/\n|,/).map(x=>x.trim()).filter(Boolean):[];
    $("#detailContent").innerHTML=`<div class="eyebrow">${isB?"BUILDING RECORD":"LAND PARCEL RECORD"}</div><h2 class="detail-title">${escapeHtml(title)}</h2><div class="detail-sub">شناسه فایل: ${escapeHtml(r.id.slice(-8))}</div>
      <div class="detail-grid">${fields.filter(f=>f[1]!==undefined&&f[1]!==""&&f[1]!==null).map(f=>{
        let val=escapeHtml(f[1]);if(f[2]==="phone"){const tel=normalizePhone(f[1]);val=`<a href="tel:${escapeHtml(tel)}">☎ ${escapeHtml(f[1])} · تماس</a>`;}
        return `<div class="detail-item ${f[2]==="full"?"full":""}"><small>${f[0]}</small><b>${val}</b></div>`;
      }).join("")}
      ${media.length?`<div class="detail-item full"><small>عکس‌ها و فیلم‌های ملک</small><div class="detail-actions">${media.map((u,i)=>{const link=safeUrl(u);return link?`<a class="btn btn-ghost" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">↗ مشاهده رسانه ${fa(i+1)}</a>`:`<span class="field-hint">لینک نامعتبر: ${escapeHtml(u)}</span>`;}).join("")}</div></div>`:""}</div>
      <div class="detail-actions"><button class="btn btn-primary" id="editRecordBtn">ویرایش اطلاعات</button><button class="btn danger-btn" id="deleteRecordBtn">حذف فایل</button></div>`;
    $("#editRecordBtn").addEventListener("click",()=>{closeModal("detailModal");renderForm(r.type,r);});
    $("#deleteRecordBtn").addEventListener("click",()=>{if(confirm("از حذف این فایل مطمئنی؟ این کار قابل بازگشت نیست.")){records=records.filter(x=>x.id!==id);persist();closeModal("detailModal");refresh();showToast("فایل حذف شد.");}});
    openModal("detailModal");
  }
  function refresh(){renderStats();renderCards();}
  function backup(){
    const payload={app:"RealEstateNetwork",version:1,exportedAt:today(),records};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;
    const d=new Date().toLocaleDateString("fa-IR").replaceAll("/","-");a.download=`real-estate-backup-${d}.json`;a.click();URL.revokeObjectURL(url);
    showToast("فایل بکاپ JSON آماده شد.");
  }
  async function restore(file){
    if(!file)return;
    try{
      const data=JSON.parse(await file.text());
      const incoming=Array.isArray(data)?data:data.records;
      if(!Array.isArray(incoming))throw new Error("ساختار فایل معتبر نیست.");
      const valid=incoming.filter(r=>r&&["building","land"].includes(r.type)&&typeof r==="object");
      if(!valid.length&&incoming.length)throw new Error("هیچ رکورد معتبری در فایل پیدا نشد.");
      const mode=confirm("برای بازیابی، «تأیید» را بزن تا اطلاعات فایل به اطلاعات فعلی اضافه شود.\nبرای جایگزینی کامل اطلاعات فعلی، «لغو» را بزن.");
      if(mode){
        const byId=new Map(records.map(r=>[r.id,r]));
        valid.forEach(r=>byId.set(r.id||crypto.randomUUID(),{...r,id:r.id||crypto.randomUUID()}));
        records=[...byId.values()];
      }else{
        if(!confirm("تمام اطلاعات فعلی جایگزین می‌شود. مطمئنی؟"))return;
        records=valid.map(r=>({...r,id:r.id||crypto.randomUUID()}));
      }
      persist();refresh();showToast(`${fa(valid.length)} رکورد از فایل بازیابی شد.`);
    }catch(e){showToast("بازیابی ناموفق بود: "+(e.message||"فایل JSON نامعتبر است."));}
    finally{$("#restoreInput").value="";}
  }

  $("#addBtn").addEventListener("click",()=>openModal("typeModal"));
  $$("[data-create]").forEach(b=>b.addEventListener("click",()=>{closeModal("typeModal");renderForm(b.dataset.create);}));
  $$("[data-close]").forEach(b=>b.addEventListener("click",()=>closeModal(b.dataset.close)));
  $$(".modal-backdrop").forEach(back=>back.addEventListener("click",e=>{if(e.target===back)closeModal(back.id);}));
  document.addEventListener("keydown",e=>{if(e.key==="Escape")$$(".modal-backdrop:not([hidden])").forEach(m=>closeModal(m.id));});
  $$(".view-tab").forEach(b=>b.addEventListener("click",()=>setActiveType(b.dataset.type)));
  $("#searchInput").addEventListener("input",renderCards);$("#sortSelect").addEventListener("change",()=>{sortReversed=false;updateSortButton();renderCards();});
  $("#sortReverseBtn").addEventListener("click",()=>{sortReversed=!sortReversed;updateSortButton();renderCards();});
  $("#resetFilters").addEventListener("click",()=>{$("#searchInput").value="";renderFilters();renderCards();});
  $("#backupBtn").addEventListener("click",backup);
  $("#restoreBtn").addEventListener("click",()=>$("#restoreInput").click());
  $("#restoreInput").addEventListener("change",e=>restore(e.target.files[0]));
  $("#propertyForm").addEventListener("submit",e=>{
    e.preventDefault();const form=e.currentTarget,type=form.dataset.type,data=Object.fromEntries(new FormData(form).entries());
    Object.keys(data).forEach(k=>{if(data[k]==="")delete data[k];else if(["area","length","width","builtArea","floors","price","dealAmount","lastPrice"].includes(k))data[k]=Number(data[k]);});
    if(editingId){const i=records.findIndex(r=>r.id===editingId);if(i>=0)records[i]={...records[i],...data,updatedAt:today()};}
    else records.unshift({id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2),type,...data,createdAt:today()});
    persist();closeModal("formModal");refresh();showToast(editingId?"اطلاعات با موفقیت ویرایش شد.":"فایل جدید ثبت شد.");
    if(type!==activeType)setActiveType(type);
  });
  renderSort();renderFilters();refresh();
})();