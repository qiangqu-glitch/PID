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
