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
      const action=r.execution_spec?.execution_type;card.append(node('p',(actions[action]||action||'Chưa rõ hành động')+' • '+(r.schedule_spec?.schedule_type||r.evaluation_spec?.evaluation_type||'—')));
      for(const f of r.evaluation_spec?.filters||[])card.append(node('div',f.field+' '+f.operator+' '+format(f.value),'ar-sub'));
      const row=node('div',undefined,'ar-row');row.append(button('Sửa',()=>edit(r.id)),button('Lịch sử',()=>history(r.id),'ar-quiet'));card.append(row);
      const row2=node('div',undefined,'ar-row');row2.append(button(r.status==='ENABLED'?'Tắt rule':'Bật rule',()=>mutate(r.id,r.status==='ENABLED'?'DISABLED':'ENABLED'),'ar-quiet'),button('Xóa',()=>mutate(r.id,'DELETE'),'ar-danger'));card.append(row2);list.append(card);
    }
  }
  function addOption(select,value,label){if(![...select.options].some(o=>o.value===value))select.add(new Option(label||value,value));}
  function pick(select,value){addOption(select,value);select.value=value;}
  function addFilter(f={field:'spent',operator:'GREATER_THAN',value:0}){
    const row=node('div',undefined,'ar-filter');
    const field=node('input');field.placeholder='Tên field API';field.setAttribute('list','arFieldOptions');field.value=f.field??'';
    const op=node('select');operators.forEach(o=>op.add(new Option(o,o)));pick(op,f.operator||'EQUAL');
    const value=node('textarea');value.rows=2;value.placeholder='Giá trị JSON hoặc chuỗi';value.value=typeof f.value==='string'?JSON.stringify(f.value):JSON.stringify(f.value??null);
    const quick=node('select');quick.hidden=true;
    const choices=()=>{const vals=field.value==='entity_type'?['CAMPAIGN','ADSET','AD']:field.value==='time_preset'?['TODAY','YESTERDAY','LAST_3_DAYS','LAST_7_DAYS','LAST_14_DAYS','LAST_30_DAYS','THIS_MONTH','LIFETIME']:[];quick.replaceChildren(new Option('Chọn giá trị…',''));vals.forEach(v=>quick.add(new Option(v,v)));quick.hidden=!vals.length;try{quick.value=JSON.parse(value.value);}catch{}};
    quick.onchange=()=>{if(quick.value)value.value=JSON.stringify(quick.value);};field.oninput=choices;choices();
    row.append(node('label','Field'),field,node('label','Toán tử'),op,node('label','Giá trị (JSON; chuỗi trong dấu nháy)'),quick,value,button('Bỏ điều kiện',()=>row.remove(),'ar-quiet'));
    row._parts={field,op,value,original:copy(f)};el('arFilters').append(row);
  }
  function parseObject(text,label){
    let v;try{v=JSON.parse(text||'{}');}catch{throw Error(label+': JSON không hợp lệ.');}
    if(!object(v))throw Error(label+': cần JSON object.');return v;
  }
  function parseValue(text){const s=text.trim();if(!s)throw Error('Giá trị điều kiện không được để trống.');try{return JSON.parse(s);}catch{throw Error('Giá trị điều kiện phải là JSON hợp lệ. Chuỗi cần dấu nháy kép.');}}
  function strip(obj,keys){const out=copy(obj||{});keys.forEach(k=>delete out[k]);return out;}
  function readDraft(validate=true){
    const name=el('arName').value.trim();if(validate&&!name)throw Error('Nhập tên rule.');
    const evaluation_type=el('arEvalType').value;
    const filters=[...el('arFilters').children].map(r=>{const {field,op,value,original}=r._parts;const key=field.value.trim();if(!key)throw Error('Tên field không được trống.');return {...original,field:key,operator:op.value,value:parseValue(value.value)};});
    if(validate&&!filters.length)throw Error('Cần ít nhất một điều kiện.');
    const evaluation_spec={...parseObject(el('arEvalExtra').value,'Đánh giá nâng cao'),evaluation_type,filters};
    const execution_type=el('arAction').value;if(!execution_type)throw Error('Chọn hành động.');
    const execution_spec={...parseObject(el('arExecExtra').value,'Tham số hành động'),execution_type};
    const schedule_type=el('arSchedule').value;
    const schedule_spec=schedule_type?{...parseObject(el('arScheduleExtra').value,'Lịch nâng cao'),schedule_type}:null;
    if(validate&&evaluation_type==='SCHEDULE'&&!schedule_spec)throw Error('Rule theo lịch cần chọn lịch.');
    if(validate&&evaluation_type==='TRIGGER'&&!object(evaluation_spec.trigger))throw Error('Rule trigger cần cấu hình trigger trong JSON đánh giá nâng cao.');
    if(validate&&schedule_type==='CUSTOM'&&(!Array.isArray(schedule_spec.schedule)||!schedule_spec.schedule.length))throw Error('Lịch CUSTOM cần mảng schedule.');
    return {name,evaluation_spec,execution_spec,schedule_spec};
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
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
    const source=original||{name:'',evaluation_spec:{evaluation_type:'SCHEDULE',filters:[{field:'entity_type',operator:'EQUAL',value:'ADSET'},{field:'time_preset',operator:'EQUAL',value:'TODAY'},{field:'spent',operator:'GREATER_THAN',value:0}]},execution_spec:{execution_type:'NOTIFICATION'},schedule_spec:{schedule_type:'SEMI_HOURLY'}};
    editing={id,acc,original:original?copy(original):null,token:localStorage.tk};
    el('arEditTitle').textContent=id?'Sửa rule':'Tạo rule mới (mặc định tắt)';el('arEditAccount').textContent=accountLabel();el('arName').value=source.name||'';
    pick(el('arEvalType'),source.evaluation_spec.evaluation_type||'SCHEDULE');
    el('arFilters').replaceChildren();(source.evaluation_spec.filters||[]).forEach(addFilter);
    el('arEvalExtra').value=pretty(strip(source.evaluation_spec,['evaluation_type','filters']));
    pick(el('arAction'),source.execution_spec.execution_type||'NOTIFICATION');
    el('arExecExtra').value=pretty(strip(source.execution_spec,['execution_type']));
    pick(el('arSchedule'),source.schedule_spec?.schedule_type||'');
    el('arScheduleExtra').value=pretty(strip(source.schedule_spec,['schedule_type']));
    el('arScheduleDetails').open=source.schedule_spec?.schedule_type==='CUSTOM';
    editing.initial=readDraft(false);message('');message('',false,'arEditorMessage');show('editor');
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
    Object.entries(actions).forEach(([v,l])=>el('arAction').add(new Option(l,v)));
    el('arAccount').onchange=()=>{if(editing&&!confirm('Bỏ thay đổi chưa lưu và đổi tài khoản?')){el('arAccount').value=account;return;}account=accountId();reset();refresh();};
    el('arRefresh').onclick=()=>{if(!editing||confirm('Bỏ thay đổi chưa lưu và tải lại?'))refresh();};el('arNew').onclick=()=>{if(!editing||confirm('Bỏ thay đổi chưa lưu và tạo rule mới?'))edit();};el('arSearch').oninput=render;el('arStatusFilter').onchange=render;
    el('arOpen').onclick=()=>{if(accountId())location.href='https://business.facebook.com/ads/manager/rules/management/?act='+accountId().slice(4);};
    el('arAddFilter').onclick=()=>addFilter();el('arSave').onclick=save;el('arCancel').onclick=back;
    el('arHistoryClose').onclick=back;el('arHistoryReload').onclick=()=>historical&&history(historical.id);el('arChangesOnly').onchange=el('arHistoryReload').onclick;el('arHistoryMore').onclick=()=>historyPage(true);
  }
  return {init,open,syncAccounts,back};
})();
