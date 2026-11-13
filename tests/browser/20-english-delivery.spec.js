// Follow the actual English help -> case -> report path, including packaged offline assets.
module.exports=async({openPage,assert,noErrors})=>{
 const {browser,page,E,logs}=await openPage();try{
  const help=await E(()=>{L='en';applyL();return document.getElementById('helpBtn').href;});
  await page.goto(help);
  assert.doesNotMatch(await page.locator('body').innerText(),/[一-鿿]/,'English help');
  const cases=page.locator('a[href="examples/index.en.html"]');
  assert.equal(await cases.count(),1);await cases.click();
  assert.doesNotMatch(await page.locator('body').innerText(),/[一-鿿]/,'English case page');
  const reports=await page.locator('a[href$=".report.en.md"]').evaluateAll(nodes=>nodes.map(n=>n.href));
  assert.equal(reports.length,12);
  for(const url of reports){
   // Use the page context so file and HTTP test modes both work.
   await page.goto(url);assert.doesNotMatch(await page.locator('body').innerText(),/[一-鿿]/,url);
  }
  noErrors(logs,'English delivery');
 }finally{await browser.close();}
};
