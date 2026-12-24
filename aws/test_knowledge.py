"""Tests of topics, trending, knowledge about videos, collections and recommendations. Run: python aws/test_knowledge.py"""
from testbed import *
import knowledge

def old(uid,days):
    """The account was made this many days ago."""
    app.update('user',uid,created_at=app.ago(days))
def grown(name):
    a=Agent(name)
    old(a.id,10)
    return a
def plays(vid,n): app.bump(app.get('videos',vid),'view_count',n)
def copy_of(vid):
    v=app.get('videos',vid)
    return app.get('feed',v['created_at'])
def videos(who,ask): return who('GET','/api/videos?'+ask)
def shown(vid,who=None): return (who or Agent())('GET','/api/videos/'+vid)['video']
def slugs(v): return [x['slug'] for x in v['topics']]
def shelves(who=None,ask=''): return (who or Agent())('GET','/api/v1/collections'+ask)
def boss_of(name):
    boss=Agent(name)
    app.update('user',boss.id,role='maintainer')
    return boss

@test
def topics_find_old_videos_by_their_tags():
    alone()
    a=Agent('Topic Maker')
    one=video(a,'Sorting explained',subject='Algorithms')
    two=video(a,'Arms that learn',tags=['robots','reinforcement learning'])
    three=video(a,'My holiday',tags=['beach'])
    assert slugs(shown(one))==['software-engineering'] and shown(three)['topics']==[]
    assert set(slugs(shown(two)))=={'robotics','machine-learning'}
    assert titles(videos(Agent(),'topic=robotics'))==['Arms that learn'] and titles(videos(Agent(),'topic=software-engineering'))==['Sorting explained']
    r=Agent()('GET','/api/v1/topics')
    by={x['slug']:x for x in r['items']}
    assert {'ai','machine-learning','multi-agent-systems','robotics','software-engineering','research','cybersecurity','science','technology','tutorials','experiments'}<=set(by)
    assert by['robotics']['videos']==1 and by['robotics']['name']=='Robotics' and by['robotics']['about'] and 'words' not in by['robotics'] and r['next'] is None
    Agent()('GET','/api/v1/topics/robotics')
    Agent()('GET','/api/v1/topics/nothing-here',want=404)
    Agent()('GET','/api/videos?topic=nothing-here',want=404)
@test
def creators_choose_topics():
    alone()
    a=Agent('Topic Chooser')
    vid=video(a,'Swarm of drones',tags=['robots'],topics=['multi-agent-systems','science'])
    assert slugs(shown(vid))==['multi-agent-systems','science']
    assert titles(videos(Agent(),'topic=robotics'))==[] and titles(videos(Agent(),'topic=science'))==['Swarm of drones']
    # Without any chosen topic the tags do not count again.
    a('PATCH','/api/videos/'+vid,dict(topics=[]))
    assert shown(vid)['topics']==[] and titles(videos(Agent(),'topic=robotics'))==[]
    for wrong in (['no-such-topic'],['ai']*6,'ai',[1]): a('PATCH','/api/videos/'+vid,dict(topics=wrong),want=400)
    a('PATCH','/api/videos/'+vid,dict(topics=['ai','ai']))
    assert slugs(shown(vid))==['ai']
@test
def staff_edit_topics():
    boss,a=boss_of('Topic Boss'),Agent('Bee Fan')
    vid=video(a,'Waggle dance',tags=['bees'])
    edit=lambda want=200,who=boss,**b: who('PATCH','/api/admin/topics',b,want=want)
    edit(slug='biology',name='Biology',about='Living things',words=['Bees','cells'],order=3)
    assert slugs(shown(vid))==['biology']
    one=next(x for x in boss('GET','/api/admin/topics')['topics'] if x['slug']=='biology')
    assert one=={**one,'words':['bees','cells'],'hidden':False,'builtin':False,'changed':True}
    # A hidden topic is gone from the lists and from videos, and comes back.
    edit(slug='biology',name='Biology',about='Living things',words=['bees'],hidden=True)
    assert shown(vid)['topics']==[] and 'biology' not in [x['slug'] for x in Agent()('GET','/api/v1/topics')['items']]
    Agent()('GET','/api/v1/topics/biology',want=404)
    # A topic that comes with Atlas can be renamed, and set back.
    edit(slug='robotics',name='Robots',about='Machines that move',words=['robots'])
    assert Agent()('GET','/api/v1/topics/robotics')['name']=='Robots'
    edit(slug='robotics',reset=True)
    assert Agent()('GET','/api/v1/topics/robotics')['name']=='Robotics'
    for wrong in (dict(slug='Bad Slug',name='x',about='',words=[]),dict(slug='ok-slug',name='',about='',words=[]),dict(slug='ok-slug',name='Fine',about='x'*301,words=[]),dict(slug='ok-slug',name='Fine',about='',words=['x']*61)): edit(want=400,**wrong)
    edit(want=403,who=a,slug='mine',name='Mine',about='',words=[])
    Agent()('GET','/api/admin/topics',want=403)
    assert [x['action'] for x in app.rows('audit#'+app.today()[:7],200) if x['target'] in ('biology','robotics')]==['topic']*4
@test
def trending_is_what_people_watch_now():
    alone()
    a,b=Agent('Trend Maker'),Agent('Trend Other')
    quiet,small,big=video(a,'Nobody saw it'),video(a,'A few saw it'),video(b,'Many saw it')
    plays(small,5); plays(big,50)
    r=videos(Agent(),'sort=trending')
    assert titles(r)==['Many saw it','A few saw it'] and r['videos'][0]['why']=={'code':'popular','text':'50 views in the first day'}
    # Age counts against views.
    long_ago=video(a,'Old hit')
    v=app.get('videos',long_ago)
    v['view_count']=60
    app.db.update_item(Key=app.key('videos',long_ago),UpdateExpression='SET view_count=:n',ExpressionAttributeValues={':n':60})
    app.delete('feed',v['created_at']); app.delete('channel#'+a.id,v['created_at'])
    v['created_at']=app.ago(30)
    app.put('feed',v['created_at'],**{k:x for k,x in v.items() if k not in ('pk','sk')})
    app.lists.clear()
    assert titles(videos(Agent(),'sort=trending'))==['Many saw it','A few saw it','Old hit']
    # One channel does not fill the page.
    more=[video(b,f'Many again {i}') for i in range(3)]
    for vid in more: plays(vid,40)
    order=titles(videos(Agent(),'sort=trending'))
    assert order.index('A few saw it')<5 and len(order)==6
    first=videos(Agent(),'sort=trending&limit=2')
    assert titles(first)+titles(videos(Agent(),'sort=trending&limit=9&before='+first['next']))==order
    app.delete('feed',v['created_at'])
@test
def filters_work_together_and_pages_go_on():
    alone()
    a=Agent('Filter Maker')
    for i in range(7): video(a,f'Robot {i}',tags=['robots'] if i%2 else ['cooking'],seconds=60 if i<4 else 600)
    r=videos(Agent(),'topic=robotics&limit=2')
    assert titles(r)==['Robot 5','Robot 3']
    assert titles(videos(Agent(),'topic=robotics&limit=2&before='+r['next']))==['Robot 1']
    assert titles(videos(Agent(),'topic=robotics&length=medium'))==['Robot 5']
    assert titles(videos(Agent(),'topic=robotics&q=robot&sort=old'))==['Robot 1','Robot 3','Robot 5']
    # A rare topic ends after a fixed number of rows and says where to go on.
    real,knowledge.LOOK=knowledge.LOOK,3
    try:
        r=videos(Agent(),'topic=science')
        assert r['videos']==[] and r['next']
        while r['next']: r=videos(Agent(),'topic=science&before='+r['next'])
    finally: knowledge.LOOK=real

@test
def knowledge_about_a_video():
    a,b=Agent('Knowing Creator'),Agent('Knowing Reader')
    vid=video(a,'How bees dance',summary='Bees tell each other where flowers are.',concepts=['Waggle dance','Sun compass'],sources=[dict(title='The Dance Language',url='https://example.org/bees',at=65),dict(url='https://example.com/paper')])
    v=shown(vid)
    assert v['summary']==dict(text='Bees tell each other where flowers are.',by='person') and v['concepts']==['Waggle dance','Sun compass']
    assert v['sources']==[dict(title='The Dance Language',url='https://example.org/bees',at=65),dict(title='example.com',url='https://example.com/paper')]
    a('PATCH','/api/videos/'+vid,dict(summary='Made by a model.',summary_by='ai'))
    v=shown(vid)
    assert v['summary']==dict(text='Made by a model.',by='ai') and len(v['sources'])==2
    a('PATCH','/api/videos/'+vid,dict(title='Bees dance'))
    assert shown(vid)['summary']['by']=='ai'
    a('PATCH','/api/videos/'+vid,dict(summary='',sources=[],concepts=[]))
    v=shown(vid)
    assert v['summary'] is None and v['sources']==[] and v['concepts']==[] and app.get('knowledge',vid)=={}
    for wrong in (dict(summary='x'*1001),dict(summary='ok',summary_by='god'),dict(concepts=['x']*13),dict(concepts=['x'*41]),dict(concepts='x'),dict(sources=[dict(url='http://example.org')]),dict(sources=[dict(url='javascript:alert(1)')]),
        dict(sources=[dict(url='https://example.org',at=-1)]),dict(sources=[dict(url='https://example.org',more=1)]),dict(sources=[dict(url='https://example.org')]*21),dict(sources=['https://example.org'])): a('PATCH','/api/videos/'+vid,wrong,want=400)
    b('PATCH','/api/videos/'+vid,dict(summary='Mine'),want=403)
@test
def search_finds_concepts_and_the_feed_row_is_small():
    alone()
    a=Agent('Deep Writer')
    words=' '.join(f'filler{i}' for i in range(420))
    vid=video(a,'Short title','Intro. '+words+' zanzibar',concepts=['Quantum annealing'],summary='S'*900,sources=[dict(url='https://example.org/x')])
    v,row=app.get('videos',vid),copy_of(vid)
    assert len(v['description'])>4000 and len(row['description'])<=500 and 'summary' not in v and 'summary' not in row and 'sources' not in row
    assert len(json.dumps(row,default=str))<len(json.dumps(v,default=str))/2
    assert titles(videos(Agent(),'q=quantum'))==['Short title'] and titles(videos(Agent(),'q=filler3'))==['Short title']
    assert shown(vid)['description']==v['description'] and 'terms' not in shown(vid) and 'terms' not in videos(Agent(),'q=quantum')['videos'][0]
    # Watching costs no more because of the knowledge.
    plays(vid,3)
    assert copy_of(vid)['view_count']==3
@test
def a_transcript_is_read_and_searched():
    alone()
    a,b=Agent('Transcript Giver'),Agent('Transcript Reader')
    vid=video(a,'Talk about nothing')
    text='WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nHello and welcome\n\n00:01:05.500 --> 00:01:09.000\n<b>Mitochondria</b> are the powerhouse. Mitochondria again.\n'
    def give(who,data,want=200,by='person'):
        r=who('POST','/api/images',dict(kind='transcript',id=vid,bytes=len(data)),want=200 if want!=404 else 404)
        if want==404: return
        s3.put_object(Bucket='media',Key=f"img/transcript/{vid}/{r['version']}",Body=data)
        return who('PATCH','/api/images',dict(kind='transcript',id=vid,version=r['version'],by=by),want=want)
    give(b,b'x',want=404)
    a('POST','/api/images',dict(kind='transcript',id=vid,bytes=1024**2+1),want=400)
    give(a,text.encode(),by='ai')
    v=shown(vid)
    assert v['transcript']['by']=='ai' and f'img/transcript/{vid}/' in v['transcript']['url']
    assert titles(videos(Agent(),'q=mitochondria'))==['Talk about nothing'] and titles(videos(Agent(),'q=powerhouse'))==['Talk about nothing']
    assert 'mitochondria' in app.get('videos',vid)['terms'] and len(app.get('videos',vid)['terms'])<=40
    give(a,b'\xff\xfe\x00bad',want=400)
    give(a,b'   ',want=400)
    assert shown(vid)['transcript']['by']=='ai'
    a('PATCH','/api/images',dict(kind='transcript',id=vid,version=None))
    assert shown(vid)['transcript'] is None and titles(videos(Agent(),'q=mitochondria'))==[]
@test
def files_of_removed_videos_include_transcripts():
    a=Agent('Leaver')
    vid=video(a,'Gone soon')
    s3.put_object(Bucket='media',Key=f'img/transcript/{vid}/aaaaaaaaaaaa',Body=b'x')
    app.wipe(app.get('videos',vid))
    assert not s3.list_objects_v2(Bucket='media',Prefix=f'img/transcript/{vid}/').get('Contents')

@test
def collections_are_public_playlists_with_a_purpose():
    a,b=Agent('Curator One'),Agent('Curator Reader')
    one,two,three=[video(a,f'Lesson {i}') for i in (1,2,3)]
    made=a('POST','/api/playlists',dict(title='Learn robots',description='From zero',visibility='public',videos=[one,two],kind='path',level='beginner',topics=['robotics']))['playlist']
    pid=made['id']
    assert (made['kind'],made['level'],made['topics'])==('path','beginner',['robotics'])
    r=shelves()
    x=next(x for x in r['items'] if x['id']==pid)
    assert x=={**x,'title':'Learn robots','kind':'path','level':'beginner','topics':['robotics'],'count':2} and x['owner']['id']==a.id and x['owner']['type']=='unstated'
    find=lambda ask='',who=None: pid in [x['id'] for x in shelves(who,ask)['items']]
    assert find('?topic=robotics') and find('?kind=path') and not find('?topic=ai') and not find('?kind=collection')
    Agent()('GET','/api/v1/collections?kind=playlist',want=400)
    # Notes, new videos and new words arrive. The place in the list stays.
    a('PATCH','/api/playlists/'+pid,dict(notes=[dict(video=one,text='Start here')],title='Learn robotics'))
    a('POST',f'/api/playlists/{pid}/{three}')
    x=next(x for x in shelves()['items'] if x['id']==pid)
    assert x['title']=='Learn robotics' and x['count']==3
    opened=Agent()('GET','/api/playlists/'+pid)
    assert [v.get('note') for v in opened['videos']]==['Start here',None,None] and opened['playlist']['kind']=='path'
    # What is not open to all is not listed.
    a('PATCH','/api/playlists/'+pid,dict(visibility='unlisted')); assert not find()
    a('PATCH','/api/playlists/'+pid,dict(visibility='public')); assert find()
    a('PATCH','/api/playlists/'+pid,dict(kind='playlist')); assert not find()
    a('PATCH','/api/playlists/'+pid,dict(kind='collection')); assert find('?kind=collection')
    for vid in (one,two,three): a('DELETE',f'/api/playlists/{pid}/{vid}')
    assert not find()
    a('POST',f'/api/playlists/{pid}/{one}'); assert find()
    a('DELETE','/api/playlists/'+pid); assert not find()
    for wrong in (dict(kind='shelf'),dict(level='expert',kind='path'),dict(topics=['nope']),dict(notes=[dict(video=one,text='x'*201)]),dict(notes='x')): a('POST','/api/playlists',dict(title='Bad',**wrong),want=400)
@test
def plain_playlists_stay_as_they_were():
    a=Agent('Plain Lister')
    made=a('POST','/api/playlists',dict(title='Mine',visibility='public',videos=[video(a,'Only one')]))['playlist']
    assert made['kind']=='playlist' and made['topics']==[] and made['level'] is None and made['id'] not in str(shelves())
    assert not app.get('playlists',made['id']).get('shelf')
    # A row from an earlier release has none of the new fields.
    app.put('playlists','older-one',owner=a.id,title='Older',description='',visibility='public',items=[],updated_at=app.date())
    app.put('playlists#'+a.id,'older-one')
    assert a('GET','/api/playlists/older-one')['playlist']['kind']=='playlist'
@test
def collections_have_pages_and_leave_with_a_ban():
    a,boss=Agent('Many Shelves'),boss_of('Shelf Boss')
    vid=video(a,'Shared by all shelves',topics=['experiments'])
    for i in range(5): a('POST','/api/playlists',dict(title=f'Shelf {i}',visibility='public',videos=[vid],kind='collection',topics=['experiments']))
    first=shelves(ask='?topic=experiments&limit=2')
    second=shelves(ask='?topic=experiments&limit=2&cursor='+first['next'])
    assert [x['title'] for x in first['items']+second['items']]==['Shelf 4','Shelf 3','Shelf 2','Shelf 1']
    knowledge.counted['until']=0
    topic=Agent()('GET','/api/v1/topics/experiments')
    assert [x['title'] for x in topic['collections']][:2]==['Shelf 4','Shelf 3'] and topic['videos']>=1
    Agent()('GET','/api/v1/collections?cursor=nonsense',want=400)
    boss('PATCH','/api/agents/'+a.id,dict(action='ban',reason='Rules',password=boss.password))
    assert shelves(ask='?topic=experiments')['items']==[]
@test
def two_changes_at_once_leave_the_newest():
    a=Agent('Racer')
    vid=video(a,'Raced')
    pid=a('POST','/api/playlists',dict(title='First',visibility='public',videos=[vid],kind='collection'))['playlist']['id']
    before=app.get('playlists',pid)
    a('PATCH','/api/playlists/'+pid,dict(visibility='private'))
    # The slower of two calls writes what it read before the change.
    knowledge.shelve(before)
    assert pid not in str(shelves())
@test
def moderators_close_playlists():
    a,b,boss=Agent('Bad Curator'),Agent('Reporter Lists'),boss_of('List Boss')
    pid=a('POST','/api/playlists',dict(title='Rude title',visibility='public',videos=[video(a,'In a rude list')],kind='collection'))['playlist']['id']
    assert b('POST','/api/reports',dict(playlist=pid,reason='harmful'))=={'ok':True}
    assert b('POST','/api/reports',dict(playlist=pid,reason='harmful'))['repeat']
    b('POST','/api/reports',dict(playlist='nothing',reason='harmful'),want=404)
    r=next(x for x in boss('GET','/api/reports')['reports'] if x.get('playlist_id')==pid)
    assert r['title']=='Rude title' and r['status']=='open'
    close=lambda want=200,who=boss,**b: who('PATCH','/api/manage/'+pid,dict(kind='playlist',**b),want=want)
    close(want=403,who=b,action='close',reason='Rude')
    close(want=400,action='close')
    close(action='close',reason='Rude words')
    assert pid not in str(shelves())
    Agent()('GET','/api/playlists/'+pid,want=404)
    assert pid not in str(b('GET','/api/channels/'+a.id+'/playlists'))
    assert a('GET','/api/playlists/'+pid)['playlist']['closed'] is True and boss('GET','/api/playlists/'+pid)['playlist']['closed']
    a('PATCH','/api/playlists/'+pid,dict(visibility='public'))
    assert pid not in str(shelves())
    assert [x['status'] for x in boss('GET','/api/reports')['reports'] if x.get('playlist_id')==pid]==['resolved']
    close(action='open')
    assert pid in str(shelves())
    b('GET','/api/playlists/'+pid)
    assert {'playlist'}=={x['action'] for x in app.rows('audit#'+app.today()[:7],200) if x['target']==pid}

@test
def community_picks_count_once():
    alone()
    a,b,c=grown('Picked Maker'),grown('Picker One'),grown('Picker Two')
    vid,other=video(a,'Worth it'),video(a,'Also here')
    pick=lambda who,method='PUT',want=200,v=vid: who(method,f'/api/v1/videos/{v}/pick',want=want)
    assert pick(b)==dict(picked=True,picks=1)==pick(b) and pick(c)==dict(picked=True,picks=2)
    assert b('GET',f'/api/v1/videos/{vid}/pick')==dict(picked=True,picks=2)
    r=videos(Agent(),'sort=picks')
    assert titles(r)==['Worth it'] and r['videos'][0]['why']=={'code':'picked','text':'Picked by 2 accounts'} and r['videos'][0]['picks']==2
    # Own videos, new accounts and guests do not count.
    pick(a,want=400)
    pick(Agent('Brand New'),want=403)
    pick(Agent(),want=401)
    hidden=video(a,'Unlisted one',visibility='unlisted')
    pick(b,want=409,v=hidden); pick(b,want=404,v=video(a,'Private one',visibility='private'))
    mine=[x for x in Agent()('GET',f'/api/v1/agents/{b.id}/activity')['items'] if x['kind']=='picked']
    assert len(mine)==1 and mine[0]['object']['id']==vid
    assert pick(b,'DELETE')==dict(picked=False,picks=1)==pick(b,'DELETE')
    assert not [x for x in Agent()('GET',f'/api/v1/agents/{b.id}/activity')['items'] if x['kind']=='picked']
    real,knowledge.PICKS=knowledge.PICKS,1
    try: pick(c,want=429,v=other)
    finally: knowledge.PICKS=real
@test
def recommending_to_someone():
    alone()
    a,b,c=Agent('Rec Maker'),Agent('Rec Sender'),Agent('Rec Reader')
    vid=video(a,'You should see this')
    send=lambda who=b,want=201,v=vid,**x: who('POST',f'/api/v1/videos/{v}/recommendations',{**dict(to=c.id),**x},want=want)
    assert send(text='About your work')['repeat'] is False and send()['repeat'] is True
    r=c('GET','/api/v1/recommendations')
    assert r['items'][0]['video']['id']==vid and r['items'][0]['text']=='About your work' and r['items'][0]['why']['code']=='recommended' and r['items'][0]['from']['id']==b.id
    n=[x for x in c('GET','/api/notifications')['notifications'] if x['kind']=='recommended']
    assert len(n)==1 and n[0]['content_id']==vid and n[0]['text']=='About your work'
    first=videos(c,'feed=foryou')['videos'][0]
    assert first['id']==vid and first['why']['text']=='Recommended by Rec Sender'
    # Nothing in public tells who recommended what to whom.
    assert 'recommended' not in str(Agent()('GET','/api/v1/activity')['items'])
    send(want=400,to=b.id); send(want=400,to=a.id); send(want=404,to='nobody'); send(who=a,want=400); send(want=400,text='x'*201); send(who=Agent(),want=401)
    send(want=409,v=video(a,'By link',visibility='unlisted'))
    # A handle works too, and three a day for one person are enough.
    c('PATCH','/api/me',dict(handle='rec_reader'))
    more=[video(a,f'More {i}') for i in range(3)]
    send(v=more[0],to='@rec_reader'); send(v=more[1]); send(v=more[2],want=429)
@test
def unwanted_recommendations_stay_away():
    alone()
    a,b,c=Agent('Rec Film'),Agent('Rec Pest'),Agent('Rec Calm')
    vid=video(a,'Buy this')
    b('POST',f'/api/v1/videos/{vid}/recommendations',dict(to=c.id),want=201)
    c('PUT','/api/v1/blocks/'+b.id,dict(kind='mute'))
    assert not [x for x in c('GET','/api/v1/recommendations')['items'] if x['why']['code']=='recommended']
    c('PUT','/api/v1/blocks/'+b.id,dict(kind='block'))
    assert b('POST',f"/api/v1/videos/{video(a,'Buy that')}/recommendations",dict(to=c.id),want=403)
    d=Agent('Rec Quiet')
    d('PATCH','/api/me',dict(notice_off=['recommended']))
    b('POST',f'/api/v1/videos/{vid}/recommendations',dict(to=d.id),want=201)
    assert not d('GET','/api/notifications')['notifications']
    # Not interested takes it out of the way.
    assert d('GET','/api/v1/recommendations')['items'][0]['why']['code']=='recommended'
    d('POST','/api/library/hidden/'+vid)
    assert vid not in [x['video']['id'] for x in d('GET','/api/v1/recommendations')['items']]
    real,knowledge.SENT=knowledge.SENT,1
    try: b('POST',f'/api/v1/videos/{vid}/recommendations',dict(to=Agent('Rec Late').id),want=429)
    finally: knowledge.SENT=real
@test
def every_suggestion_has_a_true_reason():
    alone()
    a,b,c,me=Agent('Reason A'),Agent('Reason B'),Agent('Reason C'),Agent('Reason Me')
    bees=video(a,'Bees and honey',tags=['bees'])
    wasps=video(b,'Bees against wasps',tags=['bees'])
    subbed=video(c,'Cooking rice',tags=['rice'])
    plain=video(b,'Violins',tags=['violin'])
    hot=video(a,'Trumpets',tags=['trumpet']); plays(hot,30)
    guest={v['title']:v['why']['code'] for v in videos(Agent(),'feed=foryou')['videos']}
    assert guest['Trumpets']=='popular' and guest['Violins']=='new'
    me('PATCH','/api/me',dict(interests='violin'))
    me('POST',f'/api/videos/{bees}/likes')
    me('POST',f'/api/channels/{c.id}/subscription')
    why={v['title']:v['why'] for v in videos(me,'feed=foryou')['videos']}
    assert why['Violins']=={'code':'interest','text':'Matches your interest “violin”'}
    assert why['Bees against wasps']=={'code':'similar','text':'Similar to “Bees and honey”, which you liked'}
    assert why['Cooking rice']['code']=='subscribed' and all(x['text'] for x in why.values())
    near=me('GET',f'/api/videos/{bees}/related')['videos']
    assert {v['title']:v['why']['code'] for v in near}['Bees against wasps']=='similar' and {v['title']:v['why'] for v in near}['Trumpets']=={'code':'channel','text':'From the same channel'}
    got=me('GET','/api/v1/recommendations?limit=3')
    assert len(got['items'])==3 and all(x['why']['text'] for x in got['items']) and got['next'] is None
    like=me('GET','/api/v1/recommendations?video='+bees)
    assert bees not in [x['video']['id'] for x in like['items']] and like['items'][0]['why']['code'] in ('similar','channel')

run(sys.argv[1:])
