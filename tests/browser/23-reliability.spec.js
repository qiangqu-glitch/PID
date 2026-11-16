module.exports=async({openPage,assert,noErrors})=>{
 const {browser,E,logs}=await openPage();try{
 const out=await E(()=>{
 L='en';applyL();document.getElementById('s_mc_enable').value='off';loadTpl(0);
 const set=(id,v)=>document.getElementById(id).value=v;
 set('i_name','RELIABILITY');set('i_T',100);set('i_tau',1);set('i_scan',0);set('i_pvfilt',0);set('i_ana',10);set('s_mm_ctrl','pi');set('i_mm_ms',1.4);set('i_dop',10);set('i_dpv',10);calc();MM_EXTRA=[];MM_OFF={};runRobustDesign();
 const analyzer=!MM_LAST||MM_LAST.rows.every(r=>r.rob.Ms<=1.407&&r.rob.Mt<=1.407&&r.rob.GM>1&&r.rob.PM>0&&!r.rob.scanLimited);
 const original=computeMs_GM_PM;computeMs_GM_PM=()=>({Ms:1.1,Mt:1.1,GM:3,PM:60,scanLimited:true});runRobustDesign();const limited=!MM_LAST&&!document.querySelector('#mmResult .sb');computeMs_GM_PM=original;
 const r={obj:'fopdt',Kp:1,T:100,T_raw:100,T2_raw:0,tau:50,tau_raw:50,tauProc:50,scanTs:0,pvTf:0,anaTs:0,dN:10};
 const m=computeMs_GM_PM(1,500,125,r),b=computeBodeData(1,500,125,r);
 const bode=m.PM<0&&b.PM===m.PM&&b.GM===m.GM&&m.gainCrossings.length>1;
 document.getElementById('s_example').value='flow';loadExampleCSV();const kp=FIT.Kp;
 set('i_csv_pvr',20);const archive=identificationArchive();restoreIdentificationArchive(archive);
 const snapshot=Math.abs(FIT.Kp-kp)<1e-10&&Number(archive.settings.i_csv_pvr)===100;
 set('i_xv_from',FIT.win.preStart);set('i_xv_to',FIT.win.respEnd);runCrossValidation();
 const overlap=XV_LAST&&!XV_LAST.independent&&XV_LAST.overlap&&!document.querySelector('#xvResult .sb')&&document.getElementById('xvResult').textContent.includes('do not count');
 set('ci_Kp',.5);set('ci_T',20);set('ci_tau',2);set('ci_meth','lambda');set('co_Kp',1);set('co_T',200);set('co_meth','lambda');set('co_basis','intrinsic');set('co_tau',5);calcCasc();
 const outer=()=>document.querySelectorAll('#cascResult tbody tr')[1].cells[1].textContent;
 const intrinsic=outer();set('co_basis','combined');set('co_tau',13);calcCasc();const cascade=intrinsic===outer();
 return {analyzer,limited,bode,snapshot,overlap,cascade};
 });for(const [k,v]of Object.entries(out))assert.equal(v,true,k);noErrors(logs,'reliability contracts');
 }finally{await browser.close();}
};
