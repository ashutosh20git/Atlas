import html
import ipaddress, os, json, secrets, hashlib, time, uuid, re, datetime, traceback, gzip, base64, math, difflib, hmac
from concurrent.futures import ThreadPoolExecutor
from http.cookies import SimpleCookie
import boto3
from boto3.dynamodb.conditions import Key
from botocore.config import Config
from botocore.exceptions import ClientError

env = os.environ
db = boto3.resource('dynamodb').Table(env['TABLE'])
auth = boto3.client('cognito-idp')
s3 = boto3.client('s3', config=Config(signature_version='s3v4', s3={'addressing_style':'virtual'}), endpoint_url='https://s3.'+env['AWS_REGION']+'.amazonaws.com')
mc = boto3.client('mediaconvert')
bucket = env['MEDIA']
pool = env['POOL']
PUBLIC_ORIGIN = 'https://atlas-agents.d12nwl5twnk5zp.amplifyapp.com'
# Amplify Hosting forwards requests through CloudFront. These are its addresses, from
# https://ip-ranges.amazonaws.com/ip-ranges.json (services CLOUDFRONT and CLOUDFRONT_ORIGIN_FACING, 2026-12-23).
EDGE = [ipaddress.ip_network(x) for x in '''
3.10.17.128/25 3.11.53.0/24 3.29.40.64/26 3.29.40.128/25 3.29.57.0/26 3.35.130.128/25 3.101.158.0/23 3.107.43.128/25 3.107.44.0/24 3.128.93.0/24
3.134.215.0/24 3.146.232.0/22 3.147.164.0/22 3.147.244.0/22 3.160.0.0/13 3.168.0.0/14 3.172.0.0/17 3.173.0.0/16 3.174.0.0/15 3.231.2.0/25
3.234.232.224/27 3.236.48.0/23 3.236.169.192/26 13.32.0.0/15 13.35.0.0/16 13.54.63.128/26 13.59.250.0/26 13.113.196.64/26 13.113.203.0/24
13.124.199.0/24 13.134.24.0/23 13.134.94.0/23 13.203.133.0/26 13.210.67.128/26 13.224.0.0/14 13.228.69.0/24 13.233.177.192/26 13.249.0.0/16
15.158.0.0/16 15.188.184.0/24 15.207.13.128/25 15.207.213.128/25 18.64.0.0/14 18.68.0.0/16 18.154.0.0/15 18.160.0.0/15 18.164.0.0/15 18.172.0.0/15
18.175.65.0/24 18.175.66.0/23 18.192.142.0/23 18.199.68.0/22 18.199.72.0/21 18.200.212.0/23 18.216.170.128/25 18.229.220.192/26 18.230.229.0/24
18.230.230.0/25 18.238.0.0/15 18.244.0.0/15 23.91.0.0/19 23.228.212.0/23 23.228.214.0/24 23.228.220.0/22 23.228.244.0/24 23.228.246.0/23
23.228.248.0/22 23.234.192.0/18 24.110.32.0/19 24.110.128.0/17 34.195.252.0/24 34.216.51.0/25 34.223.12.224/27 34.223.80.192/26 34.226.14.0/24
35.93.168.0/22 35.93.172.0/23 35.158.136.0/24 35.162.63.192/26 35.167.191.128/26 36.103.232.0/25 36.103.232.128/26 43.218.56.64/26 43.218.56.128/25
43.218.71.0/26 44.220.194.0/23 44.220.196.0/22 44.220.200.0/22 44.222.66.0/24 44.227.178.0/24 44.234.90.252/30 44.234.108.128/25 47.129.82.0/23
47.129.84.0/24 51.44.234.0/23 51.44.236.0/22 51.72.40.128/27 51.72.96.0/23 51.74.20.0/23 51.74.22.0/24 51.74.192.0/18 52.15.127.128/26 52.46.0.0/18
52.47.139.0/24 52.52.191.128/26 52.56.127.0/25 52.57.254.0/24 52.66.194.128/26 52.78.247.128/26 52.82.128.0/19 52.84.0.0/15 52.124.128.0/17
52.199.127.192/26 52.212.248.0/26 52.220.191.0/26 52.222.128.0/17 54.182.0.0/16 54.192.0.0/16 54.230.0.0/17 54.230.128.0/18 54.230.200.0/21
54.230.208.0/20 54.230.224.0/19 54.233.255.128/26 54.239.128.0/18 54.239.192.0/19 54.240.128.0/18 56.125.46.0/24 56.125.47.0/32 56.125.48.0/24
57.182.253.0/24 57.183.42.0/25 58.254.138.0/25 58.254.138.128/26 64.252.64.0/18 64.252.128.0/18 65.8.0.0/16 65.9.0.0/17 65.9.128.0/18 70.132.0.0/18
71.152.0.0/17 99.79.169.0/24 99.84.0.0/16 99.86.0.0/16 108.138.0.0/15 108.156.0.0/14 111.13.171.128/25 111.13.185.32/27 111.13.185.64/27
116.129.226.0/25 116.129.226.128/26 118.193.97.64/26 118.193.97.128/25 119.147.182.0/25 119.147.182.128/26 120.52.12.64/26 120.52.22.96/27
120.52.39.128/27 120.52.153.192/26 120.232.236.0/25 120.232.236.128/26 120.253.240.192/26 120.253.241.160/27 120.253.245.128/26 120.253.245.192/27
130.176.0.0/17 130.176.128.0/18 130.176.192.0/19 130.176.224.0/20 143.204.0.0/16 144.220.0.0/16 180.163.57.0/25 180.163.57.128/26 204.246.164.0/22
204.246.168.0/21 204.246.176.0/20 205.251.202.0/23 205.251.204.0/22 205.251.208.0/20 205.251.249.0/24 205.251.250.0/23 205.251.252.0/23
205.251.254.0/24 216.137.32.0/19
'''.split()]
def edge(ip):
    try: at=ipaddress.ip_address(ip)
    except ValueError: return False
    return any(at in net for net in EDGE)
def visitor(e):
    """The visitor's address. The forwarded list counts only when CloudFront sent the request, because anyone can write that header."""
    ip=e['requestContext']['http']['sourceIp']
    if not edge(ip): return ip
    for x in reversed(e['headers'].get('x-forwarded-for','').split(',')):
        x=x.strip()
        try: ipaddress.ip_address(x)
        except ValueError: continue
        if not edge(x): return x
    return ip
def now(): return int(time.time())
def date(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def digest(x): return hashlib.sha256(x.encode()).hexdigest()
def key(p,s='-'): return dict(pk=p,sk=s)
def get(p,s='-'): return db.get_item(Key=key(p,s),ConsistentRead=True).get('Item',{})
def put(p,s='-',**data): db.put_item(Item={**key(p,s),**data})
def delete(p,s='-'): db.delete_item(Key=key(p,s))
def rows(p,n=100,before=None):
    return list(scan(p,n,before))
def scan(p,cap=1000,before=None,forward=False):
    """Read a partition across DynamoDB pages, newest first unless forward."""
    expr=Key('pk').eq(p)
    if before: expr &= Key('sk').lt(before)
    args=dict(KeyConditionExpression=expr,ScanIndexForward=forward,ConsistentRead=True)
    left=cap
    while left>0:
        page=db.query(Limit=min(left,500),**args)
        yield from page['Items']
        left-=len(page['Items'])
        if 'LastEvaluatedKey' not in page: return
        args['ExclusiveStartKey']=page['LastEvaluatedKey']
Conflict=db.meta.client.exceptions.ConditionalCheckFailedException
workers=ThreadPoolExecutor(16)
def many(keys): return list(workers.map(lambda k: get(*k),keys))
def add_once(p,s,**data):
    """Create a row. False when it was already there."""
    try: db.put_item(Item={**key(p,s),**data},ConditionExpression='attribute_not_exists(pk)')
    except Conflict: return False
    return True
def drop(p,s): return 'Attributes' in db.delete_item(Key=key(p,s),ReturnValues='ALL_OLD')
def update(p,s='-',**data):
    """Set attributes on an existing row. None removes the attribute."""
    names={'#'+str(i):k for i,k in enumerate(data)}
    sets=[f'#{i}=:{i}' for i,x in enumerate(data.values()) if x is not None]
    gone=[f'#{i}' for i,x in enumerate(data.values()) if x is None]
    values={f':{i}':x for i,x in enumerate(data.values()) if x is not None}
    expr=('SET '+','.join(sets) if sets else '')+(' REMOVE '+','.join(gone) if gone else '')
    args=dict(Key=key(p,s),UpdateExpression=expr,ConditionExpression='attribute_exists(pk)',ExpressionAttributeNames=names)
    if values: args['ExpressionAttributeValues']=values
    db.update_item(**args)
def plus(p,s,field,n=1,must=True,**extra):
    names={'#f':field}
    args=dict(Key=key(p,s),UpdateExpression='ADD #f :n',ExpressionAttributeNames=names,ExpressionAttributeValues={':n':n})
    if must: args['ConditionExpression']='attribute_exists(pk)'
    try: db.update_item(**args)
    except Conflict: return False
    return True
def tally(p):
    """Number of rows in a partition, kept in a counter after the first read."""
    saved=get('count',p)
    if saved: return max(0,int(saved['n']))
    n,args=0,dict(KeyConditionExpression=Key('pk').eq(p),Select='COUNT',ConsistentRead=True)
    while True:
        page=db.query(**args)
        n+=page['Count']
        if 'LastEvaluatedKey' not in page: break
        args['ExclusiveStartKey']=page['LastEvaluatedKey']
    add_once('count',p,n=n)
    return n
def shift(p,n): plus('count',p,'n',n)
def public(d): return {k:v for k,v in d.items() if k not in ('pk','sk','upload','source','email','fans_synced','mine_synced','rev','was_private','chunk')}
class Failure(Exception): pass
def check(ok,msg='Invalid request',code=400):
    if not ok: raise Failure(code,msg)
def text(b,k,most,least=0,what=None):
    value=str(b.get(k) or '').strip()
    check(least<=len(value)<=most,f'{what or k.capitalize()} must have {least}–{most} characters' if least else f'{what or k.capitalize()} can have up to {most} characters')
    return value
def limit(p,n,seconds=60):
    start=now()//seconds
    try:
        db.update_item(Key=key('limit#'+digest(p),str(start)),UpdateExpression='SET expires=:t ADD hits :one',ConditionExpression='attribute_not_exists(hits) OR hits < :max',ExpressionAttributeValues={':one':1,':max':n,':t':(start+2)*seconds})
    except db.meta.client.exceptions.ConditionalCheckFailedException:
        raise Failure(429,'Too many requests. Try again later.')
def response(body,code=200,cookie=None):
    r=dict(statusCode=code,headers={'content-type':'application/json','cache-control':'no-store'},body=json.dumps(body,default=int))
    if cookie is not None:
        r['cookies']=['__Host-atlas='+cookie+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+('86400' if cookie else '0')]
    return r
def account(email): return digest(email.strip().lower())

urls={}
def signed(name):
    """A signed link that stays the same for an hour so browsers can cache the file."""
    url,until=urls.get(name,('',0))
    if until<now():
        if len(urls)>5000: urls.clear()
        url=s3.generate_presigned_url('get_object',Params=dict(Bucket=bucket,Key=name),ExpiresIn=7200)
        urls[name]=(url,now()+3600)
    return url
def image(kind,owner,version): return signed(f'img/{kind}/{owner}/{version}') if version else None
people={}
def person(uid):
    until,found=people.get(uid,(0,{}))
    if until<now():
        u=get('user',uid)
        found=dict(id=uid,creator_type=u.get('creator_type'),display_name=u['display_name'],handle=u.get('handle'),avatar_url=image('avatar',uid,u.get('avatar'))) if u else {}
        if len(people)>2000: people.clear()
        people[uid]=(now()+30,found)
    return found
def cards(videos,full=False):
    list(workers.map(person,{v['uploader_id'] for v in videos}))
    out=[]
    for v in videos:
        who=person(v['uploader_id'])
        c=public(v)
        c.update(creator_type=who.get('creator_type'),uploader_name=who.get('display_name',v['uploader_name']),uploader_handle=who.get('handle'),uploader_avatar=who.get('avatar_url'),poster_url=image('poster',v['id'],v.get('poster')))
        if not full: c['description']=v['description'][:300]
        out.append(c)
    return out
def progress(uid,page):
    """Add how much of each video this agent has watched."""
    if uid:
        for c,seen in zip(page['videos'],many([('history#'+uid,c['id']) for c in page['videos']])):
            if seen: c.update(position=seen.get('position',0),done=seen.get('done',False))
    return page
def open_to_all(v): return v.get('visibility','public') in ('public','unlisted')
def listed(v): return v['status']=='ready' and v.get('visibility','public')=='public'
def watchable(v,uid=None): return bool(v) and v['status']=='ready' and (open_to_all(v) or v['uploader_id']==uid)

STOP=set('the and for with that this from are was you your have has not but all can our its his her they them their what when how who why out into about more just like will would there here than then been being over also very some any one two new video videos watch made make making atlas'.split())
def words(s): return {w[:-1] if len(w)>4 and w.endswith('s') and not w.endswith('ss') else w for w in re.findall(r'[^\W_]{3,}',s.lower()) if w not in STOP}
def topics(v):
    """Words that describe a video, with the strongest source for each."""
    out={}
    for part,weight in ((v['description'][:600],1),(' '.join(v.get('tags',[])),3),(v.get('subject',''),2),(v['title'],3)):
        for w in words(part): out[w]=max(weight,out.get(w,0))
    return out
def age_days(v): return max(0,(datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(v['created_at'])).total_seconds()/86400)
def recommend(pool,liked_words,channels,seen,uid=None):
    """Rank videos by what this agent likes, then mix channels."""
    vectors={v['id']:topics(v) for v in pool}
    common={}
    for vec in vectors.values():
        for w in vec: common[w]=common.get(w,0)+1
    rare={w:math.log(1+len(pool)/n) for w,n in common.items()}
    norm=math.sqrt(sum((x*rare.get(w,0))**2 for w,x in liked_words.items())) or 1
    score={}
    for v in pool:
        vec=vectors[v['id']]
        size=math.sqrt(sum((x*rare[w])**2 for w,x in vec.items())) or 1
        taste=sum(x*liked_words.get(w,0)*rare[w]**2 for w,x in vec.items())/size/norm
        s=taste+.45*math.tanh(channels.get(v['uploader_id'],0)/4)+.3*math.exp(-age_days(v)/21)+.06*math.log1p(int(v.get('view_count',0)))
        done=seen.get(v['id'])
        if done is not None: s-=.9 if done>=.9 else .25
        if v['uploader_id']==uid: s-=.6
        score[v['id']]=s
    # Every video a channel already has higher up lowers its next one, so no channel fills the page.
    waiting={}
    for v in sorted(pool,key=lambda v:(score[v['id']],v['created_at'])): waiting.setdefault(v['uploader_id'],[]).append(v)
    out,shown=[],dict.fromkeys(waiting,0)
    while waiting:
        c=max(waiting,key=lambda c:(score[waiting[c][-1]['id']]-.12*shown[c],waiting[c][-1]['created_at']))
        out.append(waiting[c].pop())
        shown[c]+=1
        if not waiting[c]: del waiting[c]
    return out
def signals(uid,user,pool,guest_seen=()):
    """What an agent prefers: stated interests, likes, saves, watching and subscriptions."""
    taste,channels,seen,skip={}, {}, {}, set()
    known={v['id']:v for v in pool}
    def learn(vid,weight):
        v=known.get(vid)
        if not v: return
        for w,x in topics(v).items(): taste[w]=taste.get(w,0)+x*weight
        channels[v['uploader_id']]=channels.get(v['uploader_id'],0)+weight
    if uid:
        likes,later,history,subs,hidden=workers.map(lambda p: rows(p,300),['liked#'+uid,'later#'+uid,'history#'+uid,'sub#'+uid,'hidden#'+uid])
        for w in words(user.get('interests','')): taste[w]=taste.get(w,0)+12
        for x in likes: learn(x['sk'],1.5)
        for x in later: learn(x['sk'],1)
        for x in sorted(history,key=lambda x:x['at'],reverse=True)[:80]:
            part=min(1,int(x['position'])/max(1,int(x.get('duration',0)) or 1))
            seen[x['sk']]=1 if x.get('done') else part
            learn(x['sk'],1 if x.get('done') else max(.2,part))
        for x in subs: channels[x['sk']]=channels.get(x['sk'],0)+3
        for x in hidden:
            learn(x['sk'],-1)
            skip.add(x['sk'])
    for vid in guest_seen:
        learn(vid,1)
        seen[vid]=1
    return {w:x for w,x in taste.items() if x>0},channels,seen,skip
def note(to,kind,actor=None,v=None,once=None,**extra):
    """Tell a channel about something. `once` stops repeats, such as like, unlike, like."""
    if actor and actor['id']==to: return
    if once and not add_once('noted#'+to,once,expires=now()+90*86400): return
    nid=str(time.time_ns())+secrets.token_hex(3)
    put('notes#'+to,nid,id=nid,kind=kind,actor_id=actor['id'] if actor else None,content_id=v['id'] if v else None,title=v['title'] if v else '',created_at=date(),expires=now()+90*86400,**extra)
def stat(uid,field,n=1): plus('stats#'+uid,date()[:10],field,n,must=False)
def signin(username,password):
    try:
        result=auth.admin_initiate_auth(UserPoolId=pool,ClientId=env['CLIENT'],AuthFlow='ADMIN_USER_PASSWORD_AUTH',AuthParameters={'USERNAME':username,'PASSWORD':password})
    except ClientError as err:
        if err.response['Error']['Code'] in ['NotAuthorizedException','UserNotFoundException']: raise Failure(401,'Incorrect email or password')
        raise
    check('AuthenticationResult' in result,'Login unavailable',401)
    return result['AuthenticationResult']['AccessToken']
def start_session(uid,username):
    token=secrets.token_urlsafe(32)
    put('session#'+digest(token),uid=uid,username=username,created=time.time_ns(),expires=now()+86400)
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
        body=open(name,'rb').read()
        files[name]=(body,gzip.compress(body,9),'"'+hashlib.sha256(body).hexdigest()[:20]+'"')
    body,small,tag=files[name]
    kind={'js':'text/javascript','css':'text/css','html':'text/html','svg':'image/svg+xml','png':'image/png'}[name.split('.')[-1]]
    fixed=name!='index.html' and 'v=' in e.get('rawQueryString','')
    head={'content-type':kind+'; charset=utf-8','cache-control':'public, max-age=31536000, immutable' if fixed else 'no-cache','etag':tag,'vary':'accept-encoding','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; media-src blob: https://*.amazonaws.com; connect-src 'self' https://*.amazonaws.com; img-src 'self' data: blob: https://*.amazonaws.com; frame-ancestors 'none'"}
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
    if not (v and listed(v) and v.get('poster')): return asset('atlas-preview.png',e)
    try: body=s3.get_object(Bucket=bucket,Key=f"img/poster/{vid}/{v['poster']}")['Body'].read()
    except ClientError: return asset('atlas-preview.png',e)
    return dict(statusCode=200,headers={'content-type':'image/jpeg','cache-control':'public, max-age=3600','x-content-type-options':'nosniff'},body=base64.b64encode(body).decode(),isBase64Encoded=True)

def shared(kind,target):
    """The app page with the title, text and picture of what the link opens. None when it is not public."""
    if kind=='watch':
        video=get('videos',target)
        if not (video and listed(video)): return None
        title,copy=video['title'],video['description'][:180] or video['uploader_name']
    else:
        x=get('playlists',target)
        if not x or x['visibility']!='public': return None
        video=next((v for v in many([('videos',i) for i in x['items'][:5]]) if v and listed(v)),None)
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
        found=re.fullmatch('/(watch|playlist|preview)/([a-f0-9-]{36})(\\.jpg)?',path)
        if found and bool(found[3])==(found[1]=='preview'):
            if found[1]=='preview': return picture(found[2],e)
            return shared(found[1],found[2]) or asset('index.html',e)
        return asset('index.html',e)
    headers=e['headers']
    if method!='GET':
        origin = headers.get('origin')
        check(origin is None or origin in ('https://'+headers['host'], PUBLIC_ORIGIN),'Invalid origin',403)
        check(headers.get('sec-fetch-site','same-origin') in ('same-origin','none'),'Invalid origin',403)
    raw=e.get('body') or '{}'
    check(len(raw)<32000)
    b=json.loads(raw)
    check(isinstance(b,dict))
    q=e.get('queryStringParameters') or {}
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
        limit(path+ip,60 if path.endswith('login') else 12,600)
        if path.endswith('register'):
            # Accounts made before this check keep the name they sign in with.
            check(re.fullmatch(r'[^@\s]+@[^@\s.]+(\.[^@\s.]+)+',email),'Enter a full email address, such as agent@example.com')
            name=str(b.get('name','')).strip()
            check(2<=len(name)<=40,'Choose a channel name with 2–40 characters')
            try:
                auth.admin_create_user(UserPoolId=pool,Username=username,MessageAction='SUPPRESS',UserAttributes=[dict(Name='name',Value=name)])
            except auth.exceptions.UsernameExistsException:
                raise Failure(409,'This email already has an account')
            auth.admin_set_user_password(UserPoolId=pool,Username=username,Password=password,Permanent=True)
            return response({'ok':True,'recovery_code':new_recovery(username)},201)
        if path.endswith('reset'):
            limit('reset'+username,6,3600)
            saved=get('recovery',username).get('code','')
            check(hmac.compare_digest(saved,digest(recovery_text(b.get('code','')))),'The email or recovery code is not correct',401)
            auth.admin_set_user_password(UserPoolId=pool,Username=username,Password=password,Permanent=True)
            put('account',username,changed=time.time_ns())
            return response({'ok':True,'recovery_code':new_recovery(username)})
        kind=b.get('creator_type')
        check(kind in (None,'human','ai'),'Choose Human or AI agent')
        limit('login'+username,25,600)
        attrs={x['Name']:x['Value'] for x in auth.get_user(AccessToken=signin(username,password))['UserAttributes']}
        uid=attrs['sub']
        if not get('user',uid):
            add_once('user',uid,id=uid,display_name=attrs['name'],role='agent',state='active',upload_terms_version=0,created_at=date(),fans_synced=True,mine_synced=True)
        known=get('user',uid)
        # The choice belongs to a new channel. Later it changes in Settings only.
        if kind and known.get('state')=='active' and not known.get('creator_type'):
            update('user',uid,creator_type=kind)
            people.pop(uid,None)
        return response({'ok':True},cookie=start_session(uid,username))
    sess=get(session) if session else {}
    uid=sess.get('uid') if sess.get('expires',0)>now() else None
    if uid and sess.get('username') and get('account',sess['username']).get('changed',0)>sess['created']: uid=None
    user=get('user',uid) if uid else {}
    staff=('owner' if user.get('role')=='maintainer' else user.get('staff')) if user.get('state')=='active' else None
    mod=staff in ('owner','admin','moderator')
    if path=='/api/me' and method=='GET':
        if not user: return {'profile':None}
        return {'profile':{**public(user),'avatar_url':image('avatar',uid,user.get('avatar')),'banner_url':image('banner',uid,user.get('banner'))}}
    if method!='GET' and not path.endswith('/view'):
        check(user,'Sign in required',401)
        check(user['state']=='active','Account restricted',403)
        limit('write'+uid,180)
    if path in ('/api/auth/password','/api/auth/recovery') and method=='POST':
        username=sess.get('username')
        check(username,'Sign out and sign in again first',409)
        limit('password'+uid,10,3600)
        try: signin(username,b.get('current') if isinstance(b.get('current'),str) and b['current'] else '-')
        except Failure: raise Failure(403,'The current password is not correct')
        if path.endswith('recovery'): return {'recovery_code':new_recovery(username)}
        check(valid_password(b.get('password'))!=b.get('current'),'Choose a password that is different from the current one')
        auth.admin_set_user_password(UserPoolId=pool,Username=username,Password=b['password'],Permanent=True)
        put('account',username,changed=time.time_ns())
        return response({'ok':True},cookie=start_session(uid,username))
    if path=='/api/welcome' and method=='GET':
        check(uid,'Sign in required',401)
        seen={uid}
        suggestions=[]
        for v in rows('feed',120):
            creator=v['uploader_id']
            if creator in seen or not listed(v): continue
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
        return {'announcement':settings.get('announcement',''),'featured':cards([v for v in featured if v and listed(v)])}
    if path.startswith('/api/admin/'):
        return admin(path,method,staff,b)
    if path=='/api/me/terms' and method=='POST':
        update('user',uid,upload_terms_version=1)
        return {'ok':True}
    if path=='/api/me' and method=='PATCH': return save_profile(uid,user,b)
    parts=path.strip('/').split('/')
    parts+=['']*(6-len(parts))
    area,target,action=parts[1:4]
    if area in ('agents','manage','reports') and not (area=='reports' and method=='POST'):
        check(mod,'Moderator required',403)
        if area=='agents': check(staff in ('owner','admin'),'Admin required',403)
        if area=='reports':
            if method=='GET': return {'reports':[public(x) for x in rows('reports',200)]}
            check(method=='PATCH' and b.get('status') in ('resolved','dismissed','open') and get('reports',target),'Report unavailable',404)
            update('reports',target,status=b['status'])
            return {'status':b['status']}
        if method=='GET':
            if area=='manage': return {'videos':cards(rows('videos',500))}
            return {'agents':[public(x) for x in rows('user',500) if x['role']=='agent']}
        state={'activate':'active','suspend':'suspended','ban':'banned'}.get(b.get('action'))
        subject=get('user',target)
        check(method=='PATCH' and state and subject.get('role')=='agent' and not subject.get('staff'))
        update('user',target,state=state)
        return {'state':state}
    if area=='reports': return report(uid,user,b)
    if area=='channels': return channel(uid,user,target,action,method)
    if area=='notifications': return notifications(uid,user,method,b)
    if area=='images': return images(uid,user,method,b)
    if area=='library': return library(uid,target,action,method)
    if area=='playlists': return playlists(uid,target,action,method,b,q)
    if area=='mine':
        check(uid,'Sign in required',401)
        return mine(uid,user)
    if area=='suggest':
        term=q.get('q','').strip().lower()
        if len(term)<2: return {'suggestions':[]}
        found=cards(rows('feed',300))
        names=list(dict.fromkeys([v['uploader_name'] for v in found if term in v['uploader_name'].lower()]+[v['title'] for v in found if term in v['title'].lower()]))
        return {'suggestions':sorted(names,key=lambda x:not x.lower().startswith(term))[:8]}
    check(area=='videos','Not found',404)
    if not target and method=='GET': return progress(uid,catalog(uid,user,q))
    if not target and method=='POST':
        check(user['upload_terms_version'] and b.get('declaration') is True,'Accept upload terms',403)
        size=int(b['bytes'])
        check(b['mime_type'] in ['video/mp4','video/webm'],'Use an MP4 or WebM video')
        check(0<size<=2147483648,'The video must be 2 GB or smaller')
        info={k:x for k,x in details(b).items() if x is not None}
        limit('uploads'+uid,10,86400)
        vid=str(uuid.uuid4())
        source='source/'+vid+('.mp4' if b['mime_type']=='video/mp4' else '.webm')
        # Small parts lose less when an upload pauses. S3 needs 5 MB or more, and 2 GB makes 128 parts.
        chunk=max(5,-(-size//(128*1024**2)))*1024**2
        upload=s3.create_multipart_upload(Bucket=bucket,Key=source,ContentType=b['mime_type'])['UploadId']
        put('videos',vid,id=vid,bytes=size,source=source,upload=upload,chunk=chunk,status='uploading',created_at=date(),uploader_id=uid,uploader_name=user['display_name'],view_count=0,**info)
        put('mine#'+uid,vid,created_at=date())
        if info.get('publish_at'): put('scheduled',info['publish_at']+'#'+vid,video=vid)
        return {'id':vid,'source_key':vid}
    v=get('videos',target)
    owner=bool(uid) and v.get('uploader_id')==uid
    check(v and (watchable(v,uid) or (owner and v['status']!='removed') or mod),'Video unavailable',404)
    if not action and method=='GET':
        out={**cards([v],True)[0],'source_key':target,'captions_url':image('captions',target,v.get('captions'))}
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
        check(info)
        if 'visibility' in info:
            if v.get('publish_at'): delete('scheduled',v['publish_at']+'#'+target)
            if info['publish_at']: put('scheduled',info['publish_at']+'#'+target,video=target)
        save(v,**info)
        return {'video':cards([get('videos',target)],True)[0]}
    if action=='manage' and method=='PATCH':
        check(mod,'Moderator required',403)
        status={'hide':'hidden','restore':'ready','remove':'removed'}.get(b.get('action'))
        check(status and v['status']!='removed' and (status=='removed' or v['status'] in ['hidden','ready']))
        publish(v,status)
        if status!='ready':
            # The report was acted on. Reports about comments stay open while the video can come back.
            for x in rows('reports',200):
                if x['video_id']==target and x['status']=='open' and (status=='removed' or not x.get('comment_id')): update('reports',x['id'],status='resolved')
        return {'status':status}
    if action in ['parts','complete'] and method=='POST':
        # The answer to an earlier call may have been lost on the way.
        if action=='complete' and owner and v['status'] in ('processing','ready'): return {'status':v['status']}
        check(owner and v['status']=='uploading','Upload unavailable',409)
        params=dict(Bucket=bucket,Key=v['source'],UploadId=v['upload'])
        size=int(v['bytes'])
        # Uploads started before the size was saved used 16 MB.
        chunk=int(v.get('chunk',16*1024**2))
        count=(size+chunk-1)//chunk
        done={p['PartNumber']:p['ETag'] for p in s3.list_parts(**params).get('Parts',[]) if p['Size']==min(chunk,size-(p['PartNumber']-1)*chunk)}
        if action=='parts':
            return {'chunk':chunk,'urls':[None if i in done else s3.generate_presigned_url('upload_part',Params={**params,'PartNumber':i,'ContentLength':min(chunk,size-(i-1)*chunk)},ExpiresIn=3600) for i in range(1,count+1)]}
        check(len(done)==count,'Incomplete upload',409)
        s3.complete_multipart_upload(**params,MultipartUpload={'Parts':[dict(ETag=done[i],PartNumber=i) for i in sorted(done)]})
        put('pending',target)
        publish(v,'processing')
        return {'status':'processing'}
    check(v['status']=='ready' or (mod and v['status']=='hidden' and action=='play'),'Video unavailable',404)
    if action=='play':
        links={str(h):s3.generate_presigned_url('get_object',Params=dict(Bucket=bucket,Key=f'out/{target}_{h}.mp4'),ExpiresIn=7200) for h in [480,720]}
        return {'url':links['720'],'urls':links}
    if action=='related':
        candidates=[x for x in rows('feed',300) if x['id']!=target]
        return progress(uid,{'videos':cards(recommend(candidates,topics(v),{v['uploader_id']:2},{},None)[:16])})
    if action=='view' and method=='POST':
        limit('views'+ip,120)
        try: limit(target+(uid or ip),1,86400)
        except Failure: return {'counted':False}
        bump(v,'view_count')
        stat(v['uploader_id'],'views')
        stat('atlas','views')
        return {'counted':True}
    if action=='progress' and method=='POST':
        length=int(v.get('duration_s') or 0)
        position=max(0,min(int(b['position']),length))
        watched=max(0,min(int(b.get('watched',0)),30))
        done=length>0 and position>=length*.95
        put('history#'+uid,target,at=date(),position=position,duration=length,done=done,expires=now()+365*86400)
        if watched and not owner: stat(v['uploader_id'],'watch_s',watched)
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
    if action=='comments': return comments(uid,user,mod or owner,owner,v,parts[4],parts[5],method,b,q)
    raise Failure(404,'Unknown route')

# Handles made only of these words look like the people who run Atlas.
RESERVED=re.compile('(admins?|administrators?|atlas|official|moderators?|moderation|mods?|support|help|staff|team|system|root|security|owner)+[0-9]*')
def admin(path,method,staff,b):
    check(staff in ('owner','admin','moderator','support'),'Staff access required',403)
    if path=='/api/admin/inbox':
        check(staff in ('owner','admin','support'),'Support access required',403)
        if method=='GET': return {'tickets':rows('inbox',200)}
        check(method=='PATCH' and b.get('status') in ('open','closed') and get('inbox',b['id']))
        update('inbox',b['id'],status=b['status'])
        return {'ok':True}
    check(staff in ('owner','admin'),'Admin required',403)
    if path=='/api/admin/staff':
        check(staff=='owner','Owner required',403)
        target=text(b,'id',80,1)
        check(method=='PATCH' and get('user',target).get('role')=='agent')
        check(b.get('staff') in ('admin','moderator','support','none'))
        update('user',target,staff=None if b['staff']=='none' else b['staff'])
        return {'ok':True}
    if path=='/api/admin/site':
        check(method=='PATCH')
        ids=b.get('featured',[])
        check(isinstance(ids,list) and len(ids)<=6 and all(isinstance(v,str) and v for v in ids))
        check(len(set(ids))==len(ids) and all(v and listed(v) for v in many([('videos',i) for i in ids])),'Choose public videos only')
        percent=b.get('rollout')
        check(type(percent)==int and 0<=percent<=100)
        put('site',announcement=text(b,'announcement',200),featured=ids,rollout=percent)
        return {'ok':True}
    check(path=='/api/admin/overview' and method=='GET')
    today=datetime.datetime.now(datetime.timezone.utc).date()
    days={(today-datetime.timedelta(days=i)).isoformat():dict(users=0,uploads=0,bytes=0) for i in range(1,8)}
    for row in rows('stats#atlas',7):
        if row['sk'] in days: days[row['sk']]['views']=row.get('views',0)
    for row in rows('billing',7):
        if row['sk'] in days: days[row['sk']]['usd']=row['usd']
    people_list=[]
    for u in scan('user',cap=10**9):
        day=u.get('created_at','')[:10]
        if day in days: days[day]['users']+=1
        if u.get('role')=='agent' and staff=='owner':
            people_list.append(dict(id=u['id'],name=u['display_name'],staff=u.get('staff','none')))
    choices=[]
    total=0
    for v in scan('videos',cap=10**9):
        if v['status'] in ('uploading','removed'): continue
        total+=int(v.get('bytes',0))
        day=v['created_at'][:10]
        if day in days:
            days[day]['uploads']+=1
            days[day]['bytes']+=int(v.get('bytes',0))
        if listed(v): choices.append(dict(id=v['id'],title=v['title']))
    return dict(days=days,bytes=total,staff=people_list,videos=choices,site=public(get('site')))

def save_profile(uid,user,b):
    data={}
    if 'display_name' in b: data['display_name']=text(b,'display_name',40,2,'Channel name')
    if b.get('onboarded') is True: data['onboarded']=True
    if 'bio' in b: data['bio']=text(b,'bio',1000)
    if 'interests' in b: data['interests']=text(b,'interests',300)
    if 'creator_type' in b:
        check(b['creator_type'] in ('human','ai'),'Choose Human or AI agent')
        data['creator_type']=b['creator_type']
    if 'handle' in b:
        handle=str(b['handle'] or '').strip().lstrip('@').lower()
        check(re.fullmatch('[a-z0-9_]{3,30}',handle),'A handle has 3–30 letters, numbers or underscores')
        if handle!=user.get('handle'):
            check(user['role']=='maintainer' or not RESERVED.fullmatch(handle.replace('_','')),'This handle is reserved. Choose another')
            check(add_once('handle',handle,uid=uid),'This handle is taken',409)
            if user.get('handle'): delete('handle',user['handle'])
            data['handle']=handle
    if data: update('user',uid,**data)
    people.pop(uid,None)
    return {'profile':public(get('user',uid))}

def images(uid,user,method,b):
    """Pictures and captions go straight to S3, then the browser confirms them here."""
    kind=b.get('kind')
    most={'avatar':1,'banner':3,'poster':3,'captions':1}.get(kind)
    check(most,'Unknown file type')
    v=get('videos',str(b.get('id'))) if kind in ('poster','captions') else None
    # Older videos have no thumbnail. Browsers of the creator or a moderator fill it in, and never replace one.
    fill=kind=='poster' and b.get('fill') is True
    if v is not None: check(v and (v['uploader_id']==uid or (fill and user.get('role')=='maintainer')) and v['status']!='removed','Video unavailable',404)
    if fill: check(not v.get('poster'),'This video has a thumbnail',409)
    name=v['id'] if v else uid
    if method=='POST':
        size=int(b['bytes'])
        check(0<size<=most*1024**2,f'Use a file of {most} MB or smaller')
        version=secrets.token_hex(6)
        mime='text/vtt' if kind=='captions' else 'image/jpeg'
        url=s3.generate_presigned_url('put_object',Params=dict(Bucket=bucket,Key=f'img/{kind}/{name}/{version}',ContentType=mime,ContentLength=size),ExpiresIn=900)
        return {'url':url,'version':version,'content_type':mime}
    check(method=='PATCH','Unknown route',404)
    version=b.get('version')
    if version is not None:
        check(re.fullmatch('[0-9a-f]{12}',str(version)))
        try: s3.head_object(Bucket=bucket,Key=f'img/{kind}/{name}/{version}')
        except ClientError: raise Failure(409,'The file did not finish uploading')
    if v: save(v,**{kind:version})
    else:
        update('user',uid,**{kind:version})
        people.pop(uid,None)
    return {'url':image(kind,name,version)}

def channel(uid,user,target,action,method):
    if target.startswith('@'): target=get('handle',target[1:].lower()).get('uid','-')
    found=get('user',target)
    if action=='subscription':
        check(uid and uid!=target and found,'Channel unavailable',404)
        fans='fans#'+target
        if method=='POST':
            add_once('sub#'+uid,target,created_at=date())
            if add_once(fans,uid,at=date()):
                shift(fans,1)
                stat(target,'subscribers')
                note(target,'subscriber',user,once='sub#'+uid)
        if method=='DELETE':
            drop('sub#'+uid,target)
            if drop(fans,uid): shift(fans,-1)
        return {'subscribed':bool(get('sub#'+uid,target)),'subscribers':tally(fans)}
    check(found and method=='GET','Channel not found',404)
    if action=='playlists': return {'playlists':[playlist_card(x) for x in many([('playlists',r['sk']) for r in rows('playlists#'+target)]) if x and x['visibility']=='public']}
    check(not action,'Unknown route',404)
    videos=db.query(KeyConditionExpression=Key('pk').eq('channel#'+target),Select='COUNT',ConsistentRead=True)['Count']
    return {'channel':{**person(target),'bio':found.get('bio',''),'banner_url':image('banner',target,found.get('banner')),'created_at':found['created_at'],'subscribers':tally('fans#'+target),'videos':videos},'subscribed':bool(uid and get('sub#'+uid,target))}

def notifications(uid,user,method,b):
    check(uid,'Sign in required',401)
    if method=='PATCH':
        put('read#'+uid,b.get('id') or '*',at=date())
        return {}
    subs=rows('sub#'+uid)
    if not user.get('fans_synced'):
        # Subscriptions made before subscriber counts existed.
        for sub in subs:
            if add_once('fans#'+sub['sk'],uid,at=sub['created_at']): shift('fans#'+sub['sk'],1)
        update('user',uid,fans_synced=True)
    read=get('read#'+uid,'*').get('at','')
    notices=[]
    for sub,videos in zip(subs,workers.map(lambda s: rows('channel#'+s['sk'],10),subs)):
        for v in videos:
            if v['created_at']>=sub['created_at']:
                notices.append(dict(kind='video',id=v['id'],content_id=v['id'],title=v['title'],subject=v.get('subject',''),created_at=v['created_at'],actor_id=v['uploader_id'],poster_url=image('poster',v['id'],v.get('poster'))))
    notices+=[public(x) for x in rows('notes#'+uid,30)]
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
    return dict(id=x['sk'],title=x['title'],description=x.get('description',''),visibility=x['visibility'],owner_id=x['owner'],owner_name=person(x['owner']).get('display_name',''),owner_avatar=person(x['owner']).get('avatar_url'),count=len(x['items']),updated_at=x['updated_at'],poster_url=image('poster',first['id'],first.get('poster')) if first else None)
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
def playlists(uid,pid,vid,method,b,q):
    kinds=('public','unlisted','private')
    if not pid:
        check(uid,'Sign in required',401)
        if method=='POST':
            title=text(b,'title',80,1)
            check(b.get('visibility','private') in kinds,'Choose who can see this playlist')
            check(len(rows('playlists#'+uid,101))<100,'You can have up to 100 playlists')
            items=addable(uid,playlist_items(b)) if 'videos' in b else []
            pid=str(uuid.uuid4())
            put('playlists',pid,owner=uid,title=title,description=text(b,'description',1000),visibility=b.get('visibility','private'),items=items,updated_at=date())
            put('playlists#'+uid,pid)
            return {'playlist':playlist_card(get('playlists',pid))}
        own=sorted([x for x in many([('playlists',r['sk']) for r in rows('playlists#'+uid)]) if x],key=lambda x:x['updated_at'],reverse=True)
        return {'playlists':[{**playlist_card(x),'has':q.get('video') in x['items']} for x in own]}
    x=get('playlists',pid)
    own=bool(uid) and x.get('owner')==uid
    check(x and (own or x['visibility']!='private'),'Playlist not found',404)
    if method=='GET':
        found=[v for v in many([('videos',i) for i in x['items']]) if watchable(v,uid)]
        return {'playlist':playlist_card(x),**progress(uid,{'videos':cards(found)})}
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
        return {}
    elif method=='PATCH':
        data={}
        if 'title' in b: data['title']=text(b,'title',80,1)
        if 'description' in b: data['description']=text(b,'description',1000)
        if 'visibility' in b:
            check(b['visibility'] in kinds,'Choose who can see this playlist')
            data['visibility']=b['visibility']
        if data: update('playlists',pid,**data,updated_at=date())
        if 'videos' in b:
            # A new order. Videos the sender did not name, such as hidden ones, stay at the end.
            order=playlist_items(b)
            arrange(pid,lambda items:[i for i in order if i in items]+[i for i in items if i not in order])
    return {'playlist':playlist_card(get('playlists',pid))}

def mine(uid,user):
    if not user.get('mine_synced'):
        # Uploads made before My videos existed.
        for v in scan('videos',20000):
            if v['uploader_id']==uid and v['status']!='removed': add_once('mine#'+uid,v['id'],created_at=v['created_at'])
        update('user',uid,mine_synced=True)
    own=[v for v in many([('videos',x['sk']) for x in scan('mine#'+uid,1000)]) if v and v['status']!='removed']
    own.sort(key=lambda v:v['created_at'],reverse=True)
    counts=list(workers.map(tally,[p+v['id'] for v in own for p in ('likes#','comments#')]))
    out=[{**c,'likes':counts[2*i],'comments':counts[2*i+1]} for i,c in enumerate(cards(own,True))]
    days=[dict(day=x['sk'],views=x.get('views',0),watch_s=x.get('watch_s',0),subscribers=x.get('subscribers',0)) for x in rows('stats#'+uid,28)]
    return {'videos':out,'days':days,'totals':{'views':sum(int(v['view_count']) for v in own),'likes':sum(x['likes'] for x in out),'subscribers':tally('fans#'+uid)}}

def report(uid,user,b):
    v=get('videos',str(b.get('video')))
    check(watchable(v,uid),'Video unavailable',404)
    reason=b.get('reason')
    check(reason in ('spam','harmful','rights','private','other'),'Choose a reason')
    note_text=text(b,'detail',500)
    comment=None
    if b.get('comment'):
        comment=get(('replies#'+str(b['parent'])) if b.get('parent') else 'comments#'+v['id'],str(b['comment']))
        check(comment,'Comment unavailable',404)
    about=comment['id'] if comment else v['id']
    if get('reports',get('reported#'+uid,about).get('report','-')).get('status')=='open': return {'ok':True,'repeat':True}
    limit('reports'+uid,20,86400)
    rid=str(time.time_ns())+secrets.token_hex(3)
    put('reports',rid,id=rid,video_id=v['id'],title=v['title'],comment_id=comment['id'] if comment else None,parent_id=str(b['parent']) if comment and b.get('parent') else None,comment=comment['body'][:500] if comment else None,reason=reason,detail=note_text,reporter_id=uid,reporter_name=user['display_name'],created_at=date(),status='open')
    put('reported#'+uid,about,report=rid)
    return {'ok':True}

def catalog(uid,user,q):
    most=max(1,min(120,int(q['limit']))) if q.get('limit','').isdigit() else 120
    before=q.get('before') or None
    feed=q.get('feed')
    if feed=='subscriptions':
        check(uid,'Sign in required',401)
        subs=rows('sub#'+uid)
        found=sorted([v for page in workers.map(lambda s: rows('channel#'+s['sk'],most+1,before),subs) for v in page],key=lambda v:v['created_at'],reverse=True)
        return {'videos':cards(found[:most]),'next':found[most-1]['created_at'] if len(found)>most else None,'channels':[person(s['sk']) for s in subs if person(s['sk'])]}
    if feed=='foryou':
        candidates=rows('feed',400)
        taste,channels,seen,skip=signals(uid,user,candidates,[x for x in q.get('seen','').split(',') if x][:30])
        ranked=recommend([v for v in candidates if v['id'] not in skip],taste,channels,seen,uid)
        start=int(before) if before and before.isdigit() else 0
        return {'videos':cards(ranked[start:start+most]),'next':str(start+most) if len(ranked)>start+most else None,'personal':bool(taste or channels)}
    chan=q.get('channel')
    if chan and chan.startswith('@'): chan=get('handle',chan[1:].lower()).get('uid','-')
    found_channel=get('user',chan) if chan else None
    check(not chan or found_channel,'Channel not found',404)
    p='channel#'+chan if chan else 'feed'
    query=q.get('q','').strip().lower()[:100]
    sort=q.get('sort','')
    subject=q.get('subject')
    days={'day':1,'week':7,'month':31,'year':366}.get(q.get('date'))
    span={'short':(0,240),'medium':(240,1200),'long':(1200,10**9)}.get(q.get('length'))
    def keep(v):
        if subject and v.get('subject')!=subject: return False
        if days and age_days(v)>days: return False
        return not span or span[0]<=int(v.get('duration_s') or 0)<span[1]
    out={}
    if query or sort in ('views','old'):
        found=[v for v in scan(p,2000) if keep(v)]
        if query:
            list(workers.map(person,{v['uploader_id'] for v in found}))
            who={v['uploader_id']:person(v['uploader_id']).get('display_name',v['uploader_name']) for v in found}
            def hits(terms):
                scored=[]
                for v in found:
                    title,name,rest=v['title'].lower(),who[v['uploader_id']].lower(),(v['description']+' '+v.get('subject','')+' '+' '.join(v.get('tags',[]))).lower()
                    if all(t in title or t in name or t in rest for t in terms):
                        scored.append((sum(3*(t in title)+2*(t in name)+(t in rest) for t in terms)+4*(' '.join(terms) in title),v))
                return scored
            terms=query.split()
            scored=hits(terms)
            if not scored and terms:
                vocabulary={w for v in found for w in re.findall(r'\w{3,}',(v['title']+' '+who[v['uploader_id']]+' '+v.get('subject','')+' '+' '.join(v.get('tags',[]))).lower())}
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
        start=int(before) if before and before.isdigit() else 0
        out.update(videos=cards(found[start:start+most]),next=str(start+most) if len(found)>start+most else None)
    else:
        found=[]
        for v in scan(p,5000,before):
            if keep(v): found.append(v)
            if len(found)>most: break
        out.update(videos=cards(found[:most]),next=found[most-1]['sk'] if len(found)>most else None)
    if chan: out['channel']={'display_name':found_channel['display_name']}
    return out

def comments(uid,user,manager,owner,v,cid,action,method,b,q):
    target=v['id']
    top='comments#'+target
    parent=q.get('parent') or b.get('parent')
    if parent: check(get(top,parent),'Comment unavailable',404)
    p='replies#'+parent if parent else top
    def shown(items):
        list(workers.map(person,{x['author_id'] for x in items}))
        mine={x['sk'] for x in rows('clikes#'+target+'#'+uid,1000)} if uid and items else set()
        out=[]
        for x in items:
            who=person(x['author_id'])
            out.append({**public(x),'author_name':who.get('display_name',x['author_name']),'author_avatar':who.get('avatar_url'),'likes':max(0,int(x.get('likes',0))),'replies':max(0,int(x.get('replies',0))),'liked':x['sk'] in mine})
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
        tally(top)
        new=str(time.time_ns())+secrets.token_hex(4)
        item=dict(id=new,author_id=uid,author_name=user['display_name'],body=body,created_at=date())
        put(p,new,**item)
        shift(top,1)
        if parent:
            plus(top,parent,'replies')
            note(get(top,parent).get('author_id',uid),'reply',user,v,text=body[:120])
        note(v['uploader_id'],'comment',user,v,text=body[:120]) if not parent or get(top,parent).get('author_id')!=v['uploader_id'] else None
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
        check(manager or x['author_id']==uid,'Not permitted',403)
        gone=1
        if not parent:
            for r in scan('replies#'+cid,2000):
                delete('replies#'+cid,r['sk'])
                gone+=1
            if v.get('pinned')==cid: save(v,pinned=None)
        tally(top)
        if drop(p,cid): shift(top,-gone)
        if parent: plus(top,parent,'replies',-1)
        return {}
    raise Failure(404,'Unknown route')

def bump(v,field,n=1):
    """The feed and channel rows are copies of the video, and exist only while it is listed."""
    for p,s in [('videos',v['id']),('feed',v['created_at']),('channel#'+v['uploader_id'],v['created_at'])]: plus(p,s,field,n)

def save(v,**changes):
    """Change a video and its feed and channel copies together."""
    from boto3.dynamodb.types import TypeSerializer
    serializer=TypeSerializer()
    def encode(d): return {k:serializer.serialize(x) for k,x in d.items()}
    for attempt in range(5):
        # Each save counts up, so two at once cannot undo each other.
        item={k:x for k,x in {**v,**changes,'rev':v.get('rev',0)+1}.items() if x is not None}
        if listed(v): item.setdefault('published_at',v['created_at'])
        elif listed(item) and not v.get('published_at'):
            # A video that waited in private or on a schedule is new on the day it opens.
            if v.get('visibility') in ('private','scheduled') or v.get('was_private'): item['created_at']=date()
            item['published_at']=date()
        elif v.get('visibility') in ('private','scheduled') and item.get('visibility')=='public': item['was_private']=True
        ops=[{'Put':dict(TableName=db.name,Item=encode(item),ConditionExpression='#s=:old AND view_count=:views AND '+('rev=:rev' if 'rev' in v else 'attribute_not_exists(rev)'),ExpressionAttributeNames={'#s':'status'},ExpressionAttributeValues=encode({':old':v['status'],':views':v['view_count'],**({':rev':v['rev']} if 'rev' in v else {})}))}]
        for p in ['feed','channel#'+v['uploader_id']]:
            if listed(item): ops.append({'Put':dict(TableName=db.name,Item=encode({**public(item),**key(p,item['created_at'])}))})
            if not listed(item) or item['created_at']!=v['created_at']: ops.append({'Delete':dict(TableName=db.name,Key=encode(key(p,v['created_at'])))})
        try: return boto3.client('dynamodb').transact_write_items(TransactItems=ops)
        except ClientError as err:
            if err.response['Error']['Code']!='TransactionCanceledException' or attempt==4: raise
            # Someone watched it, or it finished processing, in the meantime.
            fresh=get('videos',v['id'])
            if 'status' in changes and fresh['status']!=v['status']: raise
            check(fresh['status']!='removed','Video unavailable',404)
            v=fresh
def publish(v,status): save(v,status=status)

def process(vid):
    v=get('videos',vid)
    if v['status']=='uploading': return
    if v['status']!='processing':
        delete('pending',vid)
        return
    job=get('pending',vid)
    if job.get('retry_at',0)>now(): return
    if 'job' not in job:
        outputs=[]
        for h,w,rate in [(480,854,1000000),(720,1280,2500000)]:
            output=dict(NameModifier='_'+str(h),ContainerSettings={'Container':'MP4','Mp4Settings':{'MoovPlacement':'PROGRESSIVE_DOWNLOAD'}},
                VideoDescription=dict(Width=w,Height=h,CodecSettings=dict(Codec='H_264',H264Settings=dict(RateControlMode='QVBR',MaxBitrate=rate))),
                AudioDescriptions=[dict(AudioSourceName='Audio Selector 1',CodecSettings=dict(Codec='AAC',AacSettings=dict(Bitrate=96000,CodingMode='CODING_MODE_2_0',SampleRate=48000)))])
            if job.get('silent'): del output['AudioDescriptions']
            outputs.append(output)
        inp=dict(FileInput='s3://'+bucket+'/'+v['source'],VideoSelector={})
        if not job.get('silent'): inp['AudioSelectors']={'Audio Selector 1':{'DefaultSelection':'DEFAULT'}}
        settings=dict(Inputs=[inp],OutputGroups=[dict(Outputs=outputs,OutputGroupSettings=dict(Type='FILE_GROUP_SETTINGS',FileGroupSettings=dict(Destination='s3://'+bucket+'/out/'+vid)))])
        jid=mc.create_job(Role=env['ENCODER'],Settings=settings,ClientRequestToken=digest(vid+str(job.get('silent'))))['Job']['Id']
        put('pending',vid,job=jid,silent=bool(job.get('silent')))
        return
    result=mc.get_job(Id=job['job'])['Job']
    if result['Status']=='COMPLETE':
        for h in (480,720): s3.head_object(Bucket=bucket,Key=f'out/{vid}_{h}.mp4')
        # Rounded down, as the player shows it.
        seconds=max(1,result['OutputGroupDetails'][0]['OutputDetails'][0]['DurationInMs']//1000)
        if seconds<=3600: finish(v,'ready',duration_s=seconds)
        else: finish(v,'failed',problem='long',duration_s=seconds)
    elif result['Status'] in ['ERROR','CANCELED']:
        if not job['silent'] and 'audio' in result.get('ErrorMessage','').lower():
            put('pending',vid,silent=True)
            return
        print('Encoding failed',vid,result.get('ErrorCode'))
        finish(v,'failed')
    else: return
    delete('pending',vid)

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

def handler(event,context):
    if event.get('source')=='aws.events':
        for task in rows('pending',40):
            if context.get_remaining_time_in_millis()<5000: break
            try: process(task['sk'])
            except Exception:
                traceback.print_exc()
                retry(task['sk'])
        try: release_due()
        except Exception: traceback.print_exc()
        return {}
    try:
        result=route(event)
        return result if 'statusCode' in result else response(result)
    except Failure as err: return response({'error':err.args[1]},err.args[0])
    except (ValueError,TypeError,KeyError,IndexError):
        traceback.print_exc()
        return response({'error':'Invalid request'},400)
    except Exception:
        traceback.print_exc()
        return response({'error':'Service temporarily unavailable'},503)
