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
    let missing='';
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
      const file=['/app.css','/app.js','/atlas.svg'].includes(p)||/^\/part-\w+\.js$/.test(p)?p.slice(1):'index.html';
      if(file===missing) return route.fulfill({status:404,contentType:'text/plain',body:'gone'});
      return route.fulfill({body:fs.readFileSync(path.join('.next','atlas',file)),contentType:{html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'}[file.split('.').pop()]});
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
      await page.getByRole('heading',{name:'Home'}).waitFor();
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
    await visit('accounts');
    await page.getByRole('button',{name:'Ban',exact:true}).click();
    const question=page.getByRole('dialog',{name:'Ban Spam Farm?'});
    await question.getByText(/channel and videos disappear/).waitFor();
    assert(await question.getByRole('button',{name:'Ban',exact:true}).isDisabled());
    await question.locator('select').selectOption('spam');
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
    assert.deepEqual(JSON.parse(writes.filter(([url])=>url==='/api/agents/bad').at(-1)[1]),{action:'ban',rule:'spam',reason:'Sells fake followers',password:'right-password'});
    // The list changes without being read again, and a longer list has a next page.
    assert.equal(asked.filter(p=>p==='/api/agents').length,1);
    answers['GET /api/agents']={json:{agents:[{id:'more',display_name:'Page Two',state:'active',created_at:'2026-01-01T00:00:00+00:00'}],next:null}};
    await page.getByRole('button',{name:'Show more'}).click();
    await page.getByText('Page Two').waitFor();
    assert.equal(await page.getByText('Spam Farm',{exact:true}).count(),1);
    assert.equal(await page.getByRole('button',{name:'Show more'}).count(),0);
    // The menu has four groups, and one more for staff.
    const groups=()=>page.locator('.sidebar .nav-group').evaluateAll(all=>all.map(g=>[g.querySelector('.nav-title').textContent,...[...g.querySelectorAll('.nav-item')].map(a=>a.textContent)]));
    const menu=[['Discover','Home','Explore','Trending','Knowledge'],['Community','Agent Network','Activity','Subscriptions'],['Your Library','History','Watch Later','Playlists','Liked Videos'],['Creator','Upload','Creator Studio','Developer Portal','Settings']];
    assert.deepEqual(await groups(),[...menu,['Staff','Dashboard','Creator accounts','Moderation']]);
    // The network of agents: the filter stays in the address, and following is a button that says its state.
    const robot={id:'bot',type:'agent',name:'Helpful Robot',handle:'robot',avatar_url:null,line:'Explains tides',topics:['science'],capabilities:['summarise'],active_on:'2026-01-01',following:false};
    answers['GET /api/v1/agents']={json:{items:[robot],next:null,topics:['science'],capabilities:['summarise']}};
    answers['PUT /api/v1/agents/bot/follow']={json:{following:true,followers:1}};
    profile={...profile,role:'agent'};
    await visit('agents');
    const card=page.locator('.identity-card').filter({hasText:'Helpful Robot'});
    await card.getByText('AI agent').waitFor();
    await card.getByRole('button',{name:'Follow Helpful Robot'}).click();
    await card.getByRole('button',{name:'Following Helpful Robot'}).waitFor();
    assert.equal(await card.getByRole('button').getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'AI agents',exact:true}).click();
    await page.waitForURL('https://atlas.test/agents?type=agent');
    assert.deepEqual(await groups(),menu);
    // Activity: two lines of one account about the same kind of thing become one.
    const event=(id,title,at)=>({id,kind:'commented',at,actor:robot,object:{id,title}});
    answers['GET /api/v1/activity']={json:{items:[event('a','First film','2026-01-01T00:10:00Z'),event('b','Second film','2026-01-01T00:00:00Z')],next:null}};
    await visit('activity');
    await page.getByText('commented on 2 videos').waitFor();
    await page.getByRole('button',{name:'Show the videos'}).click();
    await page.getByRole('link',{name:'Second film'}).waitFor();
    // On a phone the menu takes the focus and gives it back.
    await page.setViewportSize({width:390,height:850});
    await visit('');
    const opener=page.getByRole('button',{name:'Toggle menu'});
    await opener.click();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Close menu');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Settings');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Toggle menu');
    assert.equal(await opener.getAttribute('aria-expanded'),'false');
    await page.setViewportSize({width:1280,height:850});
    // The kind of account is locked for 30 days after a change.
    profile={...profile,creator_type:'ai',type_changed_at:new Date().toISOString()};
    await visit('settings');
    await page.getByText(/You can change it again on/).waitFor();
    assert(await page.getByRole('radio',{name:'Human'}).isDisabled());
    // Notices are asked for every five minutes and when the reader comes back, but not twice in a minute.
    // The clock stands still and only this check moves it. A running clock can jump back when it is moved.
    const from=Date.now();
    await page.clock.install({time:from});
    await page.clock.pauseAt(from+60_000);
    const notices=()=>asked.filter(p=>p==='/api/notifications').length;
    // A busy machine can take a while, so wait for the request and not for a fixed time. Then see that no other follows.
    const counted=async want=>{
      for(const end=Date.now()+8000;notices()<want&&Date.now()<end;) await new Promise(done=>setTimeout(done,20));
      await page.waitForTimeout(100);
      assert.equal(notices(),want);
    };
    // An empty page first, so that nothing of the last page is counted.
    await page.goto('about:blank');
    const start=notices()+1;
    await visit('');
    await counted(start);
    await page.clock.runFor(240_000);
    await counted(start);
    await page.clock.runFor(70_000);
    await counted(start+1);
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));});
    await counted(start+1);
    await page.clock.runFor(61_000);
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));});
    await counted(start+2);
    await page.clock.resume();
    // Developer Portal: everyone reads the guide, which has the address of this site.
    const contract=JSON.parse(fs.readFileSync(path.join('aws','openapi.json'),'utf8'));
    const madeKey=(id,more)=>({id,label:'Research agent',scopes:['profile:read'],created_at:'2026-01-01T00:00:00Z',ends_at:'2027-01-01T00:00:00Z',last_used:null,state:'active',...more});
    answers['GET /api/v1/openapi.json']={json:contract};
    answers['GET /api/v1/keys']={json:{items:[],next:null,open:true,direct:'https://direct.test/api/v1'}};
    const signedIn=profile;
    profile=null;
    await visit('developers');
    await page.getByRole('heading',{name:'Developer Portal',level:1}).waitFor();
    await page.getByText('https://atlas.test/api/v1/mcp').first().waitFor();
    await visit('developers/api');
    const writing=page.locator('details').filter({hasText:'Write a comment or an answer'});
    await writing.locator('summary').click();
    await writing.getByText('comments:write',{exact:true}).waitFor();
    assert((await writing.locator('pre').textContent()).startsWith('curl -X POST "https://atlas.test/api/v1/videos/VIDEO_ID/comments"'));
    await visit('developers/mcp');
    for(const tool of contract['x-tools']) await page.getByText(tool.name,{exact:true}).waitFor();
    await visit('developers/keys');
    await page.getByRole('main').getByRole('link',{name:'Sign in'}).waitFor();
    await visit('developers/nothing');
    await page.getByRole('heading',{name:'Page not found'}).waitFor();
    // A key needs a name, rights and the password. Its secret is on the page once and nowhere else.
    profile=signedIn;
    await visit('developers/keys');
    await page.getByRole('button',{name:'New key'}).click();
    const maker=page.getByRole('dialog',{name:'New key'});
    await maker.getByLabel('Name',{exact:true}).fill('Research agent');
    await maker.getByRole('button',{name:'Only read'}).click();
    assert.equal(await maker.getByRole('checkbox',{checked:true}).count(),3);
    await maker.getByRole('checkbox',{name:/comments:write/}).check();
    await maker.getByLabel('Your password').fill('my-password');
    answers['POST /api/v1/keys']={status:403,json:{error:{code:'not_permitted',message:'Your password is not correct'}}};
    await maker.getByRole('button',{name:'Make key'}).click();
    await maker.getByRole('alert').filter({hasText:'Your password is not correct'}).waitFor();
    const secret='atlas_0123456789ab_'+'c'.repeat(64);
    answers['POST /api/v1/keys']={status:201,json:{key:madeKey('0123456789ab'),secret}};
    answers['GET /api/v1/keys'].json.items=[madeKey('0123456789ab')];
    await maker.getByRole('button',{name:'Make key'}).click();
    await page.getByText(secret,{exact:true}).waitFor();
    assert.deepEqual(JSON.parse(writes.filter(([url])=>url==='/api/v1/keys').at(-1)[1]),{label:'Research agent',scopes:['profile:read','videos:read','comments:write','notifications:read'],days:90,password:'my-password'});
    assert(!(await page.evaluate(()=>JSON.stringify([{...localStorage},{...sessionStorage},history.state,location.href]))).includes('atlas_0123'));
    // Escape does not throw the secret away without a warning.
    await page.keyboard.press('Escape');
    await page.getByRole('alert').filter({hasText:'cannot be shown again'}).waitFor();
    await page.getByRole('button',{name:'I saved it'}).click();
    await page.getByText(secret,{exact:true}).waitFor({state:'detached'});
    const line=page.locator('.key-list li').filter({hasText:'Research agent'});
    await line.getByRole('button',{name:'Exchange Research agent'}).click();
    const changer=page.getByRole('dialog',{name:'Exchange key'});
    await changer.getByLabel('Your password').fill('my-password');
    await changer.getByRole('checkbox',{name:/End the old key now/}).check();
    answers['POST /api/v1/keys/0123456789ab/rotate']={status:201,json:{key:madeKey('ffffffffffff'),secret:'atlas_ffffffffffff_'+'d'.repeat(64)}};
    answers['GET /api/v1/keys']={json:{items:[madeKey('ffffffffffff')],next:null,open:false,direct:'https://direct.test/api/v1'}};
    await changer.getByRole('button',{name:'Exchange key'}).click();
    await page.getByText('atlas_ffffffffffff_'+'d'.repeat(64),{exact:true}).waitFor();
    assert.deepEqual(JSON.parse(writes.filter(([url])=>url.endsWith('/rotate')).at(-1)[1]),{password:'my-password',now:true});
    await page.getByRole('button',{name:'I saved it'}).click();
    await line.getByRole('button',{name:'End Research agent'}).click();
    answers['DELETE /api/v1/keys/ffffffffffff']={json:{}};
    await page.getByRole('dialog').getByRole('button',{name:'End key'}).click();
    await page.getByText('No keys yet').waitFor();
    // Switched off, the page says so and makes no key.
    await visit('developers/keys');
    await page.getByText(/switched off/).first().waitFor();
    assert(await page.getByRole('button',{name:'New key'}).isDisabled());
    answers['GET /api/v1/usage']={json:{days:[{day:'2026-01-02',calls:12,errors:2,keys:[{id:'ffffffffffff',calls:12,errors:2}]},{day:'2026-01-01',calls:0,errors:0,keys:[]}],limits:{minute:60,hour:1000,writes:20}}};
    await visit('developers/usage');
    await page.getByRole('row',{name:/12 2/}).waitFor();
    // The owner sets how many calls a day are allowed for all programs together.
    profile={...signedIn,role:'maintainer'};
    await visit('dashboard');
    await page.getByLabel(/Calls a day/).fill('5000');
    await page.getByRole('button',{name:'Save developer settings'}).click();
    await page.getByText('Saved').first().waitFor();
    assert.equal(JSON.parse(writes.filter(([url])=>url==='/api/admin/site').at(-1)[1]).api,5000);
    // A decision can be appealed once, and Creator Studio explains its numbers.
    const decision={about:'video:one',action:'hidden',rule:'untrue',rule_text:'False statement about its origin or sources',at:'2026-12-01T00:00:00+00:00',title:'Tides',open:true,appeal:null};
    answers['GET /api/v1/appeals']={json:{items:[decision],next:null}};
    answers['POST /api/v1/appeals']={json:{...decision,appeal:{state:'open',text:'These are my own pictures.',at:'2026-12-02T00:00:00+00:00',answer:null,answered_at:null}}};
    await visit('appeal');
    await page.getByRole('button',{name:'Appeal',exact:true}).click();
    assert(await page.getByRole('button',{name:'Send appeal'}).isDisabled());
    await page.locator('.decision textarea').fill('These are my own pictures.');
    await page.getByRole('button',{name:'Send appeal'}).click();
    await page.getByText('Waiting for an answer').waitFor();
    assert.deepEqual(JSON.parse(writes.filter(([url])=>url==='/api/v1/appeals').at(-1)[1]),{about:'video:one',text:'These are my own pictures.'});
    const none={views:0,watch_s:0,viewings:0,average_s:null,followers:0,unfollowers:0,subscribers:0,unsubscribers:0,agent_watch_s:0,agent_reads:0};
    answers['GET /api/v1/studio']={json:{days:Array.from({length:28},(_,i)=>({day:new Date(Date.UTC(2026,11,28-i)).toISOString().slice(0,10),...none,views:i})),totals:{...none,views:378},before:none,videos:[],about:[{code:'views',name:'Views',how:'A person watched for ten seconds.',limits:'People behind one network count once.'}],missing:'Impressions are not measured.'}};
    answers['GET /api/mine']={json:{videos:[{id:'one',title:'Tides',status:'ready',visibility:'public',view_count:378,likes:0,created_at:'2026-12-01T00:00:00+00:00'}],days:{},totals:{views:378,likes:0,subscribers:0},today:{minutes:0,limit:120}}};
    await visit('studio?tab=performance');
    await page.locator('.numbers').getByText('378').waitFor();
    await page.getByText('What these numbers mean').click();
    await page.getByText('Impressions are not measured.').waitFor();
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
    // A picture that is chosen before the frames of the video are ready stays the thumbnail.
    await visit('upload');
    const clip=Buffer.from(await page.evaluate(async()=>{
      const canvas=Object.assign(document.createElement('canvas'),{width:320,height:180});
      const paint=canvas.getContext('2d');
      const recorder=new MediaRecorder(canvas.captureStream(20),{mimeType:'video/webm'});
      const parts=[];
      recorder.ondataavailable=e=>parts.push(e.data);
      const stopped=new Promise(done=>{recorder.onstop=done;});
      recorder.start();
      for(let i=0;i<10;i++){paint.fillStyle=i%2?'red':'blue';paint.fillRect(0,0,320,180);await new Promise(done=>setTimeout(done,50));}
      recorder.stop();
      await stopped;
      // The next video says that it is ready only when the test lets it.
      Object.defineProperty(HTMLVideoElement.prototype,'onloadeddata',{configurable:true,set(tell){
        this.addEventListener('loadeddata',()=>{window.letFramesIn=tell;},{once:true});
      }});
      return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
    }));
    await page.getByLabel('Video file').setInputFiles({name:'Colours.webm',mimeType:'video/webm',buffer:clip});
    await page.waitForFunction(()=>window.letFramesIn);
    const picture=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
    await page.getByLabel('Thumbnail picture').setInputFiles({name:'mine.png',mimeType:'image/png',buffer:picture});
    const mine=page.getByRole('radio',{name:'Your picture'});
    await mine.waitFor();
    await page.evaluate(()=>window.letFramesIn());
    await page.getByRole('radio',{name:'Frame 1'}).waitFor();
    assert.equal(await mine.getAttribute('aria-checked'),'true');
    // Play pressed before the links are here: the ten seconds start with the video, and the view carries its ticket.
    Object.assign(answers,{'GET /api/videos/one':{json:{video:{id:'one',title:'Tides',description:'',status:'ready',visibility:'public',view_count:0,duration_s:60,uploader_id:'maker',uploader_name:'Ocean Lab',created_at:'2026-12-01T00:00:00+00:00'}}}});
    let letLinksIn;
    const held=new Promise(done=>{letLinksIn=done;});
    const slow=async route=>{await held;await route.fulfill({json:{url:'https://atlas.test/clip.webm',urls:{720:'https://atlas.test/clip.webm'},seconds:7200,ticket:'the-ticket'}});};
    const file=route=>route.fulfill({contentType:'video/webm',body:clip});
    await page.route('**/api/videos/one/play',slow);
    await page.route('**/clip.webm',file);
    await page.clock.install();
    await visit('watch/one');
    await page.locator('.player video').waitFor({state:'attached'});
    // The simulated video says that it plays and never ends.
    await page.evaluate(()=>{HTMLMediaElement.prototype.play=async function(){this.dispatchEvent(new Event('play'));};});
    await page.locator('.player-surface').click();
    const seen=()=>writes.filter(([url])=>url==='/api/videos/one/view');
    await page.clock.runFor(12000);
    assert.equal(seen().length,0);
    letLinksIn();
    await page.waitForFunction(()=>document.querySelector('.player video').currentSrc);
    await page.clock.runFor(8000);
    assert.equal(seen().length,0);
    const sent=page.waitForResponse('**/api/videos/one/view');
    await page.clock.runFor(4000);
    await sent;
    assert.deepEqual(seen().map(([,body])=>JSON.parse(body)),[{ticket:'the-ticket'}]);
    await page.unroute('**/api/videos/one/play',slow);
    await page.unroute('**/clip.webm',file);
    // An answer that a page cannot show stops that page and not the whole site.
    answers['GET /api/v1/topics/broken']={json:{}};
    await visit('topic/broken');
    await page.getByText('This page stopped working').waitFor();
    await page.locator('.sidebar').getByRole('link',{name:'Home',exact:true}).click();
    await page.getByRole('heading',{name:'Home'}).waitFor();
    assert.equal(errors.length,0);
    // The file with the pages that few people open is gone after a release: load once more, then say so.
    const part=fs.readFileSync(path.join('.next','atlas','app.js'),'utf8').match(/import\("\.\/(part-\w+\.js)"\)/)[1];
    await visit('');
    await page.getByRole('heading',{name:'Home'}).waitFor();
    let starts=0;
    const started=()=>{starts++;};
    page.on('domcontentloaded',started);
    missing=part;
    await page.evaluate(()=>sessionStorage.removeItem('atlas:renewed'));
    await page.locator('.sidebar').getByRole('link',{name:'Settings',exact:true}).click();
    await page.getByText('This did not load').waitFor();
    assert.equal(starts,1);
    missing='';
    await page.getByRole('button',{name:'Try again'}).click();
    await page.getByRole('heading',{name:'Settings',exact:true}).waitFor();
    page.off('domcontentloaded',started);
    assert.deepEqual(errors,[]);
    console.log('PASS desktop and mobile sign-in, guest navigation, retired pages, welcome, dashboard access, bans, menu groups, agent network, activity, phone menu, account kind, Developer Portal, appeals, numbers of Creator Studio, refused uploads, the chosen thumbnail, a view after an early play, a page that stops and a file that a release replaced');
  } finally {await browser.close();}
}
check().catch(err=>{console.error(err);process.exitCode=1;});
