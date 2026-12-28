import {unpack} from './directory.mjs';
import {filterRows,exportCsv,safeLink,workCounts} from './model.mjs?v=workshop';
const $=s=>document.querySelector(s),config=JSON.parse($('#app-config').textContent),base=new URL('./',import.meta.url);
const first=JSON.parse($('#first-page').textContent);
const state={rows:null,sources:first.sources,shown:config.page_size,request:0,saved:new Set(),onlySaved:false};
const key='coolcode:'+config.id+':shortlist';
try{const saved=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(saved))state.saved=new Set(saved.filter(x=>typeof x==='string').slice(0,config.max_shortlist))}catch{}
const chunks=new Map();
async function getJSON(path){const r=await fetch(new URL(path,base));if(!r.ok)throw Error('Data request failed ('+r.status+').');return r.json()}
function loadChunk(chunk){
 if(!chunks.has(chunk)){
   const job=getJSON('data/chunks/'+chunk+'.json')
     .then(rs=>new Map(rs.map(r=>[r.id,r])))
     .catch(e=>{chunks.delete(chunk);throw e});
   chunks.set(chunk,job);
 }
 return chunks.get(chunk);
}
async function detail(row){const r=(await loadChunk(row.chunk)).get(row.id);if(!r)throw Error('The data changed while this page was open. Reload to use the latest capture.');return r}
function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el}
function link(text,url){const a=node('a',text);a.href=safeLink(url)||'#';a.rel='noopener noreferrer';return a}
let pending;
async function directory(){
 if(state.rows)return state.rows;
 if(!pending){
   pending=getJSON('data/'+first.file).then(data=>{
     state.rows=unpack(data,first.count);
     const retained=new Set();
     for(const row of state.rows)if(state.saved.has(row.id))retained.add(row.id);
     state.saved=retained;
     return state.rows;
   }).finally(()=>{pending=null;});
 }
 return pending;
}
let numberIndex;
async function byNumber(number){
 // One shared file for every number. No search term is sent to an API.
 if(!numberIndex)numberIndex=getJSON('data/'+first.numberFile).then(groups=>{
   const index=new Map();
   for(const [chunk,numbers] of groups)
     for(const digits of numbers)index.set(digits,chunk);
   if(index.size!==first.count)throw Error('Incomplete licence index');
   return index;
 }).catch(error=>{numberIndex=null;throw error});
 const chunk=(await numberIndex).get(number);
 if(!chunk)return [];
 const rows=await loadChunk(chunk);
 const match=[...rows.values()].find(r=>r.id.replace(/\D/g,'')===number);
 if(!match)throw Error('Licence missing from this edition');
 return [match];
}
function values(field){return first.choices[field].sort((a,b)=>a.localeCompare(b))}
function options(selector,items,label){const select=$(selector);select.replaceChildren(new Option(label,''),...items.map(x=>new Option(selector==='#tag'&&config.tag_labels?.[x]?x+' · '+config.tag_labels[x]:x,x)))}
function source(r){return state.sources.find(s=>s.id===r.source_id)}
function workSummary(r){
 const codes=r.programs||[];
 const known=codes.filter(c=>config.tag_labels?.[c]).map(c=>c+' · '+config.tag_labels[c]);
 const other=codes.filter(c=>!config.tag_labels?.[c]);
 if(other.length)known.push((known.length?'Other codes ':'Work codes ')+other.join(', '));
 return known.join('  /  ') || 'Work codes not supplied';
}
function card(r){
 const s=source(r),article=node('article',undefined,'record');
 const licence=r.details['Licence number'];
 const restriction=r.details.Restriction;
 article.append(node('h3',r.name),
   node('p',[r.community,r.province,r.kind].filter(Boolean).join(' · '),'type'),
   node('p','RBQ '+licence+' · '+r.details['Published status'],'licence'),
   node('p',workSummary(r),'work-summary'),
   node('p','Restriction · '+restriction,restriction==='Non'?'restriction':'warning'));
 const links=node('div',undefined,'links');
 links.append(link('Official lookup',r.record_url||s.page));
 if(licence){
   const u=new URL('./',base);
   u.search=new URLSearchParams({query:licence,province:r.province});
   u.hash='results';
   links.append(link('Link to this licence',u.href));
 }
 article.append(node('p',s.edition+' · Retrieved '+s.retrieved_at.slice(0,10),'source-date'),links);
 const more=node('details',undefined,'licence-details');
 more.append(node('summary','Contact and all licence fields'));
 if(r.aliases)more.append(node('p','Also listed as '+r.aliases));
 if(r.address)more.append(node('p',r.address+(r.postal?' · '+r.postal:''),'address'));
 if(r.operator)more.append(node('p',r.operator));
 if(r.phone)more.append(node('p','Telephone: '+r.phone));
 const facts=node('dl');
 for(const [k,v] of Object.entries(r.details))facts.append(node('dt',k),node('dd',v));
 more.append(facts);
 if(r.latitude!==null&&r.longitude!==null)more.append(link('View published location on OpenStreetMap','https://www.openstreetmap.org/?mlat='+r.latitude+'&mlon='+r.longitude+'#map=16/'+r.latitude+'/'+r.longitude));
 article.append(more);
 const foot=node('div',undefined,'links record-actions');foot.append(link('Source & licence',s.page));const save=node('button',state.saved.has(r.id)?'Remove from shortlist':'Add to shortlist');save.type='button';save.setAttribute('aria-pressed',String(state.saved.has(r.id)));save.onclick=()=>{if(state.saved.has(r.id))state.saved.delete(r.id);else if(state.saved.size<config.max_shortlist)state.saved.add(r.id);else{$('#message').textContent='Compare up to '+config.max_shortlist+' records. Remove one to add another.';return}try{localStorage.setItem(key,JSON.stringify([...state.saved]))}catch{$('#message').textContent='Browser storage is unavailable. Your shortlist will last for this tab.'}render()};foot.append(save);article.append(foot);return article;
}
function commonCodes(){
 const tag=$('#tag');
 const entries=Object.entries(config.tag_labels||{}).sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true}));
 for(const [code,title] of entries){
  if(![...tag.options].some(o=>o.value===code)) continue;
  const button=node('button');
  button.type='button';
  button.value=code;
  button.append(node('span',code,'code'),node('span',title),node('strong',''));
  button.addEventListener('click',()=>{
   tag.value=tag.value===code?'':code;
   tag.dispatchEvent(new Event('change',{bubbles:true}));
  });
  $('#codes').append(button);
 }
 $('#work').hidden=!$('#codes').childElementCount;
}
function updateCodes(totals,tag){
 for(const button of $('#codes').children){
  button.querySelector('strong').textContent=(totals.get(button.value)||0).toLocaleString('en-CA');
  button.setAttribute('aria-pressed',String(button.value===tag));
 }
}
function jumpToResults(){
 const heading=$('#result-count');
 heading.focus({preventScroll:true});
 heading.scrollIntoView({block:'start'});
}
function controls(){return {query:$('#query').value,community:$('#community').value,province:$('#province').value,kind:$('#kind').value,tag:$('#tag').value,saved:state.onlySaved?state.saved:null}}
async function render(typing=false){
 const id=++state.request;
 const {tag,...other}=controls();
 const active=[other.province!==config.default_province&&other.province,other.community,other.kind,tag&&('Code '+tag),other.saved&&'Shortlist only'].filter(Boolean);
 $('#active').textContent=active.length?' · '+active.join(' · '):'';
 $('#saved-count').textContent=state.saved.size?' ('+state.saved.size+')':'';
 const seeded=other.query===config.default_query && other.province===config.default_province &&
   !other.kind && !other.community && !tag && !other.saved && state.shown<=config.page_size;
 $('#results').setAttribute('aria-busy','true');
 if(!$('#comparison').hidden)$('#comparison').hidden=true;
 // Explicit empty defaults distinguish a cleared search from a first visit.
 const params=new URLSearchParams();
 for(const [k,v] of Object.entries(controls())){
  if(k!=='saved' && (v || k==='query' || k==='province'))params.set(k,v);
 }
 if(state.onlySaved)params.set('shortlist','1');
 history.replaceState(null,'',location.pathname+'?'+params+location.hash);
 try {
   let rows,count,totals,exact;
   if(seeded){
     rows=first.records;
     count=first.total;
     totals=new Map(first.counts);
   }else{
     if(!state.rows){
       $('#loading').textContent='Loading the search index…';
       $('#loading').hidden=false;
     }
     const digits=/^[\d\s-]+$/.test(other.query)?other.query.replace(/\D/g,''):'';
     if(first.numberFile && digits.length===10 && !state.rows){
       try{exact=await byNumber(digits)}
       catch{ /* A stale optional index must not break the full search. */ }
       if(id!==state.request)return;
     }
     // Skip directory and detail requests for intermediate keystrokes.
     if(!exact && typing===true){
       await new Promise(done=>setTimeout(done,160));
       if(id!==state.request)return;
     }
     const all=exact||await directory();
     if(id!==state.request)return;
     const matches=filterRows(all,other);
     rows=tag?matches.filter(r=>r.programs.includes(tag)):matches;
     count=rows.length;
     totals=workCounts(matches);
   }
   updateCodes(totals,tag);
   $('#view').setAttribute('aria-label','Find · '+count.toLocaleString('en-CA')+' results');
   $('#result-count').textContent=count===1?'1 matching licence':count.toLocaleString('en-CA')+' matching '+config.noun;
   $('#shortlist').textContent='Shortlist ('+state.saved.size+')';
   $('#shortlist').setAttribute('aria-pressed',String(state.onlySaved));
   $('#more').hidden=count<=state.shown;
   $('#compare').disabled=state.saved.size===0;
   const records=(seeded||exact)?rows:await Promise.all(rows.slice(0,state.shown).map(detail));
   if(id!==state.request)return;
   $('#results').replaceChildren(...records.map(card));
   if(!count)$('#results').append(node('p','No match in this active-licence snapshot. Try the licence number without spaces, a different legal name, or the official registry. A missing result does not establish licence status.'));
 } catch(e) {
   if(id===state.request){
     $('#result-count').textContent='Search unavailable';
     $('#view').setAttribute('aria-label','Find');
     $('#more').hidden=true;
     const retry=node('button','Retry search');
     retry.onclick=()=>render();
     $('#results').replaceChildren(node('p',e.message,'warning'),retry);
   }
 } finally {
   if(id===state.request){
     $('#loading').hidden=true;
     $('#results').setAttribute('aria-busy','false');
   }
 }

}
function reset(){state.onlySaved=false;$('#query').value='';$('#community').value='';$('#province').value='';$('#kind').value='';$('#tag').value='';state.shown=config.page_size;render()}
async function download(rows){$('#message').textContent='Preparing '+rows.length+' records…';try{const full=[];for(let i=0;i<rows.length;i+=50)full.push(...await Promise.all(rows.slice(i,i+50).map(detail)));const url=URL.createObjectURL(new Blob([exportCsv(full,state.sources)],{type:'text/csv;charset=utf-8'}));const a=node('a');a.href=url;a.download=config.id+'-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('#message').textContent='CSV includes source editions, retrieval dates and source links.'}catch(e){$('#message').textContent=e.message}}
async function start(){
 try{
  // Seed the input before the first await. From here on it belongs to the
  // visitor, including an intentional clear while the index is loading.
  const params=new URLSearchParams(location.search);
  const hasFilters=['province','kind','tag','community'].some(k=>params.has(k));
  const input=$('#query');
  if(!input.value) input.value=params.get('query')??(hasFilters?'':config.default_query);

  if(!params.has('query') && input.value===config.default_query){
    input.addEventListener('focus',()=>{if(input.value===config.default_query)input.select()},{once:true});
  }
  options('#community',values('community'),'All communities');options('#province',values('province'),config.id==='tradelicence'?'All covered jurisdictions':'All covered provinces');options('#kind',values('kind'),'All types');options('#tag',values('programs'),'All work subcategories');
  commonCodes();
  $('#view').disabled=false;
  $('#view').onclick=jumpToResults;
  input.addEventListener('keydown',event=>{
   if(event.key==='Enter' && !event.isComposing){event.preventDefault();jumpToResults();}
  });
  $('#revise').hidden=false;
  $('#revise').onclick=()=>{
   input.focus({preventScroll:true});
   $('#search').scrollIntoView({block:'start'});
  };
  $('#community').value=params.get('community')||'';
  $('#province').value=params.get('province')??config.default_province;
  $('#kind').value=params.get('kind')||'';
  $('#tag').value=params.get('tag')||'';
  for(const selector of ['#query','#province','#kind','#tag','#community'])$(selector).addEventListener(selector==='#query'?'input':'change',()=>{state.shown=config.page_size;render(selector==='#query')});
  for(const [label,query,province] of config.presets){const b=node('button',label);b.type='button';b.onclick=()=>{state.onlySaved=false;$('#query').value=query;$('#community').value='';$('#province').value=province;$('#kind').value='';$('#tag').value='';state.shown=config.page_size;render()};$('#presets').append(b)}
  $('#reset').onclick=()=>{reset();input.focus()};$('#more').onclick=()=>{state.shown+=config.page_size;render()};$('#shortlist').onclick=()=>{state.onlySaved=!state.onlySaved;if(state.onlySaved){$('#query').value='';$('#community').value='';$('#province').value='';$('#kind').value='';$('#tag').value=''}render()};
  $('#export').onclick=async()=>{
    const filters=controls();
    $('#message').textContent='Preparing your search…';
    try{await download(filterRows(await directory(),filters))}
    catch(e){$('#message').textContent=e.message}
  };
  $('#compare').onclick=async()=>{try{
    const local=first.records.filter(r=>state.saved.has(r.id));
    const rows=local.length===state.saved.size?local:await Promise.all(
      (await directory()).filter(r=>state.saved.has(r.id)).map(detail));
    if(!rows.length){$('#message').textContent='No shortlisted licences remain in this snapshot.';return;}
    const container=$('#comparison');container.replaceChildren(node('h2','Compare your shortlist'));const table=node('table'),head=node('tr');head.append(node('th','Published field'));rows.forEach(r=>head.append(node('th',r.name)));table.append(head);for(const k of ['Province','Community','Type','Address','Operator / board',...new Set(rows.flatMap(r=>Object.keys(r.details))),'Source edition','Retrieved']){const tr=node('tr');tr.append(node('th',k));for(const r of rows){const s=source(r);const v={'Province':r.province,'Community':r.community,'Type':r.kind,'Address':r.address,'Operator / board':r.operator,'Source edition':s.edition,'Retrieved':s.retrieved_at.slice(0,10)}[k]??r.details[k]??'Not supplied';tr.append(node('td',v||'Not supplied'))}table.append(tr)}container.append(table);container.hidden=false;container.scrollIntoView({behavior:'smooth'})}catch(e){$('#message').textContent=e.message}};
  $('#share').onclick=async()=>{const u=new URL(location.href);u.searchParams.delete('shortlist');try{await navigator.clipboard.writeText(u.href);$('#message').textContent='Search link copied. Saved shortlist stays on this device.'}catch{$('#message').textContent=u.href}};
  $('#print').onclick=()=>window.print();
  // Reconcile previously saved IDs while leaving a fresh visit entirely local.
  if([...state.saved].some(id=>!first.records.some(r=>r.id===id))){
    try{await directory()}
    catch{ $('#message').textContent='Could not check saved licences. Open your shortlist to retry.'; }
  }
  await render();
  if(state.request===1 && location.hash==='#results' && document.activeElement!==input)jumpToResults();
 }catch(e){$('#loading').textContent='Search could not load. '+e.message+' The community guides and source downloads below remain available.'}
}
start();
