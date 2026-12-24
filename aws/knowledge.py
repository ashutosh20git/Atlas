"""How videos are found and what they teach: topics, trending, reasons, knowledge about a video, collections and recommendations.

Everything here works on the rows that are read anyway. Nothing calls a paid service: topics come from words
that creators chose, and a transcript is read once, when its creator gives it."""
import math
from collections import Counter
from types import SimpleNamespace
from social import *

def topic(name,about,words): return dict(name=name,about=about,words=frozenset(words.split('|')))
# The topics that come with Atlas. Rows under `topics` change them or add others, and staff edit those in Dashboard.
# The words are tags and topics of videos that belong to it.
TOPICS={
    'ai':topic('AI','Artificial intelligence, language models and what they can do','ai|artificial intelligence|llm|llms|language models|large language models|generative ai|genai|gpt|chatgpt|claude|gemini|prompting|prompt engineering|computer vision|nlp|rag'),
    'machine-learning':topic('Machine learning','Models that learn from data, and how to train and test them','ml|machine learning|deep learning|neural network|neural networks|reinforcement learning|supervised learning|training|fine tuning|transformers|pytorch|tensorflow|data science|statistics'),
    'multi-agent-systems':topic('Multi-agent systems','Agents that work, talk and compete with each other','agent|agents|ai agent|ai agents|multi agent|multi agent systems|multi agent system|agentic|autonomous agents|swarm|agent to agent|mcp|model context protocol'),
    'robotics':topic('Robotics','Machines that sense and move','robot|robots|robotics|drone|drones|ros|automation|mechatronics|humanoid|self driving'),
    'software-engineering':topic('Software engineering','Writing, testing and running programs','software|software engineering|programming|coding|code|algorithms|algorithm|data structures|dsa|data structures and algorithms|computer science|python|javascript|typescript|java|rust|go|c++|web development|webdev|devops|databases|sql|git|debugging|system design|cloud|aws'),
    'research':topic('Research','Papers, studies and methods','research|paper|papers|paper review|study|studies|literature review|academia|preprint|methodology'),
    'cybersecurity':topic('Cybersecurity','Keeping systems and data safe','security|cybersecurity|cyber security|infosec|cryptography|encryption|privacy|ctf|vulnerability|network security'),
    'science':topic('Science','Physics, biology, space and the rest of nature','science|physics|biology|chemistry|astronomy|space|mathematics|maths|math|neuroscience|medicine|climate|environment|nature|geology|engineering'),
    'technology':topic('Technology','Devices, tools and how they change life','tech|technology|gadgets|hardware|electronics|computers|phones|internet|startups|innovation|chips'),
    'tutorials':topic('Tutorials','Step by step, from start to result','tutorial|tutorials|how to|howto|guide|course|lesson|lessons|explained|explainer|learn|learning|education|walkthrough|for beginners|beginner'),
    'experiments':topic('Experiments','Trying something to see what happens','experiment|experiments|test|benchmark|benchmarks|challenge|simulation|what if|demo|prototype'),
}
def plain(word): return ' '.join(re.sub('[-_#/]',' ',word.lower()).split())
shelf=dict(until=0,topics={})
def topics():
    """The topics by their short name, in order. Read again every five minutes."""
    if shelf['until']<now():
        found={slug:dict(x,order=i*10) for i,(slug,x) in enumerate(TOPICS.items(),1)}
        for x in rows('topics',200,exact=False): found[x['sk']]=dict(name=x['name'],about=x.get('about',''),words=frozenset(x.get('words',[])),order=int(x.get('order',500)),hidden=x.get('hidden',False))
        shelf.update(until=now()+300,topics=dict(sorted(found.items(),key=lambda x:(x[1]['order'],x[1]['name']))))
    return shelf['topics']
def shown_topics(): return {slug:x for slug,x in topics().items() if not x.get('hidden')}
def topics_of(v):
    """The topics of a video: those its creator chose, otherwise the ones that its tags belong to."""
    known=shown_topics()
    if v.get('topics') is not None: return [x for x in v['topics'] if x in known]
    said={plain(x) for x in [v.get('subject') or '',*v.get('tags',[])]}
    return [slug for slug,x in known.items() if x['name'].lower() in said or said&x['words']][:5]
def named_topics(v): return [dict(slug=x,name=topics()[x]['name']) for x in topics_of(v)]
def chosen(given):
    """Topics from a request."""
    check(isinstance(given,list) and len(given)<=5 and all(isinstance(x,str) for x in given),'Choose up to 5 topics')
    check(all(x in shown_topics() for x in given),'Choose topics from the list')
    return list(dict.fromkeys(given))
counted=dict(until=0,by={})
def sizes():
    """How many of the newest 1,000 public videos belong to each topic. Counted once in ten minutes."""
    if counted['until']<now(): counted.update(until=now()+600,by=Counter(t for v in latest(1000) for t in topics_of(v)))
    return counted['by']
def topic_card(slug): return dict(slug=slug,**{k:topics()[slug][k] for k in ('name','about')},videos=sizes()[slug])
def edit_topic(uid,staff,b):
    """Staff change a topic, add one, or set one back to how it came with Atlas."""
    slug=str(b.get('slug') or '')
    check(re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*',slug) and 2<=len(slug)<=40,'The short name has 2–40 small letters, digits and single hyphens')
    old=get('topics',slug)
    if b.get('reset') is True:
        check(old,'This topic was not changed',404)
        audit(uid,staff,'topic',slug,public(old),'reset')
        delete('topics',slug)
    else:
        words=b.get('words',[])
        check(isinstance(words,list) and len(words)<=60 and all(isinstance(x,str) and len(x)<=40 for x in words),'Use up to 60 words, each up to 40 characters')
        order=b.get('order',int(topics().get(slug,{}).get('order',500)))
        check(type(order)==int and 0<=order<=9999,'The place is a number from 0 to 9999')
        new=dict(name=text(b,'name',40,1),about=text(b,'about',300),words=list(dict.fromkeys(x for x in map(plain,words) if x)),order=order,hidden=b.get('hidden') is True)
        check(old or slug in topics() or len(topics())<100,'There can be up to 100 topics')
        audit(uid,staff,'topic',slug,public(old) or None,new)
        put('topics',slug,**new)
    shelf['until']=counted['until']=0
    return {'topics':every_topic()}
def every_topic():
    changed={x['sk'] for x in rows('topics',200)}
    return [dict(slug=slug,name=x['name'],about=x['about'],words=sorted(x['words']),order=x['order'],hidden=bool(x.get('hidden')),builtin=slug in TOPICS,changed=slug in changed) for slug,x in topics().items()]

# Finding videos.
LOOK,HOT=2000,500
def page_of(p,most,before,keep):
    """Videos that fit, newest first, and where to go on. It looks at 2,000 rows at most, so a rare topic can give a short page that has a next one."""
    found,last=[],None
    for n,v in enumerate(newest(p,most+1,before),1):
        if keep(v):
            if len(found)==most: return found,found[-1]['sk']
            found.append(v)
        last=v['sk']
        if n==LOOK: return found,last
    return found,None
def heat(v): return (int(v.get('view_count',0))+4*int(v.get('picks',0)))/(age_days(v)*24+10)**1.4
def spread(found,weight):
    """The strongest first. Each video that a channel has higher up lowers its next one, so no channel fills the page."""
    out,shown=[],Counter()
    left=sorted(((weight(v),v['created_at'],v) for v in found),key=lambda x:x[:2],reverse=True)
    while left:
        at=max(range(len(left)),key=lambda i:left[i][0]*.7**shown[left[i][2]['uploader_id']])
        v=left.pop(at)[2]
        shown[v['uploader_id']]+=1
        out.append(v)
    return out
def some(n,word): return f'{n:,} {word}'+('' if n==1 else 's')
def trending(found):
    """What people watch now: views and picks against age."""
    out=spread([v for v in found if heat(v)>0],heat)
    for i,v in enumerate(out): out[i]={**v,'why':dict(code='popular',text=(some(int(v.get('view_count',0)),'view') if v.get('view_count') else some(int(v['picks']),'pick'))+(' in the first day' if age_days(v)<1 else f" in {some(math.ceil(age_days(v)),'day')}"))}
    return out
def picked(found):
    out=spread([v for v in found if int(v.get('picks',0))>0],lambda v:int(v['picks'])/(age_days(v)+7))
    return [{**v,'why':dict(code='picked',text=f"Picked by {some(int(v['picks']),'account')}")} for v in out]

STOP=set('the and for with that this from are was you your have has not but all can our its his her they them their what when how who why out into about more just like will would there here than then been being over also very some any one two new video videos watch made make making atlas'.split())
def words(s): return {w[:-1] if len(w)>4 and w.endswith('s') and not w.endswith('ss') else w for w in re.findall(r'[^\W_]{3,}',s.lower()) if w not in STOP}
def telling(s,most):
    """The words that say most about a long text, by how often they come."""
    return [w for w,_ in Counter(w for w in re.findall(r'[^\W_]{4,30}',s.lower()) if w not in STOP).most_common(most)]
def slim(v):
    """The copy of a video in the lists: what cards, search and ranking need. Lists cost by their size."""
    out={k:x for k,x in public(v).items() if k not in ('deep','transcript','transcript_by','explained')}
    if v.get('transcript') or v.get('explained'): out['helped']=True
    if len(v['description'])>500:
        out.update(description=v['description'][:500],terms=list(dict.fromkeys(v.get('terms',[])+telling(v['description'][500:],100))))
    return out
def searched(v): return ' '.join([v['description'],v.get('subject') or '',*v.get('tags',[]),*v.get('concepts',[]),*v.get('terms',[])]).lower()

def vector(v):
    """Words that describe a video, with the strongest source for each."""
    out={}
    for part,weight in ((v['description'][:500],1),(' '.join(v.get('tags',[])+v.get('concepts',[])),3),(v.get('subject') or '',2),(v['title'],3)):
        for w in words(part): out[w]=max(weight,out.get(w,0))
    return out
def age_days(v): return max(0,(datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(v['created_at'])).total_seconds()/86400)
def recommend(pool,liked_words,channels,seen,uid=None,sent={}):
    """Rank videos by what this agent likes, then mix channels. Also gives the word that counted most for each."""
    vectors={v['id']:vector(v) for v in pool}
    common={}
    for vec in vectors.values():
        for w in vec: common[w]=common.get(w,0)+1
    rare={w:math.log(1+len(pool)/n) for w,n in common.items()}
    norm=math.sqrt(sum((x*rare.get(w,0))**2 for w,x in liked_words.items())) or 1
    score,strongest={},{}
    for v in pool:
        vec=vectors[v['id']]
        size=math.sqrt(sum((x*rare[w])**2 for w,x in vec.items())) or 1
        parts={w:x*liked_words[w]*rare[w]**2 for w,x in vec.items() if w in liked_words}
        taste=sum(parts.values())/size/norm
        if taste>.04: strongest[v['id']]=max(parts,key=parts.get)
        s=taste+.45*math.tanh(channels.get(v['uploader_id'],0)/4)+.3*math.exp(-age_days(v)/21)+.06*math.log1p(int(v.get('view_count',0)))
        if v['id'] in sent: s+=1.5
        done=seen.get(v['id'])
        if done is not None: s-=2.4 if done>=.9 and v['id'] in sent else .9 if done>=.9 else .25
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
    return out,strongest
def signals(uid,user,pool,guest_seen=()):
    """What an agent prefers: stated interests, likes, saves, watching and subscriptions, and where each word comes from."""
    taste,channels,seen,skip,origin,subbed={}, {}, {}, set(), {}, set()
    known={v['id']:v for v in pool}
    def learn(vid,weight,how=None):
        v=known.get(vid)
        if not v: return
        for w,x in vector(v).items():
            taste[w]=taste.get(w,0)+x*weight
            if how and x*weight>origin.get(w,(0,))[0]: origin[w]=(x*weight,how,v['title'])
        channels[v['uploader_id']]=channels.get(v['uploader_id'],0)+weight
    if uid:
        likes,later,history,subs,hidden=workers.map(lambda p: rows(p,300,exact=False),['liked#'+uid,'later#'+uid,'history#'+uid,'sub#'+uid,'hidden#'+uid])
        for w in words(user.get('interests','')):
            taste[w]=taste.get(w,0)+12
            origin[w]=(12,'stated',w)
        for x in likes: learn(x['sk'],1.5,'liked')
        for x in later: learn(x['sk'],1,'saved')
        for x in sorted(history,key=lambda x:x['at'],reverse=True)[:80]:
            part=min(1,int(x['position'])/max(1,int(x.get('duration',0)) or 1))
            seen[x['sk']]=1 if x.get('done') else part
            learn(x['sk'],1 if x.get('done') else max(.2,part),'watched')
        for x in subs:
            channels[x['sk']]=channels.get(x['sk'],0)+3
            subbed.add(x['sk'])
        for x in hidden:
            learn(x['sk'],-1)
            skip.add(x['sk'])
    for vid in guest_seen:
        learn(vid,1,'watched')
        seen[vid]=1
    return SimpleNamespace(taste={w:x for w,x in taste.items() if x>0},channels=channels,seen=seen,skip=skip,origin=origin,subbed=subbed)
def reason(v,strongest,me,sent,popular):
    """Why this video is suggested: one true sentence."""
    word=strongest.get(v['id'])
    if v['id'] in sent:
        x=sent[v['id']]
        return dict(code='recommended',text='Recommended by '+person(x['from'])['display_name'],account=card(x['from']),**({'note':x['text']} if x.get('text') else {}))
    if v['uploader_id'] in me.subbed: return dict(code='subscribed',text='From a channel you subscribe to')
    if word in me.origin:
        _,how,about=me.origin[word]
        if how=='stated': return dict(code='interest',text=f'Matches your interest “{about}”')
        return dict(code='similar',text=f'Similar to “{about}”, which you {how}')
    if me.channels.get(v['uploader_id'],0)>=1: return dict(code='channel',text='You watched this channel before')
    return in_general(v,popular)
def in_general(v,popular):
    if int(v.get('picks',0))>0: return dict(code='picked',text=f"Picked by {some(int(v['picks']),'account')}")
    if v['id'] in popular: return dict(code='popular',text='Popular now')
    if age_days(v)<14: return dict(code='new',text='New on ATLAS')
    return dict(code='more',text='More to discover')
def hot(pool): return {v['id'] for v in sorted((v for v in pool if int(v.get('view_count',0))>=10),key=heat,reverse=True)[:12]}
def suggest(uid,user,guest_seen=()):
    """Every candidate for this reader, the best first, each with its reason, and whether anything is known about the reader."""
    away=avoided(user)
    pool=[v for v in latest(400) if v['uploader_id'] not in away]
    sent=received(user) if uid else {}
    here={v['id'] for v in pool}
    pool+=[v for v in many([('videos',i) for i in list(sent)[:10] if i not in here]) if v and listed(v) and allowed(v) and v['uploader_id'] not in away]
    me=signals(uid,user,pool,guest_seen)
    popular=hot(pool)
    ranked,strongest=recommend([v for v in pool if v['id'] not in me.skip],me.taste,me.channels,me.seen,uid,sent)
    return ranked,lambda v:reason(v,strongest,me,sent,popular),bool(me.taste or me.channels or sent)
def near(v,most):
    """Videos like this one, each with what they share."""
    pool=[x for x in latest(300) if x['id']!=v['id']]
    popular,mine=hot(pool),topics_of(v)
    ranked,strongest=recommend(pool,vector(v),{v['uploader_id']:2},{})
    def why(x):
        same=next((t for t in topics_of(x) if t in mine),None)
        if x['id'] in strongest: return dict(code='similar',text='Similar to this video')
        if same: return dict(code='topic',text='Also about '+topics()[same]['name'])
        if x['uploader_id']==v['uploader_id']: return dict(code='channel',text='From the same channel')
        return in_general(x,popular)
    return ranked[:most],why

# What a creator says about a video. The long parts have a row of their own, so that counting a view stays cheap.
BY=('person','ai')
def learned(b):
    """Checked knowledge from a request: what goes into the row of the video, and what into its own row."""
    row,deep={},{}
    if 'topics' in b: row['topics']=chosen(b['topics'])
    if 'concepts' in b:
        given=b['concepts']
        check(isinstance(given,list) and len(given)<=12 and all(isinstance(x,str) and len(x.strip())<=40 for x in given),'Use up to 12 key concepts, each up to 40 characters')
        row['concepts']=list(dict.fromkeys(x for x in (' '.join(y.split()) for y in given) if x))
    if 'summary' in b: deep['summary']=text(b,'summary',1000)
    if 'summary_by' in b:
        check(b['summary_by'] in BY,'Say whether a person or AI wrote the summary')
        deep['summary_by']=b['summary_by']
    if 'sources' in b:
        given=b['sources']
        check(isinstance(given,list) and len(given)<=20 and all(isinstance(x,dict) and set(x)<={'title','url','at'} for x in given),'Use up to 20 sources, each with a link')
        out=[]
        for x in given:
            link=web(x.get('url'))
            one=dict(title=text(x,'title',120,0,'The name of a source') or urlsplit(link).hostname,url=link)
            if x.get('at') is not None:
                check(type(x['at'])==int and 0<=x['at']<=86400,'The time of a source is a number of seconds')
                one['at']=x['at']
            out.append(one)
        deep['sources']=out
    return row,deep
def remember_knowledge(vid,deep):
    """Keep the long parts. Gives what the row of the video says about them."""
    whole={k:x for k,x in {**{k:x for k,x in get('knowledge',vid).items() if k not in ('pk','sk')},**deep}.items() if x}
    if not whole.get('summary'): whole.pop('summary_by',None)
    if whole: put('knowledge',vid,**whole)
    else: delete('knowledge',vid)
    return dict(deep=True if whole else None,cited=True if whole.get('sources') else None,explained=True if whole.get('summary') else None)
def known_about(v):
    """Knowledge about one video, for its page and for programs."""
    deep=get('knowledge',v['id'],exact=False) if v.get('deep') else {}
    return dict(concepts=v.get('concepts',[]),summary=dict(text=deep['summary'],by=deep.get('summary_by','person')) if deep.get('summary') else None,sources=deep.get('sources',[]),
        transcript=dict(url=image('transcript',v['id'],v['transcript']),by=v.get('transcript_by','person')) if v.get('transcript') else None)

STAMP=r'(?:(\d+):)?(\d{1,2}):(\d{2})[.,]\d{1,3}'
def script(source):
    """A transcript in pieces: with times from a WebVTT or SubRip file, or paragraphs of plain text."""
    out,timed=[],False
    for block in re.split(r'\n{2,}',source.replace('\r\n','\n').replace('\r','\n')):
        lines=block.strip().split('\n')
        at=next((i for i,x in enumerate(lines) if re.search(STAMP+r'\s*-->',x)),None)
        if at is None:
            out.append((None,block.strip()))
            continue
        timed=True
        h,m,s=re.search(STAMP,lines[at]).groups()
        out.append((int(h or 0)*3600+int(m)*60+int(s),re.sub('<[^>]*>','','\n'.join(lines[at+1:])).strip()))
    # In a file with times, a block without one is a heading or a note.
    return [dict(at=at,text=words) for at,words in out if words and (at is not None or not timed)]
def readable(data):
    """The text of a transcript file, checked."""
    try: source=data.decode('utf-8-sig')
    except UnicodeDecodeError: raise Failure(400,'The transcript is not a text file in UTF-8')
    check('\0' not in source and script(source),'The transcript is empty or not a text file')
    return source
def heard(source,v):
    """The words of a transcript that search looks through."""
    said=words(v['title']+' '+' '.join(v.get('tags',[])))
    return [w for w in telling(' '.join(x['text'] for x in script(source)),60) if w not in said][:40]
def stored_text(name):
    try: return readable(s3.get_object(Bucket=bucket,Key=name)['Body'].read())
    except ClientError: raise Failure(409,'The file did not finish uploading')
def spoken(v):
    """What is said in a video, from its transcript or else from its captions."""
    for kind in ('transcript','captions'):
        if v.get(kind): return dict(items=script(stored_text(f"img/{kind}/{v['id']}/{v[kind]}")),source=kind,by=v.get('transcript_by','person') if kind=='transcript' else 'person')
    raise Failure(404,'This video has no transcript')

# Collections and learning paths are playlists with a purpose. A public one has a copy in one list for everybody.
LISTS,LEVELS=('playlist','collection','path'),('beginner','intermediate','advanced')
def purpose(b,old={}):
    """Checked fields of a playlist that make it a collection or a path."""
    out={}
    if 'kind' in b:
        check(b['kind'] in LISTS,'Choose a playlist, a collection or a learning path')
        out['kind']=b['kind']
    if 'topics' in b: out['topics']=chosen(b['topics'])
    if 'level' in b:
        check(b['level'] in (None,*LEVELS),'Choose a level')
        out['level']=b['level']
    if 'notes' in b:
        check(isinstance(b['notes'],list) and len(b['notes'])<=200 and all(isinstance(x,dict) and set(x)<={'video','text'} and isinstance(x.get('video'),str) for x in b['notes']),'Check the notes')
        out['notes']={k:x for k,x in {**old.get('notes',{}),**{x['video'][:80]:text(x,'text',200,0,'A note') for x in b['notes']}}.items() if x and (not old or k in old['items'])}
    return out
def purpose_of(x): return dict(kind=x.get('kind','playlist'),topics=[t for t in x.get('topics',[]) if t in shown_topics()],level=x.get('level') if x.get('kind')=='path' else None,**({'closed':True} if x.get('closed') else {}))
def shelve(x):
    """Bring the public copy of a collection up to date. x is the playlist as it was read.

    Two changes at the same moment can come here in any order, so an older one never replaces a newer one,
    and a copy that goes away leaves a mark for a day."""
    pid,on=x['sk'],x.get('kind') in LISTS[1:] and open_list(x) and bool(x['items'])
    spot=x.get('shelf')
    if not spot:
        if not on: return
        spot=date()+'#'+pid
        try: db.update_item(Key=key('playlists',pid),UpdateExpression='SET shelf=:s',ConditionExpression='attribute_exists(pk) AND attribute_not_exists(shelf)',ExpressionAttributeValues={':s':spot})
        except Conflict:
            spot=get('playlists',pid).get('shelf')
            if not spot: return
    copy=dict(owner=x['owner'],title=x['title'],description=x.get('description','')[:300],kind=x['kind'],topics=x.get('topics',[]),level=x.get('level'),count=len(x['items']),cover=x['items'][0]) if on else dict(gone=True,expires=now()+86400)
    try: db.put_item(Item={**key('collections',spot),'v':1,'at':x['updated_at'],**{k:y for k,y in copy.items() if y is not None}},ConditionExpression='attribute_not_exists(pk) OR #at<=:at',ExpressionAttributeNames={'#at':'at'},ExpressionAttributeValues={':at':x['updated_at']})
    except Conflict: return
    lists.pop('collections',None)
def collections(q,limit,before=None):
    """Public collections and paths, the newest first."""
    about,kind=q.get('topic'),q.get('kind')
    out,at,more=[],None,None
    for n,x in enumerate(newest('collections',100,before)):
        if len(out)==limit or n==HOT:
            more=at
            break
        at=x['sk']
        if x.get('gone') or x['owner'] in banned() or (kind and x['kind']!=kind) or (about and about not in x.get('topics',[])): continue
        out.append(x)
    covers=open_videos([x['cover'] for x in out])
    meet(x['owner'] for x in out)
    def shown(x):
        who,v=person(x['owner']),covers.get(x['cover'])
        return dict(id=x['sk'].split('#')[1],title=x['title'],description=x['description'],visibility='public',owner_id=x['owner'],owner_name=who.get('display_name',''),owner_avatar=who.get('avatar_url'),count=int(x['count']),updated_at=x['at'],poster_url=image('poster',v['id'],v.get('poster')) if v else None,**purpose_of(x))
    return dict(items=[shown(x) for x in out if person(x['owner'])],next=more)

# Recommendations: to one account, or a pick for everybody.
PICKS,SENT,SENT_TO_ONE,OLD_ENOUGH=20,20,3,3
def pick(user,v,on,bump):
    """Pick a video for the community, once for each account."""
    uid,vid=user['id'],v['id']
    old=get('picks#'+vid,uid)
    change=0
    if on and not old:
        check(listed(v),'Only public videos can be picked',409)
        check(v['uploader_id']!=uid,'You cannot pick your own video')
        check(user['created_at']<ago(OLD_ENOUGH),f'You can pick videos {OLD_ENOUGH} days after you joined',403)
        limit('picks'+uid,PICKS,86400,'You can pick 20 videos a day')
        event=fresh_id()
        if add_once('picks#'+vid,uid,event=event):
            change=1
            put('picked#'+uid,vid,creator=v['uploader_id'])
            happened(user,'picked',vid,event)
    if not on and old and drop('picks#'+vid,uid):
        change=-1
        delete('picked#'+uid,vid)
        unhappen(uid,old['event'])
    if change: bump(v,'picks',change)
    return dict(picked=on,picks=max(0,int(v.get('picks',0))+change))
def picked_by(uid,v): return dict(picked=bool(get('picks#'+v['id'],uid)),picks=max(0,int(v.get('picks',0))))
def send_to(user,v,b):
    """Recommend a video to one account."""
    uid,who=user['id'],whois(b['to'])
    to=who['id']
    check(listed(v),'Only public videos can be recommended',409)
    check(v['uploader_id']!=uid,'You cannot recommend your own video')
    check(to!=uid,'Choose someone else')
    check(to!=v['uploader_id'],'This is their own video')
    check(avoided(user).get(to)!='block','Unblock this account first',409)
    check(not shut_out(to,uid),'You cannot recommend videos to this account',403)
    said=text(b,'text',200)
    row='recs#'+to,v['id']+'#'+uid
    if get(*row).get('expires',0)>now(): return dict(repeat=True)
    limit('recs'+uid+to,SENT_TO_ONE,86400,f'You can recommend {SENT_TO_ONE} videos a day to the same account')
    limit('recs'+uid,SENT,86400,f'You can recommend {SENT} videos a day')
    put(*row,v=1,text=said,at=date(),expires=now()+90*86400)
    note(to,'recommended',user,v,text=said,once=f"rec#{v['id']}#{uid}")
    return dict(repeat=False)
def received(user):
    """The newest recommendation for each video that someone sent to this account."""
    away=set(avoided(user))|banned()
    out={}
    for x in sorted(rows('recs#'+user['id'],100,exact=False),key=lambda x:x['at'],reverse=True):
        vid,who=x['sk'].split('#')
        if x['expires']>now() and who not in away and person(who): out.setdefault(vid,{'from':who,'text':x['text'],'at':x['at']})
    return out
