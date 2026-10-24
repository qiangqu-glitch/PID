module.exports=async({openPage,assert,noErrors})=>{
 const {browser,E,logs}=await openPage();try{
 const results=await E(()=>{
 const out={};L='en';applyL();document.getElementById('s_mc_enable').value='off';loadTpl(0);
 document.getElementById('i_ophi').value='-1';simCfgChg();out.badLimits=!R&&!document.getElementById('simConfigError').hidden&&document.getElementById('chtCard').style.display!== 'none';
 document.getElementById('i_ophi').value='100';simCfgChg();out.recover=!!R&&document.getElementById('simConfigError').hidden;
 document.getElementById('i_vj').value='5';simCfgChg();out.badJump=!R&&document.getElementById('i_vj').value==='5';
 document.getElementById('i_vj').value='0';simCfgChg();out.recoverAgain=!!R;
 document.getElementById('i_opbias').value='120';calc();out.badBias=!R;L='zh';applyL();out.simZh=/仿真输入/.test(document.getElementById('simConfigError').textContent);L='en';applyL();out.simEn=!/[一-鿿]/.test(document.getElementById('simConfigError').textContent);document.getElementById('i_opbias').value='50';calc();
 document.getElementById('s_example').value='flow';loadExampleCSV();out.good=!!FIT;
 document.getElementById('s_csv_op').value=document.getElementById('s_csv_pv').value;runCSVFit();out.collision=!FIT&&mappedCSVData().quality.mapping;
 document.getElementById('s_csv_op').value='2';runCSVFit();
 CSV_RAW.rows.push(CSV_RAW.rows[20].slice());runCSVFit();const identical=mappedCSVData();out.identical=!!FIT&&!identical.quality.blocked&&identical.quality.duplicates===1;
 const conflict=CSV_RAW.rows[20].slice();conflict[1]=String(+conflict[1]+1);CSV_RAW.rows.push(conflict);runCSVFit();out.conflict=!FIT&&mappedCSVData().quality.blocked&&/conflicting/.test(document.getElementById('csvQuality').textContent);
 CSV_RAW={headers:['time','pv','op','sp','valve'],delimiter:',',rows:Array.from({length:20},(_,i)=>[String(i<10?i:i+50),i===4?'bad':String(50+i/10),'50',i===2?'':'50',i===3?'':'50'])};
 CSV_MAP_SIG=null;buildCSVSelectors();const d=mappedCSVData();out.counters=d.quality.invalid===1&&d.quality.sp===1&&d.quality.valve===1&&d.quality.maxGap===51;
 out.gapMessage=/largest gap/.test(document.getElementById('csvQuality').textContent);
 L='zh';applyL();mappedCSVData();out.zh=/导入数据质量/.test(document.getElementById('csvQuality').textContent);L='en';applyL();mappedCSVData();out.en=!/[一-鿿]/.test(document.getElementById('csvQuality').textContent);
 return out;
 });for(const [k,v] of Object.entries(results))assert.equal(v,true,k);noErrors(logs,'input quality');
 }finally{await browser.close()}
};
