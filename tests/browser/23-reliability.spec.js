module.exports=async({openPage,assert,noErrors})=>{
 const {browser,E,logs}=await openPage();try{
 const out=await E(()=>{
 L='en';applyL();document.getElementById('s_mc_enable').value='off';loadTpl(0);
 const set=(id,v)=>document.getElementById(id).value=v;
 set('i_name','RELIABILITY');set('i_T',100);set('i_tau',1);set('i_scan',0);set('i_pvfilt',0);set('i_ana',10);set('s_mm_ctrl','pi');set('i_mm_ms',1.4);set('i_dop',10);set('i_dpv',10);calc();MM_EXTRA=[];MM_OFF={};runRobustDesign();
 const analyzer=!MM_LAST||MM_LAST.rows.every(r=>r.rob.Ms<=1.407&&r.rob.Mt<=1.407&&r.rob.GM>1&&r.rob.PM>0&&!r.rob.scanLimited);
 const original=computeMs_GM_PM;computeMs_GM_PM=()=>({Ms:1.1,Mt:1.1,GM:3,PM:60,scanLimited:true});runRobustDesign();const limited=!MM_LAST&&!document.querySelector('#mmResult .sb');computeMs_GM_PM=original;
 return {analyzer,limited};
 });for(const [k,v]of Object.entries(out))assert.equal(v,true,k);noErrors(logs,'reliability contracts');
 }finally{await browser.close();}
};
