const path=require('node:path'),cases=require('../../examples/cases.json');
module.exports=async({openPage,assert,noErrors})=>{
 const {browser,page,E,logs}=await openPage();try{
 for(const lang of ['zh','en'])for(const c of cases){
  await E(lang=>{L=lang;applyL();setStep('5');},lang);
  await page.setInputFiles('#projFile',path.join(__dirname,'../../examples',c.id+'.project.json'));
  await page.waitForFunction(()=>!document.getElementById('uiModal').hidden);
  await page.locator('#uiModalOk').click();
  const result=await E(({expected,toolkit,id})=>{
   const actual=R&&{lKc:R.lKc,lTi:R.lTi,lTd:R.lTd};buildReport();
   for(const [k,v] of Object.entries(toolkit||{})){const el=document.getElementById(k);if(!el)throw Error('missing field '+k);el.value=v;}
   let extra=true;
   if(id.startsWith('06-')){calcCasc();const rows=document.querySelectorAll('#cascResult tbody tr');extra=rows.length>=2&&Math.abs(parseFloat(rows[0].cells[1].textContent)-5)<.001&&Math.abs(parseFloat(rows[1].cells[1].textContent)-200/52)<.001;}
   if(id.startsWith('07-')){calcFF();extra=/-0\.5000/.test(document.getElementById('ffResult').textContent);}
   if(id.startsWith('08-')){calcRatio();extra=/60/.test(document.getElementById('ratioResult').textContent);}
   if(id.startsWith('10-')){document.getElementById('s_mm_ctrl').value='pi';runRobustDesign();extra=!!MM_LAST&&MM_LAST.rows.length>=3&&MM_LAST.rows.every(r=>r.rob.Ms<=1.405);}
   if(id.startsWith('12-')){const pb=dcsFromIsa(R.lKc,R.lTi,0,dcsProfile('pbmin')),rpm=dcsFromIsa(R.lKc,R.lTi,0,dcsProfile('rpm'));extra=Math.abs(pb.P-30.75)<1e-8&&pb.I===2&&rpm.I===.5;}
   return {actual,extra,report:document.getElementById('reportView').textContent};
  },c);
  assert.ok(result.actual,c.id);for(const [k,v]of Object.entries(c.expected))assert.ok(Math.abs(result.actual[k]-v)<1e-7*Math.max(1,Math.abs(v)),`${lang} ${c.id} ${k}: ${result.actual[k]} vs ${v}`);
  assert.equal(result.extra,true,c.id+' toolbox');assert.doesNotMatch(result.report,/NaN|undefined/);assert.match(result.report,/SYNTHETIC/);
 }
 noErrors(logs,'engineering cases');
 }finally{await browser.close()}
};
