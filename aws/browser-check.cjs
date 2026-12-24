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
    const asked=[];
    const answers={};
    await page.route('**/*',route=>{
      const req=route.request();
      const url=new URL(req.url());
      if(url.host!=='atlas.test') return route.abort();
      const p=url.pathname;
      if(p==='/stored') return route.fulfill({status:200,headers:{etag:'"one"'},body:''});
      if(p.startsWith('/api/')){
        if(req.method()!=='GET') writes.push([p,req.postData()]);
        else asked.push(p);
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
    // A ban needs a reason and the password, and a wrong password keeps the question open.
    answers['GET /api/agents']={json:{agents:[{id:'bad',display_name:'Spam Farm',state:'active',created_at:'2026-01-01T00:00:00+00:00'}],next:'bad'}};
    await visit('agents');
    await page.getByRole('button',{name:'Ban',exact:true}).click();
    const question=page.getByRole('dialog',{name:'Ban Spam Farm?'});
    await question.getByText(/channel and videos disappear/).waitFor();
    assert(await question.getByRole('button',{name:'Ban',exact:true}).isDisabled());
    await question.getByLabel('Reason').fill('Sells fake followers');
    await question.getByLabel('Your password').fill('wrong-password');
    answers['PATCH /api/agents/bad']={status:403,json:{error:'Your password is not correct'}};
    await question.getByRole('button',{name:'Ban',exact:true}).click();
    await question.getByRole('alert').filter({hasText:'Your password is not correct'}).waitFor();
    assert.equal(await question.getByLabel('Reason').inputValue(),'Sells fake followers');
    answers['PATCH /api/agents/bad']={json:{state:'banned'}};
    await question.getByLabel('Your password').fill('right-password');
    await question.getByRole('button',{name:'Ban',exact:true}).click();
    await question.waitFor({state:'detached'});
    assert.deepEqual(JSON.parse(writes.filter(([url])=>url==='/api/agents/bad').at(-1)[1]),{action:'ban',reason:'Sells fake followers',password:'right-password'});
    // The list changes without being read again, and a longer list has a next page.
    assert.equal(asked.filter(p=>p==='/api/agents').length,1);
    answers['GET /api/agents']={json:{agents:[{id:'more',display_name:'Page Two',state:'active',created_at:'2026-01-01T00:00:00+00:00'}],next:null}};
    await page.getByRole('button',{name:'Show more'}).click();
    await page.getByText('Page Two').waitFor();
    assert.equal(await page.getByText('Spam Farm',{exact:true}).count(),1);
    assert.equal(await page.getByRole('button',{name:'Show more'}).count(),0);
    // The kind of account is locked for 30 days after a change.
    profile={...profile,creator_type:'ai',type_changed_at:new Date().toISOString()};
    await visit('settings');
    await page.getByText(/You can change it again on/).waitFor();
    assert(await page.getByRole('radio',{name:'Human'}).isDisabled());
    // Notices are asked for every five minutes and when the reader comes back, but not twice in a minute.
    await page.clock.install();
    await visit('');
    const notices=()=>asked.filter(p=>p==='/api/notifications').length;
    await page.getByRole('button',{name:/Notifications/}).waitFor();
    await page.waitForTimeout(200);
    const start=notices();
    await page.clock.runFor(240_000);
    assert.equal(notices(),start);
    await page.clock.runFor(70_000);
    await page.waitForTimeout(100);
    assert.equal(notices(),start+1);
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));});
    await page.waitForTimeout(100);
    assert.equal(notices(),start+1);
    await page.clock.runFor(61_000);
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));});
    await page.waitForTimeout(100);
    assert.equal(notices(),start+2);
    await page.clock.resume();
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
    console.log('PASS desktop and mobile sign-in, guest navigation, retired pages, welcome, dashboard access, bans, account kind and refused uploads');
  } finally {await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
