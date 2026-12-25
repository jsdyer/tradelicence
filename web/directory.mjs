// Column order is stable and edition-specific. A repeated list of work codes
// can be shared by many licences. Preserve its order and exact values.
export const columns=['id','name','province','community','kind','programs','postal','aliases','operator','chunk'];
export function unpack({values,dictionaries},count) {
  if (!Array.isArray(values) || values.length!==columns.length ||
      !values.every(v=>Array.isArray(v) && v.length===count)) {
    throw Error('The directory is incomplete. Reload to retry.');
  }
  const rows=[];
  for(let i=0;i<count;i++) {
    const row={};
    for(const [col,key] of columns.entries()){
      const value=values[col][i];
      row[key]=dictionaries[col]?dictionaries[col][value]:value;
      if(row[key]===undefined)throw Error('This directory edition is incomplete.');
    }
    rows.push(row);
  }
  return rows;
}
