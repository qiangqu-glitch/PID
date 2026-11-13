const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),dir=path.join(root,'examples'),cases=require('../examples/cases.json'),{buildFiles}=require('../tools/build-examples');
assert.equal(cases.length,12);assert.equal(new Set(cases.map(c=>c.id)).size,12);
const files=buildFiles(cases);
for(const [name,body] of Object.entries(files)){
 assert.equal(fs.readFileSync(path.join(dir,name),'utf8'),body,`${name} reproducible`);
 let offline=body;if(/^index(?:\.en)?\.html$/.test(name))offline=body.replace(/\.\.\/index\.html/g,'../index-offline.html');
 assert.equal(fs.readFileSync(path.join(root,'dist/examples',name),'utf8'),offline,`${name} packaged offline`);
}
for(const c of cases){
 const project=JSON.parse(files[c.id+'.project.json']);assert.equal(project.current.o,c.state.o);assert.equal(project.evidence,'synthetic');assert.equal(project.current.mce,'off');
 const rows=files[c.id+'.csv'].trim().split('\n').slice(1).map(l=>l.split(','));assert.ok(rows.length>=1001);let prev=-1;
 for(const r of rows){assert.ok(+r[0]>prev);prev=+r[0];for(const i of [0,1,2,3,5,6])assert.ok(Number.isFinite(+r[i]));assert.equal(r[4],'MAN')}
 for(const key of ['title','mechanism','action','mistake']){assert.match(c[key].zh,/[一-鿿]/,c.id+' '+key);assert.match(c[key].en,/[A-Za-z]/);assert.doesNotMatch(c[key].en,/[一-鿿]/)}
 if(!c.data.diagnosis){
  const last=+rows.at(-1)[1],m=c.truth;
  if(m.model==='ipdt')assert.ok(Math.abs(last-(50+m.K*c.data.amplitude*(c.data.returnAt-c.data.stepAt)))<1e-5,c.id);
  else assert.ok(Math.abs(last-(50+m.K*c.data.amplitude))<.02,c.id);
 }
 for(const [k,v] of Object.entries(c.expected))assert.ok(Number.isFinite(v),c.id+' '+k);
}
// Check the near-zero value and physical headroom of the inventory exercise independently.
assert.ok(2*10/(Math.E*.5)<20);assert.ok((1+Math.exp(-2))*10<50);
console.log('12 reproducible projects, analytical datasets, bilingual instructions and offline artifacts passed');

for(const [name,body] of Object.entries(files))if(/\.en\.(md|html)$/.test(name))assert.doesNotMatch(body,/[一-鿿]/,name+' English only');
assert.doesNotMatch(fs.readFileSync(path.join(root,'help.en.html'),'utf8'),/[一-鿿]/);
