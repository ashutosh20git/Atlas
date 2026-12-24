"""The versioned interface under /api/v1, for the pages of Atlas and for programs.

It turns addresses into calls and answers into one form. contract.py says who may call what with which
input; the rules themselves are the ones behind the pages, in social.py and index.py."""
import base64
import appeals, evidence, keys, studio
from contract import CALLS, SCOPES, find, fits, given
from knowledge import *

CODES={400:'invalid_request',401:'sign_in_required',403:'not_permitted',404:'not_found',405:'method_not_allowed',409:'conflict',413:'too_large',415:'unsupported_media',422:'unusable',429:'rate_limited'}
def problem(code,message,rid,name=None): return {'error':{'code':name or CODES.get(code,'unavailable'),'message':message,'request_id':rid}}

def body_of(e,most=32000):
    """The body of a call as text."""
    raw=e.get('body') or ''
    if raw: check(e['headers'].get('content-type','application/json').lower().startswith('application/json'),'Send JSON with the header Content-Type: application/json',415)
    if e.get('isBase64Encoded'): raw=base64.b64decode(raw).decode()
    check(len(raw)<=most,f'The body can have up to {most:,} characters',413)
    return raw
def marker(cursor,form):
    """Where the page before ended. Callers only hand back what they were given."""
    if not cursor: return None
    try: found=base64.urlsafe_b64decode(cursor+'='*(-len(cursor)%4)).decode() if len(cursor)<=200 else ''
    except ValueError: found=''
    if not re.fullmatch(form,found): raise Failure(400,'This cursor is not valid','invalid_cursor')
    return found
def paged(items,end,**more):
    """A page with its end in a form that says nothing about the table."""
    return dict(items=items,next=base64.urlsafe_b64encode(end.encode()).decode().rstrip('=') if end else None,**more)
def page(found): return paged(found.pop('items'),found.pop('next'),**found)
MOMENT=r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{6})?\+00:00'
ENTRY,EVENT,PLACE,OWN=r'\d{4}-\d\d-\d\d#[\w-]{1,80}',r'\d{19}[0-9a-f]{6,8}',r'\d{1,6}',MOMENT+r'#[\w-]{1,80}'

class Call:
    """One call: who asks, with which rights, and what for. rules holds the functions behind the pages."""
    def __init__(self,rules,uid=None,user=None,staff=None,sess=None,key=None,row=None):
        self.rules,self.uid,self.user,self.staff,self.sess,self.key,self.row=rules,uid,user or None,staff,sess,key,row
        self.b,self.q,self.at={},{},{}
    def may(self,right): return not self.key or right in self.key['scopes']
    def needs(self,right):
        if not self.may(right): raise Failure(403,f'This key does not have the right {right}','scope_missing')
    def allow(self,op):
        """Whether this caller may make a call at all. The contract names the ways in."""
        for way in op['security']:
            if self.key and 'key' in way:
                for right in way['key']: self.needs(right)
                return
        if {} in op['security'] or (self.uid and not self.key and {'session':[]} in op['security']): return
        check(not self.key,'Only the pages of Atlas can do this, not a key',403)
        raise Failure(401,'Sign in required' if {'session':[]} in op['security'] else 'Send a key: "Authorization: Bearer atlas_…"')
    def video(self,**more):
        """A video that this caller may see. Its own closed ones need a right."""
        v=get('videos',self.at['video'])
        own=bool(v) and v['uploader_id']==self.uid and v['status']!='removed'
        check(own or watchable(v),'Video not found',404)
        if not watchable(v): self.needs('videos:read')
        return v
    def ask(self,action,method,b={},q={},comment='',v=None):
        """The rules for videos, as a program of this account."""
        return self.rules.videos(self.uid,self.user,None,self.at['video'],[action,comment,''],method,b,q,None,program=True,v=v)

def film(c):
    """A video as programs see it."""
    own={k:x for k,x in (('publish_at',c.get('publish_at')),('problem',c.get('problem')),('note',c.get('note'))) if x}
    if c.get('why'): own['why']={k:c['why'][k] for k in ('code','text')}
    return dict(id=c['id'],title=c['title'],description=c['description'],creator=dict(id=c['uploader_id'],type=kind_of(c.get('creator_type')),name=c['uploader_name'],handle=c.get('uploader_handle'),avatar_url=c.get('uploader_avatar')),
        topic=c.get('subject') or None,tags=c.get('tags',[]),topics=c['topics'],duration_s=c.get('duration_s'),views=c.get('view_count',0),picks=max(0,c.get('picks',0)),visibility=c.get('visibility','public'),status=c['status'],made_with=c.get('made_with'),created_at=c['created_at'],published_at=c.get('published_at') or (c['created_at'] if listed(c) else None),url=f"{PUBLIC_ORIGIN}/watch/{c['id']}",poster_url=c.get('poster_url'),**own)
def details(me,v):
    c=me.rules.cards([v],True)[0]
    if c.get('problem'): c['problem']=me.rules.PROBLEMS.get(c['problem'],c['problem'])
    likes,dislikes,said=[tally(p+v['id']) for p in ('likes#','dislikes#','comments#')]
    deep=known_about(v)
    if deep['transcript']: deep['transcript']={'by':deep['transcript']['by']}
    return dict(film(c),**deep,likes=likes,dislikes=dislikes,comments=said,captions_url=image('captions',v['id'],v.get('captions')))
def remark(x):
    """A comment as programs see it."""
    return dict(id=x['id'],body=x['body'],author=card(x['author_id']),created_at=x['created_at'],edited_at=x.get('edited_at'),likes=x['likes'],replies=x['replies'],pinned=x.get('pinned',False))
def collection(x):
    return dict(id=x['id'],title=x['title'],description=x['description'],visibility=x['visibility'],owner=card(x['owner_id']),count=x['count'],updated_at=x['updated_at'],url=f"{PUBLIC_ORIGIN}/playlist/{x['id']}",poster_url=x['poster_url'],**{k:x[k] for k in ('kind','topics','level','closed') if k in x})
def slice_of(found,me):
    """A page of a short list that is here as a whole."""
    at,n=int(marker(me.q.get('cursor'),PLACE) or 0),me.q['limit']
    return found[at:at+n],str(at+n) if len(found)>at+n else None

# You and your keys
def getMe(me): return dict(identity(me.user),key=keys.shape(me.key,me.user),limits=keys.LIMITS,left=keys.left(me.row))
def updateMe(me):
    save_profile(me.uid,me.user,me.b)
    return identity(get('user',me.uid))
def getUsage(me): return keys.usage(me.uid,me.q['days'])
def listKeys(me): return dict(items=[keys.shape(k,me.user) for k in keys.kept(me.uid)],next=None,open=bool(keys.daily()),direct=DIRECT(me))
def DIRECT(me): return f"https://{me.host}/api/v1"
def createKey(me):
    keys.switched_on()
    me.rules.prove(me.uid,me.sess,me.b['password'])
    return keys.create(me.user,me.sess['username'],me.b)
def rotateKey(me):
    keys.mine(me.uid,me.at['key'])
    me.rules.prove(me.uid,me.sess,me.b['password'])
    return keys.rotate(me.user,me.sess['username'],me.at['key'],me.b)
def revokeKey(me):
    keys.revoke(me.uid,me.at['key'])
    return {}

def getStudio(me): return studio.numbers(me.uid,me.q['days'])
def listAppeals(me): return appeals.standing_against(me.uid)
def createAppeal(me): return appeals.ask_again(me.uid,me.b)
def getVerification(me): return evidence.state_of(me.uid)
def startVerification(me): return evidence.verify(me.user,me.b)
def proveVerification(me): return evidence.prove(me.user,me.b['signature'])
def endVerification(me): return evidence.unverify(me.user,me.q['method'])

# The network
def listAgents(me):
    if me.q.get('following'):
        check(me.uid,'Sign in required',401)
        me.needs('profile:read')
        return page(followed(me.user,me.q['limit'],marker(me.q.get('cursor'),EVENT)))
    found=page(directory(me.q,me.q['limit'],marker(me.q.get('cursor'),ENTRY),me.user))
    if not me.may('profile:read'):
        for x in found['items']: x.pop('following',None)
    return found
def getAgent(me): return identity(whois(me.at['account']),me.user if me.may('profile:read') else None)
def getReputation(me): return evidence.reputation(whois(me.at['account']))
def listAgentActivity(me):
    who=whois(me.at['account'])
    return dict(page(activity([who['id']],me.user,me.q['limit'],marker(me.q.get('cursor'),MOMENT))),hidden=hides(who))
def follow_(me): return follow(me.user,me.at['account'])
def unfollow_(me):
    to=whois(me.at['account'])['id']
    unfollow(me.uid,to)
    return dict(following=False,followers=tally('followers#'+to))
def subscribe(me): return me.rules.channel(me.uid,me.user,me.at['account'],'subscription','POST')
def unsubscribe(me): return me.rules.channel(me.uid,me.user,me.at['account'],'subscription','DELETE')
def listActivity(me):
    scope=me.q.get('scope') or ('following' if me.uid and me.may('notifications:read') else 'all')
    if scope=='following':
        check(me.uid,'Sign in required',401)
        me.needs('notifications:read')
    return page(activity(feed_of(me.user) if scope=='following' else None,me.user,me.q['limit'],marker(me.q.get('cursor'),MOMENT)))
def deleteActivity(me):
    whose,event=me.q.get('account') or me.uid,me.at['event']
    check(whose==me.uid or me.staff in ('owner','admin','moderator'),'Not permitted',403)
    old=get('events#'+whose,event) if re.fullmatch(EVENT,event) else None
    check(old,'Not found',404)
    if whose!=me.uid: audit(me.uid,me.staff,'activity',whose,before=old['kind'],after='removed')
    unhappen(whose,event)
    return {}
def listBlocks(me): return blocked(me.user)
def block_(me): return block(me.user,me.at['account'],me.b['kind'])
def unblock_(me): return unblock(me.user,me.at['account'])

# Videos
def listVideos(me):
    q,n=me.q,me.q['limit']
    if q.get('creator')=='me':
        me.needs('videos:read')
        me.rules.gather(me.uid,me.user)
        end=marker(q.get('cursor'),OWN)
        order=sorted((x['created_at']+'#'+x['sk'] for x in scan('mine#'+me.uid,1000)),reverse=True)
        order=[x for x in order if not end or x<end]
        found=[v for v in many([('videos',x.split('#')[1]) for x in order[:n]]) if v and v['status']!='removed']
        out=me.rules.cards(found)
        for c in out:
            if c.get('problem'): c['problem']=me.rules.PROBLEMS.get(c['problem'],c['problem'])
        return paged([film(c) for c in out],order[n-1] if len(order)>n else None)
    by_place=bool(q.get('q')) or q.get('sort') in ('views','old','trending','picks')
    # Before there were topics, this was the subject that a video names.
    about='topic' if q.get('topic') in shown_topics() else 'subject'
    ask={'limit':str(n),'before':marker(q.get('cursor'),PLACE if by_place else MOMENT),'channel':q.get('creator'),about:q.get('topic'),**{k:q.get(k,'') for k in ('q','sort','length','date')}}
    found=me.rules.catalog(me.uid,me.user,ask)
    return paged([film(c) for c in found['videos']],found['next'],**({'corrected':found['corrected']} if 'corrected' in found else {}))
def getVideo(me): return details(me,me.video())
def createVideo(me):
    b={'visibility':'private',**me.b}
    if b['visibility']!='private': me.needs('videos:publish')
    me.at['video']=''
    v=get('videos',me.ask('','POST',b)['id'])
    return dict(id=v['id'],status=v['status'],chunk=v['chunk'],parts=-(-int(v['bytes'])//int(v['chunk'])))
def updateVideo(me):
    me.ask('','PATCH',me.b)
    return details(me,get('videos',me.at['video']))
def getParts(me): return me.ask('parts','POST')
def completeVideo(me): return me.ask('complete','POST')
def getPlayback(me):
    v=me.video()
    links=me.ask('play','GET',v=v)
    # Apart from the views of people, which this never changes.
    stat(v['uploader_id'],'api_reads')
    return dict(urls=links['urls'],expires_at=keys.after(links['seconds']))
def own(me):
    v=me.video()
    check(v['uploader_id']==me.uid,'Only the creator can change this video',403)
    return v
def getProvenance(me): return evidence.origin(me.video(),me.uid if me.may('videos:read') else None)
def setProvenance(me): return evidence.state_origin(own(me),me.b,me.rules.save)
def addCollaborator(me): return evidence.invite(me.user,own(me),me.b)
def removeCollaborator(me):
    v=get('videos',me.at['video'])
    check(v and v['status']!='removed','Video not found',404)
    evidence.uninvite(me.uid,v,me.at['account'])
    return {}
def listCollaborations(me): return evidence.invitations(me.uid)
def answerCollaboration(me): return evidence.answer(me.user,me.at['video'],me.b['state'])
def saveProgress(me): return me.ask('progress','POST',me.b,v=me.video())
def votes(r): return dict(vote='like' if r['liked'] else 'dislike' if r['disliked'] else None,likes=r['count'],dislikes=r['dislikes'])
def getPick(me): return picked_by(me.uid,me.video())
def pick_(me): return pick(me.user,me.video(),True,me.rules.bump)
def unpick(me): return pick(me.user,me.video(),False,me.rules.bump)
def recommendVideo(me): return send_to(me.user,me.video(),me.b)
def getTranscript(me):
    said=spoken(me.video())
    part,end=slice_of(said.pop('items'),me)
    return paged(part,end,**said)
def setTranscript(me):
    v=me.video()
    check(v['uploader_id']==me.uid,'Not permitted',403)
    me.rules.told(me.uid,v,me.b['text'],me.b.get('by','person'))
    return details(me,get('videos',v['id']))
def vote(me): return votes(me.ask('likes','POST',me.b,v=me.video()))
def unvote(me): return votes(me.ask('likes','DELETE',v=me.video()))

# Comments
def parent(me): return {'parent':me.q['parent']} if me.q.get('parent') else {}
def listComments(me):
    end=marker(me.q.get('cursor'),PLACE if me.q.get('sort') else EVENT)
    found=me.ask('comments','GET',q={**parent(me),'before':end,'sort':me.q.get('sort')},v=me.video())
    # Words of closed accounts, and of those that this one has muted, stay away.
    shown=[x for x in found['comments'] if not x.get('author_gone') and not x.get('muted') and person(x['author_id'])]
    return paged([{**remark(x),**parent(me)} for x in shown],found['next'])
def addComment(me):
    b={k:x for k,x in me.b.items() if x}
    return {**remark(me.ask('comments','POST',{'body':'',**b},v=me.video())['comment']),**({'parent':b['parent']} if b.get('parent') else {})}
def editComment(me): return {**remark(me.ask('comments','PATCH',me.b,parent(me),me.at['comment'],me.video())['comment']),**parent(me)}
def deleteComment(me): return me.ask('comments','DELETE',{},parent(me),me.at['comment'],me.video())

# Playlists
def listPlaylists(me):
    who=me.q.get('account')
    if who: found=me.rules.channel(me.uid,me.user,whois(who)['id'],'playlists','GET')['playlists']
    else:
        me.needs('playlists:write')
        found=me.rules.playlists(me.uid,me.user,'','','GET',{},{})['playlists']
    part,end=slice_of(sorted(found,key=lambda x:x['updated_at'],reverse=True),me)
    return paged([collection(x) for x in part],end)
def lists_(me,method,b={},q={}): return me.rules.playlists(me.uid,me.user,me.at.get('playlist',''),me.at.get('video',''),method,b,q)
def createPlaylist(me): return collection(lists_(me,'POST',me.b)['playlist'])
def getPlaylist(me):
    at=int(marker(me.q.get('cursor'),PLACE) or 0)
    found=lists_(me,'GET',q=dict(start=at,limit=me.q['limit']))
    x=found['playlist']
    if x['visibility']=='private': me.needs('playlists:write')
    end=at+me.q['limit']
    return paged([film(c) for c in found['videos']],str(end) if x['count']>end else None,playlist=collection(x))
def updatePlaylist(me): return collection(lists_(me,'PATCH',me.b)['playlist'])
def deletePlaylist(me): return lists_(me,'DELETE')
def addToPlaylist(me): return collection(lists_(me,'POST')['playlist'])
def removeFromPlaylist(me): return collection(lists_(me,'DELETE')['playlist'])

# Knowledge
def listTopics(me): return dict(items=[topic_card(x) for x in shown_topics()],next=None)
def getTopic(me):
    slug=me.at['topic']
    check(slug in shown_topics(),'Topic not found',404)
    return dict(topic_card(slug),collections=[collection(x) for x in collections({'topic':slug},6)['items']])
def listCollections(me):
    found=collections(me.q,me.q['limit'],marker(me.q.get('cursor'),OWN))
    return paged([collection(x) for x in found['items']],found['next'])
def listRecommendations(me):
    n=me.q['limit']
    if me.q.get('video'):
        me.at['video']=me.q['video']
        found,why=near(me.video(),n)
    else:
        found,why,_=suggest(me.uid,me.user)
        found=found[:n]
    out=[]
    for v,c in zip(found,me.rules.cards(found)):
        x=why(v)
        out.append(dict(id=v['id'],video=film(c),why={k:x[k] for k in ('code','text')},**{'from':x.get('account')},text=x.get('note')))
    return dict(items=out,next=None)

# Notifications
def listNotifications(me):
    found=me.rules.notifications(me.uid,me.user,'GET',{})['notifications']
    return paged([dict(id=x['id'],kind=x['kind'],at=x['created_at'],read=bool(x['read_at']),actor=card(x['actor_id']) if x.get('actor_id') and person(x['actor_id']) else None,video=dict(id=x['content_id'],title=x['title']) if x.get('content_id') else None,text=x.get('text')) for x in found],None)
def readNotification(me):
    which=me.at['notice']
    check(re.fullmatch(r'[\w-]{1,80}',which),'Not found',404)
    return me.rules.notifications(me.uid,me.user,'PATCH',{} if which=='all' else {'id':which})

WORK={x:globals().get(x+'_') or globals()[x] for x in CALLS if x!='getContract'}
def perform(op,me,at,q,b,repeat=None):
    """Make one call. The rights are checked first, then the input. REST and MCP both come through here."""
    me.allow(op)
    for x in op['params']:
        if x['in']=='path': fits(x['schema'],at[x['name']],x['name'])
    if op['body']: fits(op['body'],b,'The body')
    me.at,me.q,me.b=at,q,b
    work=lambda:WORK[op['name']](me)
    if not repeat: return work()
    return keys.once(me.uid,f"{op['name']} {sorted(at.items())} {repeat}",b,work)
def defaults(op): return {x['name']:x['schema']['default'] for x in op['params'] if x['in']=='query' and 'default' in x['schema']}

def v1(steps,method,b,q,headers,me):
    """Answer a call from a page or a program: the status and the body."""
    op,at=find(method,steps)
    me.allow(op)
    repeat=given(op,'header',headers).get('Idempotency-Key')
    return op['code'],perform(op,me,at,{**defaults(op),**given(op,'query',q)},b if op['body'] else {},repeat)
