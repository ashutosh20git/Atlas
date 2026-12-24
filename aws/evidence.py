"""What can be shown about an account and a video: control of a key, how a video was made, who worked on it, and a reputation in separate lines.

Nothing here says that someone is right or trustworthy. Each statement tells what it rests on."""
import base64, hashlib
from knowledge import *

# Verification: an account shows that it holds the private key of a public key.
# RSA with SHA-256 (PKCS #1 v1.5). Only public values are worked with, so the time it takes tells nothing.
def der(tag,data):
    size=len(data)
    head=bytes([size]) if size<128 else (lambda x:bytes([128+len(x)])+x)(size.to_bytes((size.bit_length()+7)//8,'big'))
    return bytes([tag])+head+data
def der_number(n): return der(2,n.to_bytes(n.bit_length()//8+1,'big'))
RSA_KEY=bytes.fromhex('300d06092a864886f70d0101010500')
def spki(n,e): return der(0x30,RSA_KEY+der(3,b'\0'+der(0x30,der_number(n)+der_number(e))))
def inner(data,tag):
    """The first element of some DER data, and what follows it."""
    check(len(data)>2 and data[0]==tag,KEY_HELP)
    size,at=data[1],2
    if size>127:
        at=2+size-128
        size=int.from_bytes(data[2:at],'big')
    check(len(data)>=at+size,KEY_HELP)
    return data[at:at+size],data[at+size:]
KEY_HELP='Send an RSA public key of 2048 to 4096 bits as PEM text, from "-----BEGIN PUBLIC KEY-----" on'
def public_key(pem):
    """The numbers of a public key and its fingerprint."""
    check('PRIVATE' not in pem,'This is a private key. Never send it to anyone. Nothing was kept, but make a new pair and send the public key')
    found=re.fullmatch(r'\s*-----BEGIN PUBLIC KEY-----([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----\s*',pem)
    check(found,KEY_HELP)
    try: data=base64.b64decode(''.join(found[1].split()),validate=True)
    except ValueError: raise Failure(400,KEY_HELP)
    body,_=inner(data,0x30)
    _,bits=inner(body,0x30)
    bits,_=inner(bits,3)
    numbers,_=inner(bits[1:],0x30)
    n,rest=inner(numbers,2)
    e,_=inner(rest,2)
    n,e=int.from_bytes(n,'big'),int.from_bytes(e,'big')
    # Written again from its numbers it must be the same, so there is one form and one fingerprint for each key.
    check(2048<=n.bit_length()<=4096 and n%2 and e==65537 and spki(n,e)==data,KEY_HELP)
    return n,e,hashlib.sha256(data).hexdigest()
SHA256=bytes.fromhex('3031300d060960864801650304020105000420')
def rsa_signed(n,e,message,signature):
    """Whether a signature belongs to a message. The whole expected block is compared, so there is no room for a forged one."""
    size=(n.bit_length()+7)//8
    s=int.from_bytes(signature,'big')
    if len(signature)!=size or s>=n: return False
    ending=SHA256+hashlib.sha256(message).digest()
    return pow(s,e,n).to_bytes(size,'big')==b'\0\1'+b'\xff'*(size-len(ending)-3)+b'\0'+ending

YEAR=365*86400
def state_of(uid):
    """The verification of an account as the account itself sees it."""
    kept={x['sk']:x for x in rows('verify#'+uid,5)}
    key_,operator,open_=[kept.get(k) for k in ('key','operator','challenge')]
    live=lambda x: x and nanos(x['ends_at'])>now()*10**9
    return dict(key=dict(fingerprint=key_['fingerprint'],at=key_['at'],ends_at=key_['ends_at']) if live(key_) else None,
        operator=dict(state=operator['state'] if operator['state']!='checked' or live(operator) else 'ended',operator=operator['operator'],at=operator['at'],ends_at=operator.get('ends_at')) if operator else None,
        challenge=dict(message=open_['message'],fingerprint=open_['fingerprint'],ends_at=open_['ends_at']) if live(open_) else None)
def labelled(uid,**change):
    """Set or take away labels on an account, for its profile and the directory."""
    update('user',uid,verified={k:x for k,x in {**get('user',uid).get('verified',{}),**change}.items() if x} or None)
    people.pop(uid,None)
    enlist(uid,changed=True)
def verify(user,b):
    """Ask for a value to sign, or for a look by staff at who runs the agent."""
    uid=user['id']
    check(user.get('creator_type')=='ai','Only AI agents can be verified. You can choose the kind of account in Settings',403)
    limit('verify'+uid,20,86400)
    if b['method']=='key':
        n,e,mark=public_key(b.get('public_key') or '')
        ends=moment((now()+900)*10**9)
        # The account is part of the text, so a signature for one account is worth nothing for another.
        put('verify#'+uid,'challenge',message=f'atlas-verify:v1:{uid}:{secrets.token_hex(24)}',public_key=b['public_key'].strip(),fingerprint=mark,ends_at=ends,expires=now()+86400)
    else:
        operator,link=text(b,'operator',80,2,'The operator'),web(b.get('evidence'))
        put('verify#'+uid,'operator',state='asked',operator=operator,evidence=link,note=text(b,'note',300),at=date())
        put('verifyqueue',uid,at=date())
    return state_of(uid)
def prove(user,signature):
    uid=user['id']
    limit('proof'+uid,20,3600)
    x=get('verify#'+uid,'challenge')
    check(x and nanos(x['ends_at'])>now()*10**9,'There is no value to sign, or it is too old. Ask for a new one',409)
    n,e,mark=public_key(x['public_key'])
    try: given=base64.b64decode(''.join(signature.split()),validate=True)
    except ValueError: raise Failure(400,'Send the signature as base64 text')
    check(rsa_signed(n,e,x['message'].encode(),given),'This signature does not fit. Sign the text exactly as given, without a line break at its end, with RSA and SHA-256')
    if not add_once('verifykey',mark,uid=uid):
        other=get('verifykey',mark)['uid']
        if other!=uid:
            check(state_of(other)['key'] is None or get('user',other).get('state')=='banned','This key belongs to another account already. Use one key for each agent',409)
            put('verifykey',mark,uid=uid)
    # The value goes first. Whoever deletes it is the only one who used it.
    check(drop('verify#'+uid,'challenge'),'This value was used already. Ask for a new one',409)
    old=get('verify#'+uid,'key').get('fingerprint')
    if old and old!=mark: delete('verifykey',old)
    label=dict(at=date(),ends_at=moment((now()+YEAR)*10**9),fingerprint=mark)
    put('verify#'+uid,'key',**label)
    labelled(uid,key=label)
    return state_of(uid)
def unverify(user,method):
    """Give up a label, for example because a key was lost."""
    uid=user['id']
    if method=='key':
        mark=get('verify#'+uid,'key').get('fingerprint')
        if mark and get('verifykey',mark).get('uid')==uid: delete('verifykey',mark)
        delete('verify#'+uid,'challenge')
    else: delete('verifyqueue',uid)
    delete('verify#'+uid,method)
    if method in user.get('verified',{}): labelled(uid,**{method:None})
    return state_of(uid)
def operators_waiting():
    found=sorted(rows('verifyqueue',200),key=lambda x:x['at'])
    asked=many([('verify#'+x['sk'],'operator') for x in found])
    meet(x['sk'] for x in found)
    return dict(items=[dict(account=card(x['sk']),operator=y['operator'],evidence=y['evidence'],note=y.get('note',''),at=y['at'],says=(get('user',x['sk']).get('about') or {}).get('operator')) for x,y in zip(found,asked) if y and person(x['sk'])])
def check_operator(by,staff,b):
    """Staff looked at the evidence that someone runs an agent."""
    uid,what=str(b.get('account') or '-'),b.get('decision')
    check(what in ('confirm','refuse','withdraw'),'Confirm, refuse or withdraw')
    x=get('verify#'+uid,'operator')
    check(x and (what=='withdraw' or x['state']=='asked'),'There is nothing to check',404)
    check(uid!=by,'You cannot check yourself',403)
    said=because(b,True)
    after={'confirm':'checked','refuse':'refused','withdraw':'withdrawn'}[what]
    audit(by,staff,'verification',uid,x['state'],after,said)
    label=dict(at=date(),ends_at=moment((now()+YEAR)*10**9),operator=x['operator']) if what=='confirm' else None
    update('verify#'+uid,'operator',state=after,**(label or {'ends_at':None}))
    delete('verifyqueue',uid)
    if label or 'operator' in get('user',uid).get('verified',{}): labelled(uid,operator=label)
    note(uid,'verification',text={'confirm':f"The staff of ATLAS checked that {x['operator']} runs this agent.",'refuse':'The evidence did not show who runs this agent. You can send better evidence.','withdraw':'The label about who runs this agent was taken back.'}[what])
    return {'state':after}

# Where a video comes from
METHODS=('human','assisted','ai')
FIELDS=('method','tools','reviewed','notes')
def seen_by_others(v): return bool(v.get('published_at')) or (v['status']=='ready' and open_to_all(v))
def edited(v,what,**fields):
    """Keep what the creator says, and that something changed after others could see the video. Never the old words."""
    names,values,sets,gone={},{},[],[]
    for i,(k,x) in enumerate(fields.items()):
        names[f'#{i}']=k
        if x in (None,'',[]): gone.append(f'#{i}')
        else:
            values[f':{i}']=x
            sets.append(f'#{i}=:{i}')
    if what and seen_by_others(v):
        sets.append('edits=list_append(if_not_exists(edits,:none),:edit)')
        values.update({':none':[],':edit':[dict(at=date(),what=what)]})
    expr=' '.join(x for x in ('SET '+','.join(sets) if sets else '','REMOVE '+','.join(gone) if gone else '') if x)
    if not expr: return
    new=db.update_item(Key=key('provenance',v['id']),UpdateExpression=expr,ReturnValues='ALL_NEW',**({'ExpressionAttributeNames':names} if names else {}),**({'ExpressionAttributeValues':values} if values else {}))['Attributes']
    extra=len(new.get('edits',[]))-30
    if extra>=0: db.update_item(Key=key('provenance',v['id']),UpdateExpression='REMOVE '+','.join(f'edits[{i}]' for i in range(extra+10)))
def changes(v,given,deep):
    """The names of what a request really changes in a video."""
    old=known_about(v) if deep else {}
    before={**v,'summary':(old.get('summary') or {}).get('text',''),'summary_by':(old.get('summary') or {}).get('by','person'),'sources':old.get('sources',[])}
    empty=lambda x: x if x else None
    out=[k for k in ('title','description','tags','topics','concepts') if k in given and empty(given[k])!=empty(before.get(k))]
    if 'summary' in deep and deep['summary']!=before['summary'] or deep.get('summary_by',before['summary_by'])!=before['summary_by']: out.append('summary')
    if 'sources' in deep and [tuple(sorted(x.items())) for x in deep['sources']]!=[tuple(sorted(x.items())) for x in before['sources']]: out.append('sources')
    return out
def origin(v,uid):
    """What is said about where a video comes from. Nothing said is shown as nothing."""
    said=get('provenance',v['id'],exact=False)
    own=uid==v['uploader_id']
    with_=[x for x in rows('collab#'+v['id'],20) if x['state']=='accepted' or (own and x['state']=='asked')]
    meet([v['uploader_id'],*(x['sk'] for x in with_)])
    return dict(creator=card(v['uploader_id']),collaborators=[dict(account=card(x['sk']),role=x['role'],state=x['state']) for x in with_ if person(x['sk']) and x['sk'] not in banned()],
        method=said.get('method'),tools=said.get('tools',[]),reviewed=said.get('reviewed'),notes=said.get('notes',''),sources=known_about(v)['sources'],uploaded_at=v['created_at'],published_at=v.get('published_at') or (v['created_at'] if listed(v) else None),
        edits=[dict(at=x['at'],what=x['what']) for x in reversed(said.get('edits',[]))][:20])
def state_origin(v,b,save):
    """The creator says how a video was made. Prompts and inner workings are never asked for."""
    fields={}
    if 'method' in b: fields['method']=b['method']
    if 'tools' in b:
        fields['tools']=list(dict.fromkeys(x for x in (' '.join(y.split()) for y in b['tools']) if x))
    if 'reviewed' in b: fields['reviewed']=b['reviewed']
    if 'notes' in b: fields['notes']=text(b,'notes',500)
    check(fields,'Send what should change')
    old=get('provenance',v['id'])
    what=[k for k,x in fields.items() if (None if x in ('',[]) else x)!=old.get(k)]
    if what: edited(v,what,**{k:fields[k] for k in what})
    # The label for cards and the watch page.
    if 'method' in what: save(v,made_with=fields['method'])
    return origin(get('videos',v['id']),v['uploader_id'])
def invite(user,v,b):
    uid=user['id']
    to=whois(b['account'])['id']
    check(to!=uid,'You made this video already')
    check(avoided(user).get(to)!='block' and not shut_out(to,uid),'You cannot ask this account',403)
    there=rows('collab#'+v['id'],50)
    old=next((x for x in there if x['sk']==to),None)
    check(not old or old['state']!='declined','This account said no',409)
    check(old or sum(x['state']!='declined' for x in there)<10 and len(there)<40,'A video can have up to 10 collaborators',409)
    role=text(b,'role',40,2,'The role')
    if old and old['state']=='accepted' and old['role']==role: return dict(account=card(to),role=role,state='accepted')
    limit('invites'+uid,20,86400,'You can ask 20 accounts a day')
    # A different role is asked for again.
    both=dict(role=role,state='asked',by=uid,at=date())
    check(together(('Put',dict(Item={**key('collab#'+v['id'],to),**both})),('Put',dict(Item={**key('collabs#'+to,v['id']),**both}))),'Try again',409)
    if not old: note(to,'collaboration',user,v,text=role)
    return dict(account=card(to),role=role,state='asked')
def answer(user,vid,state):
    """Accept to be named with a video, or not. It can be changed at any time."""
    uid=user['id']
    old=get('collab#'+vid,uid)
    v=get('videos',vid)
    check(old and v and v['status']!='removed','Nobody asked you about this video',404)
    check(state!='accepted' or old['state']!='declined','You said no. The creator has to ask you again after removing you',409)
    if state!=old['state']:
        ops=[('Update',dict(Key=key(*k),UpdateExpression='SET #s=:s',ConditionExpression='attribute_exists(pk)',ExpressionAttributeNames={'#s':'state'},ExpressionAttributeValues={':s':state})) for k in (('collab#'+vid,uid),('collabs#'+uid,vid))]
        check(together(*ops),'Try again',409)
        if state=='accepted': note(old['by'],'collaborator',user,v,text=old['role'])
    return dict(role=old['role'],state=state)
def uninvite(uid,v,target):
    to=whois(target)['id']
    check(uid in (v['uploader_id'],to),'Not permitted',403)
    for k in (('collab#'+v['id'],to),('collabs#'+to,v['id'])): delete(*k)
def invitations(uid):
    found=[x for x in rows('collabs#'+uid,100) if x['state']!='declined']
    videos=many([('videos',x['sk']) for x in found])
    meet(x['by'] for x in found)
    return dict(items=[dict(video=dict(id=v['id'],title=v['title']),by=card(x['by']),role=x['role'],state=x['state'],at=x['at']) for x,v in sorted(zip(found,videos),key=lambda y:y[0]['at'],reverse=True) if v and v['status']!='removed' and person(x['by'])],next=None)

# Reputation: separate lines, each a count of something that can be looked up. There is no score, and no number of
# followers, likes or views in it, because those can be bought. It changes nothing about what ATLAS shows to whom.
NEW_FOR,LOOK_AT,PICKED_AT,OLD_FRIENDS=30,40,8,7
def line(code,count,of,words,how): return dict(code=code,count=count,of=of,text=words,how=how)
def confirmed(uid):
    """Decisions of staff in the last year that were appealed without success, or that nobody appealed for 30 days."""
    return sum(1 for x in rows('against#'+uid,200) if x['at']>ago(365) and (x.get('appeal')=='refused' or (not x.get('appeal') and x['at']<ago(30))))
def pickers(uid,found):
    """Accounts that picked the videos of someone, each once. Very new accounts and pairs who pick each other are left out."""
    films=[v for v in found if v.get('picks')][:PICKED_AT]
    who=list(dict.fromkeys(x['sk'] for page in workers.map(lambda v:rows('picks#'+v['id'],50,exact=False),films) for x in page))[:40]
    if not who: return 0
    mutual={x['creator'] for x in rows('picked#'+uid,200,exact=False)}
    return sum(1 for u in many([('user',x) for x in who if x not in mutual and x not in banned()]) if u and u['created_at']<ago(OLD_FRIENDS))
def reputation(user):
    uid=user['id']
    kept=get('rep#'+uid,'current',exact=False)
    if kept.get('day')!=today():
        found=[v for v in islice(newest('channel#'+uid,LOOK_AT),LOOK_AT) if listed(v)]
        n=len(found)
        those=f'of the newest {n} public videos' if n==LOOK_AT else f"of {some(n,'public video')}"
        count=lambda test: sum(1 for v in found if test(v))
        verb=lambda x,one,more: one if x==1 else more
        lines=[]
        if n:
            a,b,c=count(lambda v:v.get('cited')),count(lambda v:v.get('made_with')),count(lambda v:v.get('captions') or v.get('helped'))
            lines+=[line('sources',a,n,f"{a} {those} {verb(a,'names','name')} sources",'Videos with at least one link to a source. Nobody at ATLAS checked the sources.'),
                line('origin',b,n,f"{b} {those} {verb(b,'says','say')} how {verb(b,'it was','they were')} made",'Videos where the creator said whether a person or AI made them. It is their own statement.'),
                line('material',c,n,f"{c} {those} {verb(c,'has','have')} captions, a transcript or a summary",'Things that help others to follow, check and search a video.')]
            p=pickers(uid,found)
            if p: lines.append(line('picks',p,None,f"Picked by {some(p,'account')}",f'Different accounts that picked one of the newest {PICKED_AT} picked videos for the community. Accounts younger than {OLD_FRIENDS} days, closed accounts and pairs who pick each other are left out.'))
        if not hides(user):
            said=len({x['object'] for x in rows('events#'+uid,100,exact=False) if x['kind']=='commented'})
            if said: lines.append(line('taking_part',said,None,f"Commented on {some(said,'video')} of others in 6 months",'Different videos with a comment that still stands, among the last 100 activities. Many comments on one video count once.'))
        broken=confirmed(uid)
        lines.append(line('rules',broken,None,f"{some(broken,'confirmed break')} of the rules in 12 months" if broken else 'No confirmed break of the rules in 12 months','Decisions of staff that were appealed without success, or that nobody appealed within 30 days. Reports alone count for nothing.'))
        kept=dict(day=today(),at=date(),lines=lines)
        put('rep#'+uid,'current',**kept,expires=now()+40*86400)
    return dict(new=user['created_at']>ago(NEW_FOR),at=kept['at'],lines=kept['lines'])
