const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function extract(name){const start=html.indexOf('function '+name+'(');assert.ok(start>=0);let depth=0;for(let i=html.indexOf('{',start);i<html.length;i++){if(html[i]==='{')depth++;if(html[i]==='}'&&--depth===0)return html.slice(start,i+1)}throw Error(name)}
const names=['cleanCSVData','detectCSVDelimiter','parseCSVLine','parseCSVRows','parseCSVNumber','parseTimeValue','median','parseEvidenceSeries','outputTravelMetrics','arrMin','arrMax','evidenceStats'];
const lib=new Function(names.map(extract).join('\n')+';return {evidenceStats,parseEvidenceSeries}')();
// Four physical intervals, not five samples, span four seconds. Total OP travel is 4 points.
let s=lib.evidenceStats('50,0\n50,1\n50,2\n50,3\n50,4',1);
assert.equal(s.durationSeconds,4);assert.equal(s.opTravel,3600);
// Timestamped, nonuniform record: real duration 10 s, travel 10 points, rate 3600 points/hour.
s=lib.evidenceStats('time,pv,op\n0,50,0\n1,50,1\n2,50,2\n3,50,3\n10,50,10',1);
assert.equal(s.durationSeconds,10);assert.equal(s.opTravel,3600);
for(const last of ['2','-1','bad'])assert.equal(lib.evidenceStats('time,pv,op\n0,50,0\n1,50,1\n2,50,2\n3,50,3\n'+last+',50,4',1),null,'invalid time must not become a median-step record');
console.log('Uniform/nonuniform evidence duration and invalid timestamp rejection passed');
// File conversion must reject bad time before changing any input (CSV and XLSX share this path).
const fields={i_val_before:{value:'original'},i_val_dt:{value:1},valImportNote:{}};
const alerts=[];
const importer=new Function('parseEvidenceSeries','document','uiAlert','t',
  "var VAL_IMPORT_TO='before',VAL_IMPORT_INFO;function renderValImportNote(){};function invalidateValidationMetrics(){};"+extract('valImportText')+';return valImportText;')(
  lib.parseEvidenceSeries,{getElementById:id=>fields[id]},m=>alerts.push(m),k=>k);
for(const last of ['2','-1','bad']){
  importer('time,pv,op\n0,50,0\n1,50,1\n2,50,2\n3,50,3\n'+last+',50,4','bad.csv');
  assert.equal(fields.i_val_before.value,'original');
}
assert.equal(alerts.length,3);
importer('time,pv\n0,0\n1,1\n2,2\n3,3\n10,10','pv.csv');
assert.deepEqual(lib.parseEvidenceSeries(fields.i_val_before.value).t,[0,1,2,3,10]);
assert.equal(lib.evidenceStats(fields.i_val_before.value,1).durationSeconds,10);
const regular=lib.evidenceStats('time,pv\n0,0\n2.5,2.5\n5,5\n7.5,7.5\n10,10',1);
const irregular=lib.evidenceStats('time,pv\n0,0\n0.1,0.1\n0.2,0.2\n0.3,0.3\n10,10',1);
assert.equal(regular.uniform,true);assert.equal(irregular.uniform,false);
assert.ok(Math.abs(regular.std-3.5355339059)<1e-8);
assert.ok(Math.abs(irregular.std-3.9412688315)<1e-8);
// Invalid time cannot change a headerless time,PV,OP record into a PV,OP record.
for(const last of ['2','-1','bad']){
 const raw='0,50,0\n1,50,1\n2,50,2\n3,50,3\n'+last+',50,4';
 assert.equal(lib.evidenceStats(raw,1),null);
 fields.i_val_before.value='original';importer(raw,'headerless.csv');
 assert.equal(fields.i_val_before.value,'original');
}
// A malformed first row is data, not an unrecognized header to silently remove.
assert.equal(lib.evidenceStats('bad,50,0\n1,50,1\n2,50,2\n3,50,3\n4,50,4\n5,50,5',1),null);
// A rejected PV row must not hide an invalid or duplicate source timestamp.
for(const time of ['bad','1'])assert.equal(lib.evidenceStats('time,pv,op\n0,50,0\n1,50,1\n'+time+',bad,2\n3,50,3\n4,50,4\n5,50,5',1),null);
// Recognized PV/OP headings take precedence over a monotonic first signal.
assert.deepEqual(lib.parseEvidenceSeries('pv,op,sp\n0,50,60\n1,51,60\n2,52,60\n3,53,60\n4,54,60').cols,{pv:0,op:1,t:-1});
assert.equal(lib.evidenceStats('0,50,0\n1,50,1\n2,50,2\n3,50,3\n10,50,10',1).durationSeconds,10);
