module.exports=async({openPage,assert,noErrors})=>{
 const {browser,E,logs}=await openPage();try{
 const out=await E(()=>{
 L='en';applyL();
 ['ff_Kp','ff_Kd'].forEach(id=>document.getElementById(id).value='1');
 ['ff_Tp','ff_Td'].forEach(id=>document.getElementById(id).value='20');
 ['ff_taup','ff_taud'].forEach(id=>document.getElementById(id).value='5');calcFF();
 const equal=document.getElementById('ffResult').textContent;
 document.getElementById('ff_taud').value='2';calcFF();const early=document.getElementById('ffResult').textContent;
 renderRelayResult(0.02,30,0.01,0.02);const hyst={gain:document.getElementById('relayKpi').textContent,rows:document.getElementById('relayBody').children.length,blocked:RELAY_RESULT===null};
 renderRelayResult(0.02,30,0.01,0);const noH=!!RELAY_RESULT&&RELAY_RESULT.rows.length===3;
 loadTpl(0);document.getElementById('i_tau').value='0';document.getElementById('i_scan').value='0';document.getElementById('i_pvfilt').value='0';document.getElementById('s_lm').value='custom';document.getElementById('i_lam').value='20';calc();
 return {equal,early,hyst,noH,zero:!!R&&R.tauProc===0&&Number.isFinite(R.lKc)&&SD.l.pv.every(Number.isFinite)};
 });
 assert.match(out.equal,/ideal model/);assert.match(out.early,/preview/);assert.equal(out.hyst.rows,0);assert.equal(out.hyst.blocked,true);assert.match(out.hyst.gain,/not Ku/);assert.equal(out.noH,true);assert.equal(out.zero,true);noErrors(logs,'causality');
 }finally{await browser.close()}
};
