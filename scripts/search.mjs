// Derive the first screen with the same matching and counting logic used on
// the page. Only source data from this offline build is read.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {deepStrictEqual} from 'node:assert';
import {filterRows,workCounts} from '../web/model.mjs';
import {columns,unpack} from '../web/directory.mjs';

const dir=process.argv[2];
const read=path=>JSON.parse(readFileSync(join(dir,path),'utf8'));
const config=read('config.json');
const {records}=read('search.json');
const packed={values:[],dictionaries:[]};
for(const key of columns){
  const values=records.map(r=>r[key]);
  const dictionary=[],positions=new Map();
  const ids=values.map(value=>{
    const entry=JSON.stringify(value);
    if(!positions.has(entry)){
      positions.set(entry,dictionary.length);
      dictionary.push(value);
    }
    return positions.get(entry);
  });
  const smaller=JSON.stringify([ids,dictionary]).length<JSON.stringify(values).length;
  packed.values.push(smaller?ids:values);
  packed.dictionaries.push(smaller?dictionary:null);
}
const payload=JSON.stringify(packed);
deepStrictEqual(unpack(JSON.parse(payload),records.length),records);
const file='search-'+createHash('sha256').update(payload).digest('hex').slice(0,20)+'.json';
writeFileSync(join(dir,file),payload);
// The browser can skip decoding the full catalogue for complete numbers.
// Only enable that shortcut when it gives the same matches as filterRows.
const numbers=records.map(r=>r.id.replace(/\D/g,''));
let numberFile;
if(numbers.every(n=>/^\d{10}$/.test(n)) && new Set(numbers).size===numbers.length){
  const groups=new Map();
  records.forEach(({chunk},i)=>{
    if(!groups.has(chunk))groups.set(chunk,[]);
    groups.get(chunk).push(numbers[i]);
  });
  const data=JSON.stringify([...groups]);
  numberFile='numbers-'+createHash('sha256').update(data).digest('hex').slice(0,20)+'.json';
  writeFileSync(join(dir,numberFile),data);
}
const choices={};
for(const key of ['community','province','kind','programs']){
  choices[key]=[...new Set(records.flatMap(r=>r[key]).filter(Boolean))];
}
const initial=filterRows(records,{query:config.default_query,province:config.default_province});
process.stdout.write(JSON.stringify({file,numberFile,choices,count:records.length,total:initial.length,
  counts:[...workCounts(initial)],ids:initial.slice(0,config.page_size).map(r=>r.id)}));
