module.exports=async({openPage,assert,noErrors})=>{
 const {browser,E,logs}=await openPage();try{
 const out=await E(()=>{
 L='en';applyL();document.getElementById('s_mc_enable').value='off';loadTpl(0);
 const set=(id,v)=>document.getElementById(id).value=v;
 set('s_example','flow');loadExampleCSV();set('s_csv_sourcekind','compressed');set('i_csv_timezone','UTC+08:00');set('i_csv_source_notes','<source>');runCSVFit();useFit();
 const frozen=identificationArchive();set('s_csv_sourcekind','raw');buildReport();
 const provenance=frozen.settings.s_csv_sourcekind==='compressed'&&fitProvenanceText().includes('Historian-compressed')&&document.getElementById('reportView').textContent.includes('<source>')&&!document.getElementById('reportView').querySelector('source');
 set('i_mapping_name','same-format');saveMappingTemplate();uiModalClose();set('s_csv_pv','2');loadMappingTemplate();uiModalClose();const template=document.getElementById('s_csv_pv').value==='1';
 CSV_RAW.headers[1]='other';set('s_csv_pv','2');loadMappingTemplate();uiModalClose();const mismatch=document.getElementById('s_csv_pv').value==='2';
 set('s_td_obj','fopdt');set('i_td_k',2);set('i_td_T',20);set('i_td_tau',3);set('i_td_noise',.1);set('i_td_dpv',10);set('i_td_dop',10);document.getElementById('c_td_work').checked=true;set('i_td_op0',99);set('i_td_oplo',0);set('i_td_ophi',100);set('i_td_pv0',50);set('i_td_pvlo',0);set('i_td_pvhi',100);set('i_td_rate',.1);renderTestDesign();
 const headroom=document.getElementById('tdBox').textContent.includes('ΔOP = 1.00 %');
 set('i_td_op0',100);renderTestDesign();const blocked=!!document.querySelector('#tdBox .eb');
 set('i_val_before','1,1\n2,2\n3,3\n4,4\n5,5');set('i_val_after','1,1\n1.5,2\n2,3\n2.5,4\n3,5');set('i_val_dt',1);set('s_val_comparable','unknown');compareValidationEvidence();
 const conditional=!VALIDATION_METRICS.comparable&&[...document.querySelectorAll('#validationCompare tbody tr')].every(r=>r.cells[3].textContent==='—');
 set('s_val_comparable','yes');compareValidationEvidence();const confirmed=VALIDATION_METRICS.comparable&&document.querySelector('#validationCompare tbody tr').cells[3].textContent!=='—';
 document.getElementById('s_val_comparable').dispatchEvent(new Event('change',{bubbles:true}));const invalidated=!VALIDATION_METRICS;
 loadTpl(0);document.getElementById('c_goal_enable').checked=true;set('i_goal_peak',0);engineeringGoalsChanged();const goalsReject=getRecommendation().manual===true;
 set('i_goal_peak',100000);engineeringGoalsChanged();const goalsPass=!getRecommendation().manual&&engineeringGoalResult(getRecommendation().key==='simc'?'s':'l').ok;
 const session=engineeringArchive(false);const goalSaved=session.fields.c_goal_enable===true&&session.fields.i_goal_peak==='100000'&&!('i_val_before' in session.fields);
 document.getElementById('c_goal_enable').checked=false;
 const qualityRows=['time,pv,op,quality'];for(let i=0;i<20;i++)qualityRows.push(i+','+(50+i/10)+',50,'+(i===5?'BAD':'GOOD'));
 parseCSV(qualityRows.join('\n'));if(!document.getElementById('uiModal').hidden)uiModalClose();set('s_csv_quality','3');set('i_csv_quality_codes','');const missingQuality=mappedCSVData().quality.blocked;
 set('i_csv_quality_codes','good');const clean=mappedCSVData();const quality=clean.length===19&&clean.quality.qualityFiltered===1&&CSV_RAW.rows.length===20;
 set('s_csv_quality','1');const qualityCollision=mappedCSVData().quality.blocked;
 document.getElementById('c_goal_enable').checked=true;set('i_goal_peak',100000);const linked=stateObject();document.getElementById('c_goal_enable').checked=false;applyStateObject(linked);const sharedGoal=document.getElementById('c_goal_enable').checked&&document.getElementById('i_goal_peak').value==='100000';
 const legacy={...linked};delete legacy.goals;applyStateObject(legacy);const legacyGoal=!document.getElementById('c_goal_enable').checked;
 document.getElementById('c_goal_enable').checked=true;set('i_goal_peak',-1);const invalidGoal=stateObject();applyStateObject(invalidGoal);const invalidGoalPreserved=engineeringGoalResult('l').invalid;
 document.getElementById('c_goal_enable').checked=false;loadTpl(0);set('s_example','flow');loadExampleCSV();const oldArchive=identificationArchive();for(const id of ['s_csv_sourcekind','i_csv_timezone','i_csv_source_notes','s_csv_quality','i_csv_quality_codes'])delete oldArchive.settings[id];set('s_csv_sourcekind','raw');set('i_csv_timezone','unrelated');set('i_csv_source_notes','unrelated');restoreIdentificationArchive(oldArchive);const legacyProvenance=document.getElementById('s_csv_sourcekind').value==='unknown'&&document.getElementById('i_csv_source_notes').value===''&&document.getElementById('i_csv_timezone').value==='';
 return {provenance,template,mismatch,headroom,blocked,conditional,confirmed,invalidated,goalsReject,goalsPass,goalSaved,missingQuality,quality,qualityCollision,sharedGoal,legacyGoal,invalidGoalPreserved,legacyProvenance};
 });for(const [k,v]of Object.entries(out))assert.equal(v,true,k);noErrors(logs,'engineering workflow enhancements');
 }finally{await browser.close();}
};
