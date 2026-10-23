// Delivery must never outlive the model inputs, including invalid and imported states.
module.exports = async ({openPage, assert, noErrors}) => {
 const {browser,page,E,logs}=await openPage();
 try {
  const r=await E(()=>{
   loadTpl(0); const ok=!!R;
   document.getElementById('i_dop').value='0';calc();buildReport();
   const invalid=!R&&!selectedTuning()&&!document.getElementById('reportView').textContent.includes('Kc');
   loadTpl(0);document.getElementById('s_lm').value='custom';document.getElementById('i_lam').value='';calc();
   const blank=!R&&!!document.getElementById('errMsg').textContent;
   loadTpl(0);document.getElementById('i_vs').value='3';const s=stateObject();
   document.getElementById('i_vs').value='0';applyStateObject(s);
   const roundtrip=+document.getElementById('i_vs').value===3&&s.valStatus===document.getElementById('s_val_status').value;
   const legacy=Object.assign({},s,{vs:'pending'});delete legacy.valStatus;applyStateObject(legacy);
   const old=+document.getElementById('i_vs').value===0&&document.getElementById('s_val_status').value==='pending';
   loadTpl(0);document.getElementById('i_dpv').dispatchEvent(new Event('input',{bubbles:true}));
   const edited=!R&&document.getElementById('resCard').style.display==='none';
   return {ok,invalid,blank,roundtrip,old,edited};
  });
  for(const [k,v] of Object.entries(r))assert.equal(v,true,k);
  noErrors(logs,'validity');
 } finally {await browser.close();}
};
