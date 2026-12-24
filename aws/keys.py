"""Keys for programs: what each may do, how long it lives and how often an account may call.

Only a hash of a key is kept. The limits and the statistics are one row for an account and an hour, so a call costs one small write."""
import hmac, re, secrets
from core import *
from contract import SCOPES

MINUTE,HOUR,WRITES=60,1000,20
KEYS=10

# How many calls all programs together may make in a day. 0 means that the interface is switched off.
site=dict(until=0,calls=0)
def daily():
    if site['until']<now(): site.update(calls=int(get('site',exact=False).get('api',0)),until=now()+30)
    return site['calls']
def switched_on(): check(daily(),'The interface for programs is switched off',503,'api_off')
meter=dict(day='',known=0,mine=0)
def admit():
    """Count the call towards the day of the whole site. Ten calls share one write, so copies of the function can run over by a few."""
    switched_on()
    day,most=today(),daily()
    if meter['day']!=day: meter.update(day=day,known=int(get('usage#atlas',day,exact=False).get('calls',0)),mine=0)
    if meter['known']+meter['mine']>=most: raise Failure(429,'Atlas reached its limit of calls for today. Try again after midnight UTC','daily_limit',{'retry-after':str(86400-now()%86400)})
    meter['mine']+=1
    if meter['mine']==10 or meter['known']+meter['mine']>=most:
        row=db.update_item(Key=key('usage#atlas',day),UpdateExpression='SET expires=:t ADD calls :n',ExpressionAttributeValues={':n':meter['mine'],':t':now()+35*86400},ReturnValues='UPDATED_NEW')['Attributes']
        meter.update(known=int(row['calls']),mine=0)

def fresh_key():
    kid=secrets.token_hex(6)
    return kid,f'atlas_{kid}_{secrets.token_hex(32)}'
def over(k): return nanos(k['ends_at'])<=now()*10**9
def shape(k,user):
    """A key as its owner sees it."""
    ended=over(k) or user.get('signed_out',0)>nanos(k['created_at'])
    return dict(id=k['sk'],label=k['label'],scopes=[s for s in SCOPES if s in k['scopes']],created_at=k['created_at'],ends_at=k['ends_at'],last_used=k.get('last_used'),state='ended' if ended else 'active',**({'replaced_by':k['replaced_by']} if k.get('replaced_by') else {}))
def kept(uid): return sorted((k for k in many([('apikey',x['sk']) for x in rows('apikeys#'+uid)]) if k and not k.get('revoked_at')),key=lambda k:k['created_at'],reverse=True)
def stored(uid,username,label,scopes,ends_at):
    """A new key, its secret and the writes that save it."""
    kid,secret=fresh_key()
    k=dict(key('apikey',kid),v=1,uid=uid,hash=digest(secret),label=label,scopes=[s for s in SCOPES if s in scopes],created_at=date(),ends_at=ends_at,expires=nanos(ends_at)//10**9+30*86400)
    return k,secret,[('Put',dict(Item=k)),('Put',dict(Item=dict(key('apikeys#'+uid,kid),expires=k['expires']))),('Put',dict(Item=dict(key('keyring',username),uid=uid)))]
def after(seconds): return moment((now()+seconds)*10**9)
def create(user,username,b):
    switched_on()
    label=text(b,'label',40,1)
    check(sum(not k.get('replaced_by') and not over(k) for k in kept(user['id']))<KEYS,f'You can have up to {KEYS} keys. End one first',409)
    limit('keys'+user['id'],30,86400)
    k,secret,ops=stored(user['id'],username,label,b['scopes'],after(b['days']*86400))
    check(together(*ops),'The key was not saved. Try again',409)
    return dict(key=shape(k,user),secret=secret)
def mine(uid,kid):
    k=get('apikey',kid)
    check(k.get('uid')==uid and not k.get('revoked_at'),'Key not found',404)
    return k
def rotate(user,username,kid,b):
    switched_on()
    old=mine(user['id'],kid)
    check(not old.get('replaced_by'),'This key has been exchanged already',409)
    check(shape(old,user)['state']=='active','This key has ended. Make a new one',409)
    limit('keys'+user['id'],30,86400)
    k,secret,ops=stored(user['id'],username,old['label'],old['scopes'],after(b['days']*86400) if b.get('days') else old['ends_at'])
    # The old key goes on for a day, so a program can change over without a break.
    end=min(old['ends_at'],after(86400))
    data={':new':k['sk'],':at':date()} if b.get('now') else {':new':k['sk'],':end':end}
    ops.append(('Update',dict(Key=key('apikey',kid),UpdateExpression='SET replaced_by=:new,'+('revoked_at=:at' if b.get('now') else 'ends_at=:end'),ConditionExpression='attribute_exists(pk) AND attribute_not_exists(replaced_by) AND attribute_not_exists(revoked_at)',ExpressionAttributeValues=data)))
    if b.get('now'): ops.append(('Delete',dict(Key=key('apikeys#'+user['id'],kid))))
    check(together(*ops),'This key has been exchanged already',409)
    return dict(key=shape(k,user),secret=secret)
def revoke(uid,kid):
    mine(uid,kid)
    update('apikey',kid,revoked_at=date(),expires=now()+30*86400)
    delete('apikeys#'+uid,kid)
def revoke_all(username):
    """End the keys of an account that was recovered, because a stranger may have made them."""
    uid=get('keyring',username).get('uid')
    if uid:
        for x in rows('apikeys#'+uid): revoke(uid,x['sk'])

waiting={}
def wait(mark,seconds,why):
    """Remember who has to wait. Their next calls then cost no reading or writing."""
    if len(waiting)>5000: waiting.clear()
    waiting[mark]=(now()+seconds,why)
def held(mark):
    until,why=waiting.get(mark,(0,''))
    if until>now(): raise Failure(429,why,'rate_limited',{'retry-after':str(until-now())})
def enter(header,change):
    """The key, the account and the counted row behind an Authorization header."""
    found=re.fullmatch('bearer +(atlas_([0-9a-f]{12})_[0-9a-f]{64})',header.strip(),re.I)
    wrong=Failure(401,'This key is not valid. Send it as "Authorization: Bearer atlas_…"','key_invalid')
    if not found: raise wrong
    mark,kid=digest(found[1]),found[2]
    held(mark)
    if change: held(mark+'w')
    switched_on()
    k=get('apikey',kid)
    if not hmac.compare_digest(k.get('hash',''),mark): raise wrong
    check(not k.get('revoked_at'),'This key was ended',401,'key_revoked')
    check(not over(k),'This key has expired. Make a new one in the Developer Portal',401,'key_expired')
    user=get('user',k['uid'])
    check(user and user['state']!='banned' and user.get('signed_out',0)<=nanos(k['created_at']),'This account is closed, or was closed after the key was made',403,'account_restricted')
    admit()
    row=count(user['id'],kid,mark,change)
    if k.get('last_used')!=today():
        update('apikey',kid,last_used=today())
        k['last_used']=today()
    check(not change or user['state']=='active','Your account is suspended. You can read, but not post or change anything',403,'account_restricted')
    return k,user,row
def left(row):
    """What remains of the limits, from the row of this hour."""
    at=now()
    minute,hour=MINUTE-int(row.get(f'm{at//60%60:02}',0)),HOUR-int(row['calls'])
    return dict(minute=max(0,min(minute,hour)),hour=max(0,hour))
def told(row):
    """The headers that tell a program when to slow down."""
    at,rest=now(),left(row)
    by_hour=rest['hour']<=rest['minute']
    return {'ratelimit-limit':str(HOUR if by_hour else MINUTE),'ratelimit-remaining':str(rest['minute']),'ratelimit-reset':str(3600-at%3600 if by_hour else 60-at%60)}
def count(uid,kid,mark,change):
    """One conditional write counts the call and holds the limits, also when many copies of the function run."""
    at=now()
    where=('usage#'+uid,moment(at*10**9)[:13])
    names={'#m':f'm{at//60%60:02}','#k':'k'+kid,**({'#w':f'w{at//60%60:02}'} if change else {})}
    rules=['(attribute_not_exists(calls) OR calls<:hour)','(attribute_not_exists(#m) OR #m<:minute)']+(['(attribute_not_exists(#w) OR #w<:writes)'] if change else [])
    data={':one':1,':hour':HOUR,':minute':MINUTE,':t':at+35*86400,**({':writes':WRITES} if change else {})}
    try: return dict(db.update_item(Key=key(*where),UpdateExpression='SET expires=:t ADD calls :one,'+','.join(n+' :one' for n in names),ConditionExpression=' AND '.join(rules),ExpressionAttributeNames=names,ExpressionAttributeValues=data,ReturnValues='ALL_NEW')['Attributes'])
    except Conflict: row=get(*where)
    rest=left(row)
    if not rest['hour']: seconds,why=3600-at%3600,f'Your account can make {HOUR:,} calls an hour'
    elif not rest['minute']: seconds,why=60-at%60,f'Your account can make {MINUTE} calls a minute'
    else: seconds,why,mark=60-at%60,f'Your account can change something {WRITES} times a minute',mark+'w'
    wait(mark,seconds,why)
    held(mark)
def failed(row,kid):
    """Count an answer that was an error."""
    db.update_item(Key=key(row['pk'],row['sk']),UpdateExpression='ADD errors :one,#e :one',ExpressionAttributeNames={'#e':'e'+kid},ExpressionAttributeValues={':one':1})
def usage(uid,days):
    """Calls and errors for each day, newest first."""
    at=[(datetime.datetime.now(datetime.timezone.utc).date()-datetime.timedelta(days=i)).isoformat() for i in range(days)]
    out={d:dict(day=d,calls=0,errors=0,keys={}) for d in at}
    for row in scan('usage#'+uid,days*24,exact=False):
        day=out.get(row['sk'][:10])
        if not day: continue
        for field in ('calls','errors'): day[field]+=int(row.get(field,0))
        for name,n in row.items():
            if not re.fullmatch('[ke][0-9a-f]{12}',name): continue
            day['keys'].setdefault(name[1:],dict(id=name[1:],calls=0,errors=0))['calls' if name[0]=='k' else 'errors']+=int(n)
    return dict(days=[{**x,'keys':sorted(x['keys'].values(),key=lambda k:-k['calls'])} for x in out.values()],limits=LIMITS)
LIMITS=dict(minute=MINUTE,hour=HOUR,writes=WRITES)

def once(uid,about,body,work):
    """Do something once for an Idempotency-Key. The same call within a day gets the first answer again."""
    row='idem#'+uid,digest(about)[:32]
    ask=digest(json.dumps(body,sort_keys=True))
    fresh=dict(ask=ask,expires=now()+86400)
    if not add_once(*row,**fresh):
        old=get(*row)
        if old.get('expires',0)>now():
            check(old['ask']==ask,'This Idempotency-Key was used for something else',409,'idempotency_mismatch')
            check(old.get('answer'),'The first call with this Idempotency-Key has not answered. Look whether it worked before you send it with a new key',409)
            return json.loads(old['answer'])
        put(*row,**fresh)
    try: answer=work()
    except Failure:
        # Nothing was done, so the program may try again.
        delete(*row)
        raise
    update(*row,answer=json.dumps(answer,default=int,ensure_ascii=False))
    return answer
