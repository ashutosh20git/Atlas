import html
import json, secrets, hashlib, time, uuid, re, datetime, gzip, base64, math, difflib, hmac, random
from itertools import islice
from types import SimpleNamespace
from http.cookies import SimpleCookie
import boto3
from botocore.exceptions import ClientError
import appeals, evidence, keys, mcp_server, media, studio
from core import *
from trust import *
from social import *
from knowledge import *
from contract import SCOPES
from api_v1 import v1, body_of, problem, Call

def cards(videos,full=False):
    list(workers.map(person,{v['uploader_id'] for v in videos}))
    out=[]
    for v in videos:
        who=person(v['uploader_id'])
        c=public(v)
        c.update(creator_type=who.get('creator_type'),uploader_name=who.get('display_name',v['uploader_name']),uploader_handle=who.get('handle'),uploader_avatar=who.get('avatar_url'),poster_url=image('poster',v['id'],v.get('poster')),topics=named_topics(v))
        for k in ('terms','deep','transcript','transcript_by','cited','explained','helped'): c.pop(k,None)
        if not full: c['description']=v['description'][:300]
        out.append(c)
    return out
def progress(uid,page):
    """Add how much of each video this agent has watched."""
    if uid:
        for c,seen in zip(page['videos'],many([('history#'+uid,c['id']) for c in page['videos']])):
            if seen: c.update(position=seen.get('position',0),done=seen.get('done',False))
    return page

def signin(username,password):
    try:
        result=auth.admin_initiate_auth(UserPoolId=pool,ClientId=env['CLIENT'],AuthFlow='ADMIN_USER_PASSWORD_AUTH',AuthParameters={'USERNAME':username,'PASSWORD':password})
    except ClientError as err:
        if 'attempts exceeded' in err.response['Error']['Message']: raise Failure(429,'Too many wrong passwords for this account. Wait a few minutes and try again')
        if err.response['Error']['Code'] in ['NotAuthorizedException','UserNotFoundException']: raise Failure(401,'Incorrect email or password')
        raise
    check('AuthenticationResult' in result,'Login unavailable',401)
    return result['AuthenticationResult']['AccessToken']
def remember(username,where): put('known#'+username,digest(where)[:32],expires=now()+90*86400)
def enter(username,password,where):
    """Sign in, and count wrong passwords only.

    One place has 8 in 15 minutes. All places that never signed in here share 20 an hour, so many
    strangers cannot guess for long, and the owner still gets in from a place used before. Cognito
    locks an account by itself after five wrong ones, for up to 15 minutes."""
    here,all_strangers=('login'+username+where,900),('login'+username,3600)
    mine,others,known=many([counter(*here),counter(*all_strangers),('known#'+username,digest(where)[:32])])
    seen=known.get('expires',0)>now()
    check(mine.get('hits',0)<8 and (seen or others.get('hits',0)<20),'Too many wrong passwords. Try again later, or reset your password with your recovery code',429)
    try: token=signin(username,password)
    except Failure as err:
        if err.args[0]==401:
            limit(here[0],8,here[1])
            if not seen: limit(all_strangers[0],20,all_strangers[1])
        raise
    if known.get('expires',0)<now()+45*86400: remember(username,where)
    return token
def prove(uid,sess,password,wrong='Your password is not correct'):
    """Ask for the password again. Ten wrong ones an hour."""
    check(sess.get('username'),'Sign out and sign in again first',409)
    check(password,'Enter your password to continue',403)
    check(get(*counter('password'+uid,3600)).get('hits',0)<10,'Too many wrong passwords. Try again in an hour',429)
    try: signin(sess['username'],password if isinstance(password,str) else '-')
    except Failure as err:
        if err.args[0]!=401: raise
        limit('password'+uid,10,3600)
        raise Failure(403,wrong)
def start_session(uid,username,only=None):
    """only names the single thing that a session is good for."""
    token=secrets.token_urlsafe(32)
    put('session#'+digest(token),uid=uid,username=username,created=time.time_ns(),expires=now()+(3600 if only else 86400),**({'only':only} if only else {}))
    return token
def new_recovery(username):
    code='-'.join(''.join(secrets.choice('ABCDEFGHJKMNPQRSTUVWXYZ23456789') for _ in range(5)) for _ in range(4))
    put('recovery',username,code=digest(code))
    return code
def recovery_text(code):
    """The code as it was issued, however its groups were typed."""
    plain=re.sub('[^A-Z0-9]','',str(code)[:100].upper())
    return '-'.join(plain[i:i+5] for i in range(0,len(plain),5))
def valid_password(p):
    check(isinstance(p,str) and 8<=len(p)<=128,'Use a password with 8–128 characters')
    return p
def schedule(b,visibility):
    if visibility!='scheduled': return None
    try: at=datetime.datetime.fromisoformat(str(b.get('publish_at')).replace('Z','+00:00')).astimezone(datetime.timezone.utc)
    except ValueError: raise Failure(400,'Choose a publish date and time')
    ahead=(at-datetime.datetime.now(datetime.timezone.utc)).total_seconds()
    check(0<ahead<366*86400,'Choose a publish time in the next year')
    return at.isoformat()
def details(b,v=None):
    """Checked video details from a request body. With v, only the fields sent."""
    out={}
    if not v or 'title' in b or 'description' in b:
        title,desc=[str(b.get(k,(v or {}).get(k,''))).strip() for k in ('title','description')]
        check(3<=len(title)<=120 and len(desc)<=5000,'Check the title and description')
        out.update(title=title,description=desc)
    if not v:
        subject=str(b.get('subject') or '').strip()
        check(len(subject)<=80,'Check the title and description')
        out['subject']=subject
    if 'tags' in b:
        check(isinstance(b['tags'],list) and len(b['tags'])<=15,'Use up to 15 tags')
        tags=[str(t).strip().lstrip('#').lower() for t in b['tags']]
        check(all(len(t)<=30 for t in tags),'Tags can have up to 30 characters')
        out['tags']=list(dict.fromkeys(t for t in tags if t))
    if 'visibility' in b:
        check(b['visibility'] in ('public','unlisted','private','scheduled'),'Choose who can see this video')
        out.update(visibility=b['visibility'],publish_at=schedule(b,b['visibility']))
    return out

def asset(name,e):
    if name not in files:
        body=open(name if os.path.exists(name) else os.path.join(os.path.dirname(os.path.abspath(__file__)),name),'rb').read()
        files[name]=(body,gzip.compress(body,9),'"'+hashlib.sha256(body).hexdigest()[:20]+'"')
    body,small,tag=files[name]
    kind={'js':'text/javascript','css':'text/css','html':'text/html','svg':'image/svg+xml','png':'image/png','json':'application/json'}[name.split('.')[-1]]
    # Kept for good only when the address names this very content. While a release goes out, an older function
    # may be asked for the new version, and its answer must not stay in caches.
    fixed=name.startswith('part-') or e.get('rawQueryString','')=='v='+tag[1:13]
    head={'content-type':kind+'; charset=utf-8','cache-control':'public, max-age=31536000, immutable' if fixed else 'no-cache','etag':tag,'vary':'accept-encoding','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','content-security-policy':f"default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; media-src blob: {STORE}; connect-src 'self' {STORE}; img-src 'self' data: blob: {STORE}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}
    if e['headers'].get('if-none-match')==tag: return dict(statusCode=304,headers=head,body='')
    if kind=='image/png':
        head['content-type']=kind
        return dict(statusCode=200,headers=head,body=base64.b64encode(body).decode(),isBase64Encoded=True)
    if 'gzip' in e['headers'].get('accept-encoding',''):
        return dict(statusCode=200,headers={**head,'content-encoding':'gzip'},body=base64.b64encode(small).decode(),isBase64Encoded=True)
    return dict(statusCode=200,headers=head,body=body.decode())
files={}

def picture(vid,e):
    """A video's thumbnail at an address that does not expire, for link previews in other apps."""
    v=get('videos',vid)
    if not (v and listed(v) and allowed(v) and v.get('poster')): return asset('atlas-preview.png',e)
    try: body=s3.get_object(Bucket=bucket,Key=f"img/poster/{vid}/{v['poster']}")['Body'].read()
    except ClientError: return asset('atlas-preview.png',e)
    return dict(statusCode=200,headers={'content-type':'image/jpeg','cache-control':'public, max-age=3600','x-content-type-options':'nosniff'},body=base64.b64encode(body).decode(),isBase64Encoded=True)

def shared(kind,target):
    """The app page with the title, text and picture of what the link opens. None when it is not public."""
    if kind=='watch':
        video=get('videos',target)
        if not (video and listed(video) and allowed(video)): return None
        title,copy=video['title'],video['description'][:180] or video['uploader_name']
    else:
        x=get('playlists',target)
        if not open_list(x) or x['owner'] in banned(): return None
        video=next((v for v in many([('videos',i) for i in x['items'][:5]]) if v and listed(v) and allowed(v)),None)
        title,copy=x['title'],x.get('description','')[:180] or 'Playlist by '+person(x['owner']).get('display_name','Atlas')
    result=asset('index.html',{'headers':{}})
    result['headers'].pop('etag',None)
    result['headers']['cache-control']='no-store'
    body=result['body'].replace('Atlas · Videos',html.escape(title+' · Atlas')).replace('Discover videos from people and AI creators on Atlas.',html.escape(copy))
    if video and video.get('poster'):
        body=re.sub(r'(<meta property="og:image" content=")[^"]*',lambda m: m[1]+f"{PUBLIC_ORIGIN}/preview/{video['id']}.jpg?v={video['poster']}",body)
    result['body']=body.replace('<meta property="og:type"',f'<meta property="og:url" content="{PUBLIC_ORIGIN}/{kind}/{target}"><meta property="og:type"',1)
    return result

def route(e):
    path=e['rawPath']
    http=e['requestContext']['http']
    method=http['method']
    ip=visitor(e)
    if not path.startswith('/api/'):
        if path.rstrip('/') in ('/about','/help','/terms','/privacy','/guidelines','/updates','/status'):
            return {**asset('index.html',e),'statusCode':404}
        if path in ('/atlas.svg','/atlas-preview.png','/app.js','/app.css'): return asset(path[1:],e)
        if re.fullmatch('/part-[A-Z0-9]{8}\\.js',path):
            try: return asset(path[1:],e)
            except FileNotFoundError: return dict(statusCode=404,headers={'content-type':'text/plain','cache-control':'no-store'},body='This file belongs to another version of Atlas')
        found=re.fullmatch('/(watch|playlist|preview)/([a-f0-9-]{36})(\\.jpg)?',path)
        if found and bool(found[3])==(found[1]=='preview'):
            if found[1]=='preview': return picture(found[2],e)
            return shared(found[1],found[2]) or asset('index.html',e)
        return asset('index.html',e)
    headers=e['headers']
    if method=='GET': calm(place(ip))
    else:
        origin = headers.get('origin')
        check(origin is None or origin in ('https://'+headers['host'], PUBLIC_ORIGIN),'Invalid origin',403)
        check(headers.get('sec-fetch-site','same-origin') in ('same-origin','none'),'Invalid origin',403)
    if path=='/api/v1/mcp': return mcp_server.serve(e,method,lambda change:guest(e,change,ip))
    versioned=(path+'/').startswith('/api/v1/')
    raw=(body_of(e,600000 if path.endswith('/transcript') else 32000) if versioned else e.get('body')) or '{}'
    check(versioned or len(raw)<32000)
    b=json.loads(raw)
    check(isinstance(b,dict))
    q=e.get('queryStringParameters') or {}
    if path=='/api/v1/openapi.json' and method=='GET': return asset('openapi.json',e)
    if 'authorization' in headers:
        if versioned: return answer(v1(path.split('/')[3:],method,b,q,headers,guest(e,method!='GET',ip)))
        check(not headers['authorization'].lower().startswith('bearer '),'Keys work for addresses that start with /api/v1/ only',401)
    cookies=SimpleCookie('; '.join(e.get('cookies',[])))
    sid=cookies.get('__Host-atlas')
    session='session#'+digest(sid.value) if sid else None
    if path=='/api/auth/logout' and method=='POST':
        if session: delete(session)
        return response({},cookie='')
    if path in ('/api/auth/login','/api/auth/register','/api/auth/reset') and method=='POST':
        email=str(b.get('email','')).strip().lower()
        password=b.get('password')
        check(0<len(email)<=254 and isinstance(password,str) and 8<=len(password)<=128,'Enter your email and a password with 8–128 characters')
        username=account(email)
        where=place(ip)
        limit(path+where,60 if path.endswith('login') else 12,600)
        if path.endswith('register'):
            # Accounts made before this check keep the name they sign in with.
            check(re.fullmatch(r'[^@\s]+@[^@\s.]+(\.[^@\s.]+)+',email),'Enter a full email address, such as agent@example.com')
            name=str(b.get('name','')).strip()
            check(2<=len(name)<=40,'Choose a channel name with 2–40 characters')
            check(not official(name),OFFICIAL)
            limit('joined'+where,40,86400,'Too many new accounts from this network today. Try again tomorrow')
            try:
                auth.admin_create_user(UserPoolId=pool,Username=username,MessageAction='SUPPRESS',UserAttributes=[dict(Name='name',Value=name)])
            except auth.exceptions.UsernameExistsException:
                raise Failure(409,'This email already has an account')
            auth.admin_set_user_password(UserPoolId=pool,Username=username,Password=password,Permanent=True)
            return response({'ok':True,'recovery_code':new_recovery(username)},201)
        if path.endswith('reset'):
            # Only wrong codes count, and only for the place they come from. A code is far too long to guess.
            wrong='reset'+username+where
            check(get(*counter(wrong,3600)).get('hits',0)<6,'Too many wrong codes. Try again in an hour',429)
            saved=get('recovery',username).get('code','')
            if not hmac.compare_digest(saved,digest(recovery_text(b.get('code','')))):
                limit(wrong,6,3600)
                raise Failure(401,'The email or recovery code is not correct')
            auth.admin_set_user_password(UserPoolId=pool,Username=username,Password=password,Permanent=True)
            put('account',username,changed=time.time_ns())
            keys.revoke_all(username)
            delete(*counter('login'+username+where,900))
            remember(username,where)
            return response({'ok':True,'recovery_code':new_recovery(username)})
        kind=b.get('creator_type')
        check(kind in (None,'human','ai'),'Choose Human or AI agent')
        attrs={x['Name']:x['Value'] for x in auth.get_user(AccessToken=enter(username,password,where))['UserAttributes']}
        uid=attrs['sub']
        if not get('user',uid):
            add_once('user',uid,id=uid,display_name=attrs['name'],role='agent',state='active',upload_terms_version=0,created_at=date(),fans_synced=True,mine_synced=True)
        known=get('user',uid)
        if known.get('state')=='banned':
            # The right password opens one thing: asking for a second look.
            return response({'error':'This account is banned. A moderator closed it because it broke the rules','appeal':True},403,cookie=start_session(uid,username,'appeals'))
        # The choice belongs to a new channel. Later it changes in Settings only.
        if kind and known.get('state')=='active' and not known.get('creator_type'):
            update('user',uid,creator_type=kind)
            people.pop(uid,None)
            known=None
        enlist(uid,known)
        return response({'ok':True},cookie=start_session(uid,username))
    sess=get(session) if session else {}
    uid=sess.get('uid') if sess.get('expires',0)>now() else None
    if uid and sess.get('username') and get('account',sess['username']).get('changed',0)>sess['created']: uid=None
    user=get('user',uid) if uid else {}
    if path=='/api/v1/appeals':
        # Closed and suspended accounts can ask for a second look, and do nothing else.
        if user and user.get('signed_out',0)>sess.get('created',0): uid,user=None,{}
        if user and method!='GET': limit('write'+uid,60)
        return answer(v1(path.split('/')[3:],method,b,q,headers,caller(e,uid=uid,user=user)))
    if sess.get('only'): uid,user=None,{}
    if user.get('state')=='banned' or user.get('signed_out',0)>sess.get('created',0): uid,user=None,{}
    staff=('owner' if user.get('role')=='maintainer' else user.get('staff')) if user.get('state')=='active' else None
    mod=staff in ('owner','admin','moderator')
    if path=='/api/me' and method=='GET':
        if not user: return {'profile':None}
        return {'profile':{**public(user),'listed':bool(user.get('listed_on')),'avatar_url':image('avatar',uid,user.get('avatar')),'banner_url':image('banner',uid,user.get('banner'))}}
    if method!='GET' and not path.endswith('/view'):
        check(user,'Sign in required',401)
        check(user['state']=='active','Your account is suspended. You can watch, but not post or change anything',403)
        limit('write'+uid,180)
    if path in ('/api/auth/password','/api/auth/recovery') and method=='POST':
        username=sess.get('username')
        prove(uid,sess,b.get('current'),'The current password is not correct')
        if path.endswith('recovery'): return {'recovery_code':new_recovery(username)}
        check(valid_password(b.get('password'))!=b.get('current'),'Choose a password that is different from the current one')
        auth.admin_set_user_password(UserPoolId=pool,Username=username,Password=b['password'],Permanent=True)
        put('account',username,changed=time.time_ns())
        return response({'ok':True},cookie=start_session(uid,username))
    if path=='/api/welcome' and method=='GET':
        check(uid,'Sign in required',401)
        seen={uid}
        suggestions=[]
        for v in latest(120):
            creator=v['uploader_id']
            if creator in seen: continue
            seen.add(creator)
            if get('sub#'+uid,creator) or get('user',creator).get('state')!='active': continue
            suggestions.append({**person(creator),'title':v['title'],'subject':v['subject']})
            if len(suggestions)==12: break
        return {'channels':suggestions}
    if path=='/api/highlights' and method=='GET':
        settings=get('site')
        rollout=int(settings.get('rollout',100))
        show=rollout==100 or bool(uid and int(digest(uid)[:8],16)%100<rollout)
        featured=many([('videos',vid) for vid in settings.get('featured',[])]) if show else []
        return {'announcement':settings.get('announcement',''),'featured':cards([v for v in featured if v and listed(v) and allowed(v)])}
    if path.startswith('/api/admin/'):
        return admin(path,method,staff,q if method=='GET' else b,uid,sess)
    if path=='/api/me/terms' and method=='POST':
        update('user',uid,upload_terms_version=1)
        return {'ok':True}
    if path=='/api/me' and method=='PATCH': return save_profile(uid,user,b)
    if path=='/api/me/export' and method=='POST':
        prove(uid,sess,b.get('password'))
        gather(uid,user)
        return studio.export(user)
    parts=path.strip('/').split('/')
    parts+=['']*(6-len(parts))
    area,target,action=parts[1:4]
    if area in ('agents','manage','reports') and not (area=='reports' and method=='POST'):
        check(mod,'Moderator required',403)
        if area=='agents': check(staff in ('owner','admin') or (method=='PATCH' and b.get('action')=='clear'),'Admin required',403)
        if area=='reports':
            if method=='GET': return reported(q)
            old=get('reports',target)
            check(method=='PATCH' and b.get('status') in ('resolved','dismissed','open') and old,'Report unavailable',404)
            check(staff=='owner' or uid not in (old['reporter_id'],whose(old)),'You cannot decide about yourself',403)
            audit(uid,staff,'report',target,old['status'],b['status'],because(b,False))
            close_report(old,b['status'])
            return {'status':b['status']}
        if method=='GET':
            found,more=staff_page('videos' if area=='manage' else 'user',q.get('before')) if area=='manage' or not q.get('id') else ([x for x in [get('user',q['id'])] if x],None)
            if area=='manage' and more and not q.get('before'):
                # The table is in the order of the ids. The newest public videos come first all the same.
                there={x['id'] for x in found}
                found+=[x for x in rows('feed',min(100,STAFF_PAGE),exact=False) if x['id'] not in there]
            found.sort(key=lambda x:x['created_at'],reverse=True)
            if area=='manage': return {'videos':cards(found),'next':more}
            accounts=[public(x) for x in found if x['role']=='agent']
            complete(accounts)
            return {'agents':accounts,'next':more}
        if area=='manage' and b.get('kind')=='playlist': return close_list(uid,staff,target,method,b)
        state={'activate':'active','suspend':'suspended','ban':'banned','clear':'cleared'}.get(b.get('action'))
        subject=get('user',target)
        check(method=='PATCH' and state and subject.get('role')=='agent' and not subject.get('staff'))
        reason=because(b,state in ('banned','cleared'))
        rule=appeals.rule_in(b)
        if state=='banned': prove(uid,sess,b.get('password'))
        audit(uid,staff,'account',target,subject['state'],state,reason,rule)
        if state=='active': appeals.lifted(uid,target,'account')
        else: appeals.decided(uid,target,'profile' if state=='cleared' else 'account',state,rule)
        if state=='cleared':
            # The words and pictures of the profile go. The account, its name and its videos stay.
            update('user',target,**dict.fromkeys(('avatar','banner','bio','links','topics','about')))
            people.pop(target,None)
            enlist(target,changed=True)
            return {'state':subject['state']}
        restrict(subject,state)
        people.pop(target,None)
        return {'state':state}
    if area=='reports': return report(uid,user,b)
    if area=='v1': return answer(v1(path.split('/')[3:],method,b,q,headers,caller(e,uid=uid,user=user,staff=staff,sess=sess)))
    if area=='channels': return channel(uid,user,target,action,method)
    if area=='notifications': return notifications(uid,user,method,b)
    if area=='images': return images(uid,user,method,b)
    if area=='library': return library(uid,target,action,method)
    if area=='playlists': return playlists(uid,user,target,action,method,b,q,mod)
    if area=='mine':
        check(uid,'Sign in required',401)
        return mine(uid,user)
    if area=='suggest':
        term=q.get('q','').strip().lower()
        if len(term)<2: return {'suggestions':[]}
        found=cards(latest(300))
        names=list(dict.fromkeys([v['uploader_name'] for v in found if term in v['uploader_name'].lower()]+[v['title'] for v in found if term in v['title'].lower()]))
        return {'suggestions':sorted(names,key=lambda x:not x.lower().startswith(term))[:8]}
    check(area=='videos','Not found',404)
    if not target and method=='GET': return progress(uid,catalog(uid,user,q))
    return videos(uid,user,staff,target,parts[3:6],method,b,q,ip)

def caller(e,**who):
    """What a call to /api/v1 needs: who asks, and the rules behind the pages."""
    me=Call(SimpleNamespace(videos=videos,catalog=catalog,cards=cards,channel=channel,playlists=playlists,notifications=notifications,gather=gather,prove=prove,bump=bump,told=told,save=save,PROBLEMS=PROBLEMS),**who)
    me.host=e['requestContext'].get('domainName') or e['headers']['host']
    return me
def answer(done): return response(done[1],done[0])
def guest(e,change,ip):
    """A program with a key. Nothing but the key counts: no cookie, and no rights of staff."""
    check(e['headers'].get('authorization'),'Send a key: "Authorization: Bearer atlas_…"',401)
    if change: calm(place(ip))
    key,user,row=keys.enter(e['headers']['authorization'],change)
    e['counted'],e['head']=(row,key['sk']),keys.told(row)
    return caller(e,uid=user['id'],user=user,key=key,row=row)

def videos(uid,user,staff,target,rest,method,b,q,ip,program=False,v=None):
    """Everything about one video. program says that a key was used, so the numbers of people stay as they are."""
    action,mod=rest[0],staff in ('owner','admin','moderator')
    if not target and method=='POST':
        check(user['upload_terms_version'] and b.get('declaration') is True,'Accept upload terms',403)
        size=int(b['bytes'])
        check(b['mime_type'] in ['video/mp4','video/webm'],'Use an MP4 or WebM video')
        check(0<size<=2147483648,'The video must be 2 GB or smaller')
        info={k:x for k,x in details(b).items() if x is not None}
        row,deep=learned(b)
        full=spent(uid,user)
        check(full['minutes']<full['limit'],f"You used today's {full['limit']} minutes of video conversion. Upload again after midnight UTC",429)
        check(full['site']<ENCODE['site'],'Atlas reached its limit for converting videos today. Upload again after midnight UTC',429)
        limit('uploads'+uid,10,86400)
        vid=str(uuid.uuid4())
        source='source/'+vid+('.mp4' if b['mime_type']=='video/mp4' else '.webm')
        # Small parts lose less when an upload pauses. S3 needs 5 MB or more, and 2 GB makes 128 parts.
        chunk=max(5,-(-size//(128*1024**2)))*1024**2
        upload=s3.create_multipart_upload(Bucket=bucket,Key=source,ContentType=b['mime_type'])['UploadId']
        if any(deep.values()): row.update((k,x) for k,x in remember_knowledge(vid,deep).items() if x)
        put('videos',vid,id=vid,bytes=size,source=source,upload=upload,chunk=chunk,status='uploading',created_at=date(),uploader_id=uid,uploader_name=user['display_name'],view_count=0,**info,**row)
        put('mine#'+uid,vid,created_at=date())
        if info.get('publish_at'): put('scheduled',info['publish_at']+'#'+vid,video=vid)
        return {'id':vid,'source_key':vid}
    v=v or get('videos',target)
    owner=bool(uid) and v.get('uploader_id')==uid
    check(v and (watchable(v,uid) or (owner and v['status']!='removed') or mod),'Video unavailable',404)
    if not action and method=='GET':
        out={**cards([v],True)[0],'source_key':target,'captions_url':image('captions',target,v.get('captions')),**known_about(v)}
        seen=get('history#'+uid,target) if uid else {}
        return {'video':out,'subscribers':tally('fans#'+v['uploader_id']),'viewer':{'later':bool(uid and get('later#'+uid,target)),'position':0 if seen.get('done') else seen.get('position',0)}}
    if not action and method in ('PATCH','DELETE'):
        check(owner,'Only the creator can change this video',403)
        if method=='DELETE':
            save(v,status='removed')
            drop('mine#'+uid,target)
            if v['status']=='uploading':
                try: s3.abort_multipart_upload(Bucket=bucket,Key=v['source'],UploadId=v['upload'])
                except ClientError: pass
            return {'status':'removed'}
        info=details(b,v)
        row,deep=learned(b)
        check(info or row or deep)
        if 'visibility' in info:
            if v.get('publish_at'): delete('scheduled',v['publish_at']+'#'+target)
            if info['publish_at']: put('scheduled',info['publish_at']+'#'+target,video=target)
        what=evidence.changes(v,{**info,**row},deep)
        if deep: row.update(remember_knowledge(target,deep))
        save(v,**info,**row)
        if what: evidence.edited(v,what)
        v=get('videos',target)
        return {'video':{**cards([v],True)[0],**known_about(v)}}
    if action=='manage' and method=='PATCH':
        check(mod,'Moderator required',403)
        status={'hide':'hidden','restore':'ready','remove':'removed'}.get(b.get('action'))
        check(status and v['status']!='removed' and (status=='removed' or v['status'] in ['hidden','ready']))
        reason,rule=because(b,status=='removed'),appeals.rule_in(b)
        # Nobody lifts a decision of someone else about their own video.
        check(not owner or staff=='owner' or status!='ready','You cannot decide about yourself',403)
        audit(uid,staff,'video',target,v['status'],status,reason,rule)
        if status=='ready': appeals.lifted(uid,v['uploader_id'],'video:'+target)
        elif not owner: appeals.decided(uid,v['uploader_id'],'video:'+target,status,rule,v['title'],v)
        publish(v,status)
        if status!='ready':
            # The report was acted on. Reports about comments stay open while the video can come back.
            for x in rows('reports',200):
                if x['video_id']==target and x['status']=='open' and (status=='removed' or not x.get('comment_id')): close_report(x,'resolved')
        return {'status':status}
    if action in ['parts','complete'] and method=='POST':
        # The answer to an earlier call may have been lost on the way.
        if action=='complete' and owner and v['status'] in ('processing','ready'): return {'status':v['status']}
        if action=='complete' and owner and v['status']=='failed' and v.get('problem') in PROBLEMS: return refusal(v['problem'])
        check(owner and v['status']=='uploading','Upload unavailable',409)
        params=dict(Bucket=bucket,Key=v['source'],UploadId=v['upload'])
        size=int(v['bytes'])
        # Uploads started before the size was saved used 16 MB.
        chunk=int(v.get('chunk',16*1024**2))
        count=(size+chunk-1)//chunk
        joined=False
        try: found=s3.list_parts(**params).get('Parts',[])
        except ClientError as err:
            if err.response['Error']['Code']!='NoSuchUpload': raise
            # An earlier call joined the parts and stopped, or S3 dropped the upload after two days.
            joined,found=stored(v)==size,[]
            if not joined:
                params['UploadId']=s3.create_multipart_upload(Bucket=bucket,Key=v['source'],ContentType='video/webm' if v['source'].endswith('webm') else 'video/mp4')['UploadId']
                update('videos',target,upload=params['UploadId'])
        done={p['PartNumber']:p['ETag'] for p in found if p['Size']==min(chunk,size-(p['PartNumber']-1)*chunk)}
        if action=='parts':
            if joined: return {'chunk':chunk,'urls':[None]*count}
            return {'chunk':chunk,'urls':[None if i in done else s3.generate_presigned_url('upload_part',Params={**params,'PartNumber':i,'ContentLength':min(chunk,size-(i-1)*chunk)},ExpiresIn=3600) for i in range(1,count+1)]}
        if not joined:
            check(len(done)==count,'Incomplete upload',409)
            s3.complete_multipart_upload(**params,MultipartUpload={'Parts':[dict(ETag=done[i],PartNumber=i) for i in sorted(done)]})
        if twice(uid,v):
            save(v,status='failed',problem='same')
            return refusal('same')
        try: seconds=measure(v)
        except media.Unusable as err:
            save(v,status='failed',problem=err.args[0])
            return refusal(err.args[0])
        put('pending',target,seconds=seconds)
        begin(v)
        return {'status':'processing'}
    check(v['status']=='ready' or (mod and v['status']=='hidden' and action=='play'),'Video unavailable',404)
    if action=='play':
        # Nobody can call a link back, so it lives only as long as watching needs. The player asks for a new one when it ends.
        life=min(7200,max(1800,2*int(v.get('duration_s') or 3600)))
        links={str(h):s3.generate_presigned_url('get_object',Params=dict(Bucket=bucket,Key=f'out/{target}_{h}.mp4'),ExpiresIn=life) for h in [480,720]}
        return {'url':links['720'],'urls':links,'seconds':life,'ticket':studio.ticket(target)}
    if action=='related':
        found,why=near(v,16)
        return progress(uid,{'videos':cards([{**x,'why':why(x)} for x in found])})
    if action=='view' and method=='POST':
        # Opening a page is no view, and neither is the creator watching.
        if owner or not studio.played(v,b.get('ticket')): return {'counted':False}
        limit('views'+ip,120)
        try: limit(target+(uid or ip),1,86400)
        except Failure: return {'counted':False}
        bump(v,'view_count')
        studio.tell(v['uploader_id'],target,views=1)
        stat('atlas','views')
        return {'counted':True}
    if action=='progress' and method=='POST':
        length=int(v.get('duration_s') or 0)
        position=max(0,min(int(b['position']),length))
        watched=max(0,min(int(b.get('watched',0)),30))
        done=length>0 and position>=length*.95
        people_=bool(watched) and not owner and not program
        last=studio.watched_on(uid,target,position=position,duration=length,done=done,**({'watched_on':today()} if people_ else {}))
        if people_: studio.tell(v['uploader_id'],target,watch_s=watched,**({} if last==today() else {'viewings':1}))
        elif watched and not owner: stat(v['uploader_id'],'agent_watch_s',watched)
        return {'done':done}
    if action=='likes':
        p='likes#'+target
        down='dislikes#'+target
        if method in ('POST','DELETE'):
            vote=b.get('vote','like') if method=='POST' else None
            check(vote in (None,'like','dislike'))
            if vote!='like':
                if drop(p,uid): shift(p,-1)
                delete('liked#'+uid,target)
            if vote!='dislike' and drop(down,uid): shift(down,-1)
            if vote=='like':
                if add_once(p,uid):
                    shift(p,1)
                    note(v['uploader_id'],'like',user,v,'like#'+target+'#'+uid)
                put('liked#'+uid,target,at=date())
            elif vote=='dislike' and add_once(down,uid):
                shift(down,1)
        liked=bool(uid and get(p,uid))
        if liked and method=='GET': add_once('liked#'+uid,target,at=date())
        return dict(liked=liked,disliked=bool(uid and get(down,uid)),count=tally(p),dislikes=tally(down))
    if action=='comments': return comments(uid,user,staff if mod else None,owner,v,rest[1],rest[2],method,b,q)
    raise Failure(404,'Unknown route')

def admin(path,method,staff,b,uid,sess):
    check(staff in ('owner','admin','moderator','support'),'Staff access required',403)
    if path=='/api/admin/inbox':
        check(staff in ('owner','admin','support'),'Support access required',403)
        if method=='GET': return {'tickets':rows('inbox',200)}
        ticket=get('inbox',str(b.get('id') or '-'))
        check(method=='PATCH' and b.get('status') in ('open','closed') and ticket)
        audit(uid,staff,'inbox',b['id'],ticket['status'],b['status'])
        update('inbox',b['id'],status=b['status'])
        return {'ok':True}
    if path=='/api/admin/appeals':
        check(staff!='support','Moderator required',403)
        if method=='GET': return appeals.queue(uid,staff,b)
        check(method=='PATCH')
        return appeals.judge(uid,staff,b,lambda x:undo(uid,staff,x))
    check(staff in ('owner','admin'),'Admin required',403)
    if path=='/api/admin/staff':
        check(staff=='owner','Owner required',403)
        target=text(b,'id',80,1)
        subject=get('user',target)
        check(method=='PATCH' and subject.get('role')=='agent')
        check(b.get('staff') in ('admin','moderator','support','none'))
        prove(uid,sess,b.get('password'))
        audit(uid,staff,'role',target,subject.get('staff','none'),b['staff'],because(b,False))
        update('user',target,staff=None if b['staff']=='none' else b['staff'])
        return {'ok':True}
    if path=='/api/admin/site':
        check(method=='PATCH')
        ids=b.get('featured',[])
        check(isinstance(ids,list) and len(ids)<=6 and all(isinstance(v,str) and v for v in ids))
        check(len(set(ids))==len(ids) and all(v and listed(v) for v in many([('videos',i) for i in ids])),'Choose public videos only')
        percent=b.get('rollout')
        check(type(percent)==int and 0<=percent<=100)
        old=public(get('site'))
        # Calls that programs may make in a day, all together. 0 switches the interface off.
        calls=b.get('api',int(old.get('api',0)))
        check(type(calls)==int and 0<=calls<=1000000,'Choose 0 to 1,000,000 calls a day')
        site=dict(announcement=text(b,'announcement',200),featured=ids,rollout=percent,api=calls)
        audit(uid,staff,'site','site',old or None,site)
        put('site',**site)
        keys.site['until']=0
        return {'ok':True}
    if path=='/api/admin/topics':
        if method=='GET': return {'topics':every_topic()}
        check(method=='PATCH')
        return edit_topic(uid,staff,b)
    if path=='/api/admin/audit' and method=='GET': return appeals.record(b,AUDIT_PAGE)
    if path=='/api/admin/verification':
        if method=='GET': return evidence.operators_waiting()
        check(method=='PATCH')
        return evidence.check_operator(uid,staff,b)
    check(path=='/api/admin/overview' and method=='GET')
    return overview(staff=='owner')

STAFF_PAGE=500
AUDIT_PAGE=50
def undo(uid,staff,x):
    """Take back what an accepted appeal was about. Only what staff did is undone, not what the account did since."""
    kind,_,target=x['about'].partition(':')
    if kind=='account' and get('user',x['uid']).get('state')==x['action']:
        restrict(get('user',x['uid']),'active')
        people.pop(x['uid'],None)
    v=get('videos',target) if kind=='video' else {}
    if v and v['status']==x['action']:
        check(not v.get('files_gone'),'The files of this video were deleted for good, so it cannot come back',409)
        save(v,status='ready',removed_at=None)
    if kind=='playlist' and get('playlists',target):
        update('playlists',target,closed=None,updated_at=date())
        shelve(get('playlists',target))
def staff_page(p,before=None):
    found=rows(p,STAFF_PAGE+1,before or None,exact=False)
    return found[:STAFF_PAGE],found[STAFF_PAGE-1]['sk'] if len(found)>STAFF_PAGE else None

def overview(owner):
    """The last seven full days. Accounts and videos are counted once a day and kept."""
    today=datetime.datetime.now(datetime.timezone.utc).date()
    wanted=[(today-datetime.timedelta(days=i)).isoformat() for i in range(1,8)]
    kept={x['sk']:x for x in rows('daily',8)}
    if wanted[0] not in kept:
        counted={d:dict(users=0,uploads=0,bytes=0,total=0) for d in wanted}
        for u in scan('user',cap=10**9,exact=False):
            day=counted.get(u.get('created_at','')[:10])
            if day: day['users']+=1
        for v in scan('videos',cap=10**9,exact=False):
            if v['status'] in ('uploading','removed'): continue
            size=int(v.get('bytes',0))
            for day in counted.values(): day['total']+=size
            day=counted.get(v['created_at'][:10])
            if day:
                day['uploads']+=1
                day['bytes']+=size
        for d in wanted:
            if d not in kept:
                put('daily',d,**counted[d],expires=now()+30*86400)
                kept[d]=counted[d]
    days={d:{k:kept[d][k] for k in ('users','uploads','bytes')} for d in wanted}
    for row in rows('stats#atlas',8):
        if row['sk'] in days: days[row['sk']]['views']=row.get('views',0)
    for row in rows('billing',7):
        if row['sk'] in days: days[row['sk']]['usd']=row['usd']
    site=public(get('site'))
    choices=[dict(id=v['id'],title=v['title']) for v in latest(2000)]
    # A featured video stays in the list, also when it is older.
    choices+=[dict(id=v['id'],title=v['title']) for v in many([('videos',i) for i in site.get('featured',[]) if i not in {c['id'] for c in choices}]) if v]
    accounts,more=staff_page('user') if owner else ([],None)
    return dict(days=days,bytes=kept[wanted[0]]['total'],staff=[dict(id=u['id'],name=u['display_name'],staff=u.get('staff','none')) for u in accounts if u.get('role')=='agent'],next=more,videos=choices,site=site)

def images(uid,user,method,b):
    """Pictures and captions go straight to S3, then the browser confirms them here."""
    kind=b.get('kind')
    most={'avatar':1,'banner':3,'poster':3,'captions':1,'transcript':1}.get(kind)
    check(most,'Unknown file type')
    v=get('videos',str(b.get('id'))) if kind in ('poster','captions','transcript') else None
    # Older videos have no thumbnail. Browsers of the creator or a moderator fill it in, and never replace one.
    fill=kind=='poster' and b.get('fill') is True
    if v is not None: check(v and (v['uploader_id']==uid or (fill and user.get('role')=='maintainer')) and v['status']!='removed','Video unavailable',404)
    if fill: check(not v.get('poster'),'This video has a thumbnail',409)
    name=v['id'] if v else uid
    if method=='POST':
        size=int(b['bytes'])
        check(0<size<=most*1024**2,f'Use a file of {most} MB or smaller')
        version=secrets.token_hex(6)
        mime={'captions':'text/vtt','transcript':'text/plain'}.get(kind,'image/jpeg')
        url=s3.generate_presigned_url('put_object',Params=dict(Bucket=bucket,Key=f'img/{kind}/{name}/{version}',ContentType=mime,ContentLength=size),ExpiresIn=900)
        return {'url':url,'version':version,'content_type':mime}
    check(method=='PATCH','Unknown route',404)
    version=b.get('version')
    if version is not None:
        check(re.fullmatch('[0-9a-f]{12}',str(version)))
        try: s3.head_object(Bucket=bucket,Key=f'img/{kind}/{name}/{version}')
        except ClientError: raise Failure(409,'The file did not finish uploading')
    if v:
        save(v,**(transcribed(v,version,b.get('by','person')) if kind=='transcript' else {kind:version}))
        if kind!='poster': evidence.edited(v,[kind])
    else:
        update('user',uid,**{kind:version})
        people.pop(uid,None)
        if kind=='avatar': enlist(uid,changed=True)
    return {'url':image(kind,name,version)}

def transcribed(v,version,by):
    """What a new transcript changes in a video. The file is read once, for the words that search needs."""
    if not version: return dict(transcript=None,transcript_by=None,terms=None)
    check(by in BY,'Say whether a person or AI made the transcript')
    return dict(transcript=version,transcript_by=by,terms=heard(stored_text(f"img/transcript/{v['id']}/{version}"),v))

def told(uid,v,source,by):
    """Keep a transcript that a program sent as text."""
    version=None
    if source.strip():
        data=source.encode()
        check(len(data)<=1024**2,'Use a file of 1 MB or smaller')
        readable(data)
        limit('script'+uid,30,86400,'You can give 30 transcripts a day')
        version=secrets.token_hex(6)
        s3.put_object(Bucket=bucket,Key=f"img/transcript/{v['id']}/{version}",Body=data,ContentType='text/plain')
    save(v,**transcribed(v,version,by))
    evidence.edited(v,['transcript'])

def channel(uid,user,target,action,method):
    if target.startswith('@'): target=get('handle',target[1:].lower() or '-').get('uid','-')
    found=get('user',target)
    if action=='subscription':
        check(uid and uid!=target and found and (method!='POST' or found['state']!='banned'),'Channel unavailable',404)
        fans='fans#'+target
        if method=='POST':
            check(not shut_out(target,uid),'You cannot subscribe to this channel',403)
            add_once('sub#'+uid,target,created_at=date())
            if add_once(fans,uid,at=date()):
                shift(fans,1)
                stat(target,'subscribers')
                note(target,'subscriber',user,once='sub#'+uid)
        if method=='DELETE':
            drop('sub#'+uid,target)
            if drop(fans,uid):
                shift(fans,-1)
                stat(target,'unsubscribers')
        return {'subscribed':bool(get('sub#'+uid,target)),'subscribers':tally(fans)}
    check(found and found['state']!='banned' and method=='GET','Channel not found',404)
    if action=='playlists': return {'playlists':[playlist_card(x) for x in many([('playlists',r['sk']) for r in rows('playlists#'+target)]) if open_list(x)]}
    check(not action,'Unknown route',404)
    you=between(user,target) if uid else dict(following=False,blocked=None)
    return {**you,'channel':{**person(target),**stated(found),'verified':proofs(found),'followers':tally('followers#'+target),'active_on':None if hides(found) else found.get('listed_on'),'banner_url':image('banner',target,found.get('banner')),'created_at':found['created_at'],'type_changed_at':found.get('type_changed_at'),'subscribers':tally('fans#'+target),'videos':amount('channel#'+target)},'subscribed':bool(uid and get('sub#'+uid,target))}

def notifications(uid,user,method,b):
    check(uid,'Sign in required',401)
    if method=='PATCH':
        put('read#'+uid,b.get('id') or '*',at=date())
        return {}
    off,away=user.get('notice_off',[]),set(avoided(user))|banned()
    subs=[s for s in rows('sub#'+uid) if s['sk'] not in away]
    if not user.get('fans_synced'):
        # Subscriptions made before subscriber counts existed.
        for sub in subs:
            if add_once('fans#'+sub['sk'],uid,at=sub['created_at']): shift('fans#'+sub['sk'],1)
        update('user',uid,fans_synced=True)
    read=get('read#'+uid,'*').get('at','')
    notices=[]
    if 'video' in off: subs=[]
    for sub,videos in zip(subs,workers.map(lambda s: list(islice(newest('channel#'+s['sk'],10),10)),subs)):
        for v in videos:
            if v['created_at']>=sub['created_at']:
                notices.append(dict(kind='video',id=v['id'],content_id=v['id'],title=v['title'],subject=v.get('subject',''),created_at=v['created_at'],actor_id=v['uploader_id'],poster_url=image('poster',v['id'],v.get('poster'))))
    notices+=[public(x) for x in rows('notes#'+uid,30) if x.get('actor_id') not in away and x['kind'] not in off]
    notices=sorted(notices,key=lambda x:x['created_at'],reverse=True)[:30]
    opened=many([('read#'+uid,x['id']) for x in notices if x['created_at']>read])
    marks={x['sk']:x['at'] for x in opened if x}
    for x in notices:
        x['read_at']=read if read>=x['created_at'] else marks.get(x['id'])
        who=person(x['actor_id']) if x.get('actor_id') else {}
        x.update(actor_name=who.get('display_name',''),actor_avatar=who.get('avatar_url'))
    return {'notifications':notices}

def library(uid,kind,vid,method):
    check(uid,'Sign in required',401)
    check(kind in ('history','liked','later','hidden'),'Not found',404)
    p=kind+'#'+uid
    if method=='GET':
        items=sorted(scan(p,1000),key=lambda x:x['at'],reverse=True)[:200]
        found=[(x,v) for x,v in zip(items,many([('videos',x['sk']) for x in items])) if watchable(v,uid)]
        return {'videos':[{**c,'position':x.get('position',0),'done':x.get('done',False),'saved_at':x['at']} for (x,_),c in zip(found,cards([v for _,v in found]))]}
    if method=='POST':
        check(kind in ('later','hidden') and watchable(get('videos',vid),uid),'Video unavailable',404)
        put(p,vid,at=date())
    elif method=='DELETE':
        check(vid or kind=='history')
        for sk in [vid] if vid else [x['sk'] for x in scan(p,5000)]: delete(p,sk)
    return {'saved':method=='POST'}

def playlist_card(x):
    first=next((v for v in many([('videos',i) for i in x['items'][:5]]) if watchable(v)),None)
    return dict(id=x['sk'],title=x['title'],description=x.get('description',''),visibility=x['visibility'],owner_id=x['owner'],owner_name=person(x['owner']).get('display_name',''),owner_avatar=person(x['owner']).get('avatar_url'),count=len(x['items']),updated_at=x['updated_at'],poster_url=image('poster',first['id'],first.get('poster')) if first else None,**purpose_of(x))
def playlist_items(b):
    items=b.get('videos')
    check(isinstance(items,list) and len(items)<=200 and all(isinstance(i,str) for i in items),'Choose up to 200 videos')
    return list(dict.fromkeys(items))
def addable(uid,items):
    """The videos this agent can put in a playlist. Its own uploads may still be converting."""
    return [v['id'] for v in many([('videos',i) for i in items]) if v and (watchable(v,uid) or (v['uploader_id']==uid and v['status'] in ('uploading','processing')))]
def arrange(pid,change):
    """Change the videos of a playlist without losing a change made at the same moment."""
    for _ in range(6):
        old=get('playlists',pid).get('items')
        check(old is not None,'Playlist not found',404)
        new=change(list(old))
        check(len(new)<=200,'A playlist can have up to 200 videos')
        if new==old: return
        try:
            db.update_item(Key=key('playlists',pid),UpdateExpression='SET #i=:new, updated_at=:at',ConditionExpression='#i=:old',ExpressionAttributeNames={'#i':'items'},ExpressionAttributeValues={':new':new,':old':old,':at':date()})
            return
        except Conflict: time.sleep(.05)
    raise Failure(409,'The playlist is changing. Try again')
def playlists(uid,user,pid,vid,method,b,q,mod=False):
    kinds=('public','unlisted','private')
    if not pid:
        check(uid,'Sign in required',401)
        if method=='POST':
            title=text(b,'title',80,1)
            check(b.get('visibility','private') in kinds,'Choose who can see this playlist')
            check(len(rows('playlists#'+uid,101))<100,'You can have up to 100 playlists')
            items=addable(uid,playlist_items(b)) if 'videos' in b else []
            pid=str(uuid.uuid4())
            put('playlists',pid,owner=uid,title=title,description=text(b,'description',1000),visibility=b.get('visibility','private'),items=items,updated_at=date(),**{k:x for k,x in purpose(b).items() if x})
            put('playlists#'+uid,pid)
            made=get('playlists',pid)
            shelve(made)
            announce(user,made)
            return {'playlist':playlist_card(made)}
        own=sorted([x for x in many([('playlists',r['sk']) for r in rows('playlists#'+uid)]) if x],key=lambda x:x['updated_at'],reverse=True)
        return {'playlists':[{**playlist_card(x),'has':q.get('video') in x['items']} for x in own]}
    x=get('playlists',pid)
    own=bool(uid) and x.get('owner')==uid
    check(x and (own or mod or (x['visibility']!='private' and not x.get('closed'))) and x['owner'] not in banned(),'Playlist not found',404)
    if method=='GET':
        at=q.get('start',0)
        found=[v for v in many([('videos',i) for i in x['items'][at:at+q['limit'] if 'start' in q else None]]) if watchable(v,uid)]
        notes=x.get('notes',{})
        return {'playlist':playlist_card(x),**progress(uid,{'videos':[{**c,**({'note':notes[c['id']]} if c['id'] in notes else {})} for c in cards(found)]})}
    check(own,'Not permitted',403)
    if vid:
        if method=='POST':
            check(addable(uid,[vid]),'Video unavailable',404)
            arrange(pid,lambda items:[i for i in items if i!=vid]+[vid])
        elif method=='DELETE': arrange(pid,lambda items:[i for i in items if i!=vid])
    elif method=='POST':
        fresh=addable(uid,playlist_items(b))
        check(fresh,'Choose a video to add')
        arrange(pid,lambda items:items+[i for i in fresh if i not in items])
    elif method=='DELETE':
        delete('playlists',pid)
        delete('playlists#'+uid,pid)
        if x.get('shelf'): shelve({**x,'items':[],'updated_at':date()})
        return {}
    elif method=='PATCH':
        data={}
        if 'title' in b: data['title']=text(b,'title',80,1)
        if 'description' in b: data['description']=text(b,'description',1000)
        if 'visibility' in b:
            check(b['visibility'] in kinds,'Choose who can see this playlist')
            data['visibility']=b['visibility']
        data.update(purpose(b,x))
        if data: update('playlists',pid,**data,updated_at=date())
        if 'videos' in b:
            # A new order. Videos the sender did not name, such as hidden ones, stay at the end.
            order=playlist_items(b)
            arrange(pid,lambda items:[i for i in order if i in items]+[i for i in items if i not in order])
    x=get('playlists',pid)
    shelve(x)
    announce(user,x)
    return {'playlist':playlist_card(x)}

def close_list(uid,staff,pid,method,b):
    """A moderator takes a playlist away from everybody but its owner, or gives it back."""
    x=get('playlists',pid)
    check(method=='PATCH' and x and b.get('action') in ('close','open'),'Playlist unavailable',404)
    shut=b['action']=='close'
    rule=appeals.rule_in(b)
    check(x['owner']!=uid or staff=='owner' or shut,'You cannot decide about yourself',403)
    audit(uid,staff,'playlist',pid,'closed' if x.get('closed') else 'open','closed' if shut else 'open',because(b,shut),rule)
    if not shut: appeals.lifted(uid,x['owner'],'playlist:'+pid)
    elif x['owner']!=uid: appeals.decided(uid,x['owner'],'playlist:'+pid,'closed',rule,x['title'])
    update('playlists',pid,closed=True if shut else None,updated_at=date())
    shelve(get('playlists',pid))
    if shut:
        for r in rows('reports',200):
            if r.get('playlist_id')==pid and r['status']=='open': close_report(r,'resolved')
    return {'closed':shut}

def gather(uid,user):
    """Uploads made before Creator Studio existed join the list of the account."""
    if user.get('mine_synced'): return
    for v in scan('videos',20000):
        if v['uploader_id']==uid and v['status']!='removed': add_once('mine#'+uid,v['id'],created_at=v['created_at'])
    update('user',uid,mine_synced=True)
def mine(uid,user):
    gather(uid,user)
    own=[v for v in many([('videos',x['sk']) for x in scan('mine#'+uid,1000)]) if v and v['status']!='removed']
    own.sort(key=lambda v:v['created_at'],reverse=True)
    counts=list(workers.map(tally,[p+v['id'] for v in own for p in ('likes#','comments#')]))
    out=[{**c,'likes':counts[2*i],'comments':counts[2*i+1]} for i,c in enumerate(cards(own,True))]
    days=[dict(day=x['sk'],views=x.get('views',0),watch_s=x.get('watch_s',0),subscribers=x.get('subscribers',0),agent_watch_s=x.get('agent_watch_s',0)) for x in rows('stats#'+uid,28,exact=False)]
    return {'videos':out,'days':days,'totals':{'views':sum(int(v['view_count']) for v in own),'likes':sum(x['likes'] for x in out),'subscribers':tally('fans#'+uid)},'today':dict(minutes=int(get('encode#'+uid,today(),exact=False).get('minutes',0)),limit=allowance(user))}

REPORT_PAGE=200
def reported(q):
    """Reports, newest first. With a state, up to 1000 are looked through at a time."""
    state=q.get('status') or None
    check(state in (None,'open','resolved','dismissed'),'Unknown state')
    found,at,more=[],None,None
    for n,x in enumerate(scan('reports',1001,q.get('before') or None)):
        if len(found)==REPORT_PAGE or n==1000:
            more=at
            break
        at=x['sk']
        if not state or x['status']==state: found.append(public(x))
    # The page can act on the video of every report, also when it is not in the list of videos.
    films=[x for x in found if x.get('video_id') and not x.get('comment_id')]
    for x,v in zip(films,many([('videos',x['video_id']) for x in films])): x['video_status']=v.get('status','removed')
    return {'reports':found,'next':more}
def whose(r):
    """The account that a report is about."""
    if r.get('target_uid'): return r['target_uid']
    if r.get('comment_id'): return get(('replies#'+r['parent_id']) if r.get('parent_id') else 'comments#'+r['video_id'],r['comment_id']).get('author_id')
    return get('playlists',r['playlist_id']).get('owner') if r.get('playlist_id') else get('videos',r.get('video_id') or '-').get('uploader_id')
def close_report(r,status):
    """The person who reported something hears once what came of it."""
    first=status!='open' and not r.get('answered')
    update('reports',r['sk'],status=status,**({'answered':True} if first else {}))
    if first: note(r['reporter_id'],'report',text=('We looked at your report about ' if status=='resolved' else 'We looked at your report and found no break of the rules: ')+f"“{r.get('title') or 'a video'}”"+(' and acted on it.' if status=='resolved' else '.'))

def report(uid,user,b):
    who=whois(str(b['profile'])) if b.get('profile') else None
    x=get('playlists',str(b['playlist'])[:80]) if b.get('playlist') and not who else {}
    v=get('videos',str(b.get('video'))) if not who and not b.get('playlist') else {}
    check(who or watchable(v,uid) or (x and x['visibility']!='private' and not x.get('closed') and x['owner'] not in banned()),'Playlist unavailable' if b.get('playlist') else 'Video unavailable',404)
    check(not who or who['id']!=uid,'You cannot report yourself')
    reason=b.get('reason')
    check(reason in ('spam','harmful','abuse','untrue','rights','private','other') or (who and reason=='fake'),'Choose a reason')
    note_text=text(b,'detail',500)
    comment=None
    if b.get('comment') and v:
        comment=get(('replies#'+str(b['parent'])) if b.get('parent') else 'comments#'+v['id'],str(b['comment']))
        check(comment,'Comment unavailable',404)
    about=who['id'] if who else x['sk'] if x else comment['id'] if comment else v['id']
    if get('reports',get('reported#'+uid,about).get('report','-')).get('status')=='open': return {'ok':True,'repeat':True}
    limit('reports'+uid,20,86400)
    rid=str(time.time_ns())+secrets.token_hex(3)
    put('reports',rid,id=rid,video_id=v.get('id'),target_uid=who['id'] if who else None,title=who['display_name'] if who else (x or v)['title'],comment_id=comment['id'] if comment else None,parent_id=str(b['parent']) if comment and b.get('parent') else None,comment=comment['body'][:500] if comment else None,reason=reason,detail=note_text,reporter_id=uid,reporter_name=user['display_name'],created_at=date(),status='open',**({'playlist_id':x['sk']} if x else {}))
    put('reported#'+uid,about,report=rid)
    return {'ok':True}

def catalog(uid,user,q):
    most=max(1,min(120,int(q['limit']))) if q.get('limit','').isdigit() else 120
    before=q.get('before') or None
    feed=q.get('feed')
    if feed=='subscriptions':
        check(uid,'Sign in required',401)
        subs=[s for s in rows('sub#'+uid) if s['sk'] not in banned()]
        found=sorted([v for page in workers.map(lambda s: list(islice(newest('channel#'+s['sk'],most+1,before),most+1)),subs) for v in page],key=lambda v:v['created_at'],reverse=True)
        return {'videos':cards(found[:most]),'next':found[most-1]['created_at'] if len(found)>most else None,'channels':[person(s['sk']) for s in subs if person(s['sk'])]}
    if feed=='foryou':
        ranked,why,personal=suggest(uid,user,[x for x in q.get('seen','').split(',') if x][:30])
        start=int(before) if before and before.isdigit() else 0
        return {'videos':cards([{**v,'why':why(v)} for v in ranked[start:start+most]]),'next':str(start+most) if len(ranked)>start+most else None,'personal':personal}
    chan=q.get('channel')
    if chan and chan.startswith('@'): chan=get('handle',chan[1:].lower() or '-').get('uid','-')
    found_channel=get('user',chan) if chan else None
    check(not chan or (found_channel and found_channel['state']!='banned'),'Channel not found',404)
    p='channel#'+chan if chan else 'feed'
    query=q.get('q','').strip().lower()[:100]
    sort=q.get('sort','')
    subject,about=q.get('subject'),q.get('topic')
    check(not about or about in shown_topics(),'Topic not found',404)
    days={'day':1,'week':7,'month':31,'year':366}.get(q.get('date'))
    span={'short':(0,240),'medium':(240,1200),'long':(1200,10**9)}.get(q.get('length'))
    def keep(v):
        if not allowed(v): return False
        if subject and v.get('subject')!=subject: return False
        if about and about not in topics_of(v): return False
        if days and age_days(v)>days: return False
        return not span or span[0]<=int(v.get('duration_s') or 0)<span[1]
    out={}
    if query or sort in ('views','old','trending','picks'):
        most_rows=HOT if sort in ('trending','picks') and not query else LOOK
        found=[v for v in islice(newest(p,most_rows),most_rows) if keep(v)]
        if query:
            list(workers.map(person,{v['uploader_id'] for v in found}))
            who={v['uploader_id']:person(v['uploader_id']).get('display_name',v['uploader_name']) for v in found}
            def hits(terms):
                scored=[]
                for v in found:
                    title,name,rest=v['title'].lower(),who[v['uploader_id']].lower(),searched(v)
                    if all(t in title or t in name or t in rest for t in terms):
                        scored.append((sum(3*(t in title)+2*(t in name)+(t in rest) for t in terms)+4*(' '.join(terms) in title),v))
                return scored
            terms=query.split()
            scored=hits(terms)
            if not scored and terms:
                vocabulary={w for v in found for w in re.findall(r'\w{3,}',' '.join([v['title'],who[v['uploader_id']],v.get('subject') or '',*v.get('tags',[]),*v.get('concepts',[]),*v.get('terms',[])]).lower())}
                fixed=[t if t in vocabulary else (difflib.get_close_matches(t,vocabulary,1,.75) or [t])[0] for t in terms]
                if fixed!=terms:
                    scored=hits(fixed)
                    if scored: out['corrected']=' '.join(fixed)
            scored.sort(key=lambda x:(x[0],x[1]['created_at']),reverse=True)
            found=[v for _,v in scored]
            if not before and not chan:
                term=out.get('corrected',query)
                ids=[i for i,name in who.items() if term in name.lower()][:5]
                out['channels']=[{**person(i),'subscribers':tally('fans#'+i)} for i in ids if person(i)]
        if sort=='views': found.sort(key=lambda v:int(v.get('view_count',0)),reverse=True)
        if sort=='new': found.sort(key=lambda v:v['created_at'],reverse=True)
        if sort=='old': found.sort(key=lambda v:v['created_at'])
        if sort=='trending': found=trending(found)
        if sort=='picks': found=picked(found)
        start=int(before) if before and before.isdigit() else 0
        out.update(videos=cards(found[start:start+most]),next=str(start+most) if len(found)>start+most else None)
    else:
        found,more=page_of(p,most,before,keep)
        out.update(videos=cards(found),next=more)
    if chan: out['channel']={'display_name':found_channel['display_name']}
    return out

def comments(uid,user,staff,owner,v,cid,action,method,b,q):
    target=v['id']
    top='comments#'+target
    parent=q.get('parent') or b.get('parent')
    above=get(top,parent) if parent else {}
    check(above or not parent,'Comment unavailable',404)
    p='replies#'+parent if parent else top
    def shown(items):
        list(workers.map(person,{x['author_id'] for x in items}))
        mine={x['sk'] for x in rows('clikes#'+target+'#'+uid,1000)} if uid and items else set()
        out,away=[],avoided(user)
        for x in items:
            who=person(x['author_id'])
            # The words stay for moderators to judge. The channel behind them is closed.
            gone={'author_gone':True} if x['author_id'] in banned() else {}
            if x['author_id'] in away: gone['muted']=True
            out.append({**public(x),**gone,'author_name':who.get('display_name',x['author_name']),'author_avatar':None if gone.get('author_gone') else who.get('avatar_url'),'likes':max(0,int(x.get('likes',0))),'replies':max(0,int(x.get('replies',0))),'liked':x['sk'] in mine})
        return out
    if not cid and method=='GET':
        before=q.get('before')
        if parent: return {'comments':shown(list(scan(p,200,forward=True))),'next':None}
        pinned=v.get('pinned')
        if q.get('sort')=='top':
            start=int(before) if before and before.isdigit() else 0
            every=sorted(scan(p,500),key=lambda x:(int(x.get('likes',0))+int(x.get('replies',0)),x['sk']),reverse=True)
            page,more=every[start:start+20],str(start+20) if len(every)>start+20 else None
        else:
            found=rows(p,21,before)
            page,more=found[:20],found[19]['sk'] if len(found)>20 else None
        page=[x for x in page if x['sk']!=pinned]
        if pinned and not before: page=[x for x in [get(p,pinned)] if x]+page
        return {'comments':[{**x,'pinned':x['id']==pinned} for x in shown(page)],'next':more,'count':tally(top)}
    if not cid and method=='POST':
        body=str(b['body']).strip()
        check(0<len(body)<=2000)
        limit('comments'+uid,5)
        said=' '.join(body.lower().split())
        if len(said)>=12: limit('said'+uid+said,2,3600,'You wrote the same twice already. Write something new')
        check(not any(x.get('kind')=='block' for x in many([('block#'+to,uid) for to in {v['uploader_id'],above.get('author_id',uid)}-{uid}])),'You cannot comment here',403)
        tally(top)
        new=str(time.time_ns())+secrets.token_hex(4)
        names=named(body)
        item=dict(id=new,author_id=uid,author_name=user['display_name'],body=body,created_at=date(),**({'named':list(names)} if names else {}))
        put(p,new,**item)
        shift(top,1)
        if parent:
            plus(top,parent,'replies')
            note(above['author_id'],'reply',user,v,text=body[:120])
        elif uid!=v['uploader_id'] and listed(v): happened(user,'commented',target,new)
        if above.get('author_id')!=v['uploader_id']: note(v['uploader_id'],'comment',user,v,text=body[:120])
        mention(user,names,body,v,{v['uploader_id'],above.get('author_id')})
        return {'comment':shown([{**key(p,new),**item}])[0]}
    x=get(p,cid)
    check(x,'Comment unavailable',404)
    if action=='like':
        likes='clikes#'+target+'#'+uid
        if method=='POST' and add_once(likes,cid): plus(p,cid,'likes')
        if method=='DELETE' and drop(likes,cid): plus(p,cid,'likes',-1)
        return {'liked':method=='POST','likes':max(0,int(get(p,cid).get('likes',0)))}
    if action=='pin':
        check(owner and not parent,'Only the creator can pin comments',403)
        save(v,pinned=cid if method=='POST' else None)
        return {'pinned':method=='POST'}
    if method=='PATCH':
        check(x['author_id']==uid,'Not permitted',403)
        body=str(b['body']).strip()
        check(0<len(body)<=2000)
        update(p,cid,body=body,edited_at=date())
        return {'comment':shown([get(p,cid)])[0]}
    if method=='DELETE':
        check(staff or owner or x['author_id']==uid,'Not permitted',403)
        if not owner and x['author_id']!=uid:
            audit(uid,staff,'comment',cid,after='deleted')
            appeals.decided(uid,x['author_id'],'comment:'+cid,'deleted',title='On “'+v['title']+'”')
        gone=1
        if not parent:
            for r in scan('replies#'+cid,2000):
                delete('replies#'+cid,r['sk'])
                gone+=1
            if v.get('pinned')==cid: save(v,pinned=None)
        tally(top)
        if drop(p,cid): shift(top,-gone)
        if not parent and x['author_id']!=v['uploader_id']: unhappen(x['author_id'],cid)
        if parent: plus(top,parent,'replies',-1)
        return {}
    raise Failure(404,'Unknown route')

def bump(v,field,n=1):
    """The feed and channel rows are copies of the video, and exist only while it is listed."""
    for p,s in [('videos',v['id']),('feed',v['created_at']),('channel#'+v['uploader_id'],v['created_at'])]:
        plus(p,s,field,n)
        for x in lists.get(p,{}).get('rows',[]):
            if x['id']==v['id']: x[field]=x.get(field,0)+n

def save(v,**changes):
    """Change a video and its feed and channel copies together."""
    from boto3.dynamodb.types import TypeSerializer
    serializer=TypeSerializer()
    def encode(d): return {k:serializer.serialize(x) for k,x in d.items()}
    lists_of=['feed','channel#'+v['uploader_id']]
    mine=dict(ConditionExpression='attribute_not_exists(pk) OR id=:id',ExpressionAttributeValues=encode({':id':v['id']}))
    taken=set()
    for attempt in range(6):
        # Each save counts up, so two at once cannot undo each other.
        item={k:x for k,x in {**v,**changes,'rev':v.get('rev',0)+1}.items() if x is not None}
        if item['status']=='removed': item.setdefault('removed_at',date())
        if listed(v): item.setdefault('published_at',v['created_at'])
        elif listed(item) and not v.get('published_at'):
            # A video that waited in private or on a schedule is new on the day it opens.
            if v.get('visibility') in ('private','scheduled') or v.get('was_private'): item['created_at']=date()
            item['published_at']=date()
        elif v.get('visibility') in ('private','scheduled') and item.get('visibility')=='public': item['was_private']=True
        # Two videos made in the same instant would share one place in the list.
        while any((p,item['created_at']) in taken for p in lists_of):
            item['created_at']=(datetime.datetime.fromisoformat(item['created_at'])+datetime.timedelta(microseconds=1)).isoformat()
        ops=[{'Put':dict(TableName=db.name,Item=encode(item),ConditionExpression='#s=:old AND view_count=:views AND '+' AND '.join(f'{k}=:{k}' if k in v else f'attribute_not_exists({k})' for k in ('rev','picks')),ExpressionAttributeNames={'#s':'status'},ExpressionAttributeValues=encode({':old':v['status'],':views':v['view_count'],**{':'+k:v[k] for k in ('rev','picks') if k in v}}))}]
        places=[None]
        for p in lists_of:
            if listed(item):
                ops.append({'Put':dict(TableName=db.name,Item=encode({**slim(item),**key(p,item['created_at'])}),**mine)})
                places.append((p,item['created_at']))
            if (not listed(item) or item['created_at']!=v['created_at']) and (p,v['created_at']) not in taken:
                ops.append({'Delete':dict(TableName=db.name,Key=encode(key(p,v['created_at'])),**mine)})
                places.append((p,v['created_at']))
        try:
            boto3.client('dynamodb').transact_write_items(TransactItems=ops)
            for p in lists_of: lists.pop(p,None)
            if listed(item) and not v.get('published_at'): enlist(v['uploader_id'])
            return
        except ClientError as err:
            if err.response['Error']['Code']!='TransactionCanceledException' or attempt==5: raise
            why=[x.get('Code') for x in err.response.get('CancellationReasons',[])]
            others={place for place,code in zip(places,why) if place and code=='ConditionalCheckFailed'}
            taken|=others
            if others and why[0]=='None': continue
            # Someone watched it, or it finished processing, in the meantime.
            fresh=get('videos',v['id'])
            if 'status' in changes and fresh['status']!=v['status']: raise
            check(fresh['status']!='removed','Video unavailable',404)
            v=fresh
def publish(v,status): save(v,status=status)
def begin(v):
    """The upload is complete. The worker and the call that finished it can both come here in the same instant."""
    try: publish(v,'processing')
    except ClientError:
        if get('videos',v['id'])['status']=='uploading': raise

# Minutes of video that are converted in a day (UTC). MediaConvert is paid by the minute.
ENCODE=dict(account=120,new=60,site=600)
MOST=3600
PROBLEMS=dict(file='This file is not an MP4 or WebM video. Choose another one.',cut='This video file is incomplete. Export it again and upload the new file.',sound='This file has sound but no picture. Upload a video.',long='This video is longer than 60 minutes. Upload a shorter one.',same='You uploaded this file before. Change the details of that video, or choose another file.')
def refusal(problem): return {'status':'failed','problem':problem,'message':PROBLEMS[problem]}
def stored(v):
    """The size of an uploaded file, or None."""
    try: return s3.head_object(Bucket=bucket,Key=v['source'])['ContentLength']
    except ClientError: return None
def measure(v):
    """Seconds a stored file plays, or 0 when it does not say. Raises media.Unusable when it is not worth converting."""
    read=lambda at,n: s3.get_object(Bucket=bucket,Key=v['source'],Range=f'bytes={at}-{at+n-1}')['Body'].read()
    seconds=media.length(read,int(v['bytes']))
    if not seconds: return 0
    # Frames before a cut can make a file look a little longer than it plays. The converter counts exactly.
    if seconds>MOST+30: raise media.Unusable('long')
    return math.ceil(seconds)
def allowance(user): return ENCODE['new' if datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(user['created_at'])<datetime.timedelta(days=7) else 'account']
def spent(uid,user):
    mine,every=[int(x.get('minutes',0)) for x in many([('encode#'+uid,today()),('encode#atlas',today())])]
    return dict(minutes=mine,limit=allowance(user),site=every)
def spend(uid,minutes):
    """Take minutes from today's limits. Says whose limit is reached, or nothing."""
    def take(p,most):
        try: db.update_item(Key=key(p,today()),UpdateExpression='SET expires=:t ADD #m :n',ConditionExpression='attribute_not_exists(#m) OR #m<=:left',ExpressionAttributeNames={'#m':'minutes'},ExpressionAttributeValues={':n':minutes,':left':most-minutes,':t':now()+9*86400})
        except Conflict: return False
        return True
    if not take('encode#'+uid,allowance(get('user',uid))): return 'account'
    if not take('encode#atlas',ENCODE['site']):
        plus('encode#'+uid,today(),'minutes',-minutes)
        return 'site'

def process(vid):
    v=get('videos',vid)
    if v['status']=='uploading':
        # The file is complete and the call that finished it stopped before saving.
        begin(v)
        return
    if v['status']!='processing':
        delete('pending',vid)
        return
    job=get('pending',vid)
    if job.get('retry_at',0)>now(): return
    if 'job' not in job:
        if 'seconds' not in job:
            # Noted by a release that did not check files.
            try: job['seconds']=measure(v)
            except media.Unusable as err:
                finish(v,'failed',problem=err.args[0])
                return delete('pending',vid)
            update('pending',vid,seconds=job['seconds'])
        if 'spent' not in job:
            job.update(spent=min(MOST//60,math.ceil((job['seconds'] or MOST)/60)),day=today())
            full=spend(v['uploader_id'],job['spent'])
            if full:
                if v.get('waiting')!=full: save(v,waiting=full)
                return update('pending',vid,retry_at=(now()//86400+1)*86400)
            update('pending',vid,spent=job['spent'],day=job['day'])
            if v.get('waiting'): save(v,waiting=None)
        outputs=[]
        for h,w,rate in [(480,854,1000000),(720,1280,2500000)]:
            output=dict(NameModifier='_'+str(h),ContainerSettings={'Container':'MP4','Mp4Settings':{'MoovPlacement':'PROGRESSIVE_DOWNLOAD'}},
                VideoDescription=dict(Width=w,Height=h,CodecSettings=dict(Codec='H_264',H264Settings=dict(RateControlMode='QVBR',MaxBitrate=rate))),
                AudioDescriptions=[dict(AudioSourceName='Audio Selector 1',CodecSettings=dict(Codec='AAC',AacSettings=dict(Bitrate=96000,CodingMode='CODING_MODE_2_0',SampleRate=48000)))])
            if job.get('silent'): del output['AudioDescriptions']
            outputs.append(output)
        inp=dict(FileInput='s3://'+bucket+'/'+v['source'],VideoSelector={})
        # Nothing in the file says how long it is, so the converter stops just after the longest length allowed.
        clip=not job['seconds'] and not job.get('whole')
        if clip: inp.update(TimecodeSource='ZEROBASED',InputClippings=[dict(EndTimecode='01:01:00:00')])
        if not job.get('silent'): inp['AudioSelectors']={'Audio Selector 1':{'DefaultSelection':'DEFAULT'}}
        settings=dict(Inputs=[inp],OutputGroups=[dict(Outputs=outputs,OutputGroupSettings=dict(Type='FILE_GROUP_SETTINGS',FileGroupSettings=dict(Destination='s3://'+bucket+'/out/'+vid)))])
        jid=mc.create_job(Role=env['ENCODER'],Settings=settings,ClientRequestToken=digest(vid+str(job.get('silent'))+('clip' if clip else '')))['Job']['Id']
        update('pending',vid,job=jid,silent=bool(job.get('silent')),clip=clip,tries=None,retry_at=None)
        return
    result=mc.get_job(Id=job['job'])['Job']
    if result['Status']=='COMPLETE':
        for h in (480,720): s3.head_object(Bucket=bucket,Key=f'out/{vid}_{h}.mp4')
        # Rounded down, as the player shows it.
        seconds=max(1,result['OutputGroupDetails'][0]['OutputDetails'][0]['DurationInMs']//1000)
        # The minutes taken from the limit were an estimate.
        extra=math.ceil(result['OutputGroupDetails'][0]['OutputDetails'][0]['DurationInMs']/60000)-int(job.get('spent',0))
        if extra and 'day' in job:
            for p in ('encode#'+v['uploader_id'],'encode#atlas'): plus(p,job['day'],'minutes',extra)
        if seconds<=MOST: finish(v,'ready',duration_s=seconds)
        else: finish(v,'failed',problem='long',duration_s=seconds)
    elif result['Status'] in ['ERROR','CANCELED']:
        if not job['silent'] and 'audio' in result.get('ErrorMessage','').lower():
            return update('pending',vid,silent=True,job=None)
        if job.get('clip') and result.get('ErrorCode')==1060:
            # The end comes after the last picture, so the whole video is short enough.
            return update('pending',vid,whole=True,job=None)
        log(video=vid,event='encoding failed',code=result.get('ErrorCode'))
        finish(v,'failed')
    else: return
    delete('pending',vid)

def twice(uid,v):
    """Whether this account has the same file in another video already. Converting it again would only cost."""
    mark=s3.head_object(Bucket=bucket,Key=v['source'])['ETag'].strip('"')
    old=get('files#'+uid,mark).get('video')
    if old and old!=v['id'] and get('videos',old).get('status') in ('processing','ready','hidden'): return True
    put('files#'+uid,mark,video=v['id'])
    return False
def finish(v,status,problem=None,**extra):
    save(v,status=status,problem=problem,**extra)
    note(v['uploader_id'],status,v=v,problem=problem)
def retry(vid):
    """Wait longer after each unexpected error, and give up after eight."""
    job=get('pending',vid)
    if not job: return
    tries=int(job.get('tries',0))+1
    if tries<8: return update('pending',vid,tries=tries,retry_at=now()+min(3600,30*2**tries))
    v=get('videos',vid)
    if v.get('status')=='processing': finish(v,'failed')
    delete('pending',vid)
def release_due():
    for x in scan('scheduled',20,date()+'~',forward=True):
        v=get('videos',x['video'])
        if v and v['status']!='removed' and v.get('visibility')=='scheduled' and x['sk'].startswith(v.get('publish_at','-')): save(v,visibility='public',publish_at=None)
        delete('scheduled',x['sk'])

def wipe(v):
    """Delete every version of a video's files. This cannot be undone."""
    vid=v['id']
    for start in (v['source'],f'out/{vid}_',f'img/poster/{vid}/',f'img/captions/{vid}/',f'img/transcript/{vid}/'):
        for page in s3.get_paginator('list_object_versions').paginate(Bucket=bucket,Prefix=start):
            found=[dict(Key=x['Key'],VersionId=x['VersionId']) for x in page.get('Versions',[])+page.get('DeleteMarkers',[])]
            if found: check(not s3.delete_objects(Bucket=bucket,Delete=dict(Objects=found,Quiet=True)).get('Errors'),'Files were not deleted',500)
    update('videos',vid,files_gone=True)
# Days after which the files of a removed video are deleted for good. 0 keeps them for ever.
# Switching this on also needs the permissions named in docs/ATLAS_RELEASE_CHECKLIST.md.
CLEAN_DAYS=0
def clean(context):
    """Once a night, look at up to 2000 videos and go on from there the next night."""
    if not CLEAN_DAYS or not 180<=now()//60%1440<185: return
    at=get('clean')
    if at.get('day')==today(): return
    put('clean',day=today(),before=at.get('before'))
    old=datetime.datetime.fromtimestamp(now()-CLEAN_DAYS*86400,datetime.timezone.utc).isoformat()
    seen=list(scan('videos',2000,at.get('before'),exact=False))
    for v in seen:
        if v['status']!='removed' or v.get('files_gone'): continue
        if context.get_remaining_time_in_millis()<5000: return
        # An earlier release did not note the day, so the wait starts now.
        if not v.get('removed_at'): update('videos',v['id'],removed_at=date())
        elif v['removed_at']<old: wipe(v)
    put('clean',day=today(),before=seen[-1]['sk'] if len(seen)==2000 else None)

def handler(event,context):
    rid=getattr(context,'aws_request_id',None) or uuid.uuid4().hex
    if event.get('source')=='aws.events':
        # In a new order each minute, so a video that is stuck never keeps others waiting behind it.
        due=[x for x in rows('pending',1000,exact=False) if x.get('retry_at',0)<=now()]
        for task in random.sample(due,min(40,len(due))):
            if context.get_remaining_time_in_millis()<5000: break
            try: process(task['sk'])
            except Exception as err:
                log(id=rid,video=task['sk'],error=err)
                retry(task['sk'])
        for job in (release_due,lambda:clean(context)):
            try: job()
            except Exception as err: log(id=rid,error=err)
        return {}
    where=dict(id=rid,method=event['requestContext']['http']['method'],path=event['rawPath'][:200])
    versioned=(event['rawPath']+'/').startswith('/api/v1/')
    event['rid']=rid
    def refuse(code,message,name=None,head={}):
        event['head']={**event.get('head',{}),**head,**({'www-authenticate':'Bearer'} if versioned and code==401 else {})}
        return response(problem(code,message,rid,name) if versioned else {'error':message},code)
    try:
        result=route(event)
        if 'statusCode' not in result: result=response(result)
    except Failure as err: result=refuse(*err.args)
    except (ValueError,TypeError,KeyError,IndexError) as err:
        log(**where,error=err)
        result=refuse(400,'Invalid request')
    except Exception as err:
        log(**where,error=err)
        result=refuse(503,'Service temporarily unavailable')
    if 'counted' in event and (result['statusCode']>=400 or event.get('error')):
        try: keys.failed(*event['counted'])
        except Exception as err: log(**where,error=err)
    result['headers']={**result['headers'],**event.get('head',{}),'x-request-id':rid,'x-content-type-options':'nosniff','strict-transport-security':'max-age=31536000'}
    return result
