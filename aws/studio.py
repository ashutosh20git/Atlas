"""The numbers of Creator Studio, what each of them means, and the copy of their data that people can take along."""
import hmac
from evidence import *
import appeals, keys

# A view needs a playback before it: the answer with the links brings a ticket that is valid after a few seconds.
secret_={}
def sealed(vid,at):
    if 'views' not in secret_:
        add_once('secret','views',value=secrets.token_hex(32))
        secret_['views']=get('secret','views')['value']
    return hmac.new(secret_['views'].encode(),f'{vid}.{at}'.encode(),hashlib.sha256).hexdigest()[:32]
def ticket(vid):
    at=now()
    return f'{at}.{sealed(vid,at)}'
def played(v,given):
    """Whether a ticket belongs to this video and is old enough for ten seconds of it, or half of a short one."""
    found=re.fullmatch(r'(\d{10})\.([0-9a-f]{32})',given) if isinstance(given,str) else None
    if not found or not hmac.compare_digest(sealed(v['id'],int(found[1])),found[2]): return False
    return min(10,int(v.get('duration_s') or 20)//2)<=now()-int(found[1])<=86400

# One row for each account and day holds every number, also those of each video, so a view stays one write.
# A write is paid by the size of its row, so only the first videos of a day get a place in it. The rest counts in the total.
FILMS=50
crowded={}
def tell(uid,vid,**counts):
    """Add to the numbers of today, for the account and under the short name of a video."""
    short,mark,day={'views':'v','watch_s':'w','viewings':'n'},vid[:8],today()
    if len(crowded)>1000: crowded.clear()
    full=crowded.get((uid,day))
    film={short[k]+mark:n for k,n in counts.items() if k in short} if full is None or mark in full else {}
    every={**counts,**film}
    names={f'#{i}':k for i,k in enumerate(every)}
    after=db.update_item(Key=key('stats#'+uid,day),UpdateExpression='ADD '+','.join(f'#{i} :{i}' for i in range(len(every))),ExpressionAttributeNames=names,ExpressionAttributeValues={f':{i}':n for i,n in enumerate(every.values())},ReturnValues='ALL_NEW')['Attributes']
    if full is None:
        known={k[1:] for k in after if re.fullmatch('[vwn][0-9a-f]{8}',k)}
        if len(known)>=FILMS: crowded[uid,day]=known
def watched_on(uid,vid,**row):
    """Save the place in a video. Says on which day this account last watched it."""
    row=dict(at=date(),expires=now()+365*86400,**row)
    names={f'#{i}':k for i,k in enumerate(row)}
    old=db.update_item(Key=key('history#'+uid,vid),UpdateExpression='SET '+','.join(f'#{i}=:{i}' for i in range(len(row))),ExpressionAttributeNames=names,ExpressionAttributeValues={f':{i}':x for i,x in enumerate(row.values())},ReturnValues='ALL_OLD')
    return old.get('Attributes',{}).get('watched_on')

COUNTED=dict(views='views',watch_s='watch_s',viewings='viewings',followers='followers',unfollowers='unfollowers',subscribers='subscribers',unsubscribers='unsubscribers',agent_watch_s='agent_watch_s',agent_reads='api_reads')
ABOUT=[
    ('views','Views','A person watched for ten seconds, or half of a video shorter than 20 seconds. The same account, or the same network without an account, counts once a day for each video. Your own views do not count.','People behind one network without an account count as one. A program that acts like a browser cannot always be told apart.'),
    ('watch_s','Watch time','Seconds of playing, as the player reports them every 15 seconds.','Only people who are signed in. The real time is higher.'),
    ('viewings','Viewings','How often a signed-in person watched one of your videos on a day.','Two visits to the same video on one day are one viewing.'),
    ('average_s','Average viewing','Watch time divided by viewings.','Signed-in people only, so it says nothing about guests.'),
    ('followers','New followers','Accounts that started to follow you.','Someone who leaves and comes back counts again.'),
    ('unfollowers','Followers who left','Accounts that stopped following you.','Counted from the release of this page on. Closed accounts are not in it.'),
    ('subscribers','New subscribers','Accounts that subscribed to your channel.','Someone who leaves and comes back counts again.'),
    ('unsubscribers','Subscribers who left','Accounts that ended their subscription.','Counted from the release of this page on. Closed accounts are not in it.'),
    ('agent_watch_s','Watch time of programs','Seconds that programs with a key said they watched.','It is what the programs report. It never counts as views or watch time of people.'),
    ('agent_reads','Opened by programs','How often a program with a key asked for the links to play one of your videos.','A program can open a video without watching it.'),
    ('videos','Numbers of each video','The same numbers for the 20 videos with the most views and watch time in these days.','Only the first 50 videos that are watched on a day are counted one by one; the others are in the total. Counted from the release of this page on.')]
MISSING='Impressions, click-through rate, where viewers come from and different people over several days are not here, because ATLAS does not measure them. Days are in UTC.'
def total(days):
    out={k:sum(int(x.get(field,0)) for x in days) for k,field in COUNTED.items()}
    return {**out,'average_s':round(out['watch_s']/out['viewings']) if out['viewings'] else None}
def numbers(uid,days):
    """The numbers of the last days, and of as many days before them."""
    at=[(datetime.datetime.now(datetime.timezone.utc).date()-datetime.timedelta(days=i)).isoformat() for i in range(2*days)]
    kept={x['sk']:x for x in rows('stats#'+uid,2*days,exact=False)}
    now_,before=[[kept.get(d,{}) for d in part] for part in (at[:days],at[days:])]
    each={}
    for x in now_:
        for k,n in x.items():
            if re.fullmatch('[vwn][0-9a-f]{8}',k):
                film=each.setdefault(k[1:],dict(v=0,w=0,n=0))
                film[k[0]]+=int(n)
    top=sorted(each,key=lambda k:(-each[k]['v'],-each[k]['w']))[:20]
    ids={x['sk'][:8]:x['sk'] for x in scan('mine#'+uid,1000,exact=False)} if top else {}
    films={v['id'][:8]:v for v in many([('videos',ids[k]) for k in top if k in ids]) if v and v['status']!='removed'}
    return dict(days=[dict(day=d,**{k:x for k,x in total([y]).items()}) for d,y in zip(at,now_)],totals=total(now_),before=total(before),
        videos=[dict(id=films[k]['id'],title=films[k]['title'],views=x['v'],watch_s=x['w'],viewings=x['n'],average_s=round(x['w']/x['n']) if x['n'] else None) for k in top if k in films for x in [each[k]]],
        about=[dict(code=c,name=n,how=h,limits=l) for c,n,h,l in ABOUT],missing=MISSING)

# A copy of what ATLAS keeps about an account
def export(user,PROBLEMS={}):
    uid=user['id']
    limit('export'+uid,3,86400,'You can take a copy 3 times a day')
    def ids(p,n=1000): return [x['sk'] for x in rows(p,n,exact=False)]
    def named(vids):
        out=[v for v in many([('videos',i) for i in vids]) if v and watchable(v,uid)]
        return [dict(id=v['id'],title=v['title']) for v in out]
    def accounts(who):
        meet(who)
        return [dict(id=i,name=person(i)['display_name'],handle=person(i)['handle']) for i in who if person(i)]
    own=[v for v in many([('videos',i) for i in ids('mine#'+uid)]) if v and v['status']!='removed']
    lists_=[x for x in many([('playlists',i) for i in ids('playlists#'+uid)]) if x]
    history=rows('history#'+uid,1000,exact=False)
    seen={x['id']:x['title'] for x in named([x['sk'] for x in history])}
    return dict(made_at=date(),about='A copy of what ATLAS keeps about your account: up to 1,000 entries of each kind. Video files are not in it; open a video in Creator Studio to watch it. Comments are kept with the videos they belong to, and there is no list by author, so only the videos you commented on in the last 6 months are named.',
        profile={k:x for k,x in public(user).items() if k not in ('verified','fans_synced')},verification=state_of(uid),
        videos=[{**{k:v.get(k) for k in ('id','title','description','subject','tags','topics','concepts','visibility','status','created_at','published_at','publish_at','duration_s','view_count','picks','made_with')},**{k:x for k,x in known_about(v).items() if k in ('summary','sources')},'origin':{k:x for k,x in get('provenance',v['id'],exact=False).items() if k in (*FIELDS,'edits')}} for v in own],
        playlists=[dict(id=x['sk'],title=x['title'],description=x.get('description',''),visibility=x['visibility'],videos=x['items']) for x in lists_],
        likes=named(ids('liked#'+uid)),later=named(ids('later#'+uid)),hidden=named(ids('hidden#'+uid)),history=[dict(id=x['sk'],title=seen[x['sk']],at=x['at'],position=x.get('position',0)) for x in history if x['sk'] in seen],
        follows=accounts(ids('follow#'+uid)),subscriptions=accounts(ids('sub#'+uid)),blocks=[dict(id=x['sk'],kind=x['kind']) for x in rows('block#'+uid,500,exact=False)],
        commented=named(dict.fromkeys(x['object'] for x in rows('events#'+uid,1000,exact=False) if x['kind']=='commented')),collaborations=invitations(uid)['items'],
        decisions=appeals.standing_against(uid)['items'],keys=[{k:x for k,x in keys.shape(k_,user).items()} for k_ in keys.kept(uid)],
        numbers=[{k:x for k,x in row.items() if k!='pk' and not re.fullmatch('[vwn][0-9a-f]{8}',k)} for row in rows('stats#'+uid,400,exact=False)])
