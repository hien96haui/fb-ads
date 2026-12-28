/* Meta Automated Rules — independent of local alerts. */
const MetaRules = (() => {
  'use strict';
  const el = id => document.getElementById(id);
  const fields = 'id,account_id,name,status,evaluation_spec,execution_spec,schedule_spec,updated_time';
  const histFields = 'timestamp,results,exception_code,exception_message,is_manual';
  const operators = ['GREATER_THAN','LESS_THAN','EQUAL','NOT_EQUAL','IN_RANGE','NOT_IN_RANGE','IN','NOT_IN','CONTAIN','NOT_CONTAIN','ANY','ALL','NONE'];
  const filterFields = ['entity_type','time_preset','campaign.id','adset.id','ad.id','spent','impressions','frequency','cost_per_link_click','link_click','link_ctr','result','results','cost_per','website_purchase_roas','mobile_app_purchase_roas','cpm','clicks','cpc','ctr'];
  const actions = {NOTIFICATION:'Thông báo',PAUSE:'Tắt quảng cáo',UNPAUSE:'Bật quảng cáo',CHANGE_BUDGET:'Thay đổi ngân sách nhóm',CHANGE_CAMPAIGN_BUDGET:'Thay đổi ngân sách chiến dịch',CHANGE_BID:'Thay đổi giá thầu',REBALANCE_BUDGET:'Cân bằng ngân sách',ROTATE:'Xoay vòng'};
  for(const a of ['DCO','PING_ENDPOINT','ADD_INTEREST_RELAXATION','ADD_QUESTIONNAIRE_INTERESTS','INCREASE_RADIUS','UPDATE_CREATIVE','UPDATE_LAX_BUDGET','UPDATE_LAX_DURATION','AUDIENCE_CONSOLIDATION','AUDIENCE_CONSOLIDATION_ASK_FIRST','AD_RECOMMENDATION_APPLY'])actions[a]=a;
  const statusText = {ENABLED:'Đang bật',DISABLED:'Đã tắt',HAS_ISSUES:'Có lỗi',DELETED:'Đã xóa'};
  const copy = x => JSON.parse(JSON.stringify(x));
  const object = x => x && typeof x === 'object' && !Array.isArray(x);
  const pretty = x => JSON.stringify(x,null,2);
  let account='', items=[], revision=0, locked=false, editing=null, historical=null, historyNext=null, historySeen=new Set(), loaded=false, boundToken='';
  function message(text,error=false,where='arMessage'){
    el(where).textContent=text;el(where).style.color=error?'#a12a2a':'var(--mut)';
  }
  function accountId(){return el('arAccount').value;}
  function current(rev,acc){return rev===revision && accountId()===acc && boundToken===localStorage.tk;}
  function accountLabel(){return el('arAccount').selectedOptions[0]?.textContent||accountId();}
  function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
  function button(text,fn,cls){const n=node('button',text,cls);n.type='button';n.onclick=fn;return n;}
  function setLock(on){locked=on;el('arPanel').querySelectorAll('button,input,select,textarea').forEach(n=>n.disabled=on);}
  function validPath(path){return /^(act_\d+\/adrules_library|\d+(\/history)?)$/.test(path);}
  function base(){return new URL(API);}
  function nextURL(next){
    const u=new URL(next);const b=base();
    if(u.protocol!=='https:'||u.origin!==b.origin||!u.pathname.startsWith(b.pathname)||!validPath(u.pathname.slice(b.pathname.length)))throw Error('Meta trả liên kết phân trang không hợp lệ.');
    u.searchParams.delete('access_token');return u;
  }
  async function request(path,params={},method='GET',token=localStorage.tk){
    if(!token)throw Error('Chưa có access token Facebook.');
    let u;
    if(path instanceof URL)u=nextURL(path.href);
    else {if(!validPath(path))throw Error('ID hoặc endpoint không hợp lệ.');u=new URL(path,API);}
    const opts={method};
    if(method==='GET'||method==='DELETE'){
      Object.entries(params).forEach(([k,v])=>u.searchParams.set(k,String(v)));u.searchParams.set('access_token',token);
    }else{
      const data=new URLSearchParams({access_token:token});
      for(const [k,v] of Object.entries(params))data.set(k,typeof v==='object'?JSON.stringify(v):String(v));
      opts.body=data;
    }
    const ctrl=new AbortController();opts.signal=ctrl.signal;const timer=setTimeout(()=>ctrl.abort(),30000);
    try {
      const res=await fetch(u.href,opts);
      let j;try{j=await res.json();}catch{throw Error('Meta trả phản hồi không phải JSON ('+res.status+').');}
      if(j.error)throw Error((j.error.error_user_msg||j.error.message||'Meta từ chối yêu cầu')+' (mã '+(j.error.code||'?')+')');
      if(!res.ok||j.success===false)throw Error('Yêu cầu không thành công ('+res.status+').');
      return j;
    }catch(e){if(e.name==='AbortError')throw Error('Hết thời gian chờ Meta. Hãy tải lại danh sách trước khi thử ghi lần nữa.');throw e;}
    finally{clearTimeout(timer);}
  }
  async function listAll(path,params,token){
    let out=[],next=path,seen=new Set();
    while(next){
      const p=next instanceof URL?next.href:next;
      if(seen.has(p))throw Error('Meta trả trang lặp.');seen.add(p);
      const j=await request(next,next===path?params:{},'GET',token);
      if(!Array.isArray(j.data))throw Error('Meta không trả danh sách hợp lệ.');
      out.push(...j.data);next=j.paging?.next?nextURL(j.paging.next):null;
    }
    return [...new Map(out.map(x=>[String(x.id),x])).values()];
  }
  function show(view){
    el('arBrowse').hidden=view!=='browse';el('arEditor').hidden=view!=='editor';el('arHistory').hidden=view!=='history';
  }
  function reset(){revision++;items=[];loaded=false;editing=null;historical=null;historyNext=null;show('browse');render();message('');}
  function syncAccounts(){
    const select=el('arAccount'),previous=select.value,token=localStorage.tk||'';
    const opts=[...el('acc').options].filter(o=>/^act_\d+$/.test(o.value));
    const changed=boundToken!==token||opts.map(x=>x.value).join(',')!==[...select.options].filter(x=>x.value).map(x=>x.value).join(',');
    if(!changed)return;
    select.replaceChildren();opts.forEach(o=>select.add(new Option(o.textContent,o.value)));
    if(!opts.length)select.add(new Option('Chưa có tài khoản',''));
    if(opts.some(o=>o.value===previous)&&boundToken===token)select.value=previous;
    else if(opts.some(o=>o.value===el('acc').value))select.value=el('acc').value;
    boundToken=token;account=select.value;reset();
  }
  async function refresh(){
    if(locked)return;
    syncAccounts();const acc=accountId();if(!acc){message('Hãy kết nối tài khoản Facebook trước.');return;}
    reset();account=acc;const rev=revision;const token=localStorage.tk;
    message('Đang tải rule từ Facebook…');
    try{
      const data=await listAll(acc+'/adrules_library',{fields,limit:100},token);
      if(!current(rev,acc))return false;items=data.filter(x=>/^\d+$/.test(String(x.id))&&x.status!=='DELETED'&&(!x.account_id||String(x.account_id).replace(/^act_/,'')===acc.slice(4)));loaded=true;render();message('Đã tải '+items.length+' rule.');return true;
    }catch(e){if(current(rev,acc))message(e.message,true);return false;}
  }
  function open(){syncAccounts();if(!loaded&&!locked&&accountId())refresh();}
  function find(id){return items.find(x=>String(x.id)===String(id));}
  function format(v){return typeof v==='object'?JSON.stringify(v):String(v??'');}
  function render(){
    const list=el('arList');list.replaceChildren();
    const term=el('arSearch').value.trim().toLowerCase(),st=el('arStatusFilter').value;
    const visible=items.filter(r=>(!st||r.status===st)&&(!term||(r.name+' '+r.id).toLowerCase().includes(term)));
    if(!visible.length){list.append(node('p',loaded?'Không có rule phù hợp.':'Chưa tải danh sách.','ar-sub'));return;}
    for(const r of visible){
      const card=node('div',undefined,'ar-item'),head=node('div',undefined,'ar-row'),title=node('b',r.name||'(Chưa đặt tên)'),status=node('span',statusText[r.status]||r.status,'ar-status');
      status.style.color=r.status==='ENABLED'?'#15803d':r.status==='HAS_ISSUES'?'#a12a2a':'var(--mut)';head.append(title,status);card.append(head,node('div','ID: '+r.id,'ar-sub'));
      const action=r.execution_spec?.execution_type,choice=changeAction(r.execution_spec||{});card.append(node('p',(simpleActions[choice]||actions[action]||action||'Chưa rõ hành động')+' • '+(r.schedule_spec?.schedule_type||r.evaluation_spec?.evaluation_type||'—')));
      for(const f of r.evaluation_spec?.filters||[])card.append(node('div',(metricLabels[f.field]||f.field)+' '+(opLabels[f.operator]||f.operator)+' '+(moneyFields.has(f.field)&&currency()&&Number.isFinite(Number(f.value))?major(f.value,currency())+' '+currency():format(f.value)),'ar-sub'));
      const row=node('div',undefined,'ar-row');row.append(button('Sửa',()=>edit(r.id)),button('Lịch sử',()=>history(r.id),'ar-quiet'));card.append(row);
      const row2=node('div',undefined,'ar-row');row2.append(button(r.status==='ENABLED'?'Tắt rule':'Bật rule',()=>mutate(r.id,r.status==='ENABLED'?'DISABLED':'ENABLED'),'ar-quiet'),button('Xóa',()=>mutate(r.id,'DELETE'),'ar-danger'));card.append(row2);list.append(card);
    }
  }
  const simpleActions={NOTIFICATION:'Chỉ thông báo',PAUSE:'Tắt quảng cáo',UNPAUSE:'Bật quảng cáo',BID_UP:'Tăng bid',BID_DOWN:'Giảm bid',BUDGET_UP:'Tăng ngân sách nhóm',BUDGET_DOWN:'Giảm ngân sách nhóm',CAMPAIGN_UP:'Tăng ngân sách chiến dịch',CAMPAIGN_DOWN:'Giảm ngân sách chiến dịch'};
  const metricLabels={spent:'Chi tiêu',today_spent:'Chi tiêu hôm nay',impressions:'Lượt hiển thị',frequency:'Tần suất',link_click:'Link Click',link_ctr:'CTR Link (%)',cost_per_link_click:'CPC Link',result:'Kết quả',results:'Kết quả',cost_per:'Chi phí/kết quả',website_purchase_roas:'ROAS mua hàng website',mobile_app_purchase_roas:'ROAS mua hàng app',cpm:'CPM',clicks:'Tất cả lượt nhấp',cpc:'CPC (tất cả)',ctr:'CTR (tất cả)',reach:'Tiếp cận'};
  const opLabels={GREATER_THAN:'Lớn hơn',LESS_THAN:'Nhỏ hơn',EQUAL:'Bằng',NOT_EQUAL:'Khác',IN_RANGE:'Trong khoảng',NOT_IN_RANGE:'Ngoài khoảng',IN:'Trong danh sách',NOT_IN:'Không trong danh sách',CONTAIN:'Có chứa',NOT_CONTAIN:'Không chứa',ANY:'Bất kỳ',ALL:'Tất cả',NONE:'Không có'};
  const moneyFields=new Set(['spent','today_spent','yesterday_spent','lifetime_spent','cost_per','cost_per_link_click','cpc','cpa','cpm','cpp','cost_per_unique_click','cost_per_post_engagement','cost_per_mobile_app_install']);
  const types={BID:'CHANGE_BID',BUDGET:'CHANGE_BUDGET',CAMPAIGN:'CHANGE_CAMPAIGN_BUDGET'};
  const actionKind=a=>a.replace(/_(UP|DOWN)$/,'');
  const changing=a=>Object.prototype.hasOwnProperty.call(types,actionKind(a));
  const currency=()=>[...el('acc').options].find(o=>o.value===accountId())?.dataset.c||'';
  function currencyOffset(c){return ['CLP','COP','CRC','HUF','ISK','IDR','JPY','KRW','PYG','TWD','VND'].includes(c)?1:100;}
  function minor(value,c){if(!c)throw Error('Chưa xác định tiền tệ tài khoản. Hãy tải lại tài khoản.');const n=Number(value),scaled=n*currencyOffset(c);if(!String(value).trim()||!Number.isFinite(n)||n<0||!Number.isSafeInteger(Math.round(scaled))||Math.abs(scaled-Math.round(scaled))>1e-6)throw Error('Nhập số tiền hợp lệ theo đơn vị '+c+'.');return Math.round(scaled);}
  const major=(v,c)=>Number(v)/currencyOffset(c);
  function opt(options,k){return (options||[]).find(x=>x.field===k);}
  function optionValue(options,k){const v=opt(options,k)?.value; if(typeof v==='string'&&v.trim().startsWith('{')){try{return JSON.parse(v);}catch{}}return v;}
  function changeAction(spec){
    const key=Object.keys(types).find(k=>types[k]===spec.execution_type);
    if(!key)return spec.execution_type;
    const change=optionValue(spec.execution_options,'change_spec');
    if(!object(change)||!Number.isFinite(Number(change.amount))||Number(change.amount)===0||change.target_field)return 'KEEP';
    return key+(Number(change.amount)<0?'_DOWN':'_UP');
  }
  function buildChange(base,a,amount,unit,limit,frequency,c){
    const kind=actionKind(a),down=a.endsWith('_DOWN');
    if(!types[kind])throw Error('Hành động không hợp lệ.');
    if(!String(amount).trim()||!Number.isFinite(Number(amount))||Number(amount)<=0)throw Error('Mức tăng/giảm phải lớn hơn 0.');
    const value=unit==='percent'?Number(amount):minor(amount,c);
    if(value<=0||unit==='percent'&&down&&value>=100)throw Error('Mức giảm phần trăm phải nhỏ hơn 100%.');
    const cap=minor(limit,c);if(cap<=0)throw Error('Nhập giới hạn '+(down?'tối thiểu':'tối đa')+' lớn hơn 0.');
    const prev=optionValue(base.execution_options,'change_spec');
    const oldUnit=object(prev)?prev.unit:null;
    const moneyUnit=oldUnit&&String(oldUnit).toUpperCase()!=='PERCENTAGE'?oldUnit:'ACCOUNT_CURRENCY';
    const change={...(object(prev)?prev:{}),amount:down?-value:value,unit:unit==='percent'?'PERCENTAGE':moneyUnit,limit:cap};
    delete change.target_field;
    const options=(base.execution_options||[]).filter(x=>!['change_spec','action_frequency'].includes(x.field));
    options.push({field:'change_spec',operator:'EQUAL',value:change});
    if(frequency!==''){const f=Number(frequency);if(!Number.isInteger(f)||f<=0)throw Error('Tần suất không hợp lệ.');options.push({field:'action_frequency',operator:'EQUAL',value:f});}
    return {...base,execution_type:types[kind],execution_options:options};
  }
  function bidVisibility(){
    const a=el('arAction').value,kind=actionKind(a),down=a.endsWith('_DOWN'),c=currency();
    el('arBidBox').hidden=!changing(a);
    el('arLimitLabel').textContent=(kind==='BID'?'Bid ':'Ngân sách ')+(down?'tối thiểu':'tối đa')+(c?' ('+c+')':'');
    el('arUnit').options[0].textContent=c||'Tiền tài khoản';
    el('arBidHelp').textContent=kind==='BID'?'Chỉ áp dụng cho nhóm quảng cáo sử dụng bid thủ công.':'Giới hạn theo ngân sách của mỗi đối tượng.';
  }
  function actionChanged(){const a=el('arAction').value;if(changing(a))el('arScope').value=actionKind(a)==='CAMPAIGN'?'CAMPAIGN':'ADSET';bidVisibility();}
  function addOption(select,value,label){if(![...select.options].some(o=>o.value===String(value)))select.add(new Option(label||value,value));}
  function pick(select,value){addOption(select,value);select.value=value;}
  function addFilter(f={field:'spent',operator:'GREATER_THAN',value:null}){
    const row=node('div',undefined,'ar-filter'),field=node('select'),op=node('select'),value=node('input'),note=node('div',undefined,'ar-sub');
    Object.entries(metricLabels).forEach(([v,l])=>field.add(new Option(l,v)));pick(field,f.field||'spent');
    Object.entries(opLabels).forEach(([v,l])=>op.add(new Option(l,v)));pick(op,f.operator||'GREATER_THAN');
    const display=()=>{const k=field.value,v=f.value;if(v==null)return '';if(moneyFields.has(k)&&currency()&&typeof v!=='object'&&Number.isFinite(Number(v)))return String(major(v,currency()));return Array.isArray(v)?v.join(', '):object(v)?JSON.stringify(v):String(v);};
    const hint=()=>{const money=moneyFields.has(field.value),range=['IN_RANGE','NOT_IN_RANGE','IN','NOT_IN'].includes(op.value);value.type=range||!Object.prototype.hasOwnProperty.call(metricLabels,field.value)||object(f.value)||Array.isArray(f.value)?'text':'number';value.step='any';value.inputMode=range?'text':'decimal';value.placeholder=money?'Số tiền ('+(currency()||'tiền tài khoản')+')':'Giá trị';note.textContent=money?'Đơn vị: '+(currency()||'tiền tài khoản'):range?'Các giá trị cách nhau bằng dấu phẩy.':'';};
    hint();value.value=display();const initial={field:field.value,op:op.value,value:value.value};
    field.onchange=()=>{value.value='';hint();};op.onchange=hint;
    row.append(field);const line=node('div',undefined,'ar-row');line.append(op,value);row.append(line,note,button('Bỏ điều kiện',()=>row.remove(),'ar-quiet'));row._parts={field,op,value,original:copy(f),initial};el('arFilters').append(row);
  }
  function readFilter(r){
    const {field,op,value,original,initial}=r._parts;
    if(original.value!==null&&field.value===initial.field&&op.value===initial.op&&value.value===initial.value)return copy(original);
    const k=field.value,v=value.value.trim();if(!v)throw Error('Nhập giá trị điều kiện '+(metricLabels[k]||k)+'.');
    const toNumber=s=>{const n=Number(s);if(!s.trim()||!Number.isFinite(n))throw Error('Giá trị điều kiện phải là số.');return moneyFields.has(k)?minor(s,currency()):n;};
    const known=Object.prototype.hasOwnProperty.call(metricLabels,k);
    let val;
    if(['IN_RANGE','NOT_IN_RANGE','IN','NOT_IN'].includes(op.value))val=v.split(',').map(s=>known?toNumber(s.trim()):s.trim());
    else val=known?toNumber(v):v;
    return {...original,field:k,operator:op.value,value:val};
  }
  function strip(obj,keys){const out=copy(obj||{});keys.forEach(k=>delete out[k]);return out;}
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function addWindow(w={start_minute:0,end_minute:1440,days:[0,1,2,3,4,5,6]}){
    const row=node('div',undefined,'ar-filter'),days=node('div',undefined,'ar-row'),checks=[];
    ['CN','T2','T3','T4','T5','T6','T7'].forEach((label,i)=>{const l=node('label',label),x=node('input');x.type='checkbox';x.checked=(w.days||[]).includes(i);l.prepend(x);days.append(l);checks.push(x);});
    const start=node('select'),end=node('select');for(let m=0;m<=1440;m+=30){const label=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');if(m<1440)start.add(new Option(label,m));end.add(new Option(label,m));}pick(start,String(w.start_minute??0));pick(end,String(w.end_minute??1440));
    row.append(days,node('div','Bắt đầu / kết thúc','ar-sub'));const line=node('div',undefined,'ar-row');line.append(start,end);row.append(line,button('Bỏ khung giờ',()=>row.remove(),'ar-quiet'));row._window={checks,start,end,original:copy(w)};el('arWindows').append(row);
  }
  function windowValues(){
    return [...el('arWindows').children].map(r=>{const {checks,start,end,original}=r._window,d=checks.flatMap((x,i)=>x.checked?[i]:[]),a=Number(start.value),b=Number(end.value);if(!d.length||!start.value||!end.value||a<0||a>=1440||b<0||b>1440||a%30||b%30)throw Error('Chọn ngày và khung giờ hợp lệ (bội số 30 phút).');return {...original,start_minute:a,end_minute:b,days:d};});
  }
  function scheduleVisibility(){el('arCustom').hidden=el('arSchedule').value!=='CUSTOM';}
  function formState(){return {scope:el('arScope').value,time:el('arTime').value,a:el('arAction').value,amount:el('arAmount').value,unit:el('arUnit').value,limit:el('arLimit').value,frequency:el('arFrequency').value,schedule:el('arSchedule').value,windows:[...el('arWindows').children].map(r=>{const {checks,start,end}=r._window;return [start.value,end.value,checks.map(x=>x.checked)];})};}
  function readDraft(){
    const e=editing,source=e.source,ini=e.form,now=formState(),name=el('arName').value.trim();if(!name)throw Error('Nhập tên rule.');
    const oldE=source.evaluation_spec,oldX=source.execution_spec;let evaluation_spec=copy(oldE),execution_spec=copy(oldX),schedule_spec=source.schedule_spec?copy(source.schedule_spec):null;
    const picks=[...el('arFilters').children].map(readFilter);
    const originalConditions=(oldE.filters||[]).filter(f=>!['entity_type','time_preset'].includes(f.field));
    const filtersChanged=!same(picks,originalConditions)||now.scope!==ini.scope||now.time!==ini.time;
    if(filtersChanged){
      const special=(oldE.filters||[]).filter(f=>['entity_type','time_preset'].includes(f.field));
      for(const [key,value,previous] of [['entity_type',now.scope,ini.scope],['time_preset',now.time,ini.time]]){
        if(value!==previous){for(let i=special.length-1;i>=0;i--)if(special[i].field===key)special.splice(i,1);if(value)special.push({field:key,operator:'EQUAL',value});}
      }
      evaluation_spec={...oldE,filters:[...special,...picks]};
    }
    if(!evaluation_spec.filters?.length)throw Error('Cần ít nhất một điều kiện hoặc phạm vi.');if(!e.original&&!picks.length)throw Error('Thêm ít nhất một điều kiện trước khi tạo rule.');
    const actionModified=!e.original||['a','amount','unit','limit','frequency'].some(k=>now[k]!==ini[k]);
    if(actionModified&&now.a!=='KEEP'){
      if(changing(now.a)){
        const required=actionKind(now.a)==='CAMPAIGN'?'CAMPAIGN':'ADSET';
        if(now.scope!==required)throw Error('Hành động này cần áp dụng cho '+(required==='ADSET'?'nhóm quảng cáo.':'chiến dịch.'));
        if(oldE.evaluation_type!=='SCHEDULE')throw Error('Rule bid/ngân sách cần chạy theo lịch. Hãy tạo rule theo lịch mới.');
        execution_spec=buildChange(oldX,now.a,now.amount,now.unit,now.limit,now.frequency,currency());
      }else if(now.a!==ini.a||!e.original){
        execution_spec={...oldX,execution_type:now.a};
        if(oldX.execution_options)execution_spec.execution_options=oldX.execution_options.filter(x=>!['change_spec','action_frequency','execution_count_limit'].includes(x.field));
      }
    }
    if(now.schedule!==ini.schedule||!same(now.windows,ini.windows)){
      if(!now.schedule)throw Error('Không thể đổi lịch thành trigger trong chế độ đơn giản.');
      if(oldE.evaluation_type!=='SCHEDULE')throw Error('Rule trigger cần chỉnh trên Facebook.');
      schedule_spec={...strip(source.schedule_spec,['schedule','schedule_type']),schedule_type:now.schedule};
      if(now.schedule==='CUSTOM'){schedule_spec.schedule=windowValues();if(!schedule_spec.schedule.length)throw Error('Thêm ít nhất một khung giờ.');}
    }
    if(!e.original&&changing(now.a)&&!schedule_spec)throw Error('Chọn lịch chạy.');
    return {name,evaluation_spec,execution_spec,schedule_spec};
  }
  function payload(draft,original){
    if(!original){const p={...draft,status:'DISABLED'};if(!p.schedule_spec)delete p.schedule_spec;return p;}
    const result={};
    for(const field of ['name','evaluation_spec','execution_spec','schedule_spec']){
      if(!same(draft[field],original[field]??null)){
        if(field==='schedule_spec'&&!draft[field])throw Error('Không thể xóa lịch hiện có qua biểu mẫu. Hãy chỉnh trên Ads Manager.');
        result[field]=draft[field];
      }
    }return result;
  }
  async function edit(id=null){
    if(locked||!accountId())return;
    const acc=accountId(),rev=++revision;let original=null;
    if(id){
      setLock(true);message('Đang đọc cấu hình rule…');
      try{original=await request(String(id),{fields});if(!current(rev,acc))return;if(original.account_id&&String(original.account_id).replace(/^act_/,'')!==acc.slice(4))throw Error('Rule thuộc tài khoản khác.');if(!object(original.evaluation_spec)||!object(original.execution_spec))throw Error('Meta không trả đủ cấu hình, hãy sửa trên Ads Manager để tránh mất dữ liệu.');}
      catch(e){message(e.message,true);return;}finally{setLock(false);}
    }
    const source=original||{name:'',evaluation_spec:{evaluation_type:'SCHEDULE',filters:[{field:'entity_type',operator:'EQUAL',value:'ADSET'},{field:'time_preset',operator:'EQUAL',value:'TODAY'}]},execution_spec:{execution_type:'NOTIFICATION'},schedule_spec:{schedule_type:'SEMI_HOURLY'}};
    editing={id,acc,original:original?copy(original):null,source:copy(source),token:localStorage.tk};
    el('arEditTitle').textContent=id?'Sửa rule':'Tạo rule mới';el('arEditAccount').textContent=accountLabel();el('arName').value=source.name||'';
    const filters=source.evaluation_spec.filters||[],scope=filters.find(f=>f.field==='entity_type'&&f.operator==='EQUAL'),time=filters.find(f=>f.field==='time_preset'&&f.operator==='EQUAL');
    pick(el('arScope'),scope?.value||'');pick(el('arTime'),time?.value||'');
    el('arScopeNote').hidden=!filters.some(f=>['id','campaign.id','adset.id','ad.id'].includes(f.field));el('arScopeNote').textContent='Rule có phạm vi ID cụ thể; các ID hiện tại sẽ được giữ nguyên.';
    el('arFilters').replaceChildren();filters.filter(f=>!['entity_type','time_preset'].includes(f.field)).forEach(addFilter);
    el('arAction').replaceChildren();Object.entries(simpleActions).forEach(([v,l])=>el('arAction').add(new Option(l,v)));
    const chosen=changeAction(source.execution_spec);pick(el('arAction'),chosen==='KEEP'||!Object.prototype.hasOwnProperty.call(simpleActions,chosen)?'KEEP':chosen);
    if(el('arAction').value==='KEEP')el('arAction').selectedOptions[0].textContent='Giữ hành động gốc (nâng cao)';
    const opt=source.execution_spec.execution_options,change=optionValue(opt,'change_spec'),percent=String(change?.unit).toUpperCase()==='PERCENTAGE';
    el('arUnit').value=percent?'percent':'money';el('arAmount').value=change?.amount!=null?(percent?Math.abs(Number(change.amount)):major(Math.abs(Number(change.amount)),currency())):'';
    el('arLimit').value=change?.limit!=null?major(change.limit,currency()):'';
    pick(el('arFrequency'),String(optionValue(opt,'action_frequency')??(original?'':'60')));
    pick(el('arSchedule'),source.schedule_spec?.schedule_type||'');el('arWindows').replaceChildren();
    (source.schedule_spec?.schedule||[]).forEach(addWindow);
    el('arPreserve').hidden=chosen!=='KEEP'&&Object.prototype.hasOwnProperty.call(simpleActions,chosen)&&source.evaluation_spec.evaluation_type==='SCHEDULE';
    el('arPreserve').textContent='Rule có cấu hình nâng cao. Phần chưa hỗ trợ sửa sẽ được giữ nguyên; có thể chỉnh thêm trên Facebook.';
    el('arDeleteEdit').hidden=!id;bidVisibility();scheduleVisibility();editing.form=formState();editing.initial={name:source.name,evaluation_spec:source.evaluation_spec,execution_spec:source.execution_spec,schedule_spec:source.schedule_spec||null};
    message('');message('',false,'arEditorMessage');show('editor');
  }
  async function save(){
    if(locked||!editing)return;
    const e=editing;
    try{
      if(e.acc!==accountId()||e.token!==localStorage.tk)throw Error('Tài khoản đã thay đổi. Hãy mở lại rule.');
      const draft=readDraft(),p=e.original?payload(draft,e.initial):payload(draft,null);
      if(!Object.keys(p).length){message('Không có thay đổi.',false,'arEditorMessage');return;}
      if(!confirm((e.id?'Lưu thay đổi rule':'Tạo rule mới ở trạng thái TẮT')+' "'+draft.name+'" trên '+accountLabel()+'?'+(e.original?.status==='ENABLED'?'\nRule đang bật: thay đổi có thể ảnh hưởng quảng cáo.':'')))return;
      setLock(true);message('Đang lưu…',false,'arEditorMessage');
      if(e.id){
        // Refuse to overwrite a rule changed externally since the editor opened.
        const now=await request(String(e.id),{fields},'GET',e.token);
        if(now.updated_time!==e.original.updated_time||!same(now.evaluation_spec,e.original.evaluation_spec)||!same(now.execution_spec,e.original.execution_spec)||!same(now.schedule_spec,e.original.schedule_spec)||now.name!==e.original.name||now.status!==e.original.status)throw Error('Rule đã thay đổi trên Facebook. Hủy và tải lại trước khi sửa.');
      }
      const result=await request(e.id?String(e.id):e.acc+'/adrules_library',p,'POST',e.token);
      if(!result.id&&result.success!==true)throw Error('Meta chưa xác nhận lưu. Tải lại để kiểm tra trước khi thử lại.');
      editing=null;setLock(false);if(await refresh())message('Đã lưu rule trên Facebook.');
    }catch(err){message(err.message,true,'arEditorMessage');}finally{setLock(false);}
  }
  async function mutate(id,status){
    if(locked)return;const r=find(id);if(!r)return;
    const acc=accountId(),token=localStorage.tk;
    const caption=status==='DELETE'?'Xóa vĩnh viễn':status==='ENABLED'?'Bật (rule có thể tự thay đổi quảng cáo)':'Tắt';
    if(!confirm(caption+' rule "'+r.name+'" trên '+accountLabel()+'?'))return;
    setLock(true);message('Đang cập nhật…');
    try{
      const j=await request(String(id),status==='DELETE'?{}:{status},status==='DELETE'?'DELETE':'POST',token);
      if(j.success!==true&&!j.id)throw Error('Meta chưa xác nhận thay đổi. Hãy tải lại.');
      if(acc!==accountId()||token!==localStorage.tk)return;
      setLock(false);if(await refresh())message('Đã cập nhật rule trên Facebook.');
    }catch(e){message(e.message,true);}finally{setLock(false);}
  }
  async function history(id){
    if(locked)return;const r=find(id);if(!r)return;
    historical={id,acc:accountId(),token:localStorage.tk};historyNext=null;historySeen=new Set();revision++;
    el('arHistoryTitle').textContent='Lịch sử: '+r.name;el('arHistoryList').replaceChildren();el('arHistoryMore').hidden=true;show('history');await historyPage(false);
  }
  async function historyPage(more){
    if(locked||!historical)return;const h=historical,rev=revision;let path=more?historyNext:String(h.id)+'/history';if(!path)return;
    const key=path instanceof URL?path.href:path;if(historySeen.has(key)){message('Trang lịch sử bị lặp.',true);return;}
    if(h.acc!==accountId()||h.token!==localStorage.tk)return;
    setLock(true);message('Đang tải lịch sử…');
    try{
      const j=await request(path,more?{}:{fields:histFields,limit:25,hide_no_changes:el('arChangesOnly').checked?'true':'false'},'GET',h.token);
      if(!current(rev,h.acc))return;if(!Array.isArray(j.data))throw Error('Meta không trả lịch sử hợp lệ.');
      historySeen.add(key);
      if(!j.data.length&&!more)el('arHistoryList').append(node('p','Chưa có lịch sử phù hợp.'));
      for(const entry of j.data){const card=node('div',undefined,'ar-item');let date=entry.timestamp;if(/^\d+$/.test(String(date)))date=new Date(Number(date)*1000).toLocaleString('vi-VN');
        card.append(node('b',String(date||'Không rõ thời gian')),node('p',entry.exception_message|| (entry.is_manual?'Chạy thủ công':'Chạy tự động')));
        const detail=node('details');detail.append(node('summary','Kết quả chi tiết'),node('pre',pretty(entry)));card.append(detail);el('arHistoryList').append(card);}
      historyNext=j.paging?.next?nextURL(j.paging.next):null;el('arHistoryMore').hidden=!historyNext;message('Đã tải lịch sử.');
    }catch(e){message(e.message,true);}finally{setLock(false);}
  }
  function back(){
    if(locked)return true;
    if(!el('arEditor').hidden){if(!confirm('Bỏ thay đổi chưa lưu?'))return true;editing=null;show('browse');message('');return true;}
    if(!el('arHistory').hidden){historical=null;show('browse');message('');return true;}return false;
  }
  function init(){
    const list=node('datalist');list.id='arFieldOptions';filterFields.forEach(f=>{const o=node('option');o.value=f;list.append(o);});el('arPanel').append(list);
    el('arAction').onchange=actionChanged;el('arSchedule').onchange=scheduleVisibility;el('arAddWindow').onclick=()=>addWindow();el('arDeleteEdit').onclick=()=>editing?.id&&mutate(editing.id,'DELETE');
    el('arAccount').onchange=()=>{if(editing&&!confirm('Bỏ thay đổi chưa lưu và đổi tài khoản?')){el('arAccount').value=account;return;}account=accountId();reset();refresh();};
    el('arRefresh').onclick=()=>{if(!editing||confirm('Bỏ thay đổi chưa lưu và tải lại?'))refresh();};el('arNew').onclick=()=>{if(!editing||confirm('Bỏ thay đổi chưa lưu và tạo rule mới?'))edit();};el('arSearch').oninput=render;el('arStatusFilter').onchange=render;
    el('arOpen').onclick=()=>{if(accountId())location.href='https://business.facebook.com/ads/manager/rules/management/?act='+accountId().slice(4);};
    el('arAddFilter').onclick=()=>addFilter();el('arSave').onclick=save;el('arCancel').onclick=back;
    el('arHistoryClose').onclick=back;el('arHistoryReload').onclick=()=>historical&&history(historical.id);el('arChangesOnly').onchange=el('arHistoryReload').onclick;el('arHistoryMore').onclick=()=>historyPage(true);
  }
  return {init,open,syncAccounts,back};
})();
