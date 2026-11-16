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
 return {provenance,template,mismatch};
 });for(const [k,v]of Object.entries(out))assert.equal(v,true,k);noErrors(logs,'engineering workflow enhancements');
 }finally{await browser.close();}
};
