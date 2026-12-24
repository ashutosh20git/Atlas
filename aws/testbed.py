"""Simulated AWS and helpers for the tests in test_api.py and test_v1.py. Nothing here reaches a real account."""
import hashlib, os, sys, json, types, importlib.util, pathlib, datetime, re, gzip, base64, itertools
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
    # Every file is different, because the same one twice is refused.
    m,data=agent.m,data or mp4()+box(b'free',str(next(ips)).encode())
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
def counted(who,vid,headers={}):
    """Watch for ten seconds, as the player does. Says whether it counted as a view."""
    ticket=who('GET',f'/api/videos/{vid}/play')['ticket']
    with later(10): return who('POST',f'/api/videos/{vid}/view',{'ticket':ticket},headers=headers)['counted']
def titles(r): return [v['title'] for v in r['videos']]
def tick(): app.handler({'source':'aws.events'},ctx)
def fresh():
    """Limits are per minute; tests are not."""
    for x in boto3.resource('dynamodb').Table('t').scan()['Items']:
        if x['pk'].startswith('limit#'): app.delete(x['pk'],x['sk'])
tests=[]
def test(f): tests.append(f)

def run(wanted=()):
    """Run the tests of a file, or only those named."""
    chosen=[t for t in tests if not wanted or t.__name__ in wanted]
    failed=0
    for t in chosen:
        try:
            t()
            print('PASS',t.__name__)
        except Exception as err:
            failed+=1
            import traceback
            print('FAIL',t.__name__,err)
            if not isinstance(err,AssertionError) or not str(err): traceback.print_exc(limit=-3)
    print(f'{len(chosen)-failed}/{len(chosen)} passed')
    sys.exit(bool(failed))
