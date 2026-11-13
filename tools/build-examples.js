#!/usr/bin/env node
// Deterministic teaching artifacts. No application engine is used to create the data/oracles.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.join(__dirname,'..'),DIR=path.join(ROOT,'examples');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function dataset(c,external=false){
 const m=c.truth,d=c.data,H=(d.samples-1)*d.dt,dt=Math.min(d.dt,m.theta>0?m.theta/8:d.dt),N=Math.ceil(H/dt),h=H/N;
 const f=t=>{
  if(t<0)return 0;if(m.model==='ipdt')return m.K*t;
  if(m.model==='sopdt')return m.K*(Math.abs(m.T-m.T2)<1e-9?1-(1+t/m.T)*Math.exp(-t/m.T):1-(m.T*Math.exp(-t/m.T)-m.T2*Math.exp(-t/m.T2))/(m.T-m.T2));
  return m.K*(1-Math.exp(-t/m.T));
 };
 const rows=['time,pv,op,sp,mode,valve,disturbance'];let valve=50,x=0,states=[0];
 for(let i=0;i<=N;i++){
  const t=i*h,active=t>=d.stepAt&&(!d.returnAt||t<d.returnAt);
  let op=50+(active?d.amplitude:0),pv=50+d.amplitude*f(t-d.stepAt-m.theta),load=0;
  if(d.returnAt)pv-=d.amplitude*f(t-d.returnAt-m.theta);
  if(d.diagnosis){
   op=50+6*Math.sin(2*Math.PI*t/100);
   if(external)valve=op;else if(Math.abs(op-valve)>3)valve=op-Math.sign(op-valve);
   load=external?3*Math.sin(2*Math.PI*t/100+1):0;
   const k=Math.max(0,(t-m.theta)/h),a=Math.floor(k),frac=k-a;
   pv=50+(states[a]||0)*(1-frac)+(states[a+1]===undefined?(states[a]||0):states[a+1])*frac;
   x=m.K*(valve-50+load)+(x-m.K*(valve-50+load))*Math.exp(-h/m.T);states.push(x);
  }else valve=op;
  rows.push([t,pv,op,50,'MAN',valve,load].map(v=>typeof v==='number'?Number(v.toFixed(6)):v).join(','));
 }
 return rows.join('\n')+'\n';
}
function buildFiles(cases){
 const files={};const headings={zh:['机理与适用范围','实际操作','常见误填','预期结果与边界'],en:['Mechanism and scope','Procedure','Error exercise','Expected result and limits']};
 const block=(c,lang)=>{
  const labels=headings[lang],zh=lang==='zh',name=c.id;
  const inputs=Object.entries(c.state).filter(([k])=>!['mm','n','opl'].includes(k)).map(([k,v])=>'<tr><td><code>'+esc(k)+'</code></td><td>'+esc(v)+'</td></tr>').join('');
  const expected=Object.entries(c.expected).map(([k,v])=>'<tr><td>'+k+'</td><td>'+v.toPrecision(9)+'</td></tr>').join('');
  return '<article id="'+lang+'-'+name+'" lang="'+lang+'"><h2>'+esc(c.title[lang])+'</h2><p><strong>'+(zh?'合成教学案例，未经真实装置验证。':'Synthetic teaching case; not validated on a real plant.')+'</strong></p>'+
   '<p><a href="../index.html#'+encodeURIComponent(JSON.stringify(c.state))+'">'+(zh?'加载模型':'Load model')+'</a> · <a download href="'+name+'.project.json">'+(zh?'项目 JSON':'Project JSON')+'</a> · <a download href="'+name+'.csv">CSV</a> · <a href="'+name+'.report.'+lang+'.md">'+(zh?'中文预期报告':'English expected report')+'</a></p>'+
   '<h3>'+labels[0]+'</h3><p>'+esc(c.mechanism[lang])+'</p><h3>'+labels[1]+'</h3><p>'+esc(c.action[lang])+'</p><p>'+(zh?'JSON字段名对应手册与程序状态；项目从步骤⑤导入。下表工具箱字段须单独填写，不会由项目自动加载。CSV是独立的开环合成记录，不会随项目加载，也不是所示PID的闭环响应。':'JSON field names match calculator state; import the project in step 5. Enter toolbox fields separately: projects do not automatically load them. CSV is a separate synthetic open-loop record, not automatically loaded and not a closed-loop response of the proposed PID.')+'</p>'+
   (c.toolkit?'<table><caption>'+(zh?'工具箱字段（单独填写）':'Toolbox entries (manual)')+'</caption><tr><th>ID</th><th>Value</th></tr>'+Object.entries(c.toolkit).map(([k,v])=>'<tr><td><code>'+esc(k)+'</code></td><td>'+esc(v)+'</td></tr>').join('')+'</table>':'')+
   '<details><summary>'+(zh?'完整项目字段与单位':'Full project fields and units')+'</summary><p>'+(zh?'tu=s：所有时间参数为秒；Ki为每秒；OP/PV为量程百分点。表中lam为自定义设计λ，tau为过程纯滞后，scan为控制周期。':'tu=s: time parameters are seconds, process Ki is per second, OP/PV are span percentage points. lam is design lambda, tau is pure process delay, scan is controller period.')+'</p><table><tr><th>State key</th><th>Value</th></tr>'+inputs+'</table></details>'+
   '<h3>'+labels[2]+'</h3><p>'+esc(c.mistake[lang])+'</p><h3>'+labels[3]+'</h3><p>'+(zh?'以下仅为 Lambda 候选的解析计算值，不保证它是自动推荐赢家。报告应记录实际选择的方法；未验证项保持“待验证”。':'These are analytic Lambda-candidate values, not a promise that it wins automatic recommendation. Record the selected method in your report; keep unverified items pending.')+'</p><table><tr><th>ISA parameter</th><th>Value (seconds)</th></tr>'+expected+'</table>'+
   (c.data.diagnosis?'<p><a download href="'+name+'-external-load.csv">'+(zh?'对照：外部周期负荷数据':'Control: periodic external load data')+'</a></p>':'')+
   '<p>'+(zh?'核对：模型与输入基准 → 工况与模式 → 控制周期 → 输出/库存余量 → 同条件对比 → 实际控制块手册 → 原参数与回退记录。任何一项缺失都不能记为已完成现场验证。':'Review model and input bases, operating regime/modes, execution period, output/inventory headroom, comparable tests, actual block manual, and as-found/rollback records. Missing evidence must not be recorded as completed field validation.')+'</p></article>';
 };
 for(const c of cases){
  files[c.id+'.csv']=dataset(c);
  if(c.data.diagnosis)files[c.id+'-external-load.csv']=dataset(c,true);
  files[c.id+'.project.json']=JSON.stringify({format:'pid-tuning-project',version:1,current:c.state,report:{plant:'SYNTHETIC / NOT FIELD VALIDATED',tag:'SYN-'+c.id,eng:'',date:''},history:[],evidence:'synthetic',expected:c.expected},null,2)+'\n';
  for(const lang of ['zh','en']){
   const zh=lang==='zh';
   files[c.id+'.report.'+lang+'.md']=['# '+c.title[lang],'',zh?'证据：合成数据；未经装置或厂家控制块验证。':'Evidence: synthetic; no plant or vendor-block validation.','',c.mechanism[lang],'',c.action[lang],'',zh?'## Lambda / ISA 预期值（秒）':'## Lambda / ISA expected values (seconds)','',...Object.entries(c.expected).map(([k,v])=>`- ${k}: ${v.toPrecision(12)}`),'',zh?'## 输入与原参数':'## Inputs and as-found','', 'Project: '+c.id+'.project.json; CSV: '+c.id+'.csv','',zh?'原参数、厂家核实、现场验证及批准：待填写。':'As-found, vendor verification, field observations and approval: pending.','',c.mistake[lang],'',zh?'参数仅用于教学，不能作为现场下装批准。':'Teaching settings are not plant download approval.',''].join('\n');
  }
  files[c.id+'.report.md']=['# '+c.title.zh+' / '+c.title.en,'','证据 / Evidence: synthetic; no plant or vendor-block validation.','',c.mechanism.zh,'',c.mechanism.en,'',c.action.zh,'',c.action.en,'','## Lambda / ISA expected values','',...Object.entries(c.expected).map(([k,v])=>`- ${k}: ${v.toPrecision(12)}`),'','## 输入与原参数 / Inputs and as-found','', 'Project: '+c.id+'.project.json; separate open-loop data: '+c.id+'.csv','', '原参数、厂家块核实、现场验证及批准：待填写。 / As-found, vendor verification, field observations and approval: pending.','',c.mistake.zh,'',c.mistake.en,'','参数仅用于教学，不能直接作为现场下装批准。 / Teaching settings are not plant download approval.',''].join('\n');
 }
 files['index.html']='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>煤气化与 IGCC 案例 / Gasification and IGCC cases</title><style>body{max-width:1000px;margin:auto;padding:20px;font:16px/1.7 system-ui;color:#263238;background:#f4f6f8}article,header{background:white;padding:22px;margin:18px 0;border:1px solid #ccd6dd;border-radius:8px}table{border-collapse:collapse;width:100%;overflow-wrap:anywhere}td,th{padding:6px;border:1px solid #ccd6dd;text-align:left}a{color:#155aa0}h2{font-size:1.4rem}code{font-size:.9em}summary{cursor:pointer} @media print{details{display:block}}</style><header><h1>煤气化与 IGCC 教学案例 / Engineering cases</h1><p>12 个可复现场景 / 12 reproducible scenarios · <a href="#zh">中文</a> · <a href="#en">English</a> · <a href="../help.html">Help</a></p><p>全部数据是合成数据，不是实际装置或推荐工艺参数。All data are synthetic, not plant records or recommended process ratios.</p></header>'+['zh','en'].map(lang=>'<section id="'+lang+'" lang="'+lang+'"><nav><ol>'+cases.map(c=>'<li><a href="#'+lang+'-'+c.id+'">'+esc(c.title[lang])+'</a></li>').join('')+'</ol></nav>'+cases.map(c=>block(c,lang)).join('')+'</section>').join('')+'</html>\n';
 const page=files['index.html'];
 files['index.en.html']=page.slice(0,page.indexOf('<header>')).replace('lang="zh-CN"','lang="en"').replace(/<title>.*?<\/title>/,'<title>Gasification and IGCC cases</title>')+'<header><h1>Gasification and IGCC teaching cases</h1><p>12 synthetic scenarios. No plant validation. <a href="../help.en.html">Help</a></p></header><section lang="en">'+cases.map(c=>block(c,'en')).join('')+'</section></html>\n';
 return files;
}
function write(){const cases=JSON.parse(fs.readFileSync(path.join(DIR,'cases.json'),'utf8')),files=buildFiles(cases);for(const [name,body] of Object.entries(files))fs.writeFileSync(path.join(DIR,name),body);console.log(`${cases.length} synthetic cases, ${Object.keys(files).length} artifacts generated`);}
module.exports={buildFiles,dataset};if(require.main===module)write();
