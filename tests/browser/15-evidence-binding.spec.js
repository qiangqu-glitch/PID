// Evidence must belong to the current applied model/data, not the last tool used.
module.exports=async({openPage,assert,noErrors})=>{
 const {browser,E,logs}=await openPage();try{
 const out=await E(()=>{
  L='en';applyL();document.getElementById('s_mc_enable').value='off';
  document.getElementById('s_example').value='flow';loadExampleCSV();
  if(!FIT||!FIT.useAllowed)throw Error('flow fixture must be identifiable');useFit();buildReport();
  const linked=!!currentFit()&&document.getElementById('reportView').textContent.includes(t('rep_fit'));
  document.getElementById('i_T').value=pf('i_T')*1.5;calc();buildReport();
  const changed=!currentFit()&&!document.getElementById('reportView').textContent.includes(t('rep_fit'))&&currentBadActorEntry().fitScore===null;
  useFit();const applied=!!currentFit();
  FIT=Object.assign({},FIT);const newData=!currentFit();
  document.getElementById('i_diag_pv').value=Array.from({length:400},(_,i)=>50+Math.sin(i/8)).join('\n');
  document.getElementById('c_diag_link').checked=false;diagnoseTrend();const unlinked=!currentDiag()&&currentBadActorEntry().diag===null;
  document.getElementById('c_diag_link').checked=true;diagnoseTrend();const confirmed=!!currentDiag();
  document.getElementById('i_diag_pv').value+='\n50';const editedData=!currentDiag();
  diagnoseTrend();const rechecked=!!currentDiag();
  document.getElementById('i_diag_dt').dispatchEvent(new Event('input',{bubbles:true}));toggleLang();
  const editedUI=!DIAG&&!document.getElementById('c_diag_link').checked;toggleLang();loadTpl(0);const newLoop=!currentDiag()&&!document.getElementById('c_diag_link').checked;
  const note=document.getElementById('T_freq_approx').textContent;buildReport();
  return {linked,changed,applied,newData,unlinked,confirmed,editedData,rechecked,editedUI,newLoop,note,report:document.getElementById('reportView').textContent};
 });
 for(const k of ['linked','changed','applied','newData','unlinked','confirmed','editedData','rechecked','editedUI','newLoop'])assert.equal(out[k],true,k);
 assert.match(out.note,/separate discrete check/);assert.match(out.report,/separate discrete check/);noErrors(logs,'evidence binding');
 }finally{await browser.close()}
};
