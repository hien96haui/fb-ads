// Local unit test: no real token, no network, no browser.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'../app/src/main/assets/automated-rules.js'),'utf8').replace('return {init,open,syncAccounts,back};','return {init,open,syncAccounts,back,request,listAll,payload,nextURL,parseValue};');
const requests=[];
const ctx={API:'https://graph.facebook.com/v27.0/',localStorage:{tk:'mock-token'},URL,URLSearchParams,AbortController,setTimeout,clearTimeout,fetch:async(url,opts)=>{
  const u=new URL(url);requests.push({u,opts});
  let j={success:true};
  if(u.pathname.endsWith('/adrules_library')&&opts.method==='GET')j=u.searchParams.has('after')?{data:[{id:'2'}]}:{data:[{id:'1'}],paging:{next:'https://graph.facebook.com/v27.0/act_111/adrules_library?after=1&access_token=old'}};
  if(u.pathname.endsWith('/history'))j={data:[{timestamp:1760000000}]};
  if(u.pathname.endsWith('/999'))j={error:{code:190,message:'Token expired'}};
  return {ok:true,status:200,json:async()=>j};
}};
const api=vm.runInNewContext(code+'\nMetaRules;',ctx);
const normal=x=>JSON.parse(JSON.stringify(x));
(async()=>{
  assert.deepEqual(normal(await api.listAll('act_111/adrules_library',{fields:'id'},'mock-token')),[{id:'1'},{id:'2'}]);
  assert.equal(requests[1].u.searchParams.get('access_token'),'mock-token');
  assert.throws(()=>api.nextURL('https://evil.example/v27.0/123/history'),/không hợp lệ/);
  const draft={name:'Test',evaluation_spec:{evaluation_type:'SCHEDULE',filters:[{field:'entity_type',operator:'EQUAL',value:'ADSET'}]},execution_spec:{execution_type:'PAUSE'},schedule_spec:{schedule_type:'HOURLY'}};
  const create=api.payload(draft,null);assert.equal(create.status,'DISABLED');
  await api.request('act_111/adrules_library',create,'POST');const body=new URLSearchParams(requests.at(-1).opts.body);
  assert.equal(body.get('status'),'DISABLED');assert.deepEqual(JSON.parse(body.get('evaluation_spec')),draft.evaluation_spec);
  assert.deepEqual(normal(api.payload({...draft,name:'New'},draft)),{name:'New'});
  assert.deepEqual(normal(api.payload(draft,draft)),{});
  await api.request('123',{status:'ENABLED'},'POST');assert.equal(new URLSearchParams(requests.at(-1).opts.body).get('status'),'ENABLED');
  await api.request('123',{},'DELETE');assert.equal(requests.at(-1).opts.method,'DELETE');
  assert.equal((await api.request('123/history',{limit:25})).data.length,1);
  await assert.rejects(api.request('999'),/190/);
  assert.equal(api.parseValue('"ADSET"'),'ADSET');assert.throws(()=>api.parseValue('invalid'));
  console.log('PASS: API pagination, token override, allowed URL, create disabled, change-only payload, enable, delete, history, API errors and JSON validation.');
})().catch(e=>{console.error(e);process.exit(1)});
