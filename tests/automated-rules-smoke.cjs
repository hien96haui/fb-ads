// Run with Node + Playwright + Chromium, without a real Facebook token.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
try{
const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
let db=[{id:'123',account_id:'111',name:'Rule test',status:'ENABLED',updated_time:'2026-12-28',evaluation_spec:{evaluation_type:'SCHEDULE',filters:[{field:'entity_type',operator:'EQUAL',value:'ADSET'},{field:'spent',operator:'GREATER_THAN',value:100}],extra:'preserve'},execution_spec:{execution_type:'PAUSE',execution_options:[{field:'user_ids',operator:'EQUAL',value:['99']}]},schedule_spec:{schedule_type:'SEMI_HOURLY'}}];
const writes=[];
await page.route('https://graph.facebook.com/**',async route=>{
 const req=route.request(),url=new URL(req.url()),p=url.pathname.split('/').slice(2).join('/'),method=req.method();
 let response={data:[]};
 if(p==='act_111/adrules_library'&&method==='GET')response=url.searchParams.has('after')?{data:[]}:{data:db,paging:{next:'https://graph.facebook.com/v27.0/act_111/adrules_library?after=2'}};
 else if(p==='act_222/adrules_library')response={data:[]};
 else if(p==='123/history')response=url.searchParams.has('after')?{data:[{timestamp:1760000001,results:[]}]}:{data:[{timestamp:1760000000,results:[{action:'PAUSED'}]}],paging:{next:'https://graph.facebook.com/v27.0/123/history?after=2'}};
 else if(method==='GET'&&db.some(r=>r.id===p))response=db.find(r=>r.id===p);
 else if(method==='POST'||method==='DELETE'){
   const kv=Object.fromEntries(new URLSearchParams(req.postData()||''));delete kv.access_token;for(const k of ['evaluation_spec','execution_spec','schedule_spec'])if(kv[k])kv[k]=JSON.parse(kv[k]);writes.push({p,method,kv});
   if(method==='DELETE'){db=db.filter(r=>r.id!==p);response={success:true};}
   else if(p.includes('/adrules_library')){db.push({id:'456',account_id:'111',...kv});response={id:'456'};}
   else{db=db.map(r=>r.id===p?{...r,...kv}:r);response={success:true};}
 }
 await route.fulfill({json:response,headers:{'access-control-allow-origin':'*'}});
});
await page.goto('file://'+path.resolve(__dirname,'../app/src/main/assets/index.html'));
await page.evaluate(()=>{localStorage.tk='mock';document.querySelector('#acc').replaceChildren(new Option('Test EUR','act_111'),new Option('Other EUR','act_222'));document.querySelector('#acc').options[0].dataset.c='EUR';document.querySelector('#acc').options[1].dataset.c='EUR';MetaRules.syncAccounts();MetaRules.open();});
await page.getByText('Rule test',{exact:true}).waitFor();
await page.getByRole('button',{name:'Sửa',exact:true}).click();await page.locator('#arName').fill('Updated');
await page.locator('#arSave').click();await page.getByText('Updated',{exact:true}).waitFor();assert.deepEqual(writes[0].kv,{name:'Updated'});
await page.getByRole('button',{name:'Tắt rule',exact:true}).click();await page.getByRole('button',{name:'Bật rule',exact:true}).waitFor();assert.equal(writes[1].kv.status,'DISABLED');
await page.getByRole('button',{name:'Lịch sử',exact:true}).click();await page.locator('#arHistoryList details').first().waitFor();await page.locator('#arHistoryMore').click();await page.waitForFunction(()=>document.querySelectorAll('#arHistoryList details').length===2);await page.locator('#arHistoryClose').click();
await page.locator('#arNew').click();await page.locator('#arName').fill('New disabled');await page.locator('#arAddFilter').click();await page.locator('#arFilters input').fill('1');await page.locator('#arSave').click();await page.getByText('New disabled',{exact:true}).waitFor();assert.equal(writes[2].kv.status,'DISABLED');assert.equal(writes[2].kv.evaluation_spec.filters[0].value,'ADSET');
await page.getByRole('button',{name:'Xóa',exact:true}).last().click();await page.getByText('New disabled',{exact:true}).waitFor({state:'detached'});assert.equal(writes[3].method,'DELETE');
await page.locator('#arAccount').selectOption('act_222');await page.getByText('Đã tải 0 rule.',{exact:true}).waitFor();assert.deepEqual(errors,[]);console.log('PASS: list + pagination, edit only changed fields, toggle, history pagination, create disabled, delete, switch account.'); 
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
