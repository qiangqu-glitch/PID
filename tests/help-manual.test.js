const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),h=fs.readFileSync(path.join(root,'help.html'),'utf8');
const ids=[...h.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids.length,new Set(ids).size,'unique help anchors');
for(const m of h.matchAll(/href="#([^"]+)"/g))assert.ok(ids.includes(m[1]),`broken anchor ${m[1]}`);
for(let n=1;n<=14;n++){assert.ok(ids.includes('s'+n),`Chinese ${n}`);assert.ok(ids.includes('en-'+n),`English ${n}`)}
const en=h.slice(h.indexOf('<section lang="en"'),h.indexOf('</section>',h.indexOf('<section lang="en"')));
assert.doesNotMatch(en,/[一-鿿]/,'English must stand alone');assert.ok(en.split(/\s+/).length>2500,'full manual, not a summary');
assert.doesNotMatch(h,/任何 PI.*只会振荡|真值有 95% 把握|τ 已经包含这些效应/);
assert.match(en,/lambda below theta can still be stable/);assert.match(en,/disturbance preview/);assert.match(en,/repeated-experiment/);
const app=fs.readFileSync(path.join(root,'index.html'),'utf8'),match=app.match(/var FIELD_HELP_IDS=(\[[^;]+\]);/),fields=JSON.parse(match[1]);
assert.ok(fields.length>=36);
for(const id of fields){assert.ok(app.includes('id="'+id+'"'),id);assert.ok(h.includes('<code>'+id+'</code>'),id)}
assert.equal(fs.readFileSync(path.join(root,'dist/help.html'),'utf8'),h.replace(/href="index\.html"/g,'href="index-offline.html"'),'offline manual sync');
console.log('Bilingual manual chapters, anchors, field coverage and offline copy passed');
