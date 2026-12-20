export const fold = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
export function filterRows(rows, {query='',community='',province='',kind='',tag='',saved=null}={}) {
  const postal=/\b([a-z]\d[a-z])[ -]*(\d[a-z]\d)\b/i.exec(query);
  const code=postal && (postal[1]+postal[2]).toUpperCase();
  const terms=fold(postal ? query.replace(postal[0], ' ') : query).trim().split(/\s+/).filter(Boolean);
  const numeric=/^[\d\s-]+$/.test(query) ? query.replace(/\D/g,'') : '';
  return rows.filter(r=>(!code||String(r.postal||'').replace(/[ -]/g,'').toUpperCase()===code)&&(!community||fold(r.community)===fold(community))&&(!province||r.province===province)&&(!kind||r.kind===kind)&&(!tag||(r.programs||[]).includes(tag))&&(!saved||saved.has(r.id))&&(!terms.length||(numeric ? r.id.replace(/\D/g,'').includes(numeric) : terms.every(t=>fold([r.name,r.community,r.postal,r.id,r.aliases,r.operator,...(r.programs||[])].join(' ')).includes(t)))));
}
export function csvCell(value) {
  let s=String(value??'');if (/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
export function exportCsv(rows,sources) {
  const headers=['Name','Province','Community','Type','Address','Postal code','Operator / board','Telephone','Programs / categories','Record ID','Details','Official lookup','Source','Source edition','Retrieved at','Licence'];
  return '\uFEFF'+[headers,...rows.map(r=>{const s=sources.find(s=>s.id===r.source_id)||{};return [r.name,r.province,r.community,r.kind,r.address,r.postal,r.operator,r.phone,(r.programs||[]).join('; '),r.id,Object.entries(r.details||{}).map(([k,v])=>k+': '+v).join('; '),r.record_url,s.page,s.edition,s.retrieved_at,s.licence]})].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
export function safeLink(url) { try {const u=new URL(url);return ['https:','http:'].includes(u.protocol)&&!u.username?u.href:'';} catch{return ''} }

// Count licences, not occurrences. A single licence can cover several codes.
export function workCounts(rows) {
  const counts = new Map();
  for(const row of rows) {
    for(const code of new Set(row.programs || [])) counts.set(code,(counts.get(code)||0)+1);
  }
  return counts;
}
