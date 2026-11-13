const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const {sourceFiles,snapshotMatches}=require('../tools/engineering-acceptance');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'pid-evidence-'));
function put(file,text){fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});fs.writeFileSync(path.join(root,file),text);}
try{
 cp.execFileSync('git',['init','-q'],{cwd:root});
 const fixtures=['index.html','package.json','tests/browser/helper.js','tests/lib/reference.js','examples/cases.json','dist/index-offline.html','docs/acceptance/taskset.json'];
 for(const file of fixtures)put(file,'original');
 cp.execFileSync('git',['add','.'],{cwd:root});
 const recorded={sourceSha256:Object.fromEntries(sourceFiles(root).map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')]))};
 assert.equal(snapshotMatches(recorded,root),true);
 for(const file of fixtures){
  put(file,'changed');assert.equal(snapshotMatches(recorded,root),false,file+' content change');
  put(file,'original');assert.equal(snapshotMatches(recorded,root),true);
 }
 put('tests/lib/new-reference.js','new');assert.equal(snapshotMatches(recorded,root),false,'new dependency invalidates evidence');
 fs.unlinkSync(path.join(root,'tests/lib/new-reference.js'));
 fs.unlinkSync(path.join(root,'tests/browser/helper.js'));assert.equal(snapshotMatches(recorded,root),false,'deleted dependency invalidates evidence');
 put('tests/browser/helper.js','original');assert.equal(snapshotMatches(recorded,root),true);
 put('docs/acceptance/latest.json','output is not an input');assert.equal(snapshotMatches(recorded,root),true,'report must not hash itself');
 const incomplete={sourceSha256:{'index.html':recorded.sourceSha256['index.html']}};
 assert.equal(snapshotMatches(incomplete,root),false,'old partial snapshots must not count as current evidence');
}finally{fs.rmSync(root,{recursive:true,force:true});}
