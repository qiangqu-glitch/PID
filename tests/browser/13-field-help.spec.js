module.exports=async({openPage,assert,noErrors})=>{
 const {browser,page,E,logs}=await openPage();try{
 const out=await E(()=>{L='zh';applyL();const zh=document.querySelector('#fh_i_pvr p').textContent;L='en';applyL();const en=document.querySelector('#fh_i_pvr p').textContent;loadTpl(0);return {zh,en,count:document.querySelectorAll('details[id^="fh_"]').length,ok:!!R}});
 assert.match(out.zh,/URV/);assert.match(out.en,/URV/);assert.doesNotMatch(out.en,/[一-鿿]/);assert.ok(out.count>=36);assert.equal(out.ok,true);
 await page.locator('#fh_i_pvr summary').click();assert.equal(await page.locator('#fh_i_pvr').getAttribute('open'),'');noErrors(logs,'field help');
 }finally{await browser.close()}
};
