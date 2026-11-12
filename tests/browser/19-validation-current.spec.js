module.exports=async({openPage,assert,noErrors})=>{
 const {browser,E,logs}=await openPage();try{
 const out=await E(()=>{
  loadTpl(0);
  const before=document.getElementById('i_val_before'),after=document.getElementById('i_val_after');
  before.value='1,1\n2,2\n3,3\n4,4\n5,5';after.value=before.value;
  compareValidationEvidence();const initial=!!validationRecord().metrics;
  after.value+='\n6,6';const programmatic=!validationRecord().metrics;
  compareValidationEvidence();before.dispatchEvent(new Event('input',{bubbles:true}));
  const edited=!VALIDATION_METRICS&&!document.getElementById('validationCompare').textContent;
  compareValidationEvidence();VAL_IMPORT_TO='after';valImportText('5,0\n4,1\n3,2\n2,3\n1,4','new.csv');
  const imported=!validationRecord().metrics;
  compareValidationEvidence();document.getElementById('i_val_dt').value=5;
  const time=!validationRecord().metrics;
  compareValidationEvidence();VALIDATION_METRICS={before:{},after:{}};
  const legacy=!validationRecord().metrics;
  const status=document.getElementById('s_val_status');
  status.value='pass';status.dispatchEvent(new Event('change',{bubbles:true}));
  const passed=validationRecord().status==='pass';
  document.getElementById('i_val_kc').value=123;
  const appliedChanged=validationRecord().status==='historical';
  status.value='pass';status.dispatchEvent(new Event('change',{bubbles:true}));calc();
  const recalculated=validationRecord().status==='historical';
  return {initial,programmatic,edited,imported,time,legacy,passed,appliedChanged,recalculated};
 });
 for(const [k,v] of Object.entries(out))assert.equal(v,true,k);noErrors(logs,'validation metrics');
 }finally{await browser.close()}
};
