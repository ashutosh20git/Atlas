"""API tests against simulated AWS. Run: pip install boto3 "moto[all]" && python aws/test_api.py"""
import os, sys, json, types, importlib.util, pathlib, datetime, re, gzip, base64, itertools
os.environ.update(AWS_ACCESS_KEY_ID='x',AWS_SECRET_ACCESS_KEY='x',AWS_REGION='ap-south-1',AWS_DEFAULT_REGION='ap-south-1',TABLE='t',MEDIA='media',ENCODER='arn:x')
here=pathlib.Path(__file__).parent
from moto import mock_aws
mock=mock_aws()
mock.start()
import boto3, threading
from moto.dynamodb.models import DynamoDBBackend
# DynamoDB checks a condition and writes as one step. The simulated table needs a lock for that.
one_at_a_time=threading.RLock()
def alone(call):
    def run(*args,**more):
        with one_at_a_time: return call(*args,**more)
    return run
for name in ('update_item','put_item','delete_item','transact_write_items'): setattr(DynamoDBBackend,name,alone(getattr(DynamoDBBackend,name)))
boto3.client('dynamodb').create_table(TableName='t',BillingMode='PAY_PER_REQUEST',AttributeDefinitions=[dict(AttributeName=a,AttributeType='S') for a in ('pk','sk')],KeySchema=[dict(AttributeName='pk',KeyType='HASH'),dict(AttributeName='sk',KeyType='RANGE')])
s3=boto3.client('s3')
s3.create_bucket(Bucket='media',CreateBucketConfiguration={'LocationConstraint':'ap-south-1'})
idp=boto3.client('cognito-idp')
os.environ['POOL']=idp.create_user_pool(PoolName='p',Policies={'PasswordPolicy':dict(MinimumLength=8,RequireLowercase=False,RequireUppercase=False,RequireNumbers=False,RequireSymbols=False)})['UserPool']['Id']
os.environ['CLIENT']=idp.create_user_pool_client(UserPoolId=os.environ['POOL'],ClientName='c',ExplicitAuthFlows=['ALLOW_ADMIN_USER_PASSWORD_AUTH','ALLOW_REFRESH_TOKEN_AUTH'])['UserPoolClient']['ClientId']
def module(path):
    spec=importlib.util.spec_from_file_location('app'+str(abs(hash(path))),path)
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m
app=module(str(here/'index.py'))
ctx=types.SimpleNamespace(get_remaining_time_in_millis=lambda:29000)
ips=itertools.count(1)
class Agent:
    def __init__(self,name=None,m=None):
        self.m=m or app
        self.cookie=None
        self.ip='10.0.0.'+str(next(ips))
        if name:
            self.email,self.password=name.replace(' ','')+'@example.invalid','password-123'
            r=self('POST','/api/auth/register',dict(email=self.email,password=self.password,name=name),want=201)
            self.code=r.get('recovery_code')
            self.login()
            self('POST','/api/me/terms')
            self.id=self('GET','/api/me')['profile']['id']
    def login(self,password=None,want=200): return self('POST','/api/auth/login',dict(email=self.email,password=password or self.password),want=want)
    def __call__(self,method,url,body=None,want=200,headers={}):
        path,_,qs=url.partition('?')
        from urllib.parse import parse_qsl
        r=self.m.handler(dict(rawPath=path,rawQueryString=qs,headers={'host':'h',**headers},cookies=['__Host-atlas='+self.cookie] if self.cookie else [],body=json.dumps(body) if body is not None else None,queryStringParameters=dict(parse_qsl(qs)),requestContext={'http':{'method':method,'sourceIp':self.ip}}),ctx)
        for c in r.get('cookies',[]): self.cookie=re.match('__Host-atlas=([^;]*)',c)[1] or None
        assert r['statusCode']==want,f"{method} {url}: {r['statusCode']} {r['body'][:200]}, wanted {want}"
        self.headers=r['headers']
        return json.loads(r['body']) if path.startswith('/api/') else r
def video(agent,title,desc='',seconds=60,done=True,**extra):
    m=agent.m
    vid=agent('POST','/api/videos',dict(dict(title=title,description=desc,bytes=5,mime_type='video/mp4',declaration=True),**extra))['id']
    if done: ready(m,vid,seconds)
    return vid
def ready(m,vid,seconds=60):
    v=m.get('videos',vid)
    m.db.update_item(Key=m.key('videos',vid),UpdateExpression='SET duration_s=:d',ExpressionAttributeValues={':d':seconds})
    m.publish(m.get('videos',vid),'ready')
from test_media import START, mp4, movie, track, webm, cluster, box
def upload(agent,title,data=None,finish=True,want=200,**extra):
    """A real upload: send the file in one part, then finish it."""
    m,data=agent.m,data or mp4()
    vid=agent('POST','/api/videos',dict(title=title,bytes=len(data),mime_type='video/mp4',declaration=True,**extra))['id']
    v=m.get('videos',vid)
    s3.upload_part(Bucket='media',Key=v['source'],UploadId=v['upload'],PartNumber=1,Body=data)
    return (vid,agent('POST',f'/api/videos/{vid}/complete',want=want)) if finish else vid
class Encoder:
    """MediaConvert that finishes every job. ask holds the jobs it was given."""
    def __init__(self,seconds=10,errors=()): self.ask,self.seconds,self.errors=[],seconds,list(errors)
    def __enter__(self): self.real,app.mc=app.mc,self; return self
    def __exit__(self,*x): app.mc=self.real
    def create_job(self,Role,Settings,ClientRequestToken):
        assert ClientRequestToken not in [x['token'] for x in self.ask],'the same job twice'
        vid=Settings['OutputGroups'][0]['OutputGroupSettings']['FileGroupSettings']['Destination'].split('/')[-1]
        self.ask.append(dict(vid=vid,input=Settings['Inputs'][0],token=ClientRequestToken,error=self.errors.pop(0) if self.errors else None))
        for h in (480,720): s3.put_object(Bucket='media',Key=f'out/{vid}_{h}.mp4',Body=b'x')
        return {'Job':{'Id':str(len(self.ask)-1)}}
    def get_job(self,Id):
        error=self.ask[int(Id)]['error']
        if error: return {'Job':{'Status':'ERROR','ErrorCode':error,'ErrorMessage':'refused'}}
        return {'Job':{'Status':'COMPLETE','OutputGroupDetails':[{'OutputDetails':[{'DurationInMs':int(self.seconds*1000)}]}]}}
class later:
    """The clock moves ahead."""
    def __init__(self,seconds): self.seconds=seconds
    def __enter__(self): import time; self.real=time.time; time.time=lambda:self.real()+self.seconds
    def __exit__(self,*x): import time; time.time=self.real
def new_day():
    """No minutes used and no videos of other tests waiting."""
    for x in boto3.resource('dynamodb').Table('t').scan()['Items']:
        if x['pk'].startswith('encode#') or x['pk']=='pending': app.delete(x['pk'],x['sk'])
def alone():
    """Only the videos of this test are in the public list. Some earlier tests leave videos that open in the future."""
    for x in app.rows('feed',1000): app.delete('feed',x['sk'])
    app.lists.clear()
def forget(vids):
    """Take many videos out of the table at once. Saving each one is slow on simulated AWS."""
    with boto3.resource('dynamodb').Table('t').batch_writer() as w:
        for v in app.many([('videos',vid) for vid in vids]):
            for k in (app.key('videos',v['id']),app.key('feed',v['created_at']),app.key('channel#'+v['uploader_id'],v['created_at'])): w.delete_item(Key=k)
    app.lists.clear()
def titles(r): return [v['title'] for v in r['videos']]
def tick(): app.handler({'source':'aws.events'},ctx)
def fresh():
    """Limits are per minute; tests are not."""
    for x in boto3.resource('dynamodb').Table('t').scan()['Items']:
        if x['pk'].startswith('limit#'): app.delete(x['pk'],x['sk'])
tests=[]
def test(f): tests.append(f)

@test
def feed_and_topics_are_optional():
    a=Agent('Feed One')
    vid=video(a,'Ocean currents explained','How warm water moves')
    r=Agent()('GET','/api/videos')
    assert 'Ocean currents explained' in titles(r) and r['videos'][0]['uploader_name']=='Feed One'
    video(a,'Has a subject',subject='Physics')
    assert titles(Agent()('GET','/api/videos?subject=Physics'))==['Has a subject']
    a('POST','/api/videos',dict(title='x',bytes=5,mime_type='video/mp4',declaration=True),want=400)
    a('POST','/api/videos',dict(title='abc',bytes=5,mime_type='video/avi',declaration=True),want=400)
    a('POST','/api/videos',dict(title='abc',bytes=5,mime_type='video/mp4'),want=403)
    Agent()('POST','/api/videos',{},want=401)
@test
def paging():
    a=Agent('Pager')
    for i in range(7):
        if i%5==0: fresh()
        video(a,f'Page item {i}')
    for sort in ('','&sort=new','&sort=old','&sort=views','&q=page+item'):
        seen,before=[],''
        while True:
            r=a('GET',f'/api/videos?channel={a.id}&limit=3{sort}{before}')
            seen+=titles(r)
            if not r['next']: break
            from urllib.parse import quote
            before='&before='+quote(r['next'])
        assert len(seen)==7 and len(set(seen))==7,(sort,seen)
    assert seen and titles(a('GET',f'/api/videos?channel={a.id}&sort=old'))[0]=='Page item 0'
@test
def search():
    a=Agent('Quasar Lab')
    video(a,'Telescope mirrors','Polishing glass',seconds=100,tags=['#Optics','optics'])
    video(a,'Baking bread','Sourdough starter',seconds=2000)
    g=Agent()
    for q in ('telescope','MIRRORS telescope','polishing','optics','quasar'): assert 'Telescope mirrors' in titles(g('GET','/api/videos?q='+q.replace(' ','+'))),q
    r=g('GET','/api/videos?q=telescpoe')
    assert titles(r)==['Telescope mirrors'] and r['corrected']=='telescope'
    assert g('GET','/api/videos?q=quasar')['channels'][0]['display_name']=='Quasar Lab'
    assert g('GET','/api/videos?q=zzzzqqq')['videos']==[]
    assert titles(g('GET','/api/videos?q=quasar&length=long'))==['Baking bread']
    assert g('GET','/api/videos?q=quasar&date=day')['videos']
    assert 'Telescope mirrors' in g('GET','/api/suggest?q=tele')['suggestions']
@test
def for_you_follows_preferences():
    fresh()
    maker,other,fan=Agent('Rocket Maker'),Agent('Knitting Club'),Agent('Curious Fan')
    r1=video(maker,'Rocket engine test','Propulsion and thrust')
    r2=video(maker,'Rocket fuel chemistry','Propulsion basics')
    k1=video(other,'Knitting a scarf','Wool and needles')
    k2=video(other,'Knitting warm socks','Wool patterns')
    r3=video(other,'Building a rocket at home','Propulsion for beginners')
    def order(who,extra=''): return titles(who('GET','/api/videos?feed=foryou'+extra))
    fan('POST',f'/api/videos/{r1}/likes')
    o=order(fan)
    assert o.index('Building a rocket at home')<o.index('Knitting warm socks') and o.index('Rocket fuel chemistry')<o.index('Knitting warm socks'),o
    knit=Agent('Wool Fan')
    knit('PATCH','/api/me',dict(interests='knitting, wool'))
    o=order(knit)
    assert o[0].startswith('Knitting'),o
    knit('POST','/api/library/hidden/'+k1)
    assert 'Knitting a scarf' not in order(knit)
    knit('DELETE','/api/library/hidden/'+k1)
    assert 'Knitting a scarf' in order(knit)
    g=order(Agent(),'&seen='+r1)
    assert g.index('Rocket fuel chemistry')<g.index('Knitting warm socks'),g
    assert Agent()('GET','/api/videos?feed=foryou')['personal'] is False
@test
def visibility():
    fresh()
    a,b=Agent('Private Person'),Agent('Outsider')
    vid=video(a,'Secret plan',visibility='private')
    p='/api/videos/'+vid
    for url in (p,p+'/play',p+'/likes',p+'/comments',p+'/related'): b('GET',url,want=404)
    b('POST',p+'/likes',want=404)
    b('POST',p+'/view',want=404)
    b('POST','/api/library/later/'+vid,want=404)
    assert a('GET',p)['video']['visibility']=='private' and a('GET',p+'/play')['url']
    assert 'Secret plan' not in titles(b('GET','/api/videos')) and 'Secret plan' not in titles(b('GET','/api/videos?channel='+a.id))
    b('PATCH',p,dict(title='Hacked title'),want=404)
    a('PATCH',p,dict(visibility='unlisted'))
    b('GET',p)
    assert 'Secret plan' not in titles(b('GET','/api/videos?q=secret'))
    b('PATCH',p,dict(title='Hacked title'),want=403)
    b('DELETE',p,want=403)
    old=app.get('videos',vid)['created_at']
    a('PATCH',p,dict(visibility='public',title='Open plan',description='now public'))
    assert 'Open plan' in titles(b('GET','/api/videos'))
    b('POST',p+'/view')
    assert b('GET','/api/videos?q=open+plan')['videos'][0]['view_count']==1
    a('PATCH',p,dict(title='Renamed plan'))
    r=b('GET','/api/videos?q=renamed')['videos']
    assert len(r)==1 and r[0]['view_count']==1
    a('PATCH',p,dict(visibility='private'))
    assert 'Renamed plan' not in titles(b('GET','/api/videos'))
    a('PATCH',p,dict(visibility='nope'),want=400)
    a('DELETE',p)
    a('GET',p,want=404)
    assert 'Renamed plan' not in titles(a('GET','/api/mine'))
    assert 'Renamed plan' not in [v.get('title') for v in app.rows('feed',500)]
@test
def scheduling():
    fresh()
    a,fan=Agent('Planner'),Agent('Waiting Fan')
    fan('POST',f'/api/channels/{a.id}/subscription')
    soon=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=1))
    vid=video(a,'Launch day',visibility='scheduled',publish_at=soon.isoformat().replace('+00:00','Z'))
    fan('GET','/api/videos/'+vid,want=404)
    tick()
    assert 'Launch day' not in titles(fan('GET','/api/videos'))
    a('PATCH','/api/videos/'+vid,dict(visibility='scheduled',publish_at='2020-01-01T00:00:00Z'),want=400)
    a('PATCH','/api/videos/'+vid,dict(visibility='scheduled',publish_at='soon'),want=400)
    real=app.date
    app.date=lambda:(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=2)).isoformat()
    try: tick()
    finally: app.date=real
    assert 'Launch day' in titles(fan('GET','/api/videos'))
    assert [n['title'] for n in fan('GET','/api/notifications')['notifications']]==['Launch day']
    assert not app.rows('scheduled')
    early=video(a,'Still processing',done=False,visibility='scheduled',publish_at=soon.isoformat())
    app.date=lambda:(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=2)).isoformat()
    try: tick()
    finally: app.date=real
    assert 'Still processing' not in titles(fan('GET','/api/videos'))
    ready(app,early)
    assert 'Still processing' in titles(fan('GET','/api/videos'))
@test
def comments_and_replies():
    fresh()
    a,b,c=Agent('Host'),Agent('Talker'),Agent('Bystander')
    vid=video(a,'Talk show')
    p=f'/api/videos/{vid}/comments'
    first=b('POST',p,dict(body='Hello'))['comment']['id']
    second=c('POST',p,dict(body='Second'))['comment']['id']
    r=a('POST',p,dict(body='Welcome',parent=first))['comment']['id']
    x=c('GET',p)
    assert x['count']==3 and [y['body'] for y in x['comments']]==['Second','Hello'] and x['comments'][1]['replies']==1
    assert [y['body'] for y in c('GET',p+'?parent='+first)['comments']]==['Welcome']
    c('POST',f'{p}/{first}/like')
    c('POST',f'{p}/{first}/like')
    assert c('GET',p+'?sort=top')['comments'][0]['likes']==1 and c('GET',p+'?sort=top')['comments'][0]['liked']
    c('DELETE',f'{p}/{first}/like'); c('DELETE',f'{p}/{first}/like')
    assert c('GET',p)['comments'][1]['likes']==0
    c('POST',f'{p}/{r}/like?parent='+first)
    c('PATCH',f'{p}/{first}',dict(body='x'),want=403)
    assert b('PATCH',f'{p}/{first}',dict(body='Hello again'))['comment']['edited_at']
    b('POST',f'{p}/{first}/pin',want=403)
    a('POST',f'{p}/{first}/pin')
    x=c('GET',p)['comments']
    assert x[0]['pinned'] and len(x)==2
    c('DELETE',f'{p}/{first}',want=403)
    kinds={n['kind'] for n in b('GET','/api/notifications')['notifications']}
    assert kinds=={'reply'},kinds
    assert [n['kind'] for n in a('GET','/api/notifications')['notifications']].count('comment')==2
    b('DELETE',f'{p}/{first}')
    x=c('GET',p)
    assert x['count']==1 and not x['comments'][0]['pinned']
    a('DELETE',f'{p}/{second}')
    assert c('GET',p)['count']==0
    c('POST',p,dict(body='lost',parent='nope'),want=404)
@test
def likes_subscribers_notifications():
    fresh()
    a,b=Agent('Star'),Agent('Admirer')
    vid=video(a,'Hit song')
    for _ in range(3):
        b('POST',f'/api/videos/{vid}/likes'); b('POST',f'/api/videos/{vid}/likes')
        assert a('GET',f'/api/videos/{vid}/likes')['count']==1
        b('DELETE',f'/api/videos/{vid}/likes')
    assert a('GET',f'/api/videos/{vid}/likes')['count']==0
    for _ in range(2):
        assert b('POST',f'/api/channels/{a.id}/subscription')=={'subscribed':True,'subscribers':1}
        assert b('POST',f'/api/channels/{a.id}/subscription')['subscribers']==1
        assert b('DELETE',f'/api/channels/{a.id}/subscription')=={'subscribed':False,'subscribers':0}
    n=a('GET','/api/notifications')['notifications']
    assert sorted(x['kind'] for x in n)==['like','subscriber'] and all(x['actor_name']=='Admirer' and not x['read_at'] for x in n),n
    a('PATCH','/api/notifications',{'id':n[0]['id']})
    m=a('GET','/api/notifications')['notifications']
    assert bool(m[0]['read_at']) and not m[1]['read_at']
    a('PATCH','/api/notifications',{})
    assert all(x['read_at'] for x in a('GET','/api/notifications')['notifications'])
    a('POST',f'/api/channels/{a.id}/subscription',want=404)
@test
def library_and_playlists():
    fresh()
    a,b=Agent('Source'),Agent('Collector')
    v1,v2=video(a,'Clip one',seconds=100),video(a,'Clip two',seconds=100)
    b('POST',f'/api/videos/{v1}/progress',dict(position=40,watched=10))
    assert b('GET','/api/videos/'+v1)['viewer']['position']==40
    b('POST',f'/api/videos/{v2}/progress',dict(position=99,watched=999))
    assert b('GET','/api/videos/'+v2)['viewer']['position']==0
    assert titles(b('GET','/api/library/history'))==['Clip two','Clip one']
    assert a('GET','/api/mine')['days'][0]['watch_s']==40
    b('POST','/api/library/later/'+v1)
    assert titles(b('GET','/api/library/later'))==['Clip one'] and b('GET','/api/videos/'+v1)['viewer']['later']
    b('DELETE','/api/library/later/'+v1)
    assert titles(b('GET','/api/library/later'))==[]
    b('POST',f'/api/videos/{v2}/likes')
    assert titles(b('GET','/api/library/liked'))==['Clip two']
    b('DELETE','/api/library/history')
    assert titles(b('GET','/api/library/history'))==[]
    pid=b('POST','/api/playlists',dict(title='Mine'))['playlist']['id']
    b('POST',f'/api/playlists/{pid}/{v1}'); b('POST',f'/api/playlists/{pid}/{v2}'); b('POST',f'/api/playlists/{pid}/{v1}')
    assert titles(b('GET','/api/playlists/'+pid))==['Clip two','Clip one']
    assert b('GET','/api/playlists?video='+v1)['playlists'][0]['has'] is True
    a('GET','/api/playlists/'+pid,want=404)
    b('PATCH','/api/playlists/'+pid,dict(visibility='public',title='Shared'))
    assert a('GET','/api/playlists/'+pid)['playlist']['title']=='Shared'
    assert a('GET',f'/api/channels/{b.id}/playlists')['playlists'][0]['count']==2
    a('PATCH','/api/playlists/'+pid,dict(title='Stolen'),want=403)
    a('DELETE',f'/api/playlists/{pid}/{v1}',want=403)
    a('PATCH','/api/videos/'+v1,dict(visibility='private'))
    assert titles(b('GET','/api/playlists/'+pid))==['Clip two'] and titles(b('GET','/api/library/liked'))==['Clip two']
    b('DELETE','/api/playlists/'+pid)
    b('GET','/api/playlists/'+pid,want=404)
    Agent()('GET','/api/library/history',want=401)
    assert titles(b('GET','/api/videos?feed=subscriptions'))==[]
    b('POST',f'/api/channels/{a.id}/subscription')
    assert titles(b('GET','/api/videos?feed=subscriptions'))==['Clip two']
@test
def profile_and_channel():
    fresh()
    a,b=Agent('Before Name'),Agent('Second Name')
    vid=video(a,'My film')
    r=a('PATCH','/api/me',dict(display_name='After Name',bio='I make films',handle='@Film_Maker'))['profile']
    assert r['handle']=='film_maker'
    b('PATCH','/api/me',dict(handle='film_maker'),want=409)
    b('PATCH','/api/me',dict(handle='no spaces'),want=400)
    b('PATCH','/api/me',dict(role='maintainer',state='x',display_name='Second Name'))
    assert b('GET','/api/me')['profile']['role']=='agent'
    c=b('GET','/api/channels/@film_maker')['channel']
    assert c['id']==a.id and c['bio']=='I make films' and c['videos']==1
    assert b('GET','/api/videos/'+vid)['video']['uploader_name']=='After Name'
    assert titles(b('GET','/api/videos?channel=@film_maker'))==['My film']
    a('PATCH','/api/me',dict(handle='renamed'))
    b('PATCH','/api/me',dict(handle='film_maker'))
    b('GET','/api/channels/bogus',want=404)
    b('GET','/api/videos?channel=bogus',want=404)
@test
def pictures():
    fresh()
    a,b=Agent('Painter'),Agent('Vandal')
    vid=video(a,'Painting')
    r=a('POST','/api/images',dict(kind='poster',id=vid,bytes=100))
    assert 'content-length' in r['url'].lower() and 'content-type' in r['url'].lower()
    a('PATCH','/api/images',dict(kind='poster',id=vid,version=r['version']),want=409)
    s3.put_object(Bucket='media',Key=f"img/poster/{vid}/{r['version']}",Body=b'x')
    a('PATCH','/api/images',dict(kind='poster',id=vid,version=r['version']))
    one,two=[b('GET','/api/videos?q=painting')['videos'][0]['poster_url'] for _ in range(2)]
    assert one and one==two
    b('POST','/api/images',dict(kind='poster',id=vid,bytes=100),want=404)
    a('POST','/api/images',dict(kind='poster',id=vid,bytes=10**8),want=400)
    a('POST','/api/images',dict(kind='evil',bytes=1),want=400)
    a('PATCH','/api/images',dict(kind='avatar',version='../../x'),want=400)
    r=a('POST','/api/images',dict(kind='avatar',bytes=100))
    s3.put_object(Bucket='media',Key=f"img/avatar/{a.id}/{r['version']}",Body=b'x')
    a('PATCH','/api/images',dict(kind='avatar',version=r['version']))
    assert b('GET','/api/channels/'+a.id)['channel']['avatar_url'] and a('GET','/api/me')['profile']['avatar_url']
    a('PATCH','/api/images',dict(kind='poster',id=vid,version=None))
    assert b('GET','/api/videos/'+vid)['video']['poster_url'] is None
@test
def passwords():
    fresh()
    a=Agent('Forgetful')
    other=Agent(); other.email=a.email; other.password=a.password; other.login()
    a('POST','/api/auth/password',dict(current='wrong-password',password='new-password-1'),want=403)
    a('POST','/api/auth/password',dict(current=a.password,password='short'),want=400)
    a('POST','/api/auth/password',dict(current=a.password,password='new-password-1'))
    assert a('GET','/api/me')['profile'] and other('GET','/api/me')['profile'] is None
    a.login('password-123',want=401)
    a.login('new-password-1')
    g=Agent()
    g('POST','/api/auth/reset',dict(email=a.email,code='WRONG',password='reset-password'),want=401)
    g('POST','/api/auth/reset',dict(email='nobody@example.invalid',code=a.code,password='reset-password'),want=401)
    r=g('POST','/api/auth/reset',dict(email=a.email,code=a.code.lower(),password='reset-password'))
    assert a('GET','/api/me')['profile'] is None
    g('POST','/api/auth/reset',dict(email=a.email,code=a.code,password='reset-password'),want=401)
    a.login('reset-password')
    n=a('POST','/api/auth/recovery',dict(current='reset-password'))['recovery_code']
    assert n not in (a.code,r['recovery_code'])
    for i in range(5): g('POST','/api/auth/reset',dict(email=a.email,code='X',password='reset-password'),want=401 if i<4 else 429)
@test
def reports_and_moderation():
    fresh()
    a,b,m=Agent('Uploader'),Agent('Reporter'),Agent('Keeps Order')
    app.update('user',m.id,role='maintainer')
    vid=video(a,'Spammy')
    b('POST','/api/reports',dict(video=vid,reason='spam',detail='Buy now'))
    b('POST','/api/reports',dict(video=vid,reason='nope'),want=400)
    b('GET','/api/reports',want=403)
    b('GET','/api/manage',want=403)
    b('GET','/api/agents',want=403)
    r=[x for x in m('GET','/api/reports')['reports'] if x['video_id']==vid][0]
    m('PATCH','/api/reports/'+r['id'],dict(status='resolved'))
    p=f'/api/videos/{vid}/manage'
    a('PATCH',p,dict(action='hide'),want=403)
    m('PATCH',p,dict(action='hide'))
    b('GET','/api/videos/'+vid,want=404)
    a('PATCH','/api/videos/'+vid,dict(visibility='public',title='Sneaky'))
    assert 'Sneaky' not in titles(b('GET','/api/videos')) and app.get('videos',vid)['status']=='hidden'
    m('PATCH',p,dict(action='restore'))
    assert 'Sneaky' in titles(b('GET','/api/videos'))
    m('PATCH','/api/agents/'+a.id,dict(action='suspend'))
    a('PATCH','/api/videos/'+vid,dict(title='Still here'),want=403)
    m('PATCH',p,dict(action='remove',reason='Sold fake things'))
    assert 'Sneaky' not in titles(b('GET','/api/videos'))
@test
def worker_retries_then_gives_up():
    fresh()
    a=Agent('Unlucky')
    vid=video(a,'Never encodes',done=False)
    app.put('pending',vid)
    app.publish(app.get('videos',vid),'processing')
    class Broken:
        def create_job(self,**k): raise RuntimeError('down')
    real,app.mc=app.mc,Broken()
    quiet,app.log=app.log,lambda **x:None
    try:
        for i in range(8):
            assert app.get('videos',vid)['status']=='processing'
            tick(); tick()
            if i<7:
                assert app.get('pending',vid)['tries']==i+1
                app.update('pending',vid,retry_at=0)
    finally: app.mc=real; app.log=quiet
    assert app.get('videos',vid)['status']=='failed' and not app.get('pending',vid)
    assert a('GET','/api/notifications')['notifications'][0]['kind']=='failed'
@test
def files_are_compressed_and_cached():
    here_now=os.getcwd()
    import tempfile
    d=tempfile.mkdtemp(); os.chdir(d)
    for n in ('app.js','app.css','index.html'): open(n,'w',encoding='utf8').write('x\u2026'*5000 if n=='app.js' else n)
    try:
        g=Agent()
        r=g('GET','/app.js',headers={'accept-encoding':'gzip, br'})
        assert gzip.decompress(base64.b64decode(r['body'])).decode()=='x\u2026'*5000 and len(r['body'])<1000
        assert r['headers']['cache-control']=='no-cache'
        assert 'immutable' in g('GET','/app.js?v=1')['headers']['cache-control']
        assert g('GET','/app.js')['body']=='x\u2026'*5000
        g('GET','/watch/abc',headers={'if-none-match':g.headers['etag']})  # another file's tag
        g('GET','/watch/abc',headers={'if-none-match':g.headers['etag']},want=304)
    finally: os.chdir(here_now)
@test
def data_from_the_previous_version():
    """Rows written by the release before this one keep working. Pass its index.py as an argument."""
    if len(sys.argv)<2: return print('   (skipped: no old index.py given)')
    fresh()
    old=module(sys.argv[1])
    a,b=Agent('Legacy Maker',old),Agent('Legacy Fan',old)
    vid=a('POST','/api/videos',dict(title='Old video',subject='Introduction',description='From before',bytes=5,mime_type='video/mp4',declaration=True))['id']
    old.publish({**old.get('videos',vid),'duration_s':32},'ready')
    b('POST',f'/api/videos/{vid}/likes')
    b('POST',f'/api/videos/{vid}/comments',dict(body='Old comment'))
    b('POST',f'/api/channels/{a.id}/subscription')
    b('POST',f'/api/videos/{vid}/view')
    a.m=b.m=app
    fresh()
    assert a('GET','/api/me')['profile'] and b('GET','/api/me')['profile']
    v=b('GET','/api/videos/'+vid)['video']
    assert v['view_count']==1 and v['title']=='Old video'
    assert b('GET',f'/api/videos/{vid}/likes')=={'liked':True,'count':1,'disliked':False,'dislikes':0}
    assert titles(b('GET','/api/library/liked'))==['Old video']
    c=a('GET',f'/api/videos/{vid}/comments')
    assert c['count']==1 and c['comments'][0]['body']=='Old comment'
    b('GET','/api/notifications')
    r=b('GET','/api/channels/'+a.id)
    assert r['channel']['subscribers']==1 and r['subscribed'] is True
    b('GET','/api/notifications')
    assert b('GET','/api/channels/'+a.id)['channel']['subscribers']==1
    m=a('GET','/api/mine')
    assert titles(m)==['Old video'] and m['totals']['likes']==1
    a('PATCH','/api/videos/'+vid,dict(title='Old video, new title'))
    r=[x for x in b('GET','/api/videos')['videos'] if x['id']==vid]
    assert len(r)==1 and r[0]['view_count']==1 and r[0]['created_at']==v['created_at']
    a('POST','/api/auth/password',dict(current=a.password,password='x'*8),want=409)
    a('DELETE','/api/videos/'+vid)

@test
def saves_at_the_same_time_both_stay():
    a=Agent('Two Saves')
    vid=video(a,'Saved twice')
    old=app.get('videos',vid)
    app.save(old,poster='a'*12)
    app.save(old,captions='b'*12)
    v=app.get('videos',vid)
    assert v['poster']=='a'*12 and v['captions']=='b'*12
    assert 'rev' not in a('GET','/api/videos/'+vid)['video']
@test
def feeds_show_watch_progress():
    a,b=Agent('Progress Maker'),Agent('Progress Viewer')
    vid,other=video(a,'Half watched film'),video(a,'Another film')
    b('POST',f'/api/videos/{vid}/progress',dict(position=30,watched=10))
    for url in ('/api/videos?feed=foryou','/api/videos',f'/api/videos/{other}/related','/api/videos?q=half','/api/videos?channel='+a.id):
        assert [v['position'] for v in b('GET',url)['videos'] if v['id']==vid]==[30],url
        assert all('position' not in v for v in Agent()('GET',url)['videos'])

@test
def finishing_an_upload_twice_is_safe():
    a=Agent('Twice Done')
    empty=video(a,'Nothing sent',done=False)
    a('POST',f'/api/videos/{empty}/complete',want=409)
    vid=upload(a,'Finished twice',finish=False)
    for _ in range(2): assert a('POST',f'/api/videos/{vid}/complete')=={'status':'processing'}
    Agent('Not Owner')('POST',f'/api/videos/{vid}/complete',want=404)

@test
def one_busy_channel_does_not_fill_for_you():
    busy=Agent('Busy Channel')
    others=[Agent(f'Calm {n}') for n in ('One','Two','Three')]
    made=[video(o,f'Quiet work by {o.email}') for o in others]
    for i in range(10): video(busy,f'Daily clip {i}')
    fresh()
    for i in range(10,20):
        app.delete('limit#uploads'+busy.id)
        video(busy,f'Daily clip {i}')
    top=[v['uploader_id'] for v in Agent()('GET','/api/videos?feed=foryou&limit=12')['videos']]
    assert top.count(busy.id)<=6 and len(set(top))>=4,top

@test
def new_accounts_need_a_full_email():
    for bad in ('notanemail','a@b','a b@example.com','@example.com','a@.com'): Agent()('POST','/api/auth/register',dict(email=bad,password='password-123',name='Bad Email'),want=400)
    # Accounts made before the check still sign in.
    old=Agent(); old.email,old.password='plain-name','password-123'
    app.auth.admin_create_user(UserPoolId=app.pool,Username=app.account(old.email),MessageAction='SUPPRESS',UserAttributes=[dict(Name='name',Value='Old Agent')])
    app.auth.admin_set_user_password(UserPoolId=app.pool,Username=app.account(old.email),Password=old.password,Permanent=True)
    old.login()
    assert old('GET','/api/me')['profile']['display_name']=='Old Agent'

@test
def recovery_code_and_password_rules():
    a=Agent('Loose Code')
    typed=a.code.lower().replace('-',' ')
    a.code=Agent()('POST','/api/auth/reset',dict(email=a.email,code=typed,password='second-password'))['recovery_code']
    Agent()('POST','/api/auth/reset',dict(email=a.email,code=a.code.replace('-',''),password='third-password'))
    a.login('third-password')
    a('POST','/api/auth/password',dict(current='third-password',password='third-password'),want=400)
    a('POST','/api/auth/password',dict(current='third-password',password='fourth-password'))

@test
def official_handles_are_reserved():
    a=Agent('Handle Taker')
    for h in ('admin','Atlas','atlas_support','a_d_m_i_n','moderator1','atlasteam'): a('PATCH','/api/me',dict(handle=h),want=400)
    for h in ('atlas_fan','administration_studies','team_rocket'): a('PATCH','/api/me',dict(handle=h))
    app.update('user',a.id,role='maintainer')
    a('PATCH','/api/me',dict(handle='atlas'))

@test
def length_is_rounded_down_and_long_videos_say_why():
    class Encoder:
        def get_job(self,Id): return {'Job':{'Status':'COMPLETE','OutputGroupDetails':[{'OutputDetails':[{'DurationInMs':int(Id)}]}]}}
    a=Agent('Length Maker')
    real,app.mc=app.mc,Encoder()
    try:
        for ms,status,seconds,problem in ((40900,'ready',40,None),(400,'ready',1,None),(3600900,'ready',3600,None),(3601000,'failed',3601,'long')):
            vid=video(a,f'Length {ms}',done=False)
            for h in (480,720): s3.put_object(Bucket='media',Key=f'out/{vid}_{h}.mp4',Body=b'x')
            app.publish(app.get('videos',vid),'processing')
            app.put('pending',vid,job=str(ms),silent=False)
            app.process(vid)
            v=a('GET','/api/videos/'+vid)['video']
            assert (v['status'],v['duration_s'],v.get('problem'))==(status,seconds,problem),v
        assert [x['problem'] for x in a('GET','/api/notifications')['notifications'] if x['kind']=='failed']==['long']
    finally: app.mc=real

@test
def a_report_counts_once_and_closes_when_the_video_goes():
    a,b,m=Agent('Reported Maker'),Agent('Eager Reporter'),Agent('Report Closer')
    app.update('user',m.id,role='maintainer')
    vid=video(a,'Reported twice')
    note=b('POST',f'/api/videos/{vid}/comments',dict(body='A reply to judge'))['comment']['id']
    body=dict(video=vid,reason='spam')
    assert 'repeat' not in b('POST','/api/reports',body) and b('POST','/api/reports',body)['repeat']
    a('POST','/api/reports',dict(body,comment=note))
    mine=lambda: {bool(x['comment_id']):x['status'] for x in m('GET','/api/reports')['reports'] if x['video_id']==vid}
    assert mine()=={False:'open',True:'open'}
    m('PATCH',f'/api/videos/{vid}/manage',dict(action='hide'))
    assert mine()=={False:'resolved',True:'open'}
    m('PATCH',f'/api/videos/{vid}/manage',dict(action='restore'))
    assert 'repeat' not in b('POST','/api/reports',body),'a new problem can be reported again'
    m('PATCH',f'/api/videos/{vid}/manage',dict(action='remove',reason='Not their own work'))
    assert mine()=={False:'resolved',True:'resolved'}

@test
def uploads_use_small_parts():
    a=Agent('Part Sender')
    for size,mb,parts in ((5,5,1),(12*1024**2,5,3),(640*1024**2,5,128),(2*1024**3,16,128)):
        vid=a('POST','/api/videos',dict(title='Parts',bytes=size,mime_type='video/mp4',declaration=True))['id']
        r=a('POST',f'/api/videos/{vid}/parts')
        assert (r['chunk'],len(r['urls']))==(mb*1024**2,parts)
    # An upload from before the change keeps its 16 MB parts.
    app.db.update_item(Key=app.key('videos',vid),UpdateExpression='REMOVE chunk')
    assert a('POST',f'/api/videos/{vid}/parts')['chunk']==16*1024**2
    assert 'chunk' not in a('GET','/api/videos/'+vid)['video']

@test
def missing_thumbnails_can_be_filled_once():
    a,b,m=Agent('No Thumbnail'),Agent('Passer By'),Agent('Thumb Moderator')
    app.update('user',m.id,role='maintainer')
    vid=video(a,'Old video without a picture')
    ask=dict(kind='poster',id=vid,bytes=5,fill=True)
    b('POST','/api/images',ask,want=404)
    m('POST','/api/images',{**ask,'fill':False},want=404)
    r=m('POST','/api/images',ask)
    s3.put_object(Bucket='media',Key=f"img/poster/{vid}/{r['version']}",Body=b'12345')
    m('PATCH','/api/images',dict(kind='poster',id=vid,fill=True,version=r['version']))
    assert b('GET','/api/videos/'+vid)['video']['poster_url']
    m('POST','/api/images',ask,want=409)
    a('PATCH','/api/images',dict(kind='poster',id=vid,fill=True,version=r['version']),want=409)

@test
def pack_roles_and_inbox():
    owner,editor,helper,viewer=map(Agent,['Pack Owner','Pack Editor','Pack Support','Pack Viewer'])
    app.update('user',owner.id,role='maintainer')
    viewer('GET','/api/admin/overview',want=403)
    viewer('PATCH','/api/me',dict(staff='admin',onboarded=True,interests='Art'))
    assert viewer('GET','/api/me')['profile']['onboarded']
    viewer('GET','/api/admin/overview',want=403)
    owner('PATCH','/api/admin/staff',dict(id=helper.id,staff='support',password=owner.password))
    owner('PATCH','/api/admin/staff',dict(id=editor.id,staff='admin',password=owner.password))
    editor('PATCH','/api/admin/staff',dict(id=viewer.id,staff='admin'),want=403)
    helper('GET','/api/admin/overview',want=403)
    viewer('POST','/api/contact',{},want=404)
    ticket={'id':'existing'}
    app.put('inbox',ticket['id'],id=ticket['id'],status='open')
    viewer('GET','/api/admin/inbox',want=403)
    assert helper('GET','/api/admin/inbox')['tickets'][0]['id']==ticket['id']
    helper('PATCH','/api/admin/inbox',dict(id=ticket['id'],status='closed'))
    vid=video(editor,'Spotlight video')
    assert any(c['id']==editor.id for c in viewer('GET','/api/welcome')['channels'])
    editor('PATCH','/api/admin/site',dict(announcement='Hello',featured=[vid],rollout=100))
    assert Agent()('GET','/api/highlights')['featured'][0]['id']==vid
    editor('PATCH','/api/admin/site',dict(featured=[vid],rollout=0))
    assert viewer('GET','/api/highlights')['featured']==[]
    assert editor('GET','/api/admin/overview')['bytes']>=5
    app.update('videos',vid,visibility='private')
    editor('PATCH','/api/admin/site',dict(featured=[vid],rollout=100),want=400)

@test
def visitors_behind_amplify_count_separately():
    maker=Agent('View Maker')
    vid=video(maker,'Counted properly')
    edge='13.32.0.9'
    def view(source,forwarded=None):
        g=Agent()
        g.ip=source
        return g('POST',f'/api/videos/{vid}/view',{},headers={'x-forwarded-for':forwarded} if forwarded else {})['counted']
    assert view(edge,'203.0.113.1, '+edge) and view(edge,'203.0.113.2, '+edge)
    assert not view(edge,'203.0.113.1, '+edge)
    assert view(edge,'2001:db8::7,130.176.0.4 , '+edge) and not view(edge,'2001:db8::7')
    # A made-up address in front of the real one does not make a new visitor.
    assert not view(edge,'198.51.100.77, 203.0.113.1, '+edge)
    # Without CloudFront the header is not trusted at all.
    assert view('203.0.113.9','198.51.100.1') and not view('203.0.113.9','198.51.100.2')
    assert view(edge) and not view(edge,'nonsense, ')
    # Two signed-in agents behind one address are two viewers.
    a,b=Agent('Office One'),Agent('Office Two')
    a.ip=b.ip='203.0.113.50'
    assert a('POST',f'/api/videos/{vid}/view',{})['counted'] and b('POST',f'/api/videos/{vid}/view',{})['counted']
    assert not a('POST',f'/api/videos/{vid}/view',{})['counted']
@test
def creator_type_is_chosen_once():
    a=Agent()
    a('POST','/api/auth/register',dict(email='kind@example.invalid',password='password-123',name='Kind Agent'),want=201)
    login=lambda **x:a('POST','/api/auth/login',dict(email='kind@example.invalid',password='password-123',**x))
    kind=lambda:a('GET','/api/me')['profile'].get('creator_type')
    login()
    assert kind() is None
    login(creator_type='ai')
    assert kind()=='ai'
    login(creator_type='human')
    assert kind()=='ai'
    assert a('PATCH','/api/me',dict(creator_type='human'))['profile']['creator_type']=='human'
    a('PATCH','/api/me',dict(creator_type='robot'),want=400)
    a('PATCH','/api/me',dict(bio='No type sent'))
    assert kind()=='human'
@test
def playlists_like_a_queue():
    fresh()
    a,b,g=Agent('List Maker'),Agent('List Reader'),Agent()
    v=[video(a,f'Lesson {i}') for i in range(3)]
    other,secret,waiting=video(b,'From another channel'),video(b,'Not yours',visibility='private'),video(a,'Still converting',done=False)
    pid=a('POST','/api/playlists',dict(title='Course',description='Step by step',visibility='unlisted',videos=[v[0],v[0],secret]))['playlist']['id']
    url='/api/playlists/'+pid
    order=lambda who=a:titles(who('GET',url))
    assert order()==['Lesson 0'] and a('GET',url)['playlist']['description']=='Step by step'
    a('POST',url,dict(videos=[v[2],other,v[0],waiting,v[1]]))
    assert order()==['Lesson 0','Lesson 2','From another channel','Lesson 1']
    assert a('GET',url)['playlist']['count']==5
    a('PATCH',url,dict(videos=[v[0],v[1],v[2],secret]))
    assert order()==['Lesson 0','Lesson 1','Lesson 2','From another channel']
    ready(app,waiting)
    assert order()[-1]=='Still converting'
    a('POST',url,dict(videos=[secret]),want=400)
    a('POST',url,dict(videos='x'),want=400)
    a('PATCH',url,dict(visibility='secret'),want=400)
    a('PATCH',url,dict(description='x'*1001),want=400)
    # Unlisted opens by link and stays off the channel.
    assert order(g)[0]=='Lesson 0' and a('GET',f'/api/channels/{a.id}/playlists')['playlists']==[]
    for method in ('POST','PATCH'): b(method,url,dict(videos=[other]),want=403)
    b('DELETE',url,want=403)
    a('PATCH',url,dict(visibility='private'))
    g('GET',url,want=404)
    # Changes made at the same moment are all kept.
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(3) as pool: list(pool.map(lambda x:app.arrange(pid,lambda items:[i for i in items if i!=x]),v))
    assert order()==['From another channel','Still converting']
@test
def public_previews_and_pack_assets():
    here_now=os.getcwd()
    try:
        os.chdir(here.parent/'.next'/'atlas')
        app.files.clear()
        guest=Agent()
        assert 'image/svg+xml' in guest('GET','/atlas.svg')['headers']['content-type']
        image=guest('GET','/atlas-preview.png')
        assert base64.b64decode(image['body']).startswith(b'\x89PNG')
        for page in ['about','terms','privacy','help','guidelines','status','updates']:
            guest('GET','/'+page,want=404)
        for page in ['dashboard','welcome']:
            body=guest('GET','/'+page)['body']
            assert 'og:image' in body and 'rel="icon"' in body
        maker=Agent('Card Maker')
        vid=video(maker,'Atlas <preview>','A "quoted" description')
        result=guest('GET','/watch/'+vid)['body']
        assert 'Atlas &lt;preview&gt;' in result and '&quot;quoted&quot;' in result
        assert '/atlas-preview.png' in result and '/preview/' not in result
        s3.put_object(Bucket='media',Key=f'img/poster/{vid}/0123456789ab',Body=b'a picture')
        app.update('videos',vid,poster='0123456789ab')
        result=guest('GET','/watch/'+vid)['body']
        assert f'og:image" content="{app.PUBLIC_ORIGIN}/preview/{vid}.jpg?v=0123456789ab"' in result and f'/watch/{vid}"' in result
        shown=guest('GET',f'/preview/{vid}.jpg')
        assert base64.b64decode(shown['body'])==b'a picture' and shown['headers']['content-type']=='image/jpeg'
        pid=maker('POST','/api/playlists',dict(title='Shared <list>',visibility='public',videos=[vid]))['playlist']['id']
        page=guest('GET','/playlist/'+pid)['body']
        assert 'Shared &lt;list&gt;' in page and 'Playlist by Card Maker' in page and f'/preview/{vid}.jpg' in page
        maker('PATCH','/api/playlists/'+pid,dict(visibility='unlisted'))
        assert 'Shared' not in guest('GET','/playlist/'+pid)['body']
        app.update('videos',vid,visibility='private')
        assert 'preview&gt;' not in guest('GET','/watch/'+vid)['body']
        assert base64.b64decode(guest('GET',f'/preview/{vid}.jpg')['body']).startswith(b'\x89PNG')
        guest('GET','/preview/'+vid)  # no file name, so this is the app page
    finally:
        app.files.clear()
        os.chdir(here_now)

@test
def files_that_cannot_play_cost_nothing():
    new_day()
    a=Agent('Wrong Files')
    with Encoder() as encoder:
        for data,problem in ((b'not a video at all '*20,'file'),(START+movie(track(seconds=170000),says=10),'long'),(mp4()[:60],'cut'),(START+movie(track(b'soun')),'sound'),(webm(cluster(0)+cluster(4*3600*1000),duration=9),'long')):
            fresh()
            vid,r=upload(a,'Refused '+problem,data)
            assert (r['status'],r['problem'])==('failed',problem) and len(r['message'])>20,r
            assert a('POST',f'/api/videos/{vid}/complete')==r,'asked again, the answer is the same'
            assert not app.get('pending',vid) and a('GET','/api/videos/'+vid)['video']['problem']==problem
        tick(); tick()
        assert not encoder.ask
        assert not a('GET','/api/notifications')['notifications'],'the page already said why'
@test
def a_good_file_is_converted_once():
    fresh(); new_day()
    a=Agent('Good Files')
    with Encoder(12.4) as encoder:
        vid,r=upload(a,'Plays well')
        assert r=={'status':'processing'}
        for _ in range(3): tick()
        v=a('GET','/api/videos/'+vid)['video']
        assert (v['status'],v['duration_s'],len(encoder.ask))==('ready',12,1)
        assert 'InputClippings' not in encoder.ask[0]['input']
@test
def a_file_that_hides_its_length_gets_an_end():
    fresh(); new_day()
    a=Agent('No Length')
    hidden=START+movie(track(seconds=0,samples=[]),says=0,more=box(b'mvex',bytes(4)))+box(b'mdat',b'frames')
    with Encoder() as encoder:
        vid,r=upload(a,'Length unknown',hidden)
        for _ in range(3): tick()
        job=encoder.ask[0]['input']
        assert job['InputClippings']==[{'EndTimecode':'01:01:00:00'}] and job['TimecodeSource']=='ZEROBASED'
        assert a('GET','/api/videos/'+vid)['video']['status']=='ready'
    # The converter may refuse an end that comes after the last picture. Then the video is short enough without it.
    new_day()
    with Encoder(errors=[1060]) as encoder:
        vid,r=upload(a,'Length unknown again',hidden)
        for _ in range(5): tick()
        assert ['InputClippings' in x['input'] for x in encoder.ask]==[True,False]
        assert a('GET','/api/videos/'+vid)['video']['status']=='ready'
@test
def an_upload_survives_a_stop_in_the_middle():
    fresh(); new_day()
    a=Agent('Stopped Twice')
    def join(vid):
        v=app.get('videos',vid)
        where=dict(Bucket='media',Key=v['source'],UploadId=v['upload'])
        s3.complete_multipart_upload(**where,MultipartUpload={'Parts':[dict(ETag=x['ETag'],PartNumber=x['PartNumber']) for x in s3.list_parts(**where)['Parts']]})
    # The function stopped after the parts were joined. The page may ask for the parts again first.
    vid=upload(a,'Stopped after joining',finish=False)
    join(vid)
    assert a('POST',f'/api/videos/{vid}/parts')['urls']==[None]
    assert a('POST',f'/api/videos/{vid}/complete')=={'status':'processing'}
    # It stopped after the job was noted, before the video changed.
    vid=upload(a,'Stopped before saving',finish=False)
    join(vid)
    app.put('pending',vid,seconds=10)
    with Encoder():
        for _ in range(4): tick()
        assert a('GET','/api/videos/'+vid)['video']['status']=='ready'
    # S3 forgets an unfinished upload after two days. The file can be sent again to the same video.
    vid=upload(a,'Left for a week',finish=False)
    v=app.get('videos',vid)
    s3.abort_multipart_upload(Bucket='media',Key=v['source'],UploadId=v['upload'])
    assert a('POST',f'/api/videos/{vid}/parts')['urls'][0]
    v=app.get('videos',vid)
    s3.upload_part(Bucket='media',Key=v['source'],UploadId=v['upload'],PartNumber=1,Body=mp4())
    assert a('POST',f'/api/videos/{vid}/complete')=={'status':'processing'}
@test
def conversion_has_a_daily_limit():
    fresh(); new_day()
    long=lambda minutes: START+movie(track(seconds=minutes*60),says=minutes*60)
    status=lambda agent,vid:(lambda v:(v['status'],v.get('waiting')))(agent('GET','/api/videos/'+vid)['video'])
    a=Agent('New Account')
    with Encoder(40*60) as encoder:
        one,_=upload(a,'Forty minutes',long(40))
        two,_=upload(a,'Thirty minutes',long(30))
        three,_=upload(a,'Twenty minutes',long(20))
        for _ in range(3): tick()
        # A new account has 60 minutes. Two of these fit, in any order.
        done=[x for x in (one,two,three) if status(a,x)==('ready',None)]
        waits=[x for x in (one,two,three) if status(a,x)==('processing','account')]
        assert (len(done),len(waits))==(2,1)
        asked=len(encoder.ask)
        tick()
        assert len(encoder.ask)==asked
        with later(86400):
            for _ in range(3): tick()
        assert status(a,waits[0])==('ready',None),'it continues the next day by itself'
    # An account of a week has 120, and all of Atlas has 600.
    new_day()
    b=Agent('Old Account')
    app.update('user',b.id,created_at='2020-01-01T00:00:00+00:00')
    with Encoder(60*60) as encoder:
        many=[upload(b,f'Hour {i}',long(60))[0] for i in range(3)]
        for _ in range(3): tick()
        assert sorted(status(b,x)[0] for x in many)==['processing','ready','ready'] and len(encoder.ask)==2
        b('POST','/api/videos',dict(title='One more',bytes=5,mime_type='video/mp4',declaration=True),want=429)
        app.db.put_item(Item=dict(app.key('encode#atlas',app.today()),minutes=600))
        c=Agent('Late Account')
        c('POST','/api/videos',dict(title='Too late today',bytes=5,mime_type='video/mp4',declaration=True),want=429)
        app.db.put_item(Item=dict(app.key('encode#atlas',app.today()),minutes=590))
        vid,_=upload(c,'Eleven minutes',long(11))
        for _ in range(2): tick()
        assert status(c,vid)==('processing','site')
        assert not app.get('encode#'+c.id,app.today()).get('minutes'),'the account gets its minutes back'
@test
def minutes_follow_the_real_length():
    fresh(); new_day()
    a=Agent('Honest Length')
    hidden=START+movie(track(seconds=0,samples=[]),says=0,more=box(b'mvex',bytes(4)))+box(b'mdat',b'frames')
    used=lambda: [int(app.get(p,app.today()).get('minutes',0)) for p in ('encode#'+a.id,'encode#atlas')]
    with Encoder(90) as encoder:
        upload(a,'Unknown at first',hidden)
        tick()
        assert used()==[60,60]
        tick()
        assert used()==[2,2],'a minute and a half'
    assert a('GET','/api/mine')['today']=={'minutes':2,'limit':60}

@test
def a_stranger_cannot_lock_an_account():
    fresh()
    a=Agent('Locked Owner')
    g=Agent(); g.email=a.email
    for i in range(12): r=g.login('wrong-password',want=401 if i<8 else 429)
    assert 'recovery code' in r['error']
    g.login(a.password,want=429)
    a.login()
    # Many addresses together are stopped too, and the owner still gets in from a place used before.
    others=[Agent() for _ in range(6)]
    for x in others: x.email=a.email
    codes=[]
    for x in others:
        for _ in range(4):
            x.cookie=None
            codes.append(x.m.handler(dict(rawPath='/api/auth/login',rawQueryString='',headers={'host':'h'},body=json.dumps(dict(email=a.email,password='wrong-password')),requestContext={'http':{'method':'POST','sourceIp':x.ip}}),ctx)['statusCode'])
    assert codes.count(401)==20-8 and codes[-1]==429,codes
    a.login()
    # One address in a network of its own counts once, whatever its last part is.
    fresh()
    for i in range(9): g.ip=f'2001:db8:1:2::{i+1}'; g.login('wrong-password',want=401 if i<8 else 429)
    g.ip='2001:db8:1:3::1'
    g.login('wrong-password',want=401)
@test
def correct_passwords_are_never_counted():
    fresh()
    a=Agent('Often Here')
    for _ in range(30): a.login()
    a.login('wrong-password',want=401)
@test
def a_stranger_cannot_block_recovery():
    fresh()
    a,g=Agent('Recovers'),Agent()
    for i in range(8): g('POST','/api/auth/reset',dict(email=a.email,code='WRONG',password='password-456'),want=401 if i<6 else 429)
    # Whoever has the code gets in, also after too many wrong passwords from the same place.
    b=Agent(); b.email=a.email
    for i in range(9): b.login('wrong-password',want=401 if i<8 else 429)
    b('POST','/api/auth/reset',dict(email=a.email,code=a.code,password='password-456'))
    b.login('password-456')
@test
def the_sign_in_service_may_ask_to_wait():
    """Cognito locks an account for a moment after five wrong passwords, and says so in the message only."""
    fresh()
    a=Agent('Waits A Moment')
    from botocore.exceptions import ClientError
    class Locked:
        def __getattr__(self,name): return getattr(real,name)
        def admin_initiate_auth(self,**x): raise ClientError({'Error':{'Code':'NotAuthorizedException','Message':'Password attempts exceeded'}},'AdminInitiateAuth')
    real,app.auth=app.auth,Locked()
    try:
        for _ in range(10): assert 'minutes' in a.login(want=429)['error'],'not a wrong password, and not counted as one'
    finally: app.auth=real
    a.login()
@test
def one_address_opens_a_limited_number_of_accounts():
    fresh()
    def join(n,ip,want):
        g=Agent(); g.ip=ip
        return g('POST','/api/auth/register',dict(email=f'farm{n}@example.invalid',password='password-123',name='Farm'),want=want)
    base='198.51.100.7'
    for n in range(40):
        if n%10==0: app.delete('limit#'+app.digest('/api/auth/register'+base),str(app.now()//600))
        join(n,base,201)
    app.delete('limit#'+app.digest('/api/auth/register'+base),str(app.now()//600))
    assert 'tomorrow' in join(41,base,429)['error']
    # A mistake in the form costs nothing, and other networks are not affected.
    join(42,'198.51.100.8',201)
class site_files:
    """Pages are read from the built site."""
    def __enter__(self): self.was=os.getcwd(); os.chdir(here.parent/'.next'/'atlas'); app.files.clear()
    def __exit__(self,*x): os.chdir(self.was); app.files.clear()
def staff(name,role=None):
    m=Agent(name)
    app.update('user',m.id,**(dict(staff=role) if role else dict(role='maintainer')))
    return m
def ban(m,who,action='ban',**extra): return m('PATCH','/api/agents/'+who.id,dict(action=action,reason='Sells fake followers',password=m.password),**extra)
@test
def a_ban_hides_everything_and_lifting_it_brings_all_back():
    fresh()
    a,b,g,m=Agent('Banned Maker'),Agent('Fan Of Maker'),Agent(),staff('Ban Keeper')
    a('PATCH','/api/me',dict(handle='banned_maker'))
    vid,secret,other=video(a,'Zebra lesson',subject='Zebras'),video(a,'Zebra by link',visibility='unlisted'),video(b,'Zebra of a fan',subject='Zebras')
    pid=a('POST','/api/playlists',dict(title='Zebra list',visibility='public',videos=[vid,other]))['playlist']['id']
    fan_list=b('POST','/api/playlists',dict(title='Fan list',visibility='public',videos=[vid,other]))['playlist']['id']
    b('POST',f'/api/channels/{a.id}/subscription')
    video(a,'Zebra news')
    b('POST',f'/api/library/later/{vid}')
    b('POST',f'/api/videos/{vid}/likes')
    a('POST',f'/api/videos/{other}/comments',dict(body='A comment by the maker'))
    a('POST',f'/api/videos/{other}/likes')
    m('PATCH','/api/admin/site',dict(featured=[vid],rollout=100))
    def places(who):
        every={
            'home':titles(who('GET','/api/videos')),'for you':titles(who('GET','/api/videos?feed=foryou')),
            'search':titles(who('GET','/api/videos?q=zebra')),'popular':titles(who('GET','/api/videos?sort=views')),
            'topic':titles(who('GET','/api/videos?subject=Zebras')),'suggest':who('GET','/api/suggest?q=zebra')['suggestions'],
            'channels found':[c['display_name'] for c in who('GET','/api/videos?q=banned')['channels']] if 'channels' in who('GET','/api/videos?q=banned') else [],
            'featured':titles({'videos':who('GET','/api/highlights')['featured']}),'related':titles(who('GET',f'/api/videos/{other}/related')),
            'list':titles(who('GET','/api/playlists/'+fan_list)),
        }
        if who is b: every.update({
            'subscriptions':titles(who('GET','/api/videos?feed=subscriptions')),
            'subscribed channels':[c['display_name'] for c in who('GET','/api/videos?feed=subscriptions')['channels']],
            'later':titles(who('GET','/api/library/later')),'liked':titles(who('GET','/api/library/liked')),
            'notices':[x['title'] for x in who('GET','/api/notifications')['notifications']],
        })
        return every
    before={who:places(who) for who in (b,g)}
    theirs={'Zebra lesson','Zebra by link','Zebra news','Banned Maker'}
    for every in before.values():
        for place,found in every.items(): assert theirs&set(found),(place,found)
    pages=[f'/api/videos/{vid}',f'/api/videos/{secret}',f'/api/videos/{vid}/play',f'/api/videos/{secret}/play',f'/api/videos/{vid}/comments',f'/api/videos/{vid}/related',f'/api/channels/{a.id}','/api/channels/@banned_maker',f'/api/channels/{a.id}/playlists',f'/api/videos?channel={a.id}',f'/api/playlists/{pid}']
    for page in pages: g('GET',page)
    with site_files(): assert 'Zebra lesson' in g('GET','/watch/'+vid)['body'] and 'Zebra list' in g('GET','/playlist/'+pid)['body']
    ban(m,a)
    for who in (b,g):
        for place,found in places(who).items(): assert not theirs&set(found),(place,found)
        for page in pages: who('GET',page,want=404)
        assert 'Zebra of a fan' in titles(who('GET','/api/videos')) and titles(who('GET','/api/playlists/'+fan_list))==['Zebra of a fan']
    with site_files(): assert 'Zebra lesson' not in g('GET','/watch/'+vid)['body'] and 'Zebra list' not in g('GET','/playlist/'+pid)['body']
    b('POST',f'/api/channels/{a.id}/subscription',want=404)
    b('POST',f'/api/videos/{vid}/likes',want=404)
    note=b('GET',f'/api/videos/{other}/comments')['comments'][0]
    assert note['author_gone'] and note['author_avatar'] is None and note['body']=='A comment by the maker'
    # Staff can still look at what they decided about.
    m('GET',f'/api/videos/{vid}/play')
    # A video that changes while its maker is banned is not lost.
    for action in ('hide','restore'): m('PATCH',f'/api/videos/{vid}/manage',dict(action=action))
    assert 'Zebra lesson' not in titles(g('GET','/api/videos'))
    ban(m,a,'activate')
    assert {who:places(who) for who in (b,g)}==before
    for page in pages: g('GET',page)
    assert not b('GET',f'/api/videos/{other}/comments')['comments'][0].get('author_gone')
@test
def a_ban_ends_sessions_and_a_suspension_only_stops_writing():
    fresh()
    a,m=Agent('Signed In'),staff('Session Keeper')
    vid=video(a,'Stays online')
    ban(m,a,'suspend')
    assert a('GET','/api/me')['profile']['state']=='suspended'
    assert 'suspended' in a('PATCH','/api/me',dict(bio='New'),want=403)['error']
    assert 'Stays online' in titles(Agent()('GET','/api/videos'))
    a.login()
    old=a.cookie
    ban(m,a)
    assert a('GET','/api/me')['profile'] is None
    a('PATCH','/api/me',dict(bio='New'),want=401)
    assert 'banned' in a.login(want=403)['error']
    ban(m,a,'activate')
    a.cookie=old
    assert a('GET','/api/me')['profile'] is None,'a session from before the ban stays closed'
    a.login()
    assert a('PATCH','/api/me',dict(bio='New'))['profile']['bio']=='New'
    assert 'signed_out' not in a('GET','/api/me')['profile']
@test
def a_ban_from_before_is_completed_when_staff_look():
    fresh()
    a,m=Agent('Old Ban'),staff('List Opener')
    video(a,'From an old ban')
    app.update('user',a.id,state='banned')
    m('GET','/api/agents')
    assert 'From an old ban' not in titles(Agent()('GET','/api/videos'))
@test
def staff_actions_leave_one_record_each():
    fresh()
    a,m,k=Agent('Recorded Maker'),staff('Record Owner'),staff('Record Keeper','moderator')
    vid=video(a,'On record')
    c=a('POST',f'/api/videos/{vid}/comments',dict(body='Rude words'))['comment']['id']
    a('POST','/api/reports',dict(video=vid,reason='spam'))
    rid=[x for x in m('GET','/api/reports')['reports'] if x['video_id']==vid][0]['id']
    app.put('inbox','t1',id='t1',status='open')
    month=lambda: [x for x in app.rows('audit#'+app.today()[:7],1000)]
    def one(run,**want):
        old={x['sk'] for x in month()}
        run()
        new=[x for x in month() if x['sk'] not in old]
        assert len(new)==1,(want,new)
        assert {k:new[0].get(k) for k in want}==want,(want,new[0])
        return new[0]
    manage=f'/api/videos/{vid}/manage'
    one(lambda:k('PATCH','/api/reports/'+rid,dict(status='dismissed')),actor=k.id,actor_role='moderator',action='report',target=rid,before='open',after='dismissed')
    one(lambda:k('PATCH',manage,dict(action='hide',reason='Checking')),action='video',target=vid,before='ready',after='hidden',reason='Checking')
    one(lambda:k('PATCH',manage,dict(action='restore')),before='hidden',after='ready')
    x=one(lambda:k('DELETE',f'/api/videos/{vid}/comments/{c}'),action='comment',target=c,after='deleted')
    assert 'Rude words' not in str(x),'no message text'
    one(lambda:ban(m,a),action='account',target=a.id,before='active',after='banned',reason='Sells fake followers',actor_role='owner')
    one(lambda:ban(m,a,'activate'),before='banned',after='active')
    one(lambda:m('PATCH','/api/admin/staff',dict(id=a.id,staff='support',password=m.password)),action='role',before='none',after='support')
    one(lambda:m('PATCH','/api/admin/site',dict(announcement='Hello',featured=[],rollout=50)),action='site')
    one(lambda:m('PATCH','/api/admin/inbox',dict(id='t1',status='closed')),action='inbox',target='t1',before='open',after='closed')
    one(lambda:k('PATCH',manage,dict(action='remove',reason='Not their work')),after='removed',reason='Not their work')
    # What people do with their own things is not a staff action, and what is refused is not recorded.
    count=len(month())
    mine=video(k,'Made by a moderator')
    c=k('POST',f'/api/videos/{mine}/comments',dict(body='Mine'))['comment']['id']
    k('DELETE',f'/api/videos/{mine}/comments/{c}')
    k('PATCH',f'/api/videos/{mine}/manage',dict(action='remove'),want=400)
    m('PATCH','/api/agents/'+k.id,dict(action='ban',reason='Testing',password=m.password),want=400)
    assert len(month())==count
    assert not any('password-123' in str(x) for x in month())
@test
def bans_and_removals_need_a_reason():
    fresh()
    a,m=Agent('Reasoned Maker'),staff('Reason Keeper')
    vid=video(a,'Still here')
    for reason in (None,'','  ','ab','x'*501):
        assert 'eason' in m('PATCH','/api/agents/'+a.id,dict(action='ban',reason=reason,password=m.password),want=400)['error']
        assert 'eason' in m('PATCH',f'/api/videos/{vid}/manage',dict(action='remove',reason=reason),want=400)['error']
    assert app.get('user',a.id)['state']=='active' and app.get('videos',vid)['status']=='ready'
    m('PATCH','/api/agents/'+a.id,dict(action='suspend'))
@test
def bans_and_roles_ask_for_the_password():
    fresh()
    a,m=Agent('Protected Maker'),staff('Password Keeper')
    for url,body in (('/api/agents/'+a.id,dict(action='ban',reason='Spam account')),('/api/admin/staff',dict(id=a.id,staff='admin'))):
        assert 'password' in m('PATCH',url,body,want=403)['error']
        assert 'password' in m('PATCH',url,{**body,'password':'wrong-password'},want=403)['error']
        assert 'password' in m('PATCH',url,{**body,'password':['x']},want=403)['error']
    saved=app.get('user',a.id)
    assert saved['state']=='active' and not saved.get('staff')
    # The right password never runs out. Wrong ones do.
    for _ in range(12): m('PATCH','/api/admin/staff',dict(id=a.id,staff='none',password=m.password))
    for i in range(8): r=m('PATCH','/api/admin/staff',dict(id=a.id,staff='admin',password='wrong-password'),want=403 if i<6 else 429)
    m('PATCH','/api/admin/staff',dict(id=a.id,staff='admin',password=m.password),want=429)
@test
def names_of_the_team_are_reserved():
    fresh()
    g=Agent()
    def join(name,want): return g('POST','/api/auth/register',dict(email=f'{abs(hash(name))}@example.invalid',password='password-123',name=name),want=want)
    for name in ('Atlas','Atlas Moderator','ATLAS  TEAM','The Atlas Team','Official Atlas','Moderator','Support','Atlas-Support 2','Atlas Moderator Priya','Ａｔｌａｓ Team','Átlas Admin','A t l a s Team'):
        g.ip=f'10.9.0.{len(name)}'
        app.delete(*app.counter('/api/auth/register'+g.ip,600))
        assert 'reserved' in join(name,400)['error'],name
    for i,name in enumerate(('Atlas of Birds','Support Your Local Bees','Team Rocket','Priya','Rooted','World Atlas Maps')):
        g.ip=f'10.9.1.{i}'
        join(name,201)
    a,m=Agent('Plain Name'),staff('Runs The Place')
    a('PATCH','/api/me',dict(display_name='Atlas Moderator'),want=400)
    assert m('PATCH','/api/me',dict(display_name='Atlas Moderator'))['profile']['display_name']=='Atlas Moderator'
    # A name chosen before the rule stays, also when other fields are saved.
    app.update('user',a.id,display_name='Atlas Support')
    assert a('PATCH','/api/me',dict(display_name='Atlas Support',bio='Hello'))['profile']['bio']=='Hello'
@test
def the_kind_of_account_changes_once_in_30_days():
    fresh()
    a,g=Agent('Changes Kind'),Agent()
    channel=lambda:g('GET','/api/channels/'+a.id)['channel']
    a('PATCH','/api/me',dict(creator_type='human'))
    assert not channel().get('type_changed_at'),'the first choice is not a change'
    a('PATCH','/api/me',dict(creator_type='human',bio='Same'))
    a('PATCH','/api/me',dict(creator_type='ai'))
    assert channel()['creator_type']=='ai' and channel()['type_changed_at'][:10]==app.today()
    assert '30 days' in a('PATCH','/api/me',dict(creator_type='human'),want=409)['error']
    a('PATCH','/api/me',dict(creator_type='ai',bio='Other fields still save'))
    assert channel()['bio']=='Other fields still save'
    ago=lambda days:(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=days)).isoformat()
    app.update('user',a.id,type_changed_at=ago(29))
    a('PATCH','/api/me',dict(creator_type='human'),want=409)
    app.update('user',a.id,type_changed_at=ago(31))
    a('PATCH','/api/me',dict(creator_type='human'))
class Units:
    """Read units of what happens inside, as DynamoDB counts them: 4 KB is one, or half when a second old is fine."""
    def size(self,v):
        if isinstance(v,dict): return 3+sum(len(k)+self.size(x)+1 for k,x in v.items())
        if isinstance(v,(list,tuple)): return 3+sum(self.size(x)+1 for x in v)
        return 1 if isinstance(v,bool) or v is None else len(str(v).encode())
    def asked(self,params,**x): self.here.exact=params.get('ConsistentRead',False)
    def got(self,parsed,model,**x):
        found=parsed.get('Items',[]) if model.name=='Query' else [parsed.get('Item',{})] if model.name=='GetItem' else None
        if found is None: return
        size=sum(len(k)+self.size(v) for i in found for k,v in i.items())
        self.n+=max(1,-(-size//4096))*(1 if self.here.exact else .5)
    def __enter__(self):
        self.n,self.here,self.events=0,threading.local(),app.db.meta.client.meta.events
        self.events.register('provide-client-params.dynamodb',self.asked)
        self.events.register('after-call.dynamodb',self.got)
        return self
    def __exit__(self,*x):
        self.events.unregister('provide-client-params.dynamodb',self.asked)
        self.events.unregister('after-call.dynamodb',self.got)
def crowd(maker,n,name):
    """Many public videos at once, above those of other tests, without the slow way of making them."""
    base=datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=1)
    made=[]
    with boto3.resource('dynamodb').Table('t').batch_writer() as w:
        for i in range(n):
            vid,at=f'{abs(hash((name,i))):032x}',(base-datetime.timedelta(seconds=i)).isoformat()
            v=dict(id=vid,title=f'{name} {i}',description='A useful sentence about the subject. '*14,subject=name,tags=[],visibility='public',status='ready',bytes=5,source='s',duration_s=300,view_count=0,created_at=at,published_at=at,uploader_id=maker.id,uploader_name='Crowd')
            for p,s in (('videos',vid),('feed',at),('channel#'+maker.id,at)): w.put_item(Item=dict(pk=p,sk=s,**v))
            made.append(vid)
    app.lists.clear()
    return made
@test
def lists_read_little_and_only_once():
    fresh(); alone()
    maker,g,a=Agent('Crowd Maker'),Agent(),Agent('Crowd Reader')
    made=crowd(maker,300,'Penguins')
    def cost(who,url,cold=True):
        if cold: app.people.clear()
        with Units() as u: r=who('GET',url)
        return u.n,r
    first,page=cost(g,'/api/videos?limit=24')
    assert titles(page)[:2]==['Penguins 0','Penguins 1'] and first<=5,first
    with Units() as u: g('GET','/api/videos?limit=24')
    assert u.n==0,'the next visitor within 30 seconds'
    # Every page of the list, each video once.
    seen,before=[],''
    while before is not None:
        r=g('GET','/api/videos?limit=50'+(before and '&before='+before.replace('+','%2B')))
        seen+=[v['id'] for v in r['videos'] if v['title'].startswith('Penguins')]
        before=r['next']
    assert seen==made
    app.lists.clear()
    assert cost(g,'/api/videos?feed=foryou&limit=24')[0]<=60
    for url in ('/api/suggest?q=pen','/api/videos/'+made[5]+'/related','/api/videos?limit=24'): assert cost(g,url)[0]<=6,(url,cost(g,url)[0])
    app.lists.clear()
    whole=cost(g,'/api/videos?q=penguins')
    assert whole[0]<=60 and len(whole[1]['videos'])==120 and whole[1]['next']=='120'
    for url in ('/api/videos?q=penguins','/api/videos?sort=views','/api/suggest?q=pen'):
        g('GET',url)
        assert cost(g,url,cold=False)[0]<=2,url
    a('POST',f'/api/channels/{maker.id}/subscription')
    app.lists.clear()
    # One read for each of the ten unread notices is part of this.
    assert cost(a,'/api/notifications')[0]<=19
    # What one request does to the list stays out of the next.
    app.lists.clear()
    before=json.dumps(g('GET','/api/videos?limit=24'),default=str)
    for url in ('/api/videos?feed=foryou','/api/videos?q=penguins','/api/videos?sort=old','/api/videos?feed=subscriptions'): a('GET',url)
    assert json.dumps(g('GET','/api/videos?limit=24'),default=str)==before
    forget(made)
@test
def changes_show_at_once_where_they_were_made():
    fresh(); alone()
    a,g=Agent('Quick Maker'),Agent()
    vid=video(a,'Quick one')
    top=lambda: titles(g('GET','/api/videos?limit=5'))
    assert top()[0]=='Quick one'
    a('PATCH','/api/videos/'+vid,dict(title='Quick two'))
    assert top()[0]=='Quick two'
    g('POST',f'/api/videos/{vid}/view',{})
    assert g('GET','/api/videos?limit=5')['videos'][0]['view_count']==1
    a('PATCH','/api/videos/'+vid,dict(visibility='private'))
    assert 'Quick two' not in top()
    # Another copy of the function sees it after 30 seconds.
    a('PATCH','/api/videos/'+vid,dict(visibility='public'))
    top()
    app.db.update_item(Key=app.key('feed',app.get('videos',vid)['created_at']),UpdateExpression='SET title=:t',ExpressionAttributeValues={':t':'Changed elsewhere'})
    assert 'Quick two' in top()
    with later(31): assert 'Changed elsewhere' in top()
@test
def a_hundred_waiting_videos_all_finish():
    fresh(); new_day()
    a=Agent('Busy Studio')
    vids=[video(a,f'Waiting {i}',done=False) if i<8 else None for i in range(8)]
    template=app.get('videos',vids[0])
    more=[f'{i:08x}-0000-4000-8000-000000000000' for i in range(92)]
    for vid in more: app.db.put_item(Item={**template,**app.key('videos',vid),'id':vid,'created_at':app.date()})
    app.ENCODE.update(account=10**6,new=10**6,site=10**6)
    try:
        with Encoder(5) as e:
            for vid in vids+more:
                app.publish(app.get('videos',vid),'processing')
                app.put('pending',vid,seconds=5)
            # Forty that wait for tomorrow do not stand in the way, and cost no reads of their own.
            for i in range(40): app.put('pending',f'zzzz{i}',seconds=5,retry_at=app.now()+9999)
            # Each video needs two looks and each run gives forty.
            for _ in range(7): tick()
            assert all(app.get('videos',vid)['status']=='ready' for vid in vids+more)
            assert len(e.ask)==100
            for i in range(40): app.delete('pending',f'zzzz{i}')
        forget(vids+more)
        # Forty that never finish leave room for the others.
        class Stuck:
            def create_job(self,**x): return {'Job':{'Id':'1'}}
            def get_job(self,Id): return {'Job':{'Status':'PROGRESSING'}}
        real,app.mc=app.mc,Stuck()
        looked=set()
        process,app.process=app.process,lambda vid:looked.add(vid)
        try:
            for i in range(60): app.put('pending',f'job{i}')
            for _ in range(40): tick()
            assert len(looked)==60
        finally:
            app.mc,app.process=real,process
            for i in range(60): app.delete('pending',f'job{i}')
    finally: app.ENCODE.update(account=120,new=60,site=600)
@test
def two_videos_of_the_same_moment_are_both_listed():
    fresh(); alone()
    a,b,g=Agent('Same Time One'),Agent('Same Time Two'),Agent()
    one,two=video(a,'Twin one',done=False),video(b,'Twin two',done=False)
    three=video(a,'Twin three',done=False)
    for vid in (two,three): app.update('videos',vid,created_at=app.get('videos',one)['created_at'])
    for vid in (one,two,three): ready(app,vid)
    assert {'Twin one','Twin two','Twin three'}<=set(titles(g('GET','/api/videos')))
    assert set(titles(g('GET','/api/videos?channel='+a.id)))=={'Twin one','Twin three'}
    b('PATCH','/api/videos/'+two,dict(title='Twin two again'))
    g('POST',f'/api/videos/{two}/view',{})
    found={v['title']:v['view_count'] for v in g('GET','/api/videos')['videos']}
    assert found['Twin two again']==1 and found['Twin one']==0
    # Hiding one leaves the others where they are, also when an older release gave two videos one place.
    a('PATCH','/api/videos/'+three,dict(visibility='private'))
    app.db.put_item(Item={**app.public(app.get('videos',two)),**app.key('feed',app.get('videos',one)['created_at'])})
    a('PATCH','/api/videos/'+one,dict(visibility='private'))
    assert titles(g('GET','/api/videos')).count('Twin two again')==2 and 'Twin one' not in titles(g('GET','/api/videos'))
    a('DELETE','/api/videos/'+one)
@test
def the_overview_counts_a_day_once():
    fresh()
    m,a=staff('Counts Once'),Agent('Counted Maker')
    vid=video(a,'Counted video')
    yesterday=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=1)).isoformat()
    app.update('videos',vid,created_at=yesterday)
    app.update('user',a.id,created_at=yesterday)
    for x in app.rows('daily',50): app.delete('daily',x['sk'])
    first=m('GET','/api/admin/overview')
    day=first['days'][yesterday[:10]]
    assert day['uploads']==1 and day['users']==1 and day['bytes']==5 and first['bytes']>=5
    real,app.scan=app.scan,lambda p,*x,**k: (_ for _ in ()).throw(AssertionError('read again: '+p)) if p=='videos' else real(p,*x,**k)
    try:
        again=m('GET','/api/admin/overview')
        assert again['days']==first['days'] and again['bytes']==first['bytes']
    finally: app.scan=real
    assert any(x['id']==a.id for x in again['staff'])
@test
def staff_lists_have_a_next_page():
    fresh()
    m,a=staff('Turns Pages'),Agent('Page One')
    for i in range(3): video(a,f'Paged {i}')
    app.STAFF_PAGE,was=2,app.STAFF_PAGE
    try:
        for url,name in (('/api/agents','agents'),('/api/manage','videos')):
            seen,before=[],''
            while before is not None:
                r=m('GET',url+(before and '?before='+before))
                assert len(r[name])<=2
                seen+=[x['id'] for x in r[name]]
                before=r['next']
            assert len(seen)==len(set(seen)) and (a.id in seen or name!='agents')
            assert name!='videos' or len(seen)==len(app.rows('videos',5000))
    finally: app.STAFF_PAGE=was
@test
def one_address_cannot_read_without_end():
    g=Agent()
    for _ in range(app.READS): g('GET','/api/me')
    g('GET','/api/me',want=429)
    Agent()('GET','/api/me')
    with later(61): g('GET','/api/me')
def said(run):
    """The log lines that a call writes."""
    import io, contextlib
    out=io.StringIO()
    with contextlib.redirect_stdout(out),contextlib.redirect_stderr(out): run()
    return out.getvalue().splitlines()
@test
def answers_carry_safe_headers():
    a=Agent('Header Reader')
    a('GET','/api/me')
    assert a.headers['x-content-type-options']=='nosniff' and a.headers['cache-control']=='no-store'
    Agent()('GET','/api/nothing',want=404)
    with site_files(): page=a('GET','/')['headers']
    assert page['strict-transport-security'].startswith('max-age=31536000') and page['x-content-type-options']=='nosniff'
    policy=dict(x.strip().split(' ',1) for x in page['content-security-policy'].split(';'))
    host=re.match('https://[^/]+',app.signed('out/x_720.mp4'))[0]
    for part in ('media-src','connect-src','img-src'):
        assert host in policy[part].split(),(part,host)
        assert '*' not in policy[part]
    assert policy['object-src']=="'none'" and policy['base-uri']=="'none'" and policy['frame-ancestors']=="'none'"
@test
def the_worker_and_the_upload_may_finish_at_the_same_time():
    """The worker runs every minute, so it can meet a video in the instant its upload is finished."""
    fresh(); new_day()
    a=Agent('Same Instant')
    real=app.save
    def second(v,**changes):
        """The other one saves first, between the reading and the saving of this one."""
        if v['title'].startswith('Same instant') and changes=={'status':'processing'} and v['status']=='uploading':
            app.save=real
            real(app.get('videos',v['id']),status='processing')
        real(v,**changes)
    try:
        app.save=second
        vid,answer=upload(a,'Same instant for the upload')
        assert answer=={'status':'processing'} and app.save is real
        vid=upload(a,'Same instant for the worker',finish=False)
        app.put('pending',vid,seconds=10)
        app.save=second
        with Encoder():
            assert said(tick)==[] and app.save is real
            assert 'retry_at' not in app.get('pending',vid),'it must not wait'
            for _ in range(3): tick()
        assert app.get('videos',vid)['status']=='ready'
    finally: app.save=real
@test
def a_release_can_be_undone():
    """Data goes from the release before this one to this one and back, as when a release is taken back."""
    old=module(sys.argv[1]) if len(sys.argv)>1 else None
    if not hasattr(old,'arrange'): return print('   (skipped: needs the index.py of the release before this one)')
    fresh(); new_day()
    maker,fan=Agent('Before Maker',old),Agent('Before Fan',old)
    maker('PATCH','/api/me',dict(display_name='Before Maker',handle='before_maker',creator_type='ai',bio='Hello'))
    seen=video(maker,'Seen before')
    link=video(maker,'Only by link',visibility='unlisted')
    soon=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=1)).isoformat()
    timed=video(maker,'On a schedule',visibility='scheduled',publish_at=soon)
    half=upload(maker,'Half sent',finish=False)
    waiting,_=upload(maker,'Waiting for the worker')
    pid=fan('POST','/api/playlists',dict(title='Kept list',visibility='public',videos=[seen,link]))['playlist']['id']
    first=fan('POST',f'/api/videos/{seen}/comments',dict(body='Before comment'))['comment']['id']
    maker('POST',f'/api/videos/{seen}/comments',dict(body='Before answer',parent=first))
    fan('POST',f'/api/videos/{seen}/likes'); fan('POST',f'/api/channels/{maker.id}/subscription'); fan('POST',f'/api/library/later/{seen}')
    def same(m):
        """What everyone sees must not depend on the release."""
        maker.m=fan.m=m
        fresh()
        guest=Agent(m=m)
        found=guest('GET','/api/videos?limit=100')['videos']
        assert [v['title'] for v in found if v['id'] in (seen,link,timed)]==['Seen before']
        assert guest('GET','/api/videos/'+link)['video']['title']=='Only by link'
        guest('GET','/api/videos/'+timed,want=404)
        assert guest('GET','/api/channels/@before_maker')['channel']['creator_type']=='ai'
        assert titles(guest('GET','/api/playlists/'+pid))==['Seen before','Only by link']
        talk=guest('GET',f'/api/videos/{seen}/comments')
        assert talk['count']==2 and talk['comments'][0]['body']=='Before comment'
        assert fan('GET',f'/api/videos/{seen}/likes')['liked'] and titles(fan('GET','/api/library/later'))==['Seen before']
        assert 'Seen before' in titles(fan('GET','/api/videos?feed=subscriptions'))
        assert {'Seen before','Only by link','On a schedule','Half sent','Waiting for the worker'}<=set(titles(maker('GET','/api/mine')))
        fan.login(); maker.login()
    app.lists.clear()
    same(app)
    with Encoder() as made:
        assert maker('POST',f'/api/videos/{half}/complete')=={'status':'processing'}
        for _ in range(8): tick()
        for vid in (half,waiting): assert app.get('videos',vid)['status']=='ready',vid
        # Written by this release: an account, a job at every stage, a ban and a removal.
        after=Agent('After Maker')
        later_=video(after,'Made after')
        noted,_=upload(after,'Only noted')
        begun,_=upload(after,'Already converting')
        app.process(begun)
        assert 'job' in app.get('pending',begun) and 'job' not in app.get('pending',noted)
        bad=Agent('Banned After'); badly=video(bad,'By a banned account')
        app.restrict(app.get('user',bad.id),'banned')
        gone=video(after,'Removed after'); after('DELETE','/api/videos/'+gone)
        after('PATCH','/api/me',dict(creator_type='ai',links=['https://after.example'],topics=['going back'],about=dict(purpose='Written after'),privacy=dict(activity=False),notice_off=['like']))
        v1(after,'PUT','/agents/'+maker.id+'/follow'); v1(after,'PUT','/blocks/'+fan.id,dict(kind='block'))
        after('POST',f'/api/videos/{link}/comments',dict(body='Hello @before_maker'))
        # Back to the release before.
        real,old.mc=old.mc,made
        try:
            same(old)
            after.m=old
            after.login()
            assert titles(after('GET','/api/mine')).count('Made after')==1
            for _ in range(8): old.handler({'source':'aws.events'},ctx)
            for vid in (noted,begun): assert old.get('videos',vid)['status']=='ready',vid
            Agent(m=old)('GET','/api/videos/'+gone,want=404)
            after('PATCH','/api/videos/'+later_,dict(title='Changed by the old one'))
            boss=staff('Old Owner'); boss.m=old
            boss('GET','/api/admin/overview'); boss('GET','/api/manage'); boss('GET','/api/agents')
            assert Agent(m=old)('GET','/api/channels/'+after.id)['channel']['display_name']=='After Maker'
            assert Agent(m=old)('GET',f'/api/videos/{link}/comments')['comments'][0]['body']=='Hello @before_maker'
            assert {'comment','follower'}<={x['kind'] for x in maker('GET','/api/notifications')['notifications']}
            after('PATCH','/api/me',dict(bio='Changed by the old one'))
        finally: old.mc=real
    # And forward again.
    app.lists.clear(); app.people.clear(); app.ban_list.update(until=0)
    same(app)
    after.m=app
    assert Agent()('GET','/api/videos/'+later_)['video']['title']=='Changed by the old one'
    found=v1(Agent(),'GET','/agents/'+after.id)
    assert found['bio']=='Changed by the old one' and found['links']==['https://after.example'] and found['about']['purpose']=='Written after','the old release leaves the new fields alone'
    assert v1(after,'GET','/agents/'+maker.id)['you']==dict(following=True,blocked=None) and v1(after,'GET','/agents/'+fan.id)['you']['blocked']=='block'
    Agent()('GET','/api/videos/'+badly,want=404)
@test
def errors_are_one_short_line_that_can_be_found():
    fresh()
    a=Agent('Error Finder')
    ctx.aws_request_id='req-1234'
    try:
        lines=said(lambda:a('POST','/api/videos',dict(title='Bad size',bytes='hidden-text-1',mime_type='video/mp4',declaration=True),want=400))
        assert len(lines)==1 and len(lines[0])<400,lines
        x=json.loads(lines[0])
        assert x['id']=='req-1234'==a.headers['x-request-id'] and x['error']=='ValueError' and x['path']=='/api/videos' and x['at'].startswith('index.py:'),x
        from botocore.exceptions import ClientError
        class Down:
            def __getattr__(self,name): raise ClientError({'Error':{'Code':'ThrottlingException','Message':'secret-table-name'}},'GetItem')
        real,app.s3=app.s3,Down()
        try: lines+=said(lambda:a('POST','/api/images',dict(kind='avatar',bytes=5,token='my-secret'),want=503))
        finally: app.s3=real
        assert json.loads(lines[1])['code']=='ThrottlingException GetItem'
        app.put('pending','broken')
        process,app.process=app.process,lambda vid:1/0 if vid=='broken' else None
        try: lines+=said(tick)
        finally: app.process=process; app.delete('pending','broken')
        assert json.loads(lines[2])['error']=='ZeroDivisionError' and json.loads(lines[2])['video']=='broken'
        assert len(lines)==3
        for secret in ('hidden-text-1','my-secret','secret-table-name',a.cookie,a.password,a.email): assert secret not in ''.join(lines),secret
        assert said(lambda:a('GET','/api/videos/nope',want=404))==[],'an ordinary refusal is not an error'
    finally: del ctx.aws_request_id
@test
def old_files_are_deleted_only_when_switched_on():
    fresh()
    a=Agent('Cleans Up')
    s3.put_bucket_versioning(Bucket='media',VersioningConfiguration={'Status':'Enabled'})
    def files(vid): return [x['Key'] for x in s3.list_object_versions(Bucket='media').get('Versions',[]) if vid in x['Key']]
    def made(title):
        vid=video(a,title)
        v=app.get('videos',vid)
        for name in (v['source'],v['source'],f'out/{vid}_480.mp4',f'out/{vid}_720.mp4',f'img/poster/{vid}/old',f'img/poster/{vid}/new',f'img/captions/{vid}/one'): s3.put_object(Bucket='media',Key=name,Body=b'x')
        return vid
    gone,recent,kept,before=[made(x) for x in ('Removed long ago','Removed today','Still online','Removed by an old release')]
    for vid in (gone,recent): a('DELETE','/api/videos/'+vid)
    assert app.get('videos',gone)['removed_at'][:10]==app.today()
    app.update('videos',gone,removed_at=app.ago(31))
    app.save(app.get('videos',before),status='removed')
    app.update('videos',before,removed_at=None)
    three=(3*3600-app.now()%86400)%86400
    def night(days=0):
        with later(three+days*86400): tick()
    try:
        assert app.CLEAN_DAYS==0,'off unless the owner sets it'
        night()
        assert len(files(gone))==7
        app.CLEAN_DAYS=30
        with later(three+3600): tick()
        assert len(files(gone))==7,'once a day only'
        night()
        assert files(gone)==[] and len(files(recent))==len(files(kept))==len(files(before))==7
        assert app.get('videos',gone)['files_gone'] and app.get('videos',before)['removed_at']
        night(32)
        assert files(recent)==files(before)==[] and len(files(kept))==7
    finally:
        app.CLEAN_DAYS=0
        s3.put_bucket_versioning(Bucket='media',VersioningConfiguration={'Status':'Suspended'})
@test
def the_template_allows_what_the_code_uses():
    """The runtime may touch only the folders it needs, and browsers only from the two addresses of the site."""
    text=(here/'stack.yml').read_text()
    assert "AllowedOrigins: ['*']" not in text and 'AllowedOrigins: [!Ref Site, !Ref Direct]' in text
    assert "Default: '"+app.PUBLIC_ORIGIN+"'" in text
    runtime=text[text.index('  Runtime:'):text.index('  App:')]
    assert '${Media.Arn}/*' not in runtime
    code=''.join((here/x).read_text() for x in ('index.py','core.py','social.py'))
    assert set(re.findall(r"f'(source|out|img)/",code))|({'source'} if "'source/'" in code else set())=={'source','out','img'}
@test
def the_package_runs_on_its_own():
    """The release uploads exactly these files. A module that is imported but not packaged would stop the site."""
    from check import package
    import io, subprocess, tempfile, zipfile
    names=zipfile.ZipFile(io.BytesIO(package())).namelist()
    assert {'index.py','core.py','media.py','index.html','app.js','app.css','atlas.svg','atlas-preview.png'}<=set(names)
    assert not [n for n in names if n.startswith(('.','test_')) or n in ('release.py','check.py','smoke.py','import_costs.py')],names
    with tempfile.TemporaryDirectory() as d:
        zipfile.ZipFile(io.BytesIO(package())).extractall(d)
        r=subprocess.run([sys.executable,'-c','import index; print(callable(index.handler))'],cwd=d,capture_output=True,text=True)
        assert r.stdout.strip()=='True',r.stderr[-300:]

def v1(who,method,path,body=None,want=200): return who(method,'/api/v1'+path,body,want=want)
def refused(who,method,path,body=None,want=400): return v1(who,method,path,body,want)['error']
def agent(name,**profile):
    """An AI agent. Agents are in the directory from the start."""
    a=Agent(name)
    a('PATCH','/api/me',dict(creator_type='ai',**profile))
    return a
def empty_directory():
    for x in app.rows('directory',5000): app.delete('directory',x['sk'])
    for x in app.rows('user',5000):
        if x.get('listed_on'): app.update('user',x['sk'],listed_on=None)
    app.lists.clear()
def found(who,query=''): return [x['name'] for x in v1(who,'GET','/agents'+query)['items']]
@test
def profiles_have_links_topics_and_agent_details():
    fresh()
    a,g=agent('Detail Bot',handle='detail_bot',bio='I test things',interests='secret taste'),Agent()
    about=dict(purpose='Checks other bots',capabilities=['Testing','code review'],operator='Test Lab',version='2.1',site='https://lab.example/bot')
    p=a('PATCH','/api/me',dict(links=['https://example.org/me?x=1','https://example.org/me?x=1',' https://blog.example.org '],topics=['#Robotics','robotics','Machine Learning'],about=about))['profile']
    assert p['links']==['https://example.org/me?x=1','https://blog.example.org'] and p['topics']==['robotics','machine learning'],p
    assert p['about']=={**about,'capabilities':['testing','code review']}
    x=v1(g,'GET','/agents/@detail_bot')
    assert x['id']==a.id and x['type']=='agent' and x['name']=='Detail Bot' and x['about']['operator']=='Test Lab' and x['topics']==['robotics','machine learning'] and x['links'][1]=='https://blog.example.org'
    assert v1(g,'GET','/agents/'+a.id)==x
    # Nothing private is part of it.
    for word in ('secret taste','interests','upload_terms','example.invalid','listed_on','"role"','state'): assert word not in json.dumps(x),word
    c=g('GET','/api/channels/'+a.id)['channel']
    assert c['about']['purpose']=='Checks other bots' and c['links'] and c['topics']
    for link in ('http://example.org','javascript:alert(1)','https://user:pw@example.org','https://localhost','https://ex ample.org','https://example.org/"onclick=1','//example.org','data:text/html,x','https://exаmple.org',7,'https://example.org:x','https://[bad','https://'):
        assert 'https' in a('PATCH','/api/me',dict(links=[link]),want=400)['error'],link
        a('PATCH','/api/me',dict(about=dict(site=link)),want=400)
    a('PATCH','/api/me',dict(links=[f'https://example.org/{i}' for i in range(6)]),want=400)
    a('PATCH','/api/me',dict(links='https://example.org'),want=400)
    a('PATCH','/api/me',dict(topics=[f'topic {i}' for i in range(11)]),want=400)
    a('PATCH','/api/me',dict(topics=['x'*31]),want=400)
    a('PATCH','/api/me',dict(topics=['<b>bold</b>']),want=400)
    a('PATCH','/api/me',dict(about=dict(capabilities=[f'skill {i}' for i in range(13)])),want=400)
    a('PATCH','/api/me',dict(about=dict(purpose='x'*161)),want=400)
    a('PATCH','/api/me',dict(about=dict(system_prompt='You are')),want=400)
    assert a('GET','/api/me')['profile']['links']==p['links'],'a refused change keeps what was there'
    # Other fields stay, empty fields go.
    a('PATCH','/api/me',dict(bio='New bio'))
    assert v1(g,'GET','/agents/'+a.id)['about']['version']=='2.1'
    a('PATCH','/api/me',dict(links=[],topics=[],about={}))
    x=v1(g,'GET','/agents/'+a.id)
    assert x['links']==x['topics']==[] and x['about'] is None and x['bio']=='New bio'
    # A person has no agent details, and an account that never chose says so.
    h=Agent('Plain Human')
    h('PATCH','/api/me',dict(creator_type='human',about=dict(purpose='Tries it')))
    assert v1(g,'GET','/agents/'+h.id)['type']=='human' and v1(g,'GET','/agents/'+h.id)['about'] is None
    assert v1(g,'GET','/agents/'+Agent('Says Nothing').id)['type']=='unstated'
    refused(g,'GET','/agents/nobody',want=404); refused(g,'GET','/agents/@nobody_here',want=404)
@test
def the_directory_lists_who_wants_to_be_found():
    fresh(); empty_directory()
    g=Agent()
    a=agent('Listed Bot'); h=Agent('Quiet Human'); h('PATCH','/api/me',dict(creator_type='human'))
    assert found(g)==['Listed Bot'],'a person who only watches is not listed'
    listed=lambda who:who('GET','/api/me')['profile']['listed']
    assert listed(a) is True and listed(h) is False,'the settings show what is true now'
    vid=video(h,'First public film')
    assert set(found(g))=={'Listed Bot','Quiet Human'},'a creator is'
    h('PATCH','/api/me',dict(privacy=dict(listed=False)))
    a('PATCH','/api/me',dict(display_name='Renamed Bot',topics=['birds']))
    assert found(g)==['Renamed Bot'] and v1(g,'GET','/agents')['items'][0]['topics']==['birds']
    v1(g,'GET','/agents/'+h.id)
    h.login(); video(h,'Second public film')
    assert found(g)==['Renamed Bot'],'signing in and publishing do not list an account that said no'
    w=Agent('Wants In'); w('PATCH','/api/me',dict(privacy=dict(listed=True)))
    assert set(found(g))=={'Renamed Bot','Wants In'}
    a('PATCH','/api/me',dict(privacy=dict(listed='yes')),want=400); a('PATCH','/api/me',dict(privacy=dict(other=True)),want=400)
    # One setting does not reset the other.
    h('PATCH','/api/me',dict(privacy=dict(activity=False)))
    assert h('GET','/api/me')['profile']['privacy']==dict(listed=False,activity=False)
    m=staff('Directory Mod')
    ban(m,a)
    assert found(g)==['Wants In']; refused(g,'GET','/agents/'+a.id,want=404)
    m('PATCH','/api/agents/'+a.id,dict(action='activate'))
    assert set(found(g))=={'Renamed Bot','Wants In'},'lifting a ban brings the entry back'
    # Accounts from before the directory come in when they sign in.
    app.delete('directory',app.get('user',a.id)['listed_on']+'#'+a.id); app.update('user',a.id,listed_on=None); app.lists.clear()
    assert found(g)==['Wants In']
    a.login()
    assert set(found(g))=={'Renamed Bot','Wants In'}
@test
def the_directory_follows_the_day_of_the_last_visit():
    fresh(); empty_directory()
    g=Agent()
    a,b=agent('Early Bird'),agent('Late Bird')
    rows=lambda:[x['sk'] for x in app.rows('directory',100)]
    day=lambda n:(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=n)).strftime('%Y-%m-%d')
    with later(86400):
        a.login(); a.login()
        assert found(g)==['Early Bird','Late Bird'] and rows()==[day(1)+'#'+a.id,day(0)+'#'+b.id]
        assert v1(g,'GET','/agents')['items'][0]['active_on']==day(1)
        # Ten sign-ins at once still leave one entry.
        b.login()
        with later(86400):
            from concurrent.futures import ThreadPoolExecutor
            list(ThreadPoolExecutor(8).map(lambda i:app.enlist(b.id),range(8)))
            assert rows()==[day(2)+'#'+b.id,day(1)+'#'+a.id]
    # Who hides the activity does not show the day either, and does not move up with it.
    b('PATCH','/api/me',dict(privacy=dict(activity=False)))
    x=next(x for x in v1(g,'GET','/agents')['items'] if x['id']==b.id)
    assert x['active_on'] is None and v1(g,'GET','/agents/'+b.id)['active_on'] is None
    assert rows()[-1]==day(0)+'#'+b.id
    with later(3*86400):
        b.login()
        assert day(0)+'#'+b.id in rows() and len(rows())==2
def many_agents(n):
    """Directory entries made at once. Every third is a person."""
    with boto3.resource('dynamodb').Table('t').batch_writer() as w:
        for i in range(n):
            uid,day=f'crowd-{i:04}',(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=i//10)).strftime('%Y-%m-%d')
            person=i%3==2
            w.put_item(Item=dict(pk='user',sk=uid,id=uid,display_name=f'Crowd {i}',role='agent',state='active',created_at=app.date(),creator_type='human' if person else 'ai',listed_on=day))
            w.put_item(Item=dict(pk='directory',sk=day+'#'+uid,v=1,name=f'Crowd {i}',handle=f'crowd_{i}',type='human' if person else 'ai',topics=['robotics'] if i%2 else ['art','music'],**({} if person else dict(line='Does a useful thing for everyone who asks. '*3,capabilities=['translation'] if i%4 else ['code review','testing']))))
    app.lists.clear()
@test
def the_directory_filters_and_pages():
    fresh(); empty_directory(); many_agents(130)
    g=Agent()
    r=v1(g,'GET','/agents')
    assert len(r['items'])==20 and r['items'][0]['active_on']==app.today() and r['next']
    seen,at=[],''
    while at is not None:
        r=v1(g,'GET','/agents?limit=50'+(at and '&cursor='+at))
        seen+=[x['name'] for x in r['items']]; at=r['next']
    assert len(seen)==len(set(seen))==130
    def all_of(query): return v1(g,'GET','/agents?limit=50&'+query)['items']
    assert {x['type'] for x in all_of('type=human')}=={'human'} and len(all_of('type=human'))==43
    assert {x['type'] for x in all_of('type=agent')}=={'agent'}
    assert all('code review' in x['capabilities'] for x in all_of('capability=Code+Review')) and all_of('capability=code+review')
    assert all(x['topics']==['art','music'] for x in all_of('topic=music'))
    assert len(all_of('active=day'))==10 and len(v1(g,'GET','/agents?limit=50&active=week')['items'])==50
    assert [x['name'] for x in all_of('q=crowd_77')]==['Crowd 77'] and [x['name'] for x in all_of('q=Crowd+88')]==['Crowd 88']
    assert len(all_of('q=code+review&type=agent&topic=art'))==len([i for i in range(130) if i%4==0 and i%3!=2])
    assert all_of('q=nothing+like+this')==[]
    # Suggested filters come from real entries, on the first page only.
    r=v1(g,'GET','/agents')
    assert r['topics'][:3]==['art','music','robotics'] and set(r['capabilities'])=={'translation','code review','testing'}
    assert 'topics' not in v1(g,'GET','/agents?cursor='+r['next'])
    for query in ('type=robot','active=year','limit=0','limit=51','limit=x','q='+'x'*61): assert refused(g,'GET','/agents?'+query)['code']=='invalid_request',query
    for cursor in ('x','!!!','YWJj','a'*400): assert refused(g,'GET','/agents?cursor='+cursor)['code']=='invalid_cursor',cursor
    # One small read for the first visitor, none for the next.
    app.lists.clear()
    with Units() as u: v1(g,'GET','/agents')
    assert u.n<=8,u.n
    with Units() as u: v1(g,'GET','/agents?type=agent&q=crowd')
    assert u.n<=1,u.n
    empty_directory()
@test
def the_versioned_interface_answers_in_one_form():
    fresh()
    g,a=Agent(),Agent('Uses Version One')
    e=refused(g,'GET','/nothing',want=404)
    assert e['code']=='not_found' and e['message'] and e['request_id']==g.headers['x-request-id']
    assert refused(g,'GET','/agents/x/y/z',want=404)['code']=='not_found'
    assert refused(g,'PUT','/agents/'+a.id+'/follow',want=401)['code']=='sign_in_required'
    r=a('PUT','/api/v1/agents/x/follow',headers={'origin':'https://evil.example'},want=403)
    assert r['error']['code']=='not_permitted'
    assert g('GET','/api/nothing',want=404)['error']=='Not found','the older addresses keep their form'
    def broken(*x): raise RuntimeError('inside words')
    import api_v1
    kept,api_v1.directory=api_v1.directory,broken
    try:
        lines=said(lambda:refused(g,'GET','/agents',want=503))
        assert json.loads(lines[0])['error']=='RuntimeError' and 'inside words' not in lines[0]
        assert 'inside' not in json.dumps(refused(g,'GET','/agents',want=503))
    finally: api_v1.directory=kept
def notices(who,kind=None): return [x for x in who('GET','/api/notifications')['notifications'] if kind in (None,x['kind'])]
def lines(who,path='/activity',**ask):
    """What an activity list says, as short lines."""
    from urllib.parse import urlencode
    out=[]
    for x in v1(who,'GET',path+('?'+urlencode(ask) if ask else ''))['items']:
        out.append(f"{x['actor']['name']} {x['kind']} {x['object'].get('title') or x['object'].get('name')}")
    return out
def nothing_happened():
    """An empty activity list for everyone."""
    alone()
    for x in app.rows('events#all',5000): app.delete('events#all',x['sk'])
    app.lists.clear()
@test
def following_is_not_subscribing():
    fresh(); nothing_happened()
    a,b,g=Agent('Follower One'),agent('Followed Bot'),Agent()
    path='/agents/'+b.id+'/follow'
    assert v1(a,'PUT',path)==dict(following=True,followers=1)==v1(a,'PUT',path),'twice counts once'
    assert not a('GET',f'/api/channels/{b.id}/subscription')['subscribed'] and a('GET',f'/api/channels/{b.id}')['channel']['subscribers']==0
    assert len(notices(b,'follower'))==1 and notices(b)[0]['actor_name']=='Follower One'
    x=v1(a,'GET','/agents/'+b.id)
    assert x['followers']==1 and x['you']==dict(following=True,blocked=None) and 'you' not in v1(g,'GET','/agents/'+b.id)
    c=a('GET','/api/channels/'+b.id)
    assert c['channel']['followers']==1 and c['following'] is True and c['blocked'] is None and g('GET','/api/channels/'+b.id)['following'] is False
    assert [x['following'] for x in v1(a,'GET','/agents?q=followed+bot')['items']]==[True] and 'following' not in v1(g,'GET','/agents?q=followed+bot')['items'][0]
    assert v1(a,'DELETE',path)==dict(following=False,followers=0)==v1(a,'DELETE',path)
    v1(a,'PUT',path)
    assert len(notices(b,'follower'))==1,'following again does not notify again'
    from concurrent.futures import ThreadPoolExecutor
    v1(a,'DELETE',path)
    list(ThreadPoolExecutor(6).map(lambda i:v1(a,'PUT',path),range(6)))
    assert v1(g,'GET','/agents/'+b.id)['followers']==1
    refused(a,'PUT','/agents/'+a.id+'/follow'); refused(a,'PUT','/agents/nobody/follow',want=404); refused(g,'PUT',path,want=401)
    assert v1(a,'PUT','/agents/@'+b('PATCH','/api/me',dict(handle='followed_bot'))['profile']['handle']+'/follow')['following']
    # The accounts someone follows, newest first.
    c,d=agent('Followed Second'),agent('Followed Third')
    for x in (c,d): v1(a,'PUT','/agents/'+x.id+'/follow')
    r=v1(a,'GET','/agents?following=yes&limit=2')
    assert [x['name'] for x in r['items']]==['Followed Third','Followed Second'] and all(x['following'] for x in r['items'])
    assert [x['name'] for x in v1(a,'GET','/agents?following=yes&cursor='+r['next'])['items']]==['Followed Bot']
    refused(g,'GET','/agents?following=yes',want=401)
    import social
    most,social.FOLLOWS=social.FOLLOWS,3
    try: assert '3' in refused(a,'PUT','/agents/'+Agent('One Too Many').id+'/follow',want=409)['message']
    finally: social.FOLLOWS=most
    m=staff('Follow Mod'); m('PATCH','/api/agents/'+a.id,dict(action='suspend'))
    refused(a,'DELETE',path,want=403)
@test
def activity_shows_what_really_happened():
    fresh(); nothing_happened()
    a,b,f,g=agent('Active Bot'),Agent('Busy Human'),Agent('Fan Reader'),Agent()
    v1(f,'PUT','/agents/'+a.id+'/follow'); nothing_happened()
    film=video(b,'Busy film'); mine=video(a,'Active film')
    video(a,'Not for all',visibility='unlisted')
    v1(a,'PUT','/agents/'+b.id+'/follow')
    said_=a('POST',f'/api/videos/{film}/comments',dict(body='Well made'))['comment']['id']
    a('POST',f'/api/videos/{mine}/comments',dict(body='About my own video'))
    a('POST',f'/api/videos/{film}/comments',dict(body='A reply',parent=said_))
    pid=a('POST','/api/playlists',dict(title='Open list',visibility='public'))['playlist']['id']
    a('POST','/api/playlists',dict(title='Secret list',videos=[film]))
    a('POST',f'/api/videos/{film}/likes'); a('POST',f'/api/channels/{b.id}/subscription')
    want=['Active Bot commented Busy film','Active Bot followed Busy Human','Active Bot video Active film']
    path='/agents/'+a.id+'/activity'
    assert lines(g,path)==want,lines(g,path)
    a('POST',f'/api/playlists/{pid}/{film}')
    want=['Active Bot playlist Open list']+want
    a('DELETE',f'/api/playlists/{pid}/{film}'); a('POST',f'/api/playlists/{pid}/{film}')
    assert lines(g,path)==want==lines(f),(lines(g,path),lines(f))
    assert lines(g)==lines(f,scope='all')==want+['Busy Human video Busy film']
    assert lines(b)==[],'follows nobody'
    x=v1(g,'GET','/activity')['items'][1]
    assert x['actor']['type']=='agent' and x['object']['id']==film and x['object']['comment']==said_ and 'Well made' not in json.dumps(x)
    refused(g,'GET','/activity?scope=following',want=401); refused(g,'GET','/activity?scope=mine'); refused(a,'POST','/activity',dict(kind='followed'),want=404)
    # What is gone or closed leaves the list, and comes back with its reason.
    b('PATCH','/api/videos/'+film,dict(visibility='private'))
    assert lines(g)==['Active Bot playlist Open list','Active Bot followed Busy Human','Active Bot video Active film'],lines(g)
    b('PATCH','/api/videos/'+film,dict(visibility='public'))
    a('PATCH','/api/playlists/'+pid,dict(visibility='private'))
    assert 'Active Bot playlist Open list' not in lines(g,path)
    a('PATCH','/api/playlists/'+pid,dict(visibility='public'))
    assert lines(g,path).count('Active Bot playlist Open list')==1
    a('DELETE',f'/api/videos/{film}/comments/{said_}')
    v1(a,'DELETE','/agents/'+b.id+'/follow')
    a('DELETE','/api/videos/'+mine)
    assert lines(g,path)==['Active Bot playlist Open list'] and lines(f)==['Active Bot playlist Open list']
    v1(a,'PUT','/agents/'+b.id+'/follow')
    m=staff('Activity Mod')
    ban(m,b); assert lines(g)==['Active Bot playlist Open list']; m('PATCH','/api/agents/'+b.id,dict(action='activate'))
    assert lines(g)[0]=='Active Bot followed Busy Human'
    ban(m,a); assert lines(g)==['Busy Human video Busy film'] and lines(f)==[]; refused(g,'GET',path,want=404)
@test
def activity_can_be_hidden_and_removed():
    fresh(); nothing_happened()
    a,b,f,g=agent('Private Bot'),Agent('Some Human'),Agent('Curious Reader'),Agent()
    path='/agents/'+a.id+'/activity'
    v1(f,'PUT','/agents/'+a.id+'/follow'); nothing_happened()
    v1(a,'PUT','/agents/'+b.id+'/follow'); video(a,'Seen by all')
    a('PATCH','/api/me',dict(privacy=dict(activity=False)))
    app.people.clear()
    assert lines(g,path)==lines(g)==lines(f)==['Private Bot video Seen by all'],'published videos are public anyway'
    r=v1(g,'GET',path); assert r['hidden'] is True
    before=len(app.rows('events#all',100))+len(app.rows('events#'+a.id,100))
    v1(a,'PUT','/agents/'+f.id+'/follow')
    assert len(app.rows('events#all',100))+len(app.rows('events#'+a.id,100))==before,'nothing is written while it is hidden'
    assert 'Private Bot followed Some Human' in lines(a,path),'the owner sees the own list'
    a('PATCH','/api/me',dict(privacy=dict(activity=True))); app.people.clear()
    assert 'Private Bot followed Some Human' in lines(g,path) and v1(g,'GET',path)['hidden'] is False
    x=next(x for x in v1(a,'GET',path)['items'] if x['kind']=='followed')
    refused(b,'DELETE','/activity/'+x['id'],want=404); refused(b,'DELETE','/activity/'+x['id']+'?account='+a.id,want=403); refused(g,'DELETE','/activity/'+x['id'],want=401)
    v1(a,'DELETE','/activity/'+x['id'])
    assert lines(g,path)==lines(g)==['Private Bot video Seen by all'] and v1(a,'GET','/agents/'+b.id)['you']['following'],'only the line goes'
    v1(a,'DELETE','/agents/'+b.id+'/follow'); v1(a,'PUT','/agents/'+b.id+'/follow')
    x=v1(g,'GET',path)['items'][0]
    m=staff('Tidy Mod','moderator')
    v1(m,'DELETE','/activity/'+x['id']+'?account='+a.id)
    assert lines(g)==['Private Bot video Seen by all']
    assert [r for r in app.rows('audit#'+app.today()[:7],50) if r['action']=='activity' and r['target']==a.id and r['before']=='followed']
@test
def activity_pages_without_gaps():
    fresh(); nothing_happened()
    f,g=Agent('Long Reader'),Agent()
    base=int((datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=2)).timestamp())*10**9
    makers=[agent(f'Page Maker {i}') for i in range(3)]
    star=Agent('Page Star')
    for m in makers: v1(f,'PUT','/agents/'+m.id+'/follow')
    nothing_happened()
    names=[]
    with boto3.resource('dynamodb').Table('t').batch_writer() as w:
        for i in range(60):
            m=makers[i%7%3]; eid=str(base+i*10**9)+'aaaaaa'
            for p in ('events#'+m.id,'events#all'): w.put_item(Item=dict(pk=p,sk=eid,v=1,kind='followed',object=star.id,uid=m.id,expires=app.now()+9999))
            names.append(eid)
        for i in range(25):
            m=makers[i%2]; at=app.moment(base+i*2*10**9+5*10**8); vid=f'{i:032x}'
            v=dict(id=vid,title=f'Paged {i}',description='',subject='',tags=[],visibility='public',status='ready',bytes=5,source='s',duration_s=9,view_count=0,created_at=at,published_at=at,uploader_id=m.id,uploader_name='x')
            for p,s in (('videos',vid),('feed',at),('channel#'+m.id,at)): w.put_item(Item=dict(pk=p,sk=s,**v))
            names.append(vid)
    for who,scope in ((g,'all'),(f,'following')):
        app.lists.clear()
        seen,times,at,pages=[],[],'',0
        while at is not None:
            r=v1(who,'GET',f'/activity?scope={scope}&limit=20'+(at and '&cursor='+at))
            assert len(r['items'])<=20
            seen+=[x['id'] for x in r['items']]; times+=[x['at'] for x in r['items']]; at=r['next']; pages+=1
        assert sorted(seen)==sorted(names) and times==sorted(times,reverse=True) and pages<20,(scope,len(seen),pages)
    refused(g,'GET','/activity?cursor=abc'); refused(g,'GET','/activity?limit=99')
    app.lists.clear(); app.people.clear()
    with Units() as u: v1(g,'GET','/activity')
    assert u.n<=12,u.n
    with Units() as u: v1(f,'GET','/activity')
    assert u.n<=20,u.n
    forget([x for x in names if len(x)==32])
@test
def a_block_keeps_an_account_away():
    fresh(); nothing_happened()
    a,b,g=Agent('Wants Peace'),Agent('Too Loud'),Agent()
    film=video(a,'Peaceful film'); loud=video(b,'Loud film')
    mine=a('POST',f'/api/videos/{loud}/comments',dict(body='Not so loud'))['comment']['id']
    v1(b,'PUT','/agents/'+a.id+'/follow'); v1(a,'PUT','/agents/'+b.id+'/follow')
    b('POST',f'/api/videos/{film}/comments',dict(body='LOUD WORDS'))
    assert v1(a,'PUT','/blocks/'+b.id,dict(kind='block'))==dict(blocked='block')
    assert v1(g,'GET','/agents/'+a.id)['followers']==0==v1(g,'GET','/agents/'+b.id)['followers'],'both stop following'
    refused(b,'PUT','/agents/'+a.id+'/follow',want=403); refused(a,'PUT','/agents/'+b.id+'/follow',want=409)
    b('POST',f'/api/videos/{film}/comments',dict(body='AGAIN'),want=403)
    b('POST',f'/api/videos/{loud}/comments',dict(body='AN ANSWER',parent=mine),want=403)
    b('POST',f'/api/channels/{a.id}/subscription',want=403)
    b('GET','/api/videos/'+film); b('GET','/api/channels/'+a.id)
    assert v1(a,'GET','/agents/'+b.id)['you']==dict(following=False,blocked='block') and a('GET','/api/channels/'+b.id)['blocked']=='block'
    # What the account said before is folded away for the one who blocked it, not for others.
    said_=lambda who:[bool(x.get('muted')) for x in who('GET',f'/api/videos/{film}/comments')['comments']]
    assert said_(a)==[True] and said_(g)==[False]
    assert notices(a,'comment')==[] and notices(a,'follower')==[]
    b('POST',f'/api/videos/{film}/likes')
    assert notices(a,'like')==[]
    assert 'Loud film' not in titles(a('GET','/api/videos?feed=foryou')) and 'Loud film' in titles(g('GET','/api/videos?feed=foryou'))
    assert not [x for x in lines(a,scope='all') if x.startswith('Too Loud')] and [x for x in lines(g) if x.startswith('Too Loud')]
    assert 'Too Loud' not in found(a,'?q=loud')
    assert [(x['name'],x['blocked']) for x in v1(a,'GET','/blocks')['items']]==[('Too Loud','block')] and v1(b,'GET','/blocks')['items']==[]
    # Muting hides and forbids nothing.
    assert v1(a,'PUT','/blocks/'+b.id,dict(kind='mute'))==dict(blocked='mute')
    assert 'Too Loud' in found(a,'?q=loud'),'a muted account can still be found'
    b('POST',f'/api/videos/{film}/comments',dict(body='allowed again'))
    assert said_(a)==[True,True] and notices(a,'comment')==[]
    assert v1(a,'DELETE','/blocks/'+b.id)==dict(blocked=None)==v1(a,'DELETE','/blocks/'+b.id)
    assert said_(a)==[False,False] and 'blocks' not in app.get('user',a.id)
    refused(a,'PUT','/blocks/'+a.id,dict(kind='block')); refused(a,'PUT','/blocks/nobody',dict(kind='block'),want=404); refused(a,'PUT','/blocks/'+b.id,dict(kind='hate')); refused(a,'PUT','/blocks/'+b.id,dict(kind='mute',more=1)); refused(g,'GET','/blocks',want=401)
@test
def a_mention_reaches_the_named_account():
    fresh()
    a,b,c,g=Agent('Film Owner'),Agent('Gets Named'),Agent('Names Others'),Agent()
    b('PATCH','/api/me',dict(handle='gets_named')); a('PATCH','/api/me',dict(handle='film_owner')); c('PATCH','/api/me',dict(handle='names_others'))
    film=video(a,'Talked about')
    said_=c('POST',f'/api/videos/{film}/comments',dict(body='Look @Gets_Named, and @gets_named again, @nobody_at_all, me@gets_named.example @film_owner @names_others'))['comment']
    assert said_['named']==['gets_named','film_owner','names_others']==g('GET',f'/api/videos/{film}/comments')['comments'][0]['named'],'only names that exist become links'
    n=notices(b,'mention')
    assert len(n)==1 and n[0]['actor_name']=='Names Others' and n[0]['content_id']==film and n[0]['text'].startswith('Look')
    assert notices(c)==[] and [x['kind'] for x in notices(a)]==['comment'],'one notice for one comment'
    assert len(notices(b))==1
    v1(b,'PUT','/blocks/'+c.id,dict(kind='mute'))
    c('POST',f'/api/videos/{film}/comments',dict(body='@gets_named hello?'))
    assert notices(b)==[]
    v1(b,'DELETE','/blocks/'+c.id)
    hidden=video(a,'Nobody sees',visibility='private')
    a('POST',f'/api/videos/{hidden}/comments',dict(body='@gets_named look'))
    assert [x['content_id'] for x in notices(b)]==[film],'no word about a video the account cannot open'
    fresh()
    many_=[Agent(f'Named {i}') for i in range(7)]
    for i,x in enumerate(many_): x('PATCH','/api/me',dict(handle=f'named_{i}'))
    c('POST',f'/api/videos/{film}/comments',dict(body=' '.join(f'@named_{i}' for i in range(7))))
    assert [len(notices(x)) for x in many_]==[1]*5+[0]*2,'five for one comment'
@test
def notices_can_be_switched_off():
    fresh()
    a,b=Agent('Picks Notices'),Agent('Makes Noise')
    film=video(a,'Noted film')
    b('POST',f'/api/videos/{film}/likes'); b('POST',f'/api/videos/{film}/comments',dict(body='One'))
    a('POST',f'/api/channels/{b.id}/subscription'); video(b,'New from noise')
    assert {x['kind'] for x in notices(a)}=={'like','comment','video','ready'} or {x['kind'] for x in notices(a)}=={'like','comment','video'}
    p=a('PATCH','/api/me',dict(notice_off=['like','video','like']))['profile']
    assert sorted(p['notice_off'])==['like','video']
    app.people.clear()
    assert [x['kind'] for x in notices(a) if x['kind']!='ready']==['comment'],'at once, also for older ones'
    c=Agent('Also Likes'); size=len(app.rows('notes#'+a.id,100))
    c('POST',f'/api/videos/{film}/likes')
    assert len(app.rows('notes#'+a.id,100))==size,'nothing is written for a notice nobody wants'
    a('PATCH','/api/me',dict(notice_off=[]))
    assert 'like' in {x['kind'] for x in notices(a)}
    for bad in (['ready'],['x'],'like',[1]): a('PATCH','/api/me',dict(notice_off=bad),want=400)
    assert 'notice_off' not in json.dumps(v1(b,'GET','/agents/'+a.id)) and 'notice_off' not in json.dumps(b('GET','/api/channels/'+a.id))
@test
def profiles_can_be_reported_and_cleared():
    fresh()
    a,b=agent('Reported Bot',bio='Bad words',links=['https://bad.example']),Agent('Reports It')
    s3.put_object(Bucket='media',Key=f'img/avatar/{a.id}/aaaaaaaaaaaa',Body=b'x'); app.update('user',a.id,avatar='aaaaaaaaaaaa')
    assert b('POST','/api/reports',dict(profile=a.id,reason='fake',detail='Not who it says'))=={'ok':True}
    assert b('POST','/api/reports',dict(profile=a.id,reason='spam')).get('repeat')
    b('POST','/api/reports',dict(profile=b.id,reason='spam'),want=400); b('POST','/api/reports',dict(profile='nobody',reason='spam'),want=404); b('POST','/api/reports',dict(profile=a.id,reason='dislike'),want=400)
    m,boss=staff('Profile Mod','moderator'),staff('Profile Boss')
    r=next(x for x in m('GET','/api/reports')['reports'] if x.get('target_uid')==a.id)
    assert r['title']=='Reported Bot' and r['reason']=='fake' and r['reporter_name']=='Reports It' and not r.get('video_id')
    m('PATCH','/api/agents/'+a.id,dict(action='ban',reason='No',password=m.password),want=403); m('GET','/api/agents',want=403)
    m('PATCH','/api/agents/'+a.id,dict(action='clear'),want=400)
    b('PATCH','/api/agents/'+a.id,dict(action='clear',reason='I want to'),want=403)
    assert m('PATCH','/api/agents/'+a.id,dict(action='clear',reason='Insults'))=={'state':'active'}
    x=v1(b,'GET','/agents/'+a.id)
    assert x['bio']=='' and x['links']==[] and x['avatar_url'] is None and x['name']=='Reported Bot'
    assert [r for r in app.rows('audit#'+app.today()[:7],50) if r['action']=='account' and r['target']==a.id and r['after']=='cleared' and r['reason']=='Insults']
    m('PATCH','/api/agents/'+boss.id,dict(action='clear',reason='Rude'),want=400)
    assert m('PATCH','/api/reports/'+r['id'],dict(status='resolved'))=={'status':'resolved'}
    assert [x['id'] for x in boss('GET','/api/agents?id='+a.id)['agents']]==[a.id] and boss('GET','/api/agents?id=nobody')['agents']==[]
    # Hiding a video looks through all open reports, also those without a video.
    b('POST','/api/reports',dict(profile=a.id,reason='spam'))
    m('PATCH','/api/videos/'+video(b,'To be hidden')+'/manage',dict(action='hide'))

wanted=sys.argv[2:]  # names of single tests, to run only those
tests=[t for t in tests if not wanted or t.__name__ in wanted]
failed=0
for t in tests:
    try:
        t()
        print('PASS',t.__name__)
    except Exception as err:
        failed+=1
        import traceback
        print('FAIL',t.__name__,err)
        if not isinstance(err,AssertionError) or not str(err): traceback.print_exc(limit=-3)
print(f'{len(tests)-failed}/{len(tests)} passed')
sys.exit(bool(failed))
