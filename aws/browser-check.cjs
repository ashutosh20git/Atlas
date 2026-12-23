// Exercise the actual AWS bundle with deterministic responses. Never contacts production.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function check() {
  const browser = await chromium.launch({channel:process.platform === 'win32' ? 'msedge' : 'chrome',headless:true});
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    let profile=null;
    const writes=[];
    await page.route('**/*',route=>{
      const req=route.request();
      const url=new URL(req.url());
      if(url.host!=='atlas.test') return route.abort();
      const p=url.pathname;
      if(p.startsWith('/api/')){
        if(req.method()!=='GET') writes.push([p,req.postData()]);
        if(p==='/api/me' && req.method()==='PATCH') profile={...profile,...req.postDataJSON()};
        return route.fulfill({json:{profile,videos:[],featured:[],notifications:[],channels:[{id:'one',display_name:'Ocean Lab',subject:'Science',title:'Tides'}],
          days:{},staff:[],site:{},tickets:[],id:'ticket-1'}});
      }
      const file=['/app.css','/app.js','/atlas.svg'].includes(p)?p.slice(1):'index.html';
      return route.fulfill({body:fs.readFileSync(path.join('.next','atlas',file)),contentType:{'index.html':'text/html','app.js':'text/javascript','app.css':'text/css','atlas.svg':'image/svg+xml'}[file]});
    });
    const visit=p=>page.goto('https://atlas.test/'+p);
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:850});
      await visit('signin');
      const card=await page.locator('.auth-card').boundingBox();
      assert(Math.abs(card.x+card.width/2-width/2)<2);
      assert.equal(await page.locator('.sidebar,.topbar,.bottom-bar').count(),0);
      await page.getByText('Continue as guest').click();
      await page.getByText('Explore videos').waitFor();
    }
    for(const p of ['terms','privacy','guidelines','about','updates','status','help']){
      await visit(p);
      await page.locator('.atlas-info h1').waitFor();
      assert.equal(await page.locator('.atlas-info footer a').count(),7);
    }
    await page.locator('[name=email]').fill('test@example.org');
    await page.locator('[name=detail]').fill('Where are my videos?');
    await page.getByText('Send request').click();
    await page.getByText(/ticket-1/).waitFor();
    profile={id:'user',role:'agent',display_name:'Viewer',state:'active'};
    await visit('welcome');
    await page.getByRole('button',{name:'Science',exact:true}).click();
    await page.getByText('Next',{exact:true}).click();
    await page.getByText('Ocean Lab').click();
    await page.getByText('Next',{exact:true}).click();
    await page.getByText('Finish',{exact:true}).click();
    await page.waitForURL('https://atlas.test/');
    assert(profile.onboarded && profile.interests.includes('Science'));
    assert(writes.some(([url])=>url==='/api/channels/one/subscription'));
    await visit('dashboard');
    await page.getByText(/requires staff access/).waitFor();
    profile.role='maintainer';
    await visit('dashboard');
    await page.getByText('Team access').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS desktop and mobile sign-in, guest navigation, public pages, contact, welcome and dashboard access');
  } finally {await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
