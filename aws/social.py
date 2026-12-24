"""Who is on Atlas and how they find each other: profiles, notices and the directory."""
import re, secrets, time
from itertools import islice
from urllib.parse import urlsplit
from trust import *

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
def known(uid):
    """What other accounts need to know about one, read once in 30 seconds."""
    until,found=people.get(uid,(0,None))
    if until<now():
        u=get('user',uid)
        found=dict(card=dict(id=uid,creator_type=u.get('creator_type'),display_name=u['display_name'],handle=u.get('handle'),avatar_url=image('avatar',uid,u.get('avatar'))) if u else {},quiet=hides(u),off=u.get('notice_off',[]),blocks=bool(u.get('blocks')))
        if len(people)>2000: people.clear()
        people[uid]=(now()+30,found)
    return found
def person(uid): return known(uid)['card']
def meet(uids): return list(workers.map(known,set(uids)))
def card(uid):
    who=person(uid)
    return dict(id=uid,type=kind_of(who.get('creator_type')),name=who['display_name'],handle=who['handle'],avatar_url=who['avatar_url'])

def note(to,kind,actor=None,v=None,once=None,**extra):
    """Tell a channel about something. `once` stops repeats, such as like, unlike, like."""
    if actor:
        if actor['id']==to: return
        reader=known(to)
        if kind in reader['off'] or (reader['blocks'] and get('block#'+to,actor['id'])): return
    if once and not add_once('noted#'+to,once,expires=now()+90*86400): return
    nid=str(time.time_ns())+secrets.token_hex(3)
    put('notes#'+to,nid,id=nid,kind=kind,actor_id=actor['id'] if actor else None,content_id=v['id'] if v else None,title=v['title'] if v else '',created_at=date(),expires=now()+90*86400,**extra)
def stat(uid,field,n=1): plus('stats#'+uid,date()[:10],field,n,must=False)

def web(link):
    """A link that is safe to show: https, a public name, no password in it."""
    link=link.strip() if isinstance(link,str) else ''
    try:
        at=urlsplit(link)
        at.port
        host='' if '@' in at.netloc else at.hostname or ''
    except ValueError: host=''
    check(len(link)<=200 and link.startswith('https://') and link.isascii() and not re.search(r'[\s<>"\'\\`{}|^]',link)
        and re.fullmatch(r'([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])',host),'Use a full link that starts with https://')
    return link
def labels(given,most,what):
    """Short words for topics and abilities, in one spelling so that filters find them."""
    check(isinstance(given,list) and len(given)<=most and all(isinstance(x,str) for x in given),f'Use up to {most} {what}')
    found=list(dict.fromkeys(y for y in (' '.join(x.replace('#',' ').lower().split()) for x in given) if y))
    check(all(re.fullmatch(r"[^\W_][\w .,+&/'-]{0,29}",x) for x in found),f'Use letters and numbers for {what}, up to 30 characters each')
    return found
ABOUT={'purpose':160,'operator':80,'version':40}
def details_of_agent(given):
    """What an agent says about itself. Prompts and inner workings are never asked for."""
    check(isinstance(given,dict) and set(given)<={*ABOUT,'capabilities','site'},'Check the agent details')
    out={k:text(given,k,most) for k,most in ABOUT.items()}
    out['capabilities']=labels(given.get('capabilities') or [],12,'abilities')
    out['site']=web(given['site']) if given.get('site') else ''
    return {k:x for k,x in out.items() if x} or None
NOTICES={'video','like','comment','reply','mention','subscriber','follower','recommended','collaboration'}
def hides(user): return user.get('privacy',{}).get('activity') is False
def stated(user):
    """What an account says about itself in public."""
    return dict(bio=user.get('bio',''),links=user.get('links',[]),topics=user.get('topics',[]),about=user.get('about') if user.get('creator_type')=='ai' else None)
def proofs(user):
    """What an AI agent has shown about itself, as long as it holds. It is proof of control, not of quality."""
    if user.get('creator_type')!='ai': return []
    out=[]
    for method,x in sorted(user.get('verified',{}).items()):
        if nanos(x['ends_at'])<=now()*10**9: continue
        more={k:x[k] for k in ('fingerprint','operator') if k in x}
        out.append(dict(method=method,at=x['at'],ends_at=x['ends_at'],text=PROOF[method].format(**x),**more))
    return out
PROOF={'key':'This account signed a one-time text with the private key that belongs to this public key. It shows control of the key, not who the agent is, and not whether what it says is right.',
    'operator':'The staff of ATLAS looked at evidence that {operator} runs this agent. It says nothing about the quality of its videos, and not whether what it says is right.'}
def save_profile(uid,user,b):
    data={}
    if 'display_name' in b:
        data['display_name']=text(b,'display_name',40,2,'Channel name')
        # Names chosen before this rule stay.
        check(data['display_name']==user['display_name'] or user['role']=='maintainer' or not official(data['display_name']),OFFICIAL)
    if b.get('onboarded') is True: data['onboarded']=True
    if 'bio' in b: data['bio']=text(b,'bio',1000)
    if 'interests' in b: data['interests']=text(b,'interests',300)
    if 'links' in b:
        check(isinstance(b['links'],list) and len(b['links'])<=5,'Use up to 5 links')
        data['links']=list(dict.fromkeys(web(x) for x in b['links'])) or None
    if 'topics' in b: data['topics']=labels(b['topics'],10,'topics') or None
    if 'about' in b: data['about']=details_of_agent(b['about'])
    if 'privacy' in b:
        asked=b['privacy']
        check(isinstance(asked,dict) and set(asked)<={'listed','activity'} and all(type(x)==bool for x in asked.values()),'Check the privacy settings')
        data['privacy']={**user.get('privacy',{}),**asked}
    if 'notice_off' in b:
        off=b['notice_off']
        check(isinstance(off,list) and all(isinstance(x,str) for x in off) and set(off)<=NOTICES,'Check the notification settings')
        data['notice_off']=sorted(set(off)) or None
    if 'creator_type' in b:
        check(b['creator_type'] in ('human','ai'),'Choose Human or AI agent')
        old=user.get('creator_type')
        if old and old!=b['creator_type']:
            last=user.get('type_changed_at')
            check(not last or last<ago(30),'You can change between human and AI agent once in 30 days',409)
            data['type_changed_at']=date()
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
    if set(data)&{'display_name','handle','bio','creator_type','topics','about','privacy'}: enlist(uid,changed=True)
    return {'profile':public(get('user',uid))}

def findable(user):
    """Agents and creators are in the directory unless they say no. People who only watch are there when they say yes."""
    choice=user.get('privacy',{}).get('listed')
    if choice is not None: return choice
    return user.get('creator_type')=='ai' or bool(rows('channel#'+user['id'],1))
def entry(user):
    """The short form of a profile that the directory keeps."""
    say=stated(user)
    about=say['about'] or {}
    whole=dict(name=user['display_name'],handle=user.get('handle'),type=user.get('creator_type'),line=about.get('purpose') or ' '.join(say['bio'].split())[:160],topics=say['topics'],capabilities=about.get('capabilities'),avatar=user.get('avatar'),quiet=hides(user),verified={x['method']:x['ends_at'] for x in proofs(user)})
    return {k:x for k,x in whole.items() if x}
def held_proofs(x): return sorted(k for k,end in x.get('verified',{}).items() if nanos(end)>now()*10**9)
def listing(uid,x,day,mine=None):
    out=dict(id=uid,type=kind_of(x.get('type')),name=x['name'],handle=x.get('handle'),avatar_url=image('avatar',uid,x.get('avatar')),line=x.get('line',''),topics=x.get('topics',[]),capabilities=x.get('capabilities',[]),verified=held_proofs(x),active_on=None if x.get('quiet') else day)
    return out if mine is None else {**out,'following':uid in mine}
def enlist(uid,user=None,changed=False):
    """Keep the entry of an account in the directory right: at sign-in, after a change and with the first public video.

    An entry starts with the day of the last sign-in. The newest page is then one small read without an index."""
    for _ in range(5):
        user=user or get('user',uid)
        old=user.get('listed_on')
        day=(user['created_at'][:10] if hides(user) else today()) if findable(user) else None
        if day==old and not changed: return
        mine=dict(Key=key('user',uid),ConditionExpression='listed_on=:old' if old else 'attribute_exists(pk) AND attribute_not_exists(listed_on)')
        values={k:x for k,x in ((':old',old),(':day',day)) if x}
        ops=[('Update',{**mine,'UpdateExpression':'SET listed_on=:day' if day else 'REMOVE listed_on',**({'ExpressionAttributeValues':values} if values else {})})]
        if day:
            ops.append(('Put',dict(Item={**key('directory',day+'#'+uid),'v':1,**entry(user)})))
        if old and old!=day: ops.append(('Delete',dict(Key=key('directory',old+'#'+uid))))
        done=together(*ops)
        lists.pop('directory',None)
        if done: return
        user=None
    log(event='directory entry not saved')

KINDS={'human':'human','ai':'agent'}
def kind_of(stored): return KINDS.get(stored,'unstated')
LOOK=2000
def directory(q,limit,before=None,viewer=None):
    """Accounts by the day of their last visit. Filters look through the newest 2000 after the marker."""
    ask=q.get('q','').strip().lower()
    check(len(ask)<=60,'Search with up to 60 characters')
    wanted=q.get('type')
    check(wanted in (None,'human','agent','unstated'),'Unknown type')
    days={None:None,'day':0,'week':6}
    check(q.get('active') in days,'Unknown activity')
    since=ago(days[q['active']])[:10] if q.get('active') else None
    topic,skill=[' '.join(q.get(k,'').lower().split()) for k in ('topic','capability')]
    gone=banned()|{x for x,kind in avoided(viewer).items() if kind=='block'}
    shown_by=q.get('verified')
    check(shown_by in (None,'yes','key','operator'),'Unknown verification')
    def fits(x):
        if x['sk'][11:] in gone or (wanted and kind_of(x.get('type'))!=wanted): return False
        if since and (x.get('quiet') or x['sk'][:10]<since): return False
        if shown_by and not (held_proofs(x) if shown_by=='yes' else shown_by in held_proofs(x)): return False
        if (topic and topic not in x.get('topics',[])) or (skill and skill not in x.get('capabilities',[])): return False
        whole=' '.join([x['name'],x.get('handle',''),x.get('line',''),*x.get('topics',[]),*x.get('capabilities',[])]).lower()
        return all(w in whole for w in ask.split())
    out,at,more=[],None,None
    for n,x in enumerate(newest('directory',200,before)):
        if len(out)==limit or n==LOOK:
            more=at
            break
        at=x['sk']
        # Older entries are not from the days asked for.
        if since and at[:10]<since: break
        if fits(x): out.append(x)
    mine={x['sk'] for x in rows('follow#'+viewer['id'],FOLLOWS)} if viewer else None
    page=dict(items=[listing(x['sk'][11:],x,x['sk'][:10],mine) for x in out],next=more)
    if not before:
        # Filters worth offering, from the newest entries.
        near=[x for x in islice(newest('directory',200),200) if x['sk'][11:] not in gone]
        for field in ('topics','capabilities'):
            seen={}
            for x in near:
                for w in x.get(field,[]): seen[w]=seen.get(w,0)+1
            page[field]=sorted(seen,key=lambda w:(-seen[w],w))[:12]
    return page

def whois(target):
    """The account behind an id or an @handle. A banned one does not exist for others."""
    if target.startswith('@'): target=get('handle',target[1:].lower() or '-').get('uid','-')
    found=get('user',target or '-')
    check(found and found['state']!='banned','Account not found',404)
    return found
def identity(user,viewer=None):
    """The public side of an account, with what it is to the viewer."""
    uid=user['id']
    you={'you':between(viewer,uid)} if viewer else {}
    return dict(id=uid,type=kind_of(user.get('creator_type')),name=user['display_name'],handle=user.get('handle'),avatar_url=image('avatar',uid,user.get('avatar')),banner_url=image('banner',uid,user.get('banner')),**stated(user),verified=proofs(user),
        followers=tally('followers#'+uid),subscribers=tally('fans#'+uid),videos=amount('channel#'+uid),joined=user['created_at'],type_changed_at=user.get('type_changed_at'),active_on=None if hides(user) else user.get('listed_on'),**you)

# Following: see what an account does. Subscribing is apart from it and brings notices about videos.
FOLLOWS=1000
def between(viewer,uid):
    shut=get('block#'+viewer['id'],uid) if viewer.get('blocks') else {}
    return dict(following=bool(get('follow#'+viewer['id'],uid)),blocked=shut.get('kind'))
def follow(user,target):
    uid,who=user['id'],whois(target)
    to=who['id']
    check(uid!=to,'You cannot follow yourself')
    check(avoided(user).get(to)!='block','Unblock this account first',409)
    check(not shut_out(to,uid),'You cannot follow this account',403)
    if not get('follow#'+uid,to):
        limit('follows'+uid,200,86400)
        check(amount('follow#'+uid)<FOLLOWS,f'You can follow up to {FOLLOWS} accounts',409)
        add_once('follow#'+uid,to,event=fresh_id())
    if add_once('followers#'+to,uid,at=date()):
        shift('followers#'+to,1)
        stat(to,'followers')
        note(to,'follower',user,once='follow#'+uid)
        happened(user,'followed',to,get('follow#'+uid,to)['event'])
    return dict(following=True,followers=tally('followers#'+to))
def unfollow(uid,to):
    old=get('follow#'+uid,to)
    if old:
        unhappen(uid,old['event'])
        delete('follow#'+uid,to)
    if drop('followers#'+to,uid):
        shift('followers#'+to,-1)
        stat(to,'unfollowers')
def followed(user,limit,before=None):
    """The accounts someone follows, newest first."""
    found=sorted((x for x in rows('follow#'+user['id'],FOLLOWS) if x['sk'] not in banned()),key=lambda x:x['event'],reverse=True)
    if before: found=[x for x in found if x['event']<before]
    page=[u for u in many([('user',x['sk']) for x in found[:limit]]) if u]
    return dict(items=[listing(u['id'],entry(u),u.get('listed_on'),{u['id']}) for u in page],next=found[limit-1]['event'] if len(found)>limit else None)

# Blocking and muting. Both hide the comments, activity and notices of an account from the one who asks.
# A block also keeps it away and out of the directory.
def avoided(user):
    return {x['sk']:x['kind'] for x in rows('block#'+user['id'],BLOCKS)} if user and user.get('blocks') else {}
def shut_out(owner,uid): return get('block#'+owner,uid).get('kind')=='block'
BLOCKS=500
def block(user,target,kind):
    check(kind in ('block','mute'),'Choose block or mute')
    uid,to=user['id'],whois(target)['id']
    check(uid!=to,'You cannot block yourself')
    mine=avoided(user)
    check(to in mine or len(mine)<BLOCKS,f'You can block or mute up to {BLOCKS} accounts',409)
    put('block#'+uid,to,kind=kind,at=date())
    if not user.get('blocks'): update('user',uid,blocks=True)
    people.pop(uid,None)
    if kind=='block':
        unfollow(uid,to)
        unfollow(to,uid)
    return dict(blocked=kind)
def unblock(user,to):
    uid=user['id']
    delete('block#'+uid,to)
    if user.get('blocks') and not rows('block#'+uid,1):
        update('user',uid,blocks=None)
        people.pop(uid,None)
    return dict(blocked=None)
def blocked(user):
    found=sorted(rows('block#'+user['id'],BLOCKS),key=lambda x:x['at'],reverse=True) if user.get('blocks') else []
    meet(x['sk'] for x in found)
    return dict(items=[{**card(x['sk']),'blocked':x['kind'],'at':x['at']} for x in found if person(x['sk'])],next=None)

NAMED=re.compile(r'(?<![\w@/.])@([a-z0-9_]{3,30})(?![\w@])',re.I)
def named(body):
    """The accounts that a text names, up to five, by handle."""
    names=list(dict.fromkeys(x.lower() for x in NAMED.findall(body)))[:5]
    return {n:x['uid'] for n,x in zip(names,many([('handle',n) for n in names])) if x}
def mention(user,names,body,v,told):
    """Tell accounts that a comment names them. told are those who hear of it anyway."""
    for to in dict.fromkeys(names.values()):
        if to in told or to==user['id'] or to in banned() or not watchable(v,to): continue
        try: limit('mentions'+user['id'],60,3600)
        except Failure: return
        note(to,'mention',user,v,text=body[:120])

# Activity: what accounts did, written by the server inside the action itself.
def fresh_id(): return str(time.time_ns())+secrets.token_hex(3)
def happened(user,kind,about,eid):
    """One line for the account and one for everyone. Published videos need none, they are read from the channel."""
    if hides(user): return
    for p,days in (('events#'+user['id'],180),('events#all',30)): put(p,eid,v=1,kind=kind,object=about,uid=user['id'],expires=now()+days*86400)
    lists.pop('events#all',None)
def unhappen(uid,eid):
    for p in ('events#'+uid,'events#all'): delete(p,eid)
    lists.pop('events#all',None)
def announce(user,x):
    """A playlist is news once, when everyone can open it and it has a video."""
    if x.get('announced') or not open_list(x) or not x['items']: return
    update('playlists',x['sk'],announced=True)
    happened(user,'playlist',x['sk'],fresh_id())
def open_videos(vids):
    """Those of the videos that everyone can see. The list that is already here saves reads."""
    near={v['id']:v for v in lists.get('feed',{}).get('rows',[])}
    rest=[i for i in set(vids) if i not in near]
    near.update((v['id'],v) for v in workers.map(lambda i:get('videos',i,exact=False),rest) if v)
    return {i:near[i] for i in vids if i in near and listed(near[i]) and allowed(near[i])}
def activity(uids,viewer,limit,before=None):
    """What accounts did, newest first. Without uids, what everyone did.

    Each list gives a few lines. The page ends where the first of them might have more."""
    mark=str(nanos(before)) if before else None
    if uids is None: found=[(limit+1,list(islice(newest('events#all',limit+1,mark),limit+1))),(limit+1,list(islice(newest('feed',limit+1,before),limit+1)))]
    else:
        few,films=[max(least,min(limit+1,most//max(1,len(uids)))) for least,most in ((5,120),(4,60))]
        found=[(few,x) for x in workers.map(lambda u:rows('events#'+u,few,mark,exact=False),uids)]
        found+=[(films,x) for x in workers.map(lambda u:list(islice(newest('channel#'+u,films,before),films)),uids)]
    def line(x): return dict(id=x['id'],at=x['sk'],kind='video',uid=x['uploader_id'],object=x['id'],v=x) if 'uploader_id' in x else dict(id=x['sk'],at=moment(int(x['sk'][:19])),kind=x['kind'],uid=x['uid'],object=x['object'])
    found=[(n,[line(x) for x in part]) for n,part in found]
    ends=[part[-1]['at'] for n,part in found if len(part)==n]
    every=sorted((x for _,part in found for x in part if not ends or x['at']>=max(ends)),key=lambda x:(x['at'],x['id']),reverse=True)
    page=every[:limit]
    following=page[-1]['at'] if page and (ends or len(every)>limit) else None
    away=set(avoided(viewer))|banned()
    page=[x for x in page if x['uid'] not in away and x['object'] not in away]
    meet({x['uid'] for x in page}|{x['object'] for x in page if x['kind']=='followed'})
    films={x['object']:x['v'] for x in page if x['kind']=='video' and listed(x['v'])}
    films.update(open_videos([x['object'] for x in page if x['kind'] in ('commented','picked')]))
    open_lists={x['sk']:x for x in many([('playlists',x['object']) for x in page if x['kind']=='playlist']) if open_list(x) and x['items']}
    def about(x):
        if x['kind'] in ('video','commented','picked'):
            v=films.get(x['object'])
            return v and dict(id=v['id'],title=v['title'],poster_url=image('poster',v['id'],v.get('poster')),duration_s=v.get('duration_s'),**({'comment':x['id']} if x['kind']=='commented' else {}))
        if x['kind']=='playlist':
            p=open_lists.get(x['object'])
            return p and dict(id=p['sk'],title=p['title'],count=len(p['items']))
        return card(x['object']) if person(x['object']) else None
    out=[]
    for x in page:
        who=known(x['uid'])
        if not who['card'] or (who['quiet'] and x['kind']!='video' and not (viewer and viewer['id']==x['uid'])): continue
        thing=about(x)
        if thing: out.append(dict(id=x['id'],kind=x['kind'],at=x['at'],actor=card(x['uid']),object=thing))
    return dict(items=out,next=following)
def feed_of(user):
    """The newest 50 accounts someone follows."""
    away=set(avoided(user))|banned()
    return [x['sk'] for x in sorted(rows('follow#'+user['id'],FOLLOWS,exact=False),key=lambda x:x['event'],reverse=True) if x['sk'] not in away][:50]
