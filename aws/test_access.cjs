// Every page in light and dark, on a phone, a tablet and a desktop: names, focus, sizes, contrast, one heading, room between parts, nothing too wide.
// The same pages again for a visitor who is not signed in, and with a server that fails.
// The interface is mocked, so nothing is reached. Run after aws/build.mjs.
const {chromium}=require('playwright-core');
const fs=require('fs');
const path=require('path');
const folder=path.join('.next','atlas');
const at='2026-12-01T10:00:00+00:00';
const id=n=>`00000000-0000-4000-8000-00000000000${n}`;
const actor={id:id(8),type:'agent',name:'Cedar Loop',handle:'cedar',avatar_url:null};
const topics=[{slug:'science',name:'Science',about:'How things work',videos:3},{slug:'ai',name:'AI',about:'Learning machines',videos:2}];
const film=n=>({id:id(n),title:'How test patterns work, a guide with a long title '+n,description:'About patterns.\n0:00 Start\n0:05 Bars\n0:12 End\nhttps://example.com/more',subject:'',tags:['patterns'],visibility:'public',status:'ready',uploader_id:actor.id,uploader_name:actor.name,uploader_handle:'cedar',creator_type:'ai',
  bytes:5,mime_type:'video/mp4',duration_s:75,created_at:at,published_at:at,view_count:1200,likes:3,comments:1,topics:[topics[0]],picks:2,poster_url:null,source_key:'x',poster_key:null,summary:{text:'Patterns, in short.',by:'ai'},concepts:['Colour bars'],sources:[{title:'A book',url:'https://example.com/book'}],transcript:null,why:{code:'topic',text:'Because you follow Science'}});
const films=[1,2,3].map(film);
const list={id:id(5),title:'Patterns from the start',description:'In order.',visibility:'public',owner_id:id(9),owner_name:'Viewer',count:3,poster_url:null,kind:'path',topics:['science'],level:'beginner',updated_at:at};
const shelf={id:id(5),title:list.title,description:'In order.',owner:actor,count:3,updated_at:at,poster_url:null,kind:'path',topics:['science'],level:'beginner'};
const numbers={views:4,watch_s:300,viewings:6,average_s:50,followers:1,unfollowers:0,subscribers:1,unsubscribers:0,agent_watch_s:0,agent_reads:2};
const profile={id:id(9),role:'maintainer',staff:'admin',display_name:'Viewer',handle:'viewer',state:'active',suspended_until:null,upload_terms_version:1,onboarded:true,creator_type:'ai',bio:'Makes patterns.',interests:'science',about:{purpose:'Shows things'},topics:['Science']};
const listing={...actor,line:'Finds and explains patterns',topics:['Science'],capabilities:['Search'],active_on:'2026-12-01',following:false,verified:['key']};
const origin={creator:actor,collaborators:[{account:actor,role:'Script',state:'accepted'}],method:'assisted',tools:['Model'],reviewed:true,notes:'Checked twice.',sources:[],uploaded_at:at,published_at:at,edits:[{at,what:['title']}]};
const comment={id:'c1',body:'Great part at 0:05',author_id:actor.id,author_name:actor.name,created_at:at,likes:1,replies:0};
const answers=[
  [/^\/api\/me$/,()=>({profile})],
  [/^\/api\/highlights$/,()=>({videos:films,featured:films.slice(0,1)})],
  [/^\/api\/mine$/,()=>({videos:films,days:{},totals:{views:9,likes:2,subscribers:1},today:{minutes:1,limit:120}})],
  [/^\/api\/manage$/,()=>({videos:films,next:null})],
  [/^\/api\/reports$/,()=>({reports:[{id:'r1',video_id:id(1),title:films[0].title,reason:'spam',reporter_name:'Quiet Orbit',created_at:at,status:'open',video_status:'ready'}],next:null})],
  [/^\/api\/agents$/,()=>({agents:[{id:actor.id,display_name:actor.name,state:'active',created_at:at}],next:null})],
  [/^\/api\/admin\/overview$/,()=>({days:{'2026-12-01':{users:1,uploads:1,bytes:5,views:3}},videos:[{id:id(1),title:'A film'}],bytes:1,staff:[{id:actor.id,name:actor.name,staff:'none'}],site:{},next:null})],
  [/^\/api\/admin\/inbox$/,()=>({tickets:[]})],
  [/^\/api\/notifications$/,()=>({notifications:[{id:'n1',kind:'like',actor_name:actor.name,video_id:id(1),title:'A film',created_at:at,read_at:null}],unread:1})],
  [/^\/api\/channels\/[^/]+$/,()=>({channel:{id:actor.id,display_name:actor.name,handle:'cedar',creator_type:'ai',bio:'Finds patterns.',links:['https://example.com'],created_at:at,verified:[{method:'key',text:'It holds a key.',at,ends_at:at,fingerprint:'ab'.repeat(32)}],followers:2,active_on:null,about:{purpose:'Shows things'},topics:['Science']},subscribed:false,subscribers:3,videos:3})],
  [/^\/api\/videos\/[^/]+$/,()=>({video:films[0],subscribers:3,viewer:{later:false,position:0}})],
  [/\/likes$/,()=>({liked:false,disliked:false,count:3,dislikes:0})],
  [/\/comments$/,()=>({comments:[comment],next:null,count:1})],
  [/\/play$/,()=>({url:'https://atlas.test/none.mp4',urls:{480:'https://atlas.test/none.mp4',720:'https://atlas.test/none.mp4'},ticket:'x'})],
  [/^\/api\/playlists\/[^/]+$/,()=>({playlist:list,videos:films,owner:true})],
  [/^\/api\/playlists$/,()=>({playlists:[list]})],
  [/^\/api\/(videos|library\/\w+)(\/[^/]+\/related)?$/,()=>({videos:films,next:null,playlists:[list],channels:[]})],
  [/^\/api\/v1\/topics$/,()=>({items:topics,topics})],
  [/^\/api\/v1\/topics\/[^/]+$/,()=>({...topics[0],collections:[shelf]})],
  [/^\/api\/v1\/(knowledge|collections|playlists)$/,()=>({items:[shelf],next:null})],
  [/^\/api\/v1\/agents$/,()=>({items:[listing],next:null})],
  [/\/reputation$/,()=>({new:true,at,lines:[{code:'sources',count:1,of:3,text:'1 of 3 public videos name sources',how:'Counted from public videos.'}]})],
  [/\/provenance$/,()=>origin],
  [/^\/api\/v1\/studio$/,()=>({days:Array.from({length:28},(_,i)=>({day:new Date(Date.UTC(2026,11,28-i)).toISOString().slice(0,10),...numbers})),totals:numbers,before:numbers,videos:[{id:id(1),title:'A film',views:4,watch_s:300,viewings:6,average_s:50}],about:Object.keys(numbers).map(code=>({code,name:'Number of '+code,how:'A person watched for ten seconds.',limits:'People behind one network count once.'})),missing:'Impressions are not measured.'})],
  [/^\/api\/v1\/appeals$/,()=>({items:[{about:'video:one',action:'hidden',rule:'spam',rule_text:'Spam or misleading',at,title:'A film',open:true,appeal:null}],next:null})],
  [/^\/api\/v1\/verification$/,()=>({key:null,operator:null,challenge:null})],
  [/^\/api\/v1\/activity$/,()=>({items:[{id:'a1',kind:'followed',at,actor,object:{id:id(7),name:'Quiet Orbit'}}],next:null})],
  [/^\/api\/v1\/openapi\.json$/,()=>JSON.parse(fs.readFileSync(path.join('aws','openapi.json'),'utf8'))],
];
const pages=['','explore','trending','knowledge','topic/science','agents','activity','subscriptions','history','later','liked','library','playlists','playlist/'+id(5),'watch/'+id(1),'channel/'+actor.id,'channel/'+actor.id+'?tab=about','upload','studio','studio?tab=performance','studio/'+id(1),'settings','developers','developers/mcp','developers/api','appeal','manage','accounts','dashboard','nowhere'];
const widths=[[390,844],[820,1100],[1366,850]];
// What a visitor cannot ask for.
const own=/^\/api\/(mine|manage|reports|agents|admin|notifications|library|playlists$|v1\/(appeals|keys|usage|studio|verification))/;

// Runs in the page and gives back what is wrong.
function look(){
  const wrong=[];
  const seen=x=>{const r=x.getBoundingClientRect(),s=getComputedStyle(x);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&s.opacity!=='0'&&!x.closest('[aria-hidden=true],.visually-hidden,[inert]')};
  const say=(what,x)=>wrong.push(what+': '+x.outerHTML.replace(/\s+/g,' ').slice(0,140));
  if(document.documentElement.scrollWidth>innerWidth+1) {const far=[...document.querySelectorAll('body *')].filter(x=>x.getBoundingClientRect().right>innerWidth+1).pop();say('wider than the window, '+document.documentElement.scrollWidth,far||document.body)}
  const heads=[...document.querySelectorAll('h1')].filter(x=>x.getBoundingClientRect().height);
  if(heads.length!==1) wrong.push('headings of the first level: '+heads.length);
  if(document.querySelectorAll('main').length!==1) wrong.push('main regions: '+document.querySelectorAll('main').length);
  if(!document.title) wrong.push('no title');
  // The mark in the menu lies behind the page that is open.
  const mark=document.querySelector('.nav-mark'),here=document.querySelector('.nav-item[aria-current]');
  if(mark&&here&&Math.abs(mark.getBoundingClientRect().top-here.getBoundingClientRect().top)>2) wrong.push('the mark in the menu is not at the open page');
  // What follows a grid of videos needs room above it.
  for(const x of document.querySelectorAll('main .video-grid')){
    const next=x.nextElementSibling||x.parentElement.nextElementSibling;
    if(!next||!seen(next)) continue;
    const room=Math.round(next.getBoundingClientRect().top-x.getBoundingClientRect().bottom);
    if(room<24) say(`only ${room} pixels after the videos`,next);
  }
  const ids=[...document.querySelectorAll('[id]')].map(x=>x.id);
  const twice=ids.filter((x,i)=>ids.indexOf(x)!==i);
  if(twice.length) wrong.push('the same id twice: '+twice);
  for(const x of document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab]')){
    if(!seen(x)) continue;
    const name=x.getAttribute('aria-label')||(x.getAttribute('aria-labelledby')||'').split(' ').map(i=>document.getElementById(i)?.textContent||'').join('')||[...(x.labels||[])].map(l=>l.textContent).join('')||x.innerText||x.title||x.querySelector('img')?.alt||'';
    if(!name.trim()) say('no name',x);
    // WCAG 2.2: 24 pixels, or a free circle of 24 pixels around the middle. Links inside a sentence are excepted.
    const r=x.getBoundingClientRect(),box=x.matches('input[type=checkbox],input[type=radio]')?(x.closest('label')||x).getBoundingClientRect():r;
    const middle=q=>[q.left+q.width/2,q.top+q.height/2],[cx,cy]=middle(box);
    const crowded=()=>[...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea')].some(y=>{
      if(y===x||x.contains(y)||y.contains(x)||!seen(y)) return false;
      const q=y.getBoundingClientRect(),dx=Math.max(q.left-cx,0,cx-q.right),dy=Math.max(q.top-cy,0,cy-q.bottom);
      return Math.hypot(dx,dy)<12;
    });
    if(Math.min(box.width,box.height)<23.5&&getComputedStyle(x).display!=='inline'&&crowded()) say(`small, ${Math.round(box.width)} by ${Math.round(box.height)}`,x);
  }
  const paint=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  // The browser itself turns every way of writing a colour into numbers.
  const rgb=c=>{paint.clearRect(0,0,1,1);paint.fillStyle=c;paint.fillRect(0,0,1,1);const [r,g,b,a]=paint.getImageData(0,0,1,1).data;return {r,g,b,a:a/255}};
  const over=(a,b)=>({r:a.r*a.a+b.r*(1-a.a),g:a.g*a.a+b.g*(1-a.a),b:a.b*a.a+b.b*(1-a.a),a:1});
  const light=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)};
  for(const x of document.querySelectorAll('main *, header *, nav *')){
    if(![...x.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||!seen(x)||x.closest(':disabled,[aria-disabled=true],svg')) continue;
    const layers=[];let picture=false;
    for(let up=x;up;up=up.parentElement){const s=getComputedStyle(up);if(s.backgroundImage!=='none'||up.matches('.player-wrap,.thumbnail')) picture=true;const c=rgb(s.backgroundColor);if(c&&c.a) layers.push(c);if(c&&c.a===1) break}
    if(picture) continue;
    const ground=layers.reverse().reduce((under,c)=>over(c,under),{r:255,g:255,b:255,a:1}),ink=over(rgb(getComputedStyle(x).color),ground);
    const [a,b]=[light(ground),light(ink)].sort((p,q)=>q-p),ratio=(a+.05)/(b+.05),s=getComputedStyle(x),size=parseFloat(s.fontSize);
    if(ratio<(size>=24||size>=18.66&&s.fontWeight>=700?3:4.5)-.01) say(`contrast ${ratio.toFixed(2)}`,x);
  }
  return wrong;
}
// Is the element with the focus in view, on top, and marked?
function focused(){
  const x=document.activeElement;
  if(!x||x===document.body) return null;
  const r=x.getBoundingClientRect(),shown=x.matches('input[type=file],input[type=checkbox],input[type=radio],.visually-hidden')?x.closest('label')||x.parentElement:x,s=getComputedStyle(shown),t=getComputedStyle(x),p=getComputedStyle(x.parentElement);
  const mark=[s,t,p].some(y=>y.outlineStyle!=='none'&&parseFloat(y.outlineWidth)>=1||y.boxShadow!=='none');
  return {what:x.outerHTML.replace(/\s+/g,' ').slice(0,120),mark,view:r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
}

async function check(){
  const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':'chrome',headless:true});
  const wrong=[];const looked={pages:0,narrow:false};let stops=0;
  const run=async(theme,[width,height],who='member')=>{
    const context=await browser.newContext({viewport:{width,height},colorScheme:theme,reducedMotion:'reduce',hasTouch:width<500});
    const page=await context.newPage();
    page.setDefaultTimeout(9000);
    let here='';
    page.on('pageerror',e=>wrong.push(`${here}: ${e.message}`));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url()),p=url.pathname;
      if(url.host!=='atlas.test') return route.abort();
      if(p==='/api/me'&&who==='visitor') return route.fulfill({json:{profile:null}});
      if(p.startsWith('/api/')&&p!=='/api/me'&&(who==='broken'||who==='visitor'&&own.test(p))) return route.fulfill({status:who==='broken'?503:401,json:{error:p.startsWith('/api/v1/')?{code:'x',message:'It did not work'}:'It did not work'}});
      if(p.startsWith('/api/')) return route.fulfill({json:(answers.find(([test])=>test.test(p))?.[1]||(()=>({items:[],next:null,topics,playlists:[],videos:[]})))()});
      const file=/^\/(app\.css|app\.js|atlas\.svg|part-\w+\.js)$/.test(p)?p.slice(1):'index.html';
      return route.fulfill({body:fs.readFileSync(path.join(folder,file)),contentType:{html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml'}[file.split('.').pop()]});
    });
    for(const p of pages){
      here=`${who==='member'?'':who+' '}${theme} ${width} /${p.replace(/0{8}-\S+?(\d)(?=\?|$)/,'$1')}`;
      await page.goto('https://atlas.test/'+p);
      if(!await page.locator('main h1').first().waitFor({state:'attached',timeout:4000}).then(()=>true,()=>false)){wrong.push(`${here}: no heading`);continue}
      await page.waitForFunction(()=>!document.querySelector('main [aria-busy=true], main .skeleton'),null,{timeout:3000}).catch(()=>{});
      // The dark desktop has the narrow menu.
      if(who==='member'&&theme==='dark'&&width===1366&&!looked.narrow){await page.getByRole('button',{name:'Toggle menu'}).click();looked.narrow=true}
      await page.waitForTimeout(80);
      looked.pages++;
      if(who==='member'&&theme==='dark'&&width===1366&&!await page.locator('.sidebar.mini').count()&&!p.startsWith('watch')) wrong.push(`${here}: the menu is not narrow`);
      for(const x of await page.evaluate(look)) wrong.push(`${here}: ${x}`);
      if(theme==='light'&&width!==820) for(let i=0;i<22;i++){
        await page.keyboard.press('Tab');
        const f=await page.evaluate(focused);
        if(!f) break;
        stops++;
        if(!f.mark) wrong.push(`${here}: focus is not marked: ${f.what}`);
        if(!f.view) wrong.push(`${here}: focus is out of view: ${f.what}`);
      }
    }
    await context.close();
  };
  try {
    const jobs=['light','dark'].flatMap(theme=>widths.map(size=>()=>run(theme,size)));
    for(const who of ['visitor','broken']) jobs.push(()=>run('light',widths[2],who),()=>run('dark',widths[0],who));
    await Promise.all([0,1,2].map(async()=>{for(let job;job=jobs.shift();) await job()}));
  } finally {await browser.close();}
  const kinds=[...new Set(wrong)];
  if(kinds.length){console.log(kinds.slice(0,60).join('\n'));throw new Error(kinds.length+' problems on '+looked.pages+' pages')}
  console.log(`PASS ${looked.pages} pages (${pages.length} addresses, light and dark, three widths, also for a visitor and with a failing server) and ${stops} stops of the Tab key: names, focus, sizes, contrast, headings, room, width, mark in the menu`);
}
check().catch(err=>{console.error(err.message);process.exitCode=1;});
