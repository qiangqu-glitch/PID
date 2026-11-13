const path=require('node:path');
module.exports=async({openPage,assert,noErrors,until})=>{
 const {browser,page,E,logs}=await openPage();try{
  await E(()=>{L='en';applyL();VAL_IMPORT_TO='before';document.getElementById('i_val_before').value='original';});
  const invalid=['0,50,0\n1,50,1\n2,50,2\n3,50,3\n2,50,4','bad,50,0\n1,50,1\n2,50,2\n3,50,3\n4,50,4\n5,50,5'];
  for(const text of invalid){
   await page.setInputFiles('#valFile',{name:'bad-time.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
   await until(page,()=>!document.getElementById('uiModal').hidden);
   assert.equal(await page.locator('#i_val_before').inputValue(),'original');
   assert.match(await page.locator('#uiModal').innerText(),/strictly increasing/);
   await E(()=>uiModalClose());
  }
  await page.setInputFiles('#valFile',path.join(__dirname,'../fixtures/validation-invalid-time.xlsx'));
  await until(page,()=>!document.getElementById('uiModal').hidden);
  assert.equal(await page.locator('#i_val_before').inputValue(),'original');
  assert.match(await page.locator('#uiModal').innerText(),/strictly increasing/);
  await E(()=>uiModalClose());
  const paste=await E(text=>{
   document.getElementById('i_val_before').value=text;document.getElementById('i_val_after').value='1,1\n2,2\n3,3\n4,4\n5,5';
   compareValidationEvidence();return {metrics:validationRecord().metrics,message:document.getElementById('validationCompare').textContent};
  },invalid[0]);
  assert.equal(paste.metrics,null);assert.match(paste.message,/strictly increasing/);
  noErrors(logs,'validation source time axes');
 }finally{await browser.close();}
};
