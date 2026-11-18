module.exports=async({openPage,assert,near,noErrors})=>{
 const {browser,E,logs}=await openPage();
 try{
 const result=await E(()=>{
  const el=id=>document.getElementById(id);
  const set=(id,value)=>{el(id).value=value;};
  const plant={Kp:1,Kd:1,Tp:20,Td:20,taup:1,taud:1};
  const ideal=ffDesign(plant),limited=ffDesign({...plant,uLo:-.4});
  set('ff_Kp',1);set('ff_Kd',1);set('ff_Tp',20);set('ff_Td',20);set('ff_taup',1);set('ff_taud',1);set('ff_u_lo',-.4);calcFF();
  const ffWarn=el('ffResult').textContent.includes(t('ff_clipped'));
  el('ff_u_lo').dispatchEvent(new Event('input',{bubbles:true}));
  const staleCleared=!FF_SIM_CACHE&&!el('ffResult').textContent;
  const cascade=simulateCascade(1,20,2,1,20,1,200,5,2,200,false,false,{spLo:-.05,spHi:.025,opLo:-.01,opHi:.01});
  set('co_sp_hi',2.5);set('ci_op_hi',1);calcCasc();
  const cascClip=CASC_SIM_CACHE&&CASC_SIM_CACHE.spClip>0;
  set('co_sp_hi',-1);calcCasc();
  const rejected=!CASC_SIM_CACHE&&el('cascResult').textContent.includes(t('casc_lim_err'));
  set('s_mc_enable','off');set('s_obj','avg');objChg();calc();
  set('i_avginv_up',0);set('i_avginv_down',100);renderAvgCard();
  const inventoryWarn=el('avgInventory').className==='eb';
  const project=engineeringArchive(false);
  set('ff_u_lo',-1);set('i_avginv_up',50);restoreEngineeringArchive(project);
  const archiveRestored=Number(el('ff_u_lo').value)===-.4&&el('i_avginv_up').value==='0';
  return {staleCleared,archiveRestored,ideal:ideal.peakFF,residual:limited.ff[limited.N-1],ffWarn,cascClip,rejected,inventoryWarn,spMax:arrMax(cascade.spI),opClip:cascade.opClip,settle:cascade.st};
 });
 assert.ok(result.ideal<1e-10);
 near(result.residual,.6,1e-5,'steady feedforward residual due to limited compensation');
 assert.equal(result.ffWarn,true);
 assert.equal(result.staleCleared,true);
 assert.equal(result.archiveRestored,true);
 assert.equal(result.cascClip,true);
 assert.equal(result.rejected,true);
 assert.equal(result.inventoryWarn,true);
 near(result.spMax,2.5,1e-10,'secondary setpoint cap');
 assert.ok(result.opClip>0);
 assert.equal(result.settle,-1);
 noErrors(logs,'execution limits');
 }finally{await browser.close();}
};
