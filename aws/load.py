"""A bounded load test on simulated AWS. It never reaches a real account and takes under a minute.

1. How long one request keeps the function busy. The answers of the simulated table are recorded once and played back
   after the waiting time of a real one, so only Atlas itself is measured.
2. Whether the numbers stay right when many people write at the same moment.

    python -u aws/load.py [videos]
"""
import math, sys, time, uuid
from concurrent.futures import ThreadPoolExecutor
from testbed import *
from moto.core.models import botocore_stubber

WAIT=.005     # Assumption: seconds until DynamoDB answers one call.
SHARE=512/1769  # Lambda gives a whole processor at 1,769 MB. The function has 512 MB.
AT_ONCE=24
N=int(sys.argv[1]) if len(sys.argv)>1 else 1000
app.log=lambda **line: print('   problem:',line)

kept,mine,play,calls,missed={},threading.local(),False,[],[]
class Raw:
    def __init__(self,body): self.body=body
    def stream(self,**k): yield self.body
def before(request,**k):
    from botocore.awsrequest import AWSResponse
    what=request.headers['X-Amz-Target']
    name=(what.decode() if isinstance(what,bytes) else what).split('.')[-1]
    # Questions with the time of this moment in them get the same recorded answer.
    mine.key=(name,re.sub(app.today()+'T[0-9:.+]+','now',request.body.decode()) if name in ('GetItem','Query') else None)
    if not play: return None
    calls.append(name)
    time.sleep(WAIT)
    found=kept.get(mine.key)
    if mine.key[1] and not found: missed.append(mine.key)
    return AWSResponse(request.url,200,found[0],Raw(found[1])) if found else None
def after(response_dict,**k):
    if response_dict and not play and mine.key[1]: kept[mine.key]=(response_dict['headers'],response_dict['body'])
# The simulated table cannot be read while it is written. A real one can.
def locked(call):
    def run(*args,**more):
        with one_at_a_time: return call(*args,**more)
    return run
for name in ('query','get_item'): setattr(DynamoDBBackend,name,locked(getattr(DynamoDBBackend,name)))
events=app.db.meta.client.meta.events
events.register_first('before-send.dynamodb',before)
events.register('response-received.dynamodb',after)

def playing(yes):
    """The simulation would answer as well, and its work would be counted."""
    global play
    play,botocore_stubber.enabled=yes,not yes

def fill():
    makers=[Agent(f'Load Maker {i:02d}') for i in range(20)]
    base=datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(days=2)
    ids=[]
    with app.db.batch_writer() as put:
        for i in range(N):
            who,vid,at=makers[i%20],str(uuid.uuid4()),(base-datetime.timedelta(hours=i)).isoformat()
            v=dict(id=vid,title=f'How video number {i} explains a useful idea',description='A useful sentence about the subject. '*14,subject='Technology' if i%2 else 'Music',tags=['one','two','three'],visibility='public',status='ready',bytes=5,duration_s=300,view_count=i,poster='abcdef123456',rev=3,created_at=at,published_at=at,uploader_id=who.id,uploader_name='Creator')
            for p,s in (('videos',vid),('feed',at),('channel#'+who.id,at)): put.put_item(Item=dict(pk=p,sk=s,**v))
            ids.append(vid)
    return makers,ids

def forget():
    for x in (app.people,app.lists,getattr(app,'reads',{})): x.clear()
    app.ban_list.update(until=0)

def speed(makers,ids):
    me,guest=Agent('Load Reader'),Agent()
    for x in makers[:10]: me('POST',f'/api/channels/{x.id}/subscription')
    for x in ids[:30]: me('POST',f'/api/videos/{x}/progress',dict(position=100,watched=10))
    print(f'\n{N} videos. Milliseconds for one request; {WAIT*1000:.0f} ms for a call to the table is an assumption.')
    print(f'{"request":44}{"calls":>6}{"time":>7}{"work":>7}{"512 MB":>8}   and with warm lists')
    out={}
    for who,name,url in ((guest,'guest','/'),(guest,'guest','/app.js'),(guest,'guest','/api/me'),(guest,'guest','/api/videos?feed=foryou&limit=24'),(me,'member','/api/videos?feed=foryou&limit=24'),
        (guest,'guest','/api/videos?limit=24'),(guest,'guest','/api/videos?q=useful&limit=24'),(me,'member','/api/videos?feed=subscriptions&limit=24'),(guest,'guest','/api/videos/{id}'),
        (guest,'guest','/api/videos/{id}/play'),(guest,'guest','/api/videos/{id}/likes'),(guest,'guest','/api/videos/{id}/comments'),(guest,'guest','/api/videos/{id}/related'),(me,'member','/api/notifications'),
        (me,'member','/api/library/history'),(guest,'guest','/api/v1/agents?limit=24')):
        ask=lambda:who('GET',url.replace('{id}',ids[3]),headers={'accept-encoding':'gzip'})
        playing(False); forget(); ask(); ask()
        def timed(cold,times=7):
            took=[]
            for _ in range(times):
                if cold: forget()
                calls.clear(); a,b=time.perf_counter(),time.process_time(); ask(); took.append((time.perf_counter()-a,time.process_time()-b,len(calls)))
            took.sort(); return took[times//2]
        playing(True); first,again=timed(True),timed(False)
        # Work takes longer on the smaller share of a processor, waiting does not.
        guess=lambda t:(max(0,t[0]-t[1])+t[1]/SHARE)*1000
        out[name+' '+url]=(guess(first),guess(again))
        print(f'{name+" "+url[:36]:44}{first[2]:6}{first[0]*1000:7.0f}{first[1]*1000:7.0f}{guess(first):8.0f}   {again[2]:3} calls, {again[0]*1000:.0f} ms, about {guess(again):.0f} at 512 MB')
    playing(False)
    assert not missed,missed[:3]
    return out

def together(makers,ids):
    """Many people at the same moment. Every number must be exact afterwards."""
    crowd=[Agent(f'Load Crowd {i:02d}') for i in range(AT_ONCE)]
    vid=video(makers[0],'Everyone at once')
    jobs=[]
    for a in crowd:
        # Each vote and each view is sent twice at the same moment, as an impatient click or a broken connection does.
        jobs+=[(a,'POST',f'/api/videos/{vid}/likes',dict(vote='like'))]*2+[(a,'POST',f'/api/channels/{makers[0].id}/subscription',None)]*2
        jobs+=[(a,'PUT',f'/api/v1/agents/{makers[0].id}/follow',None)]*2+[(a,'POST',f'/api/videos/{vid}/comments',dict(body='A comment by '+a.id))]
        jobs+=[(a,'GET',f'/api/videos/{vid}',None),(a,'GET','/api/videos?limit=24',None)]
    codes=__import__('collections').Counter()
    def run(job):
        a,method,url,body=job
        path,_,query=url.partition('?')
        r=app.handler(dict(rawPath=path,rawQueryString=query,headers={'host':'h'},cookies=['__Host-atlas='+a.cookie],body=json.dumps(body) if body else None,queryStringParameters=dict(x.split('=') for x in query.split('&') if x),requestContext={'http':{'method':method,'sourceIp':a.ip}}),ctx)
        codes[r['statusCode']]+=1
        return r['statusCode']
    start=time.perf_counter()
    with ThreadPoolExecutor(AT_ONCE) as pool: list(pool.map(run,jobs))
    print(f'\n{len(jobs)} requests, {AT_ONCE} at a time, in {time.perf_counter()-start:.0f} s: answers {dict(codes)}')
    a=crowd[0]
    likes=a('GET',f'/api/videos/{vid}/likes'); talk=a('GET',f'/api/videos/{vid}/comments')
    got=dict(likes=likes['count'],subscribers=app.tally('fans#'+makers[0].id),followers=app.tally('followers#'+makers[0].id),comments=talk['count'],rows=len(app.rows('comments#'+vid,500)))
    print('   counted',got,'wanted',AT_ONCE,'of each')
    assert not [c for c in codes if c>=500] and set(got.values())=={AT_ONCE},got

if __name__=='__main__':
    start=time.time()
    together(*(made:=fill()))
    os.chdir(here.parent/'.next'/'atlas')  # Built by aws/build.mjs.
    speed(*made)
    import resource
    print(f'\nDone in {time.time()-start:.0f} s. Most memory used, with the simulation: {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss//1024} MB')
