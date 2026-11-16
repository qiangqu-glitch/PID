module.exports=async({openPage,assert,noErrors,until})=>{
 let first=await openPage(),saved;
 try{saved=await first.E(()=>{
  L='en';applyL();document.getElementById('s_mc_enable').value='off';loadTpl(0);
  document.getElementById('s_example').value='flow';loadExampleCSV();useFit();
  setTimeField('i_xv_from',FIT.win.preStart);setTimeField('i_xv_to',FIT.win.respEnd);runCrossValidation();
  document.getElementById('i_val_before').value='1,1\n2,2\n3,3\n4,4\n5,5';document.getElementById('i_val_after').value='1,1\n2,2\n3,3\n4,4\n5,5';
  document.getElementById('s_val_comparable').value='yes';document.getElementById('i_val_context_note').value='<historical>';compareValidationEvidence();
  document.getElementById('s_val_status').value='pass';document.getElementById('s_val_status').dispatchEvent(new Event('change',{bubbles:true}));
  let payload;window.dl_file=(name,text)=>payload=JSON.parse(text);document.getElementById('c_proj_data').checked=true;exportProject();return payload;
 });noErrors(first.logs,'handoff export');}finally{await first.browser.close();}
 assert.equal(saved.engineering.fields.i_val_context_note,'<historical>');assert.equal(saved.identification.validation.independent,false);
 const fresh=await openPage();try{
 await fresh.E(saved=>{L='en';applyL();document.getElementById('s_mc_enable').value='off';window.uiConfirm=(m,cb)=>cb();window.uiAlert=()=>{};window.HANDOFF_DONE=false;const restore=restoreIdentificationArchive;window.restoreIdentificationArchive=a=>{const out=restore(a);HANDOFF_DONE=true;return out;};importProjectFile(new File([JSON.stringify(saved)],'project.json'));},saved);
 await until(fresh.page,()=>window.HANDOFF_DONE);
 const out=await fresh.E(()=>({raw:document.getElementById('i_val_before').value,context:document.getElementById('i_val_context_note').value,metrics:!!validationRecord().metrics,status:validationRecord().status,xv:XV_LAST&&XV_LAST.independent,changes:document.getElementById('projectChangeNote').textContent,html:!!document.querySelector('#projectChangeNote historical')}));
 assert.equal(out.raw,saved.engineering.fields.i_val_before);assert.equal(out.context,'<historical>');assert.equal(out.metrics,true);assert.equal(out.status,'historical');assert.equal(out.xv,false);assert.equal(out.html,false);assert.match(out.changes,/historical records/);noErrors(fresh.logs,'handoff restore');
 }finally{await fresh.browser.close();}
};
