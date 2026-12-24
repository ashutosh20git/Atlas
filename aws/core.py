"""Helpers that every part of Atlas on AWS uses: the table, the limits and the answers."""
import datetime, hashlib, ipaddress, json, os, time, traceback
from concurrent.futures import ThreadPoolExecutor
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
# Where links to files lead. Pages may load media from here and from no other bucket.
STORE = f"https://{bucket}.s3.{env['AWS_REGION']}.amazonaws.com"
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
def place(ip):
    """Where someone is, for limits. An IPv6 home has a whole network, so only the first half counts."""
    try: at=ipaddress.ip_address(ip)
    except ValueError: return ip
    if at.version==4: return ip
    return str(at.ipv4_mapped or ipaddress.ip_address(at.packed[:8]+bytes(8)))
def now(): return int(time.time())
def today(): return time.strftime('%Y-%m-%d',time.gmtime(now()))
def date(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def ago(days): return (datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=days)).isoformat()
def moment(ns): return datetime.datetime.fromtimestamp(ns//10**9,datetime.timezone.utc).replace(microsecond=ns//1000%10**6).isoformat()
def nanos(at): return (datetime.datetime.fromisoformat(at)-datetime.datetime(1970,1,1,tzinfo=datetime.timezone.utc))//datetime.timedelta(microseconds=1)*1000
def digest(x): return hashlib.sha256(x.encode()).hexdigest()
def key(p,s='-'): return dict(pk=p,sk=s)
def possible(p,s='-'):
    """Can the table hold this key? It refuses an empty one and one over its limits, so nothing can be there."""
    try: return 0<len(str(p).encode())<=2048 and 0<len(str(s).encode())<=1024
    except UnicodeEncodeError: return False
def get(p,s='-',exact=True): return db.get_item(Key=key(p,s),ConsistentRead=exact).get('Item',{}) if possible(p,s) else {}
def put(p,s='-',**data): db.put_item(Item={**key(p,s),**data})
def delete(p,s='-'): db.delete_item(Key=key(p,s))
def rows(p,n=100,before=None,exact=True):
    return list(scan(p,n,before,exact=exact))
def scan(p,cap=1000,before=None,forward=False,exact=True):
    """Read a partition across DynamoDB pages, newest first unless forward.

    Without exact it costs half and may miss the last second."""
    expr=Key('pk').eq(p)
    if before and possible(p,before): expr &= Key('sk').lt(before)
    args=dict(KeyConditionExpression=expr,ScanIndexForward=forward,ConsistentRead=exact)
    left=cap
    while left>0:
        page=db.query(Limit=min(left,500),**args)
        yield from page['Items']
        left-=len(page['Items'])
        if 'LastEvaluatedKey' not in page: return
        args['ExclusiveStartKey']=page['LastEvaluatedKey']
lists={}
def newest(p,n,before=None):
    """Public videos of the feed or a channel, newest first, about n of them. Goes on when more are asked for.

    They are read once and kept for 30 seconds, so the next visitor costs nothing. save and bump
    change the copy here at once. Other copies of the function see a change after 30 seconds."""
    kept=lists.get(p)
    if not kept or kept['until']<now():
        if len(lists)>300: lists.clear()
        kept=lists[p]=dict(until=now()+30,rows=[],all=False)
    if before and not kept['all'] and not (kept['rows'] and kept['rows'][-1]['sk']<before):
        # A page further down than what is kept.
        while True:
            found=rows(p,n,before,exact=False)
            yield from found
            if len(found)<n: return
            before=found[-1]['sk']
    at=0
    while True:
        for x in kept['rows'][at:]:
            if not before or x['sk']<before: yield x
        at=len(kept['rows'])
        if kept['all']: return
        found=rows(p,max(n-at,1) if at<n else n,kept['rows'][-1]['sk'] if at else None,exact=False)
        longer=dict(until=kept['until'],rows=kept['rows']+found,all=len(found)<(n-at if at<n else n))
        # A change in the meantime has cleared the list, so this one is not kept.
        if lists.get(p) is kept: lists[p]=longer
        kept=longer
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
def together(*ops):
    """Several writes that all happen or none does. False when something changed in the meantime. Costs twice as much as single writes."""
    try: db.meta.client.transact_write_items(TransactItems=[{kind:dict(TableName=db.name,**x)} for kind,x in ops])
    except ClientError as err:
        if err.response['Error']['Code']!='TransactionCanceledException': raise
        return False
    return True
def amount(p): return db.query(KeyConditionExpression=Key('pk').eq(p),Select='COUNT')['Count']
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
def public(d): return {k:v for k,v in d.items() if k not in ('pk','sk','upload','source','email','fans_synced','mine_synced','rev','was_private','chunk','signed_out','listed_on')}
def log(error=None,**x):
    """One line that can be found by its request id. The words of an error are left out, because they can hold what someone typed."""
    if error:
        ours=[f for f in traceback.extract_tb(error.__traceback__) if os.path.dirname(f.filename)==os.path.dirname(__file__)]
        x.update(error=type(error).__name__,at=f'{os.path.basename(ours[-1].filename)}:{ours[-1].lineno}' if ours else None)
        if isinstance(error,ClientError): x['code']=error.response['Error']['Code']+' '+error.operation_name
    print(json.dumps({k:v for k,v in x.items() if v is not None},default=str),flush=True)
class Failure(Exception):
    """An answer that is not a success: the status, words for people, and for /api/v1 a name for programs and headers."""
def check(ok,msg='Invalid request',code=400,name=None):
    if not ok: raise Failure(code,msg,name)
def text(b,k,most,least=0,what=None):
    value=str(b.get(k) or '').strip()
    check(least<=len(value)<=most,f'{what or k.capitalize()} must have {least}–{most} characters' if least else f'{what or k.capitalize()} can have up to {most} characters')
    return value
def counter(p,seconds): return 'limit#'+digest(p),str(now()//seconds)
def limit(p,n,seconds=60,message='Too many requests. Try again later.'):
    start=now()//seconds
    try:
        db.update_item(Key=key(*counter(p,seconds)),UpdateExpression='SET expires=:t ADD hits :one',ConditionExpression='attribute_not_exists(hits) OR hits < :max',ExpressionAttributeValues={':one':1,':max':n,':t':(start+2)*seconds})
    except db.meta.client.exceptions.ConditionalCheckFailedException:
        raise Failure(429,message)
READS=900
readers={}
def calm(where):
    """A limit for reading, kept in memory because a counter in the table would cost more than the reading."""
    if readers.get('minute')!=now()//60:
        readers.clear()
        readers['minute']=now()//60
    readers[where]=readers.get(where,0)+1
    check(readers[where]<=READS,'Too many requests. Try again in a minute',429)
def response(body,code=200,cookie=None):
    r=dict(statusCode=code,headers={'content-type':'application/json','cache-control':'no-store'},body=json.dumps(body,default=int))
    if cookie is not None:
        r['cookies']=['__Host-atlas='+cookie+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+('86400' if cookie else '0')]
    return r
def account(email): return digest(email.strip().lower())
