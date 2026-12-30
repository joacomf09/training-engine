import assert from 'node:assert/strict';
const {chromium} = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  for (const [ua,width,expected] of [['iPhone Safari',390,'Safari'],['Android Chrome',320,'Chrome'],['Android SamsungBrowser',414,'Samsung Internet'],['iPhone standalone',375,null],['Desktop',1024,null]]) {
    const p = await browser.newPage({userAgent:ua,viewport:{width,height:width===320?480:812},isMobile:width<700,serviceWorkers:'block'});
    p.setDefaultTimeout(5000);
    if (ua.includes('standalone')) await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
    await p.goto(process.env.U || 'http://127.0.0.1:8801/');
    const tour = p.locator('#tour');
    const tap = a => tour.locator('[data-tour='+a+']').click();
    await tour.waitFor();
    await tap('next'); await tap('prev');
    for(let i=1;i<=6;i++){
      assert.match(await tour.innerText(), new RegExp(i+' de 6'));
      assert.equal(await tour.locator('svg').count(),1);
      assert.ok(await tour.evaluate(el=>el.scrollWidth<=el.clientWidth));
      await tap('next');
    }
    if(expected){
      assert.ok((await tour.innerText()).includes(expected));
      assert.ok(await tour.locator('svg').count()>=2);
      if(process.env.OUT) await p.screenshot({path:process.env.OUT+'/'+width+'.png'});
      await tap('next');
    }
    await tour.waitFor({state:'detached'});
    await p.reload();
    await p.click('nav [data-v=ajustes]');
    await p.click('[data-a=tour]');
    await tap('exit');
    await tour.waitFor({state:'detached'});
    await p.close();
    console.log(ua,'OK');
  }
} finally { await browser.close(); }
