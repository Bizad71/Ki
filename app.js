(() => {
  "use strict";
  const STORAGE_KEY = "realEstateNetwork.records.v1";
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const fa = n => new Intl.NumberFormat("fa-IR").format(Number(n)||0);
  const money = n => n ? `${fa(n)} تومان` : "—";
  const today = () => new Date().toISOString();
  const persianFmt = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {year:"numeric",month:"numeric",day:"numeric"});
  const jalaliParts = date => {
    const parts = Object.fromEntries(persianFmt.formatToParts(date).filter(x=>x.type!=="literal").map(x=>[x.type,Number(x.value)]));
    return {jy:parts.year,jm:parts.month,jd:parts.day};
  };
  const pad2 = n => String(n).padStart(2,"0");
  const jalaliString = date => { const p=jalaliParts(date); return `${p.jy}/${pad2(p.jm)}/${pad2(p.jd)}`; };
  const parseJalali = value => { const m=String(value||"").match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/); return m?{jy:+m[1],jm:+m[2],jd:+m[3]}:null; };
  function jalaliMonthStart(jy,jm){
    const start=new Date(jy+621,0,1,12), limit=new Date(jy+623,0,1,12);
    for(let d=new Date(start);d<limit;d.setDate(d.getDate()+1)){const p=jalaliParts(d);if(p.jy===jy&&p.jm===jm&&p.jd===1)return new Date(d.getFullYear(),d.getMonth(),d.getDate(),12);}
    return new Date();
  }
  const jalaliMonthNames=["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
  const jalaliWeekDays=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"];
  function jalaliToDate(value){
    const p=parseJalali(value); if(!p||p.jm<1||p.jm>12||p.jd<1||p.jd>31)return null;
    const first=jalaliMonthStart(p.jy,p.jm), date=new Date(first);date.setDate(date.getDate()+p.jd-1);
    const actual=jalaliParts(date);return actual.jy===p.jy&&actual.jm===p.jm&&actual.jd===p.jd?date:null;
  }
  function dateTimeValue(date,time){const d=jalaliToDate(date);if(!d)return 0;const [h,m]=String(time||"00:00").split(":").map(Number);d.setHours(h||0,m||0,0,0);return d.getTime();}
  const currentTime = () => {const d=new Date();return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;};
  let records = loadRecords();
  let activeType = "building";
  let editingId = null;
  let sortReversed = false;
  let toastTimer;
  let activeCalendar=null;

  const buildingFields = [
    {name:"transactionType",label:"نوع معامله",type:"select",options:[["sale","فروش"],["rent","اجاره"]]},
    {name:"propertyType",label:"نوع ملک",type:"select",options:[["apartment","آپارتمان"],["house","خانه و ویلا"],["commercial","مغازه و ملک تجاری"],["office","دفتر اداری"],["parking","پارکینگ"],["other","سایر"]]},
    {name:"seller",label:"نام و نام خانوادگی فروشنده / مالک",placeholder:"نام شخص",type:"text",full:true},
    {name:"phone",label:"شماره تماس",type:"tel",placeholder:"مثلاً 0912..."},
    {name:"area",label:"مساحت ملک (متر مربع)",type:"number",placeholder:"مثلاً ۲۵۰",min:0},
    {name:"builtArea",label:"مساحت زیربنا (متر مربع)",type:"number",placeholder:"متراژ زیربنا",min:0},
    {name:"length",label:"طول ملک (متر)",type:"number",placeholder:"طول",min:0},
    {name:"width",label:"عرض ملک (متر)",type:"number",placeholder:"عرض",min:0},
    {name:"builtYear",label:"سال ساخت",type:"number",min:0,placeholder:"مثلاً ۱۴۰۳"},
    {name:"rooms",label:"تعداد اتاق",type:"number",min:0,placeholder:"تعداد اتاق"},
    {name:"unitFloor",label:"طبقه واحد",type:"text",placeholder:"مثلاً ۲"},
    {name:"floors",label:"تعداد کل طبقات ساختمان",type:"number",min:0,placeholder:"مثلاً ۳"},
    {name:"structure",label:"نوع سازه",type:"select",options:[["full","تمام شناژ"],["semi","نیمه اسکلت"]]},
    {name:"deed",label:"وضعیت سند",type:"select",options:[["yes","سند دارد"],["no","سند ندارد"]]},
    {name:"elevator",label:"آسانسور",type:"select",options:[["yes","دارد"],["no","ندارد"]]},
    {name:"parking",label:"پارکینگ",type:"select",options:[["yes","دارد"],["no","ندارد"]]},
    {name:"storage",label:"انباری",type:"select",options:[["yes","دارد"],["no","ندارد"]]},
    {name:"balcony",label:"بالکن",type:"select",options:[["yes","دارد"],["no","ندارد"]]},
    {name:"imageSame",label:"تصاویر مربوط به همین ملک است؟",type:"select",options:[["yes","بله"],["no","خیر"]]},
    {name:"address",label:"آدرس دقیق",type:"textarea",full:true,placeholder:"استان، شهر، خیابان، کوچه و پلاک"},
    {name:"media",label:"لینک عکس‌ها و فیلم‌های ملک",type:"textarea",full:true,placeholder:"هر لینک را در یک خط وارد کن",hint:"لینک‌ها هنگام مشاهده جزئیات به شکل دکمه باز می‌شوند."},
    {name:"price",label:"قیمت کل فروش (تومان)",type:"number",min:0,placeholder:"قیمت کل",full:true,condition:"sale"},
    {name:"pricePerMeter",label:"قیمت هر متر (تومان)",type:"number",min:0,placeholder:"قیمت هر متر",condition:"sale"},
    {name:"deposit",label:"ودیعه (تومان)",type:"number",min:0,placeholder:"مبلغ ودیعه",condition:"rent"},
    {name:"monthlyRent",label:"اجاره ماهانه (تومان)",type:"number",min:0,placeholder:"مبلغ اجاره ماهانه",condition:"rent"},
    {name:"rentConvertible",label:"قابلیت تبدیل ودیعه و اجاره",type:"select",options:[["no","غیرقابل تبدیل"],["yes","قابل تبدیل"]],condition:"rent"},
    {name:"description",label:"توضیحات",type:"textarea",full:true,placeholder:"توضیحات تکمیلی"},
    {name:"workDate",label:"تاریخ انجام کار (شمسی)",type:"jalaliDate"},
    {name:"workTime",label:"ساعت انجام کار",type:"time"}
  ];
  const landFields = [
    {name:"parcelType",label:"نوع شناسه",type:"select",options:[["block","بلوک"],["box","باکس"]]},
    {name:"block",label:"شماره بلوک یا باکس (اختیاری)",type:"text",placeholder:"در صورت وجود وارد کن"},
    {name:"plot",label:"شماره قطعه (اختیاری)",type:"text",placeholder:"در صورت وجود وارد کن"},
    {name:"phone",label:"شماره تماس",type:"tel",placeholder:"مثلاً 0912..."},
    {name:"dealAmount",label:"قیمت کل زمین (تومان)",type:"number",min:0,placeholder:"قیمت کل"},
    {name:"pricePerMeter",label:"قیمت هر متر (تومان)",type:"number",min:0,placeholder:"قیمت هر متر"},
    {name:"lastPrice",label:"قیمت آخر (تومان)",type:"number",min:0,placeholder:"قیمت نهایی"},
    {name:"person",label:"نام و نام خانوادگی",type:"text",placeholder:"نام شخص"},
    {name:"area",label:"متراژ ملک (متر مربع)",type:"number",min:0,placeholder:"متراژ"},
    {name:"region",label:"منطقه مورد معامله",type:"text",placeholder:"نام منطقه"},
    {name:"alley",label:"اسم کوچه",type:"text",placeholder:"نام کوچه"},
    {name:"imageSame",label:"تصاویر مربوط به همین ملک است؟",type:"select",options:[["yes","بله"],["no","خیر"]]},
    {name:"media",label:"لینک عکس‌ها و فیلم‌های ملک",type:"textarea",full:true,placeholder:"هر لینک را در یک خط وارد کن"},
    {name:"description",label:"توضیحات",type:"textarea",full:true,placeholder:"توضیحات تکمیلی"},
    {name:"workDate",label:"تاریخ انجام کار (شمسی)",type:"jalaliDate"},
    {name:"workTime",label:"ساعت انجام کار",type:"time"}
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
    $("#buildingTabCount").textContent=fa(b);$("#landTabCount").textContent=fa(l);
  }
  function setActiveType(type){
    activeType=type;$$(".view-tab").forEach(b=>b.classList.toggle("active",b.dataset.type===type));
    $("#searchInput").value="";renderSort();renderFilters();renderCards();
  }
  function renderSort(){
    const opts=[["new","جدیدترین"],["price","قیمت"],["area","متراژ"],["workDate","تاریخ انجام کار"]];
    $("#sortSelect").innerHTML=opts.map(o=>`<option value="${o[0]}">${o[1]}</option>`).join("");
    sortReversed=false;updateSortButton();
  }
  function updateSortButton(){
    const btn=$("#sortReverseBtn");
    btn.classList.toggle("reversed",sortReversed);
    btn.title=sortReversed?"بازگشت به ترتیب پیش‌فرض":"معکوس کردن ترتیب مرتب‌سازی";
    btn.setAttribute("aria-label",btn.title);
    btn.querySelector(".sort-direction-label").textContent=sortReversed?"ترتیب عادی":"معکوس‌سازی";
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
  function searchable(r){return activeType==="building"?[r.seller,r.phone,r.address,r.description,r.area,r.price,r.deposit,r.monthlyRent,r.builtYear,r.rooms,r.propertyType,r.transactionType,r.structure,r.deed].join(" ").toLowerCase():[r.person,r.phone,r.region,r.alley,r.plot,r.block,r.description].join(" ").toLowerCase();}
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
      else if(sort==="workDate") result=(Number(a.workTimestamp)||new Date(a.createdAt||0).getTime())-(Number(b.workTimestamp)||new Date(b.createdAt||0).getTime());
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
      const isB=r.type==="building",landTitle=[r.plot?`قطعه ${r.plot}`:"",r.block?`${r.parcelType==="box"?"باکس":"بلوک"} ${r.block}`:""].filter(Boolean).join(" · "),title=isB?(r.address||"ساختمان ثبت‌شده"):(landTitle||"فایل زمین");
      const person=isB?r.seller:r.person;
      const status=isB?(r.transactionType==="rent"?"اجاره":r.transactionType==="sale"?"فروش":(r.deed==="yes"?"سنددار":"بدون سند")):"قطعه زمین";
      const statusClass=isB&&r.deed!=="yes"?"no":"";
      const details=isB?[[ "مساحت",r.area?`${fa(r.area)} متر`:"—"],["اتاق",r.rooms?fa(r.rooms):"—"],["طبقه",r.unitFloor||"—"]]:[["منطقه",r.region||"—"],["متراژ",r.area?`${fa(r.area)} متر`:"—"]];
      const rawPrice=isB?Number(r.price)||0:Number(r.lastPrice)||Number(r.dealAmount)||0;
      const price=money(rawPrice);
      const unitPrice=isB&&r.transactionType==="rent"?`<div class="card-rent-prices"><div><small>ودیعه</small><b>${escapeHtml(money(r.deposit))}</b></div><div><small>اجاره ماهانه</small><b>${escapeHtml(money(r.monthlyRent))}</b></div></div>`:(rawPrice>0&&Number(r.area)>0?`<div class="card-unit-price">هر متر مربع: ${escapeHtml(money(r.pricePerMeter||Math.round(rawPrice/Number(r.area))))}</div>`:"");
      const card=document.createElement("article");card.className=`property-card ${isB?"":"land-card"}`;
      card.innerHTML=`<div class="card-head"><span class="card-kind">${isB?"▦ ساختمان":"◇ قطعه زمین"}</span><span class="card-status ${statusClass}">${escapeHtml(status)}</span></div>
      <h3 class="card-name" title="${escapeHtml(title)}">${escapeHtml(title)}</h3><div class="card-person">${escapeHtml(person||"نام ثبت نشده")}</div>
      <div class="card-details">${details.map(d=>`<div class="card-detail"><small>${d[0]}</small><b>${escapeHtml(d[1])}</b></div>`).join("")}</div>
      ${isB&&r.transactionType==="rent"?"":`<div class="card-price"><small>${isB?"قیمت کل فروش":"قیمت کل / معامله"}</small><b>${escapeHtml(price)}</b></div>`}${unitPrice}
      <div class="card-worktime">◷ ${escapeHtml(r.workDate||jalaliString(new Date(r.createdAt||Date.now())))}${r.workTime?` · ${escapeHtml(r.workTime)}`:""}</div>
      <div class="card-foot"><span>${r.phone?`<a class="phone-link" href="tel:${escapeHtml(normalizePhone(r.phone))}">☎ ${escapeHtml(r.phone)}</a>`:(isB?(r.structure==="full"?"تمام شناژ":r.structure==="semi"?"نیمه اسکلت":"نوع سازه نامشخص"):"بدون شماره تماس")}</span><span>مشاهده جزئیات ←</span></div>`;
      card.addEventListener("click",()=>showDetails(r.id));
      card.querySelectorAll(".phone-link").forEach(a=>a.addEventListener("click",e=>e.stopPropagation()));
      grid.appendChild(card);
    });
  }
  function renderForm(type,record=null){
    editingId=record?.id||null;const fields=type==="building"?buildingFields:landFields;
    const defaultDate=record?.workDate||jalaliString(new Date(record?.createdAt||Date.now()));
    const defaultTime=record?.workTime||currentTime();
    $("#formTitle").textContent=(record?"ویرایش ":"ثبت ")+(type==="building"?"ساختمان":"قطعه زمین");
    $("#formEyebrow").textContent=record?"EDIT PROPERTY RECORD":"NEW PROPERTY RECORD";
    $("#formFields").innerHTML=fields.map(f=>{
      let val=fieldValue(record||{},f.name); if(f.name==="workDate"&&!val)val=defaultDate;if(f.name==="workTime"&&!val)val=defaultTime;
      let control="";
      if(f.type==="select")control=`<select name="${f.name}" ${f.required?"required":""}>${f.options.map(o=>`<option value="${o[0]}" ${String(val)===o[0]?"selected":""}>${o[1]}</option>`).join("")}</select>`;
      else if(f.type==="textarea")control=`<textarea name="${f.name}" placeholder="${f.placeholder||""}">${escapeHtml(val)}</textarea>`;
      else if(f.type==="jalaliDate")control=`<div class="date-control"><input name="workDate" value="${escapeHtml(val)}" readonly aria-label="تاریخ شمسی"><button type="button" class="calendar-toggle" aria-label="باز کردن تقویم">▦</button></div><div class="jalali-calendar" hidden></div>`;
      else control=`<input name="${f.name}" type="${f.type||"text"}" value="${escapeHtml(val)}" placeholder="${f.placeholder||""}" ${f.min!==undefined?`min="${f.min}"`:""} ${f.required?"required":""}>`;
      return `<div class="field ${f.full?"full":""}" ${f.condition?`data-condition="${f.condition}"` : ""}><label>${f.label}${f.required?" *":""}</label>${control}${f.hint?`<small class="field-hint">${f.hint}</small>`:""}</div>`;
    }).join("");
    if(type==="land"){
      const typeSelect=$("[name=parcelType]");const blockLabel=typeSelect?.closest(".field")?.nextElementSibling?.querySelector("label");
      const syncParcelLabel=()=>{if(blockLabel)blockLabel.textContent=typeSelect.value==="box"?"شماره باکس (اختیاری)":"شماره بلوک (اختیاری)";};
      typeSelect?.addEventListener("change",syncParcelLabel);syncParcelLabel();
    }
    if(type==="building"){
      const transactionSelect=$("[name=transactionType]");
      const syncTransactionFields=()=>{$$("[data-condition]",$("#formFields")).forEach(el=>{el.hidden=el.dataset.condition!==transactionSelect.value;});};
      transactionSelect?.addEventListener("change",syncTransactionFields);syncTransactionFields();
    }
    $$(".calendar-toggle",$("#formFields")).forEach(btn=>btn.addEventListener("click",()=>{
      const field=btn.closest(".field"),input=$("input[name=workDate]",field),panel=$(".jalali-calendar",field);
      if(!panel.hidden){panel.hidden=true;activeCalendar=null;return;}
      $$(".jalali-calendar").forEach(x=>x.hidden=true);panel.hidden=false;activeCalendar={input,panel};
      const p=parseJalali(input.value)||jalaliParts(new Date());drawCalendar(panel,p.jy,p.jm,input);
    }));
    $("#propertyForm").dataset.type=type;openModal("formModal");
  }
  function drawCalendar(panel,jy,jm,input){
    const first=jalaliMonthStart(jy,jm),days=[];const firstOffset=(first.getDay()+1)%7;
    const next=jm===12?jalaliMonthStart(jy+1,1):jalaliMonthStart(jy,jm+1);
    const count=Math.round((next-first)/86400000);
    for(let i=0;i<firstOffset;i++)days.push('<span class="calendar-blank"></span>');
    for(let d=1;d<=count;d++)days.push(`<button type="button" class="calendar-day ${input.value===`${jy}/${pad2(jm)}/${pad2(d)}`?"selected":""}" data-day="${d}">${fa(d)}</button>`);
    panel.innerHTML=`<div class="calendar-head"><button type="button" data-month="-1" aria-label="ماه قبل">‹</button><b>${jalaliMonthNames[jm-1]} ${fa(jy)}</b><button type="button" data-month="1" aria-label="ماه بعد">›</button></div><div class="calendar-grid">${jalaliWeekDays.map(x=>`<span class="calendar-weekday">${x.slice(0,1)}</span>`).join("")}${days.join("")}</div><div class="calendar-foot"><button type="button" data-today="1">امروز</button></div>`;
    panel.querySelectorAll("[data-month]").forEach(b=>b.addEventListener("click",()=>{let m=jm+Number(b.dataset.month),y=jy;if(m<1){m=12;y--;}if(m>12){m=1;y++;}drawCalendar(panel,y,m,input);}));
    panel.querySelectorAll("[data-day]").forEach(b=>b.addEventListener("click",()=>{input.value=`${jy}/${pad2(jm)}/${pad2(+b.dataset.day)}`;panel.hidden=true;activeCalendar=null;}));
    panel.querySelector("[data-today]").addEventListener("click",()=>{input.value=jalaliString(new Date());panel.hidden=true;activeCalendar=null;});
  }
  function showDetails(id){
    const r=records.find(x=>x.id===id);if(!r)return;
    const isB=r.type==="building";
    const fields=isB?[
      ["نوع معامله",r.transactionType==="rent"?"اجاره":r.transactionType==="sale"?"فروش":""],["نوع ملک",({apartment:"آپارتمان",house:"خانه و ویلا",commercial:"مغازه و ملک تجاری",office:"دفتر اداری",parking:"پارکینگ",other:"سایر"})[r.propertyType]||""],["نام فروشنده / مالک",r.seller],["شماره تماس",r.phone,"phone"],["مساحت ملک",r.area?`${fa(r.area)} متر مربع`:""],["ابعاد",r.length||r.width?`${r.length||"—"} × ${r.width||"—"} متر`:""],["مساحت زیربنا",r.builtArea?`${fa(r.builtArea)} متر مربع`:""],["سال ساخت",r.builtYear],["تعداد اتاق",r.rooms],["طبقه واحد",r.unitFloor],["تعداد کل طبقات",r.floors],["نوع سازه",r.structure==="full"?"تمام شناژ":r.structure==="semi"?"نیمه اسکلت":""],["وضعیت سند",r.deed==="yes"?"دارد":r.deed==="no"?"ندارد":""],["آسانسور",r.elevator==="yes"?"دارد":r.elevator==="no"?"ندارد":""],["پارکینگ",r.parking==="yes"?"دارد":r.parking==="no"?"ندارد":""],["انباری",r.storage==="yes"?"دارد":r.storage==="no"?"ندارد":""],["بالکن",r.balcony==="yes"?"دارد":r.balcony==="no"?"ندارد":""],["تصاویر مربوط به همین ملک است؟",r.imageSame==="yes"?"بله":r.imageSame==="no"?"خیر":""],["قیمت کل فروش",r.transactionType==="rent"||!r.price?"":money(r.price)],["قیمت هر متر",r.transactionType==="rent"||!r.pricePerMeter?"":money(r.pricePerMeter)],["ودیعه",r.transactionType==="rent"&&r.deposit?money(r.deposit):""],["اجاره ماهانه",r.transactionType==="rent"&&r.monthlyRent?money(r.monthlyRent):""],["قابلیت تبدیل",r.transactionType==="rent"?(r.rentConvertible==="yes"?"قابل تبدیل":"غیرقابل تبدیل"):""],["آدرس دقیق",r.address,"full"],["لینک رسانه",r.media,"full"],["توضیحات",r.description,"full"],["تاریخ انجام کار",r.workDate||jalaliString(new Date(r.createdAt||Date.now()))],["ساعت انجام کار",r.workTime]
    ]:[
      ["شماره قطعه",r.plot],[r.parcelType==="box"?"شماره باکس":"شماره بلوک",r.block],["شماره تماس",r.phone,"phone"],["قیمت کل زمین",money(r.dealAmount)],["قیمت هر متر",money(r.pricePerMeter)],["قیمت آخر",money(r.lastPrice)],["نام و نام خانوادگی",r.person],["متراژ ملک",r.area?`${fa(r.area)} متر مربع`:""],["منطقه مورد معامله",r.region],["اسم کوچه",r.alley],["تصاویر مربوط به همین ملک است؟",r.imageSame==="yes"?"بله":r.imageSame==="no"?"خیر":""],["لینک رسانه",r.media,"full"],["توضیحات",r.description,"full"],["تاریخ انجام کار",r.workDate||jalaliString(new Date(r.createdAt||Date.now()))],["ساعت انجام کار",r.workTime]
    ];
    const landTitle=[r.plot?`قطعه ${r.plot}`:"",r.block?`${r.parcelType==="box"?"باکس":"بلوک"} ${r.block}`:""].filter(Boolean).join(" · ");
    const title=isB?(r.address||"ساختمان"):(landTitle||"فایل زمین");
    const media=(r.media||"").split(/\n|,/).map(x=>x.trim()).filter(Boolean);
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
    Object.keys(data).forEach(k=>{if(data[k]==="")delete data[k];else if(["area","length","width","builtArea","floors","builtYear","rooms","price","pricePerMeter","deposit","monthlyRent","dealAmount","lastPrice"].includes(k))data[k]=Number(data[k]);});
    if(type==="building"&&data.transactionType==="rent"){delete data.price;delete data.pricePerMeter;}
    if(type==="building"&&data.transactionType==="sale"){delete data.deposit;delete data.monthlyRent;}
    if(type==="land"&&!data.block){delete data.block;delete data.parcelType;}
    if(type==="land"&&!data.plot)delete data.plot;
    const workTimestamp=dateTimeValue(data.workDate,data.workTime);
    data.workTimestamp=workTimestamp||Date.now();
    if(editingId){
      const i=records.findIndex(r=>r.id===editingId);
      if(i>=0){const updated={...records[i],...data,updatedAt:today()};if(type==="land"){if(!data.block){delete updated.block;delete updated.parcelType;}if(!data.plot)delete updated.plot;}records[i]=updated;}
    }else records.unshift({id:crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2),type,...data,createdAt:today()});
    persist();closeModal("formModal");refresh();showToast(editingId?"اطلاعات با موفقیت ویرایش شد.":"فایل جدید ثبت شد.");
    if(type!==activeType)setActiveType(type);
  });
  renderSort();renderFilters();refresh();
})();