module.exports=async({openPage,assert,until,noErrors})=>{
 const {browser,page,E,logs}=await openPage();
 try{
 const comparison=await E(()=>{
  const el=id=>document.getElementById(id);
  el('s_mc_enable').value='off';loadTpl(0);
  const empty=el('i_val_kc').value===''&&el('i_val_ti').value==='';
  const clean=el('handoffComparison').querySelector('tbody tr td:last-child').textContent==='—';
  el('i_val_kc').value='123';el('i_val_kc').dispatchEvent(new Event('input',{bubbles:true}));
  const updated=el('handoffComparison').querySelector('tbody tr td:last-child').textContent==='123.00';
  buildReport();
  const reported=el('reportView').textContent.includes(t('handoff_compare'));
  el('s_csv_test').value='routine';parseCSV(routineExampleCSV());runCSVFit();
  return {empty,clean,updated,reported};
 });
 for(const [key,value] of Object.entries(comparison))assert.equal(value,true,key);
 await until(page,()=>FIT&&FIT.testMode==='routine');
 await E(()=>{
  // Edit the draft OP mapping. The completed fit still owns the original signal selection.
  document.getElementById('s_csv_op').value='-1';
  runRoutineSegments();
 });
 await until(page,()=>FIT&&FIT.experiment&&FIT.experiment.routineSegments);
 const result=await E(()=>{
  const rows=FIT.experiment.routineSegments;
  return {rows,shown:document.querySelectorAll('#routineSegmentResult li').length,
    heldOut:assessIdentificationEvidence(FIT).heldOutPassed,
    changedSign:routineSegmentVerdict([{eligible:true,model:'fopdt',K:1},{eligible:true,model:'fopdt',K:-1}])};
 });
 assert.equal(result.rows.length,2);
 assert.ok(result.rows[0].to<result.rows[1].from);
 assert.ok(result.rows.every(row=>row.n>=50&&Number.isFinite(row.K)),JSON.stringify(result.rows));
 assert.equal(result.shown,2);
 assert.equal(result.heldOut,false);
 assert.equal(result.changedSign,'rt_segments_review');
 noErrors(logs,'handoff and routine segments');
 }finally{await browser.close();}
};
