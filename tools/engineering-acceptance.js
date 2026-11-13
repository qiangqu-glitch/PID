// Run the agreed 30 software tasks with shared regression evidence. No new dependencies.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.join(__dirname,'..'),dir=path.join(root,'docs/acceptance');
const manifest=require('../docs/acceptance/taskset.json');
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
async function run(){
 if(process.argv.includes('--verify')){
  const saved=JSON.parse(fs.readFileSync(path.join(dir,'latest.json'),'utf8'));
  const entries=Object.entries(saved.sourceSha256||{});
  const current=entries.length>0&&entries.some(([f])=>f==='index.html')&&entries.every(([f,h])=>{
   const resolved=path.resolve(root,f);
   return resolved.startsWith(root+path.sep)&&fs.existsSync(resolved)&&sha(f)===h;
  });
  console.log(current?'Recorded sources still match':'Recorded evidence is stale or incomplete');
  if(!current||!saved.tasksetThresholdMet)process.exitCode=1;
  return;
 }

 if(manifest.tasks.length!==30||new Set(manifest.tasks.map(x=>x.id)).size!==30)throw Error('Expected 30 unique task IDs');
 const evidence=[...new Set(manifest.tasks.flatMap(x=>x.evidence))].sort();
 for(const file of evidence)if(!/^tests\/(?:browser\/)?[\w.-]+\.(?:test|spec)\.js$/.test(file)||!fs.existsSync(path.join(root,file)))throw Error('Invalid evidence path '+file);
 const sources=['index.html','help.html','help.en.html','tools/build-examples.js','tools/build-offline.js','tools/engineering-acceptance.js','docs/acceptance/taskset.json',...evidence];
 const hashes=Object.fromEntries(sources.map(f=>[f,sha(f)]));
 const started=new Date().toISOString(),groups={};
 console.log('Running all unit regressions');
 const unitFiles=fs.readdirSync(path.join(root,'tests')).filter(f=>f.endsWith('.test.js')).sort().map(f=>'tests/'+f);
 const unit=cp.spawnSync(process.execPath,['--test',...unitFiles],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
 const unitPassed=unit.status===0&&!/\bskipped [1-9]/.test(unit.stdout||'');
 for(const file of evidence.filter(f=>f.endsWith('.test.js')))groups[file]={status:unitPassed?'passed':'failed',method:'full node regression run'};
 const units={status:unitPassed?'passed':'failed',files:unitFiles.length,exitCode:unit.status,summary:(unit.stdout||'').split('\n').filter(x=>/ℹ (tests|pass|fail|skipped|duration)/.test(x))};
 console.log('Unit regressions: '+units.status);
 const h=require('../tests/browser/helper');
 for(const file of evidence.filter(f=>f.endsWith('.spec.js'))){
  const start=Date.now();
  if(!h.pw){groups[file]={status:'blocked',reason:'Playwright unavailable'};continue;}
  try{await require(path.join(root,file))(h);groups[file]={status:'passed',seconds:+((Date.now()-start)/1000).toFixed(2)};}
  catch(e){groups[file]={status:'failed',reason:String(e.message).slice(0,1200)};}
  console.log(file+': '+groups[file].status);
 }
 const unchanged=sources.every(file=>sha(file)===hashes[file]);
 const tasks=manifest.tasks.map(t=>({...t,status:unchanged&&t.evidence.every(file=>groups[file].status==='passed')?'passed':'failed'}));
 const passed=tasks.filter(t=>t.status==='passed').length,hardGatesPassed=tasks.filter(t=>t.hardGate).every(t=>t.status==='passed');
 const result={started,finished:new Date().toISOString(),gitHead:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),scope:manifest.scope,
  sourceUnchangedDuringRun:unchanged,sourceSha256:hashes,units,evidence:groups,tasks,passed,total:30,hardGatesPassed,
  tasksetThresholdMet:passed>=manifest.minimumPassed&&hardGatesPassed&&unitPassed&&unchanged,
  vendorBlockVerification:'pending: applicable block/version manuals and traceable review required',
  fieldValidation:'pending: actual tag, operating regime, applied parameters, observations and site sign-off required'};
 fs.writeFileSync(path.join(dir,'latest.json'),JSON.stringify(result,null,2)+'\n');
 const md=['# 约定的 30 项软件任务验收','',`运行时间：${result.started} 至 ${result.finished}`,`源代码基准：${result.gitHead}；每个证据文件的 SHA-256 见 latest.json。`,'',manifest.scope,'',`通过 ${passed}/30；关键硬门槛：${hardGatesPassed?'通过':'未通过'}；约定任务阈值：${result.tasksetThresholdMet?'满足':'未满足'}。`,'',
 '任务共享回归文件；一份文件失败时，依赖该文件的任务均记为失败。通过意味着列出的自动化断言通过，不等于所有可能输入均正确。','',
 '|任务|验收内容|结果|关键门槛|证据|','|---|---|---|---|---|',...tasks.map(t=>`|${t.id}|${t.task}|${t.status}|${t.hardGate?'是':'否'}|${t.evidence.map(f=>`[${path.basename(f)}](../../${f})`).join('、')}|`),'',
 '厂家控制块核实：待完成。需要实际块名称、软件版本、适用手册及对滤波、跟踪和执行顺序的核对记录。',
 '现场验证：待完成。需要实际位号、工况、实际应用参数、同条件前后数据、原参数及回退观察记录和现场确认。',
 '不能把软件回归通过数解释成商业软件整体能力百分比，也不能把它当作现场下装批准。',
 '', '重跑：设置本地浏览器测试地址后运行 `node tools/engineering-acceptance.js`。没有浏览器或测试失败不会被当作通过。',''];
 fs.writeFileSync(path.join(dir,'latest.md'),md.join('\n'));
 console.log(`${passed}/30 tasks; hard gates ${hardGatesPassed?'passed':'failed'}`);
 if(!result.tasksetThresholdMet)process.exitCode=1;
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
