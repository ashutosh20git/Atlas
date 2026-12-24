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
    const answers={};
    await page.route('**/*',route=>{
      const req=route.request();
      const url=new URL(req.url());
      if(url.host!=='atlas.test') return route.abort();
      const p=url.pathname;
      if(p==='/stored') return route.fulfill({status:200,headers:{etag:'"one"'},body:''});
      if(p.startsWith('/api/')){
        if(req.method()!=='GET') writes.push([p,req.postData()]);
        const answer=answers[req.method()+' '+p];
        if(answer) return route.fulfill({status:answer.status||200,json:answer.json});
        if(p==='/api/me' && req.method()==='PATCH') profile={...profile,...req.postDataJSON()};
        return route.fulfill({json:{profile,videos:[],featured:[],notifications:[],channels:[{id:'one',display_name:'Ocean Lab',subject:'Science',title:'Tides'}],
          days:{},staff:[],site:{},tickets:[],playlists:[]}});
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
      assert.equal(await page.locator('.atlas-footer').count(),0);
      await page.getByText('Continue as guest').click();
      await page.getByText('Explore videos').waitFor();
      assert.equal(await page.locator('.atlas-footer').count(),0);
    }
    for(const p of ['terms','privacy','guidelines','about','updates','status','help']){
      await visit(p);
      await page.getByRole('heading',{name:'Page not found'}).waitFor();
    }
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
    // A file that cannot play is explained on the page, and the next one can be chosen.
    profile={...profile,role:'agent',upload_terms_version:1};
    Object.assign(answers,{
      'POST /api/videos':{json:{id:'one',source_key:'one'}},
      'POST /api/videos/one/parts':{json:{chunk:5<<20,urls:['https://atlas.test/stored']}},
      'POST /api/videos/one/complete':{json:{status:'failed',problem:'cut',message:'This video file is incomplete.'}},
    });
    const choose=()=>page.locator('input[type=file]').first().setInputFiles({name:'My clip.mp4',mimeType:'video/mp4',buffer:Buffer.from('not a video')});
    await visit('upload');
    await choose();
    await page.getByRole('checkbox',{name:/my own work/}).check();
    await page.getByRole('button',{name:'Publish video'}).click();
    await page.getByRole('alert').filter({hasText:'This video file is incomplete.'}).waitFor();
    assert(page.url().endsWith('/upload'));
    assert.equal(await page.getByLabel('Title').inputValue(),'My clip');
    await choose();
    await page.getByRole('button',{name:'Publish video'}).waitFor();
    assert.equal(await page.getByText('unfinished upload').count(),0);
    // The daily limit is explained before anything is sent.
    answers['POST /api/videos']={status:429,json:{error:"You used today's 60 minutes of video conversion."}};
    await page.getByRole('button',{name:'Publish video'}).click();
    await page.getByRole('alert').filter({hasText:"You used today's 60 minutes"}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS desktop and mobile sign-in, guest navigation, retired pages, welcome, dashboard access and refused uploads');
  } finally {await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
