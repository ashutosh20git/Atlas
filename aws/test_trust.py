"""Tests of appeals, verification, origin of videos, reputation and the numbers of Creator Studio. Run: python aws/test_trust.py"""
from testbed import *
import hashlib, random, uuid, evidence, studio

def grown(name,days=10):
    a=Agent(name)
    app.update('user',a.id,created_at=app.ago(days))
    return a
number=itertools.count(1)
def staff(name,kind='maintainer'):
    who=grown(name)
    app.update('user',who.id,**({'role':'maintainer'} if kind=='maintainer' else {'staff':kind}))
    return who
def act(who,target,action,want=200,**b): return who('PATCH',f'/api/videos/{target}/manage',dict(action=action,**b),want=want)
def judge(who,target,action,want=200,**b): return who('PATCH','/api/agents/'+target,dict(action=action,reason='For the record',password=who.password,**b),want=want)
def mine(who): return {x['about']:x for x in who('GET','/api/v1/appeals')['items']}
def ask(who,about,text='Please look at this again',want=201): return who('POST','/api/v1/appeals',dict(about=about,text=text),want=want)
def waiting(who): return who('GET','/api/admin/appeals')['items']
def decide(who,about,decision,want=200,answer='We looked at it again'):
    boss=staff(f'Queue Reader {next(number)}')
    x=next(x for x in waiting(boss) if x['about']==about)
    return who('PATCH','/api/admin/appeals',dict(id=x['id'],decision=decision,answer=answer),want=want)
def kinds(who): return [x['kind'] for x in who('GET','/api/notifications')['notifications']]
def records(target): return [x for x in app.rows('audit#'+app.today()[:7],500) if x['target']==target]
def lock(uid):
    """The next copy of the function, which remembers nothing."""
    app.people.clear(); app.lists.clear(); app.ban_list['until']=0

# Appeals
@test
def someone_else_decides_an_appeal():
    fresh()
    a,first,second=grown('Hidden Maker'),staff('First Mod','moderator'),staff('Second Mod','moderator')
    vid=video(a,'Hidden by mistake')
    assert mine(a)=={}
    act(first,vid,'hide',reason='Looks like spam to me',rule='spam')
    x=mine(a)['video:'+vid]
    assert (x['action'],x['rule'],x['title'],x['appeal'],x['open'])==('hidden','spam','Hidden by mistake',None,True)
    # Who decided, and what staff wrote for each other, stays inside.
    assert first.id not in json.dumps(x) and 'Looks like' not in json.dumps(x)
    assert 'decision' in kinds(a)
    ask(a,'video:'+vid,text='short',want=400); ask(a,'video:nothing',want=404); ask(grown('Not Me'),'video:'+vid,want=404); ask(Agent(),'video:'+vid,want=401)
    assert ask(a,'video:'+vid)['appeal']['state']=='open'
    ask(a,'video:'+vid,want=409)
    decide(first,'video:'+vid,'grant',want=403)
    decide(second,'video:'+vid,'maybe',want=400); decide(second,'video:'+vid,'grant',want=400,answer='')
    Agent('Nosy One')('GET','/api/admin/appeals',want=403)
    assert app.get('videos',vid)['status']=='hidden'
    decide(second,'video:'+vid,'grant')
    assert app.get('videos',vid)['status']=='ready' and 'Hidden by mistake' in titles(Agent()('GET','/api/videos'))
    x=mine(a)['video:'+vid]
    assert x['appeal']['state']=='granted' and x['appeal']['answer']=='We looked at it again' and x['open'] is False
    assert second.id not in json.dumps(x) and 'appeal' in kinds(a)
    assert [r['after'] for r in records(vid)]==['granted','hidden']
    assert not [y for y in waiting(second) if y['about']=='video:'+vid]
    done=second('GET','/api/admin/appeals?state=decided')['items']
    assert done[0]['about']=='video:'+vid and done[0]['decided_by']['id']==second.id and done[0]['first']['id']==first.id
@test
def a_refused_appeal_is_final_until_something_new_happens():
    fresh()
    a,first,second=grown('Refused Maker'),staff('Ref First','moderator'),staff('Ref Second','moderator')
    vid=video(a,'Stays hidden')
    act(first,vid,'hide',rule='harmful'); ask(a,'video:'+vid); decide(second,'video:'+vid,'refuse')
    assert app.get('videos',vid)['status']=='hidden' and mine(a)['video:'+vid]['appeal']['state']=='refused'
    ask(a,'video:'+vid,want=409)
    act(first,vid,'restore')
    assert 'video:'+vid not in mine(a)
    act(second,vid,'hide')
    assert mine(a)['video:'+vid]['appeal'] is None and mine(a)['video:'+vid]['rule'] is None
    ask(a,'video:'+vid)
@test
def closed_accounts_can_appeal_and_do_nothing_else():
    fresh()
    a,first,other,mod=grown('Closed Person'),staff('Ban First','admin'),staff('Ban Second','admin'),staff('Ban Mod','moderator')
    judge(first,a.id,'suspend',rule='spam')
    a('POST','/api/playlists',dict(title='No'),want=403)
    assert mine(a)['account']['action']=='suspended'
    judge(first,a.id,'ban',rule='spam')
    assert a('GET','/api/me')['profile'] is None
    a('GET','/api/v1/appeals',want=401)
    # The sign-in is refused as before, and still opens the way to an appeal.
    a.login(password='wrong-password',want=401)
    a('GET','/api/v1/appeals',want=401)
    a.login(want=403)
    assert a('GET','/api/me')['profile'] is None
    a('GET','/api/mine',want=401); a('POST','/api/playlists',dict(title='No'),want=401); a('GET','/api/v1/me',want=401)
    assert mine(a)['account']['action']=='banned'
    ask(a,'account')
    # Only those who may close accounts may open them again.
    decide(mod,'account','grant',want=403); decide(first,'account','grant',want=403)
    decide(other,'account','grant')
    assert app.get('user',a.id)['state']=='active'
    # That small pass never becomes a real session.
    assert a('GET','/api/me')['profile'] is None and mine(a)['account']['appeal']['state']=='granted'
    a.login()
    assert a('GET','/api/me')['profile']['id']==a.id
@test
def a_program_cannot_appeal():
    a=grown('Appeal Bot')
    app.keys.site.update(until=app.now()+60,calls=1000)
    secret=a('POST','/api/v1/keys',dict(label='All',scopes=list(app.SCOPES),days=1,password=a.password),want=201)['secret']
    Agent()('GET','/api/v1/appeals',want=403,headers={'authorization':'Bearer '+secret})
@test
def lifting_a_decision_closes_the_appeal():
    fresh()
    a,only=grown('Lifted Maker'),staff('Only Owner')
    vid=video(a,'Alone with the owner')
    act(only,vid,'hide',rule='other'); ask(a,'video:'+vid)
    decide(only,'video:'+vid,'refuse',want=403)
    act(only,vid,'restore')
    assert not [x for x in waiting(only) if x['about']=='video:'+vid] and mine(a)['video:'+vid]['appeal']['state']=='granted'
@test
def removed_things_and_playlists_come_back():
    fresh()
    a,first,second=grown('Removed Maker'),staff('Rem First','admin'),staff('Rem Second','admin')
    gone,own,third=video(a,'Removed by staff'),video(a,'Removed by both'),video(a,'In a list')
    act(first,gone,'remove',reason='Rule four',rule='rights'); ask(a,'video:'+gone); decide(second,'video:'+gone,'grant')
    v=app.get('videos',gone)
    assert v['status']=='ready' and 'removed_at' not in v and gone in [x['id'] for x in a('GET','/api/mine')['videos']]
    # What its maker deleted stays deleted. Only the mark on the account goes.
    act(first,own,'hide',rule='rights'); a('DELETE','/api/videos/'+own); ask(a,'video:'+own); decide(second,'video:'+own,'grant')
    assert app.get('videos',own)['status']=='removed'
    pid=a('POST','/api/playlists',dict(title='Closed list',visibility='public',videos=[third]))['playlist']['id']
    first('PATCH','/api/manage/'+pid,dict(kind='playlist',action='close',reason='Rude words',rule='harmful'))
    assert mine(a)['playlist:'+pid]['title']=='Closed list'
    ask(a,'playlist:'+pid); decide(second,'playlist:'+pid,'grant')
    Agent()('GET','/api/playlists/'+pid)
    # Words that staff deleted are gone for good, but the mark can be taken back.
    c=a('POST',f'/api/videos/{third}/comments',dict(body='A remark'))['comment']['id']
    first('DELETE',f'/api/videos/{third}/comments/{c}')
    assert mine(a)['comment:'+c]['action']=='deleted'
    ask(a,'comment:'+c); decide(second,'comment:'+c,'grant')
    assert mine(a)['comment:'+c]['appeal']['state']=='granted' and not a('GET',f'/api/videos/{third}/comments')['comments']
@test
def nobody_decides_about_themselves():
    fresh()
    m,other,owner=staff('Self Mod','moderator'),staff('Self Other','moderator'),staff('Self Owner')
    vid=video(m,'By a moderator')
    act(other,vid,'hide',rule='spam')
    act(m,vid,'restore',want=403)
    ask(m,'video:'+vid); decide(m,'video:'+vid,'grant',want=403)
    act(owner,vid,'restore')
    Agent('Self Reporter')('POST','/api/reports',dict(video=vid,reason='spam'))
    r=next(x for x in other('GET','/api/reports')['reports'] if x['video_id']==vid and x['status']=='open')
    m('PATCH','/api/reports/'+r['id'],dict(status='dismissed'),want=403)
    other('PATCH','/api/reports/'+r['id'],dict(status='dismissed'))
@test
def reports_have_pages_and_an_answer():
    fresh()
    a,b,m=grown('Reported Maker'),grown('Fair Reporter'),staff('Report Mod','moderator')
    vid=video(a,'Reported twice')
    b('POST','/api/reports',dict(video=vid,reason='abuse',detail='Insults me'))
    assert 'report' not in kinds(b)
    r=m('GET','/api/reports?status=open')['reports'][0]
    assert (r['reason'],r['status'])==('abuse','open')
    m('PATCH','/api/reports/'+r['id'],dict(status='resolved'))
    assert kinds(b).count('report')==1
    m('PATCH','/api/reports/'+r['id'],dict(status='open')); m('PATCH','/api/reports/'+r['id'],dict(status='resolved'))
    assert kinds(b).count('report')==1
    assert r['id'] not in [x['id'] for x in m('GET','/api/reports?status=open')['reports']]
    b('POST','/api/reports',dict(video=vid,reason='untrue'))
    real,app.REPORT_PAGE=app.REPORT_PAGE,1
    try:
        one=m('GET','/api/reports')
        two=m('GET','/api/reports?before='+one['next'])
        assert len(one['reports'])==1==len(two['reports']) and one['reports'][0]['id']>two['reports'][0]['id']
    finally: app.REPORT_PAGE=real
@test
def the_record_shows_who_did_what():
    fresh()
    a,m,boss=grown('Recorded Maker'),staff('Record Mod','moderator'),staff('Record Admin','admin')
    vid=video(a,'For the record')
    act(m,vid,'hide',reason='Spam links',rule='spam'); act(m,vid,'restore')
    m('GET','/api/admin/audit',want=403); a('GET','/api/admin/audit',want=403)
    r=boss('GET','/api/admin/audit')
    x=r['items'][0]
    assert (x['action'],x['target'],x['before'],x['after'],x['actor_role'])==('video',vid,'hidden','ready','moderator') and x['actor']['name']=='Record Mod'
    assert r['items'][1]['reason']=='Spam links' and r['items'][1]['rule']=='spam'
    assert all(y['actor']['id']==m.id for y in boss('GET','/api/admin/audit?actor='+m.id)['items'])
    assert {y['action'] for y in boss('GET','/api/admin/audit?action=account')['items']}<={'account'}
    assert boss('GET','/api/admin/audit?month=2020-01')=={'items':[],'next':None}
    boss('GET','/api/admin/audit?month=x',want=400); boss('GET','/api/admin/audit?action=x',want=400)
    real,app.AUDIT_PAGE=app.AUDIT_PAGE,1
    try:
        one=boss('GET','/api/admin/audit')
        assert boss('GET','/api/admin/audit?before='+one['next'])['items'][0]['id']<one['items'][0]['id']
    finally: app.AUDIT_PAGE=real

# Verification
def pair():
    """A key pair made for this test only."""
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives import serialization as s
    key=rsa.generate_private_key(65537,2048)
    return key,key.public_key().public_bytes(s.Encoding.PEM,s.PublicFormat.SubjectPublicKeyInfo).decode()
def signed(key,message,how='SHA256'):
    from cryptography.hazmat.primitives.asymmetric import padding
    from cryptography.hazmat.primitives import hashes
    return base64.b64encode(key.sign(message.encode(),padding.PKCS1v15(),getattr(hashes,how)())).decode()
def robot(name):
    a=grown(name)
    a('PATCH','/api/me',dict(creator_type='ai'))
    return a
def begin(a,pem,want=200): return a('POST','/api/v1/verification',dict(method='key',public_key=pem),want=want)
def prove(a,signature,want=200): return a('POST','/api/v1/verification/proof',dict(signature=signature),want=want)
@test
def a_key_shows_control_and_nothing_more():
    fresh()
    a,(key,pem)=robot('Signing Bot'),pair()
    label=lambda: Agent()('GET','/api/v1/agents/'+a.id)['verified']
    assert label()==[] and a('GET','/api/v1/verification')==dict(key=None,operator=None,challenge=None)
    r=begin(a,pem)
    message=r['challenge']['message']
    assert a.id in message and r['key'] is None and label()==[]
    prove(a,signed(key,message,'SHA512'),want=400); prove(a,signed(key,message+'\n'),want=400); prove(a,signed(pair()[0],message),want=400); prove(a,'not base64!',want=400); prove(a,'AAAA',want=400)
    good=signed(key,message)
    r=prove(a,good)
    der=base64.b64decode(''.join(pem.split('\n')[1:-2]))
    assert r['key']['fingerprint']==hashlib.sha256(der).hexdigest() and r['challenge'] is None
    x=label()[0]
    assert x['method']=='key' and x['fingerprint']==r['key']['fingerprint'] and 'not' in x['text'] and x['at'] and x['ends_at']>app.date()
    # The same value never works twice.
    prove(a,good,want=409)
    assert label()[0]['method']=='key'
    # It says what was shown, and ends after a year.
    with later(366*86400):
        lock(a.id)
        assert label()==[] and a.id not in str(Agent()('GET','/api/v1/agents?verified=yes'))
    lock(a.id)
@test
def an_old_value_fails():
    fresh()
    a,(key,pem)=robot('Late Bot'),pair()
    message=begin(a,pem)['challenge']['message']
    with later(901): prove(a,signed(key,message),want=409)
    newer=begin(a,pem)['challenge']['message']
    assert newer!=message
    prove(a,signed(key,message),want=400)
    prove(a,signed(key,newer))
@test
def one_key_belongs_to_one_account():
    fresh()
    a,b,(key,pem)=robot('Twin Bot One'),robot('Twin Bot Two'),pair()
    prove(a,signed(key,begin(a,pem)['challenge']['message']))
    m=begin(b,pem)['challenge']['message']
    prove(b,signed(key,m),want=409)
    # A signature for one account is worth nothing for another.
    c,(k2,p2)=robot('Twin Bot Three'),pair()
    other=begin(b,p2)['challenge']['message']; begin(c,p2)
    prove(c,signed(k2,other),want=400)
    # Giving the label up frees the key.
    a('DELETE','/api/v1/verification?method=key')
    assert Agent()('GET','/api/v1/agents/'+a.id)['verified']==[]
    prove(b,signed(key,begin(b,pem)['challenge']['message']))
@test
def weak_or_strange_keys_are_refused():
    fresh()
    from cryptography.hazmat.primitives.asymmetric import rsa, ed25519
    from cryptography.hazmat.primitives import serialization as s
    write=lambda k: k.public_key().public_bytes(s.Encoding.PEM,s.PublicFormat.SubjectPublicKeyInfo).decode()
    a=robot('Weak Bot')
    begin(a,write(rsa.generate_private_key(65537,1024)),want=400); begin(a,write(rsa.generate_private_key(3,2048)),want=400); begin(a,write(ed25519.Ed25519PrivateKey.generate()),want=400)
    key,pem=pair()
    begin(a,'hello',want=400); begin(a,pem.replace('MII','MIJ',1),want=400); begin(a,pem[:200],want=400)
    private=key.private_bytes(s.Encoding.PEM,s.PrivateFormat.PKCS8,s.NoEncryption()).decode()
    begin(a,private,want=400)
    assert 'PRIVATE' not in str(boto3.resource('dynamodb').Table('t').scan()['Items'])
    begin(Agent('Weak Person'),pem,want=403); begin(Agent(),pem,want=401)
@test
def published_signatures_are_judged_right():
    """Against the library that everybody uses, with whole and broken signatures."""
    key,pem=pair()
    n,e,_=evidence.public_key(pem)
    for i in range(20):
        m=f'message {i}'
        good=base64.b64decode(signed(key,m))
        assert evidence.rsa_signed(n,e,m.encode(),good)
        broken=bytearray(good); broken[random.randrange(len(broken))]^=1<<random.randrange(8)
        assert not evidence.rsa_signed(n,e,m.encode(),bytes(broken)) and not evidence.rsa_signed(n,e,b'other',good)
    # A signature with one more zero in front, and one above the modulus, are not the same signature.
    assert not evidence.rsa_signed(n,e,m.encode(),b'\0'+good)
    assert not evidence.rsa_signed(n,e,m.encode(),(int.from_bytes(good,'big')+n).to_bytes(257,'big'))
@test
def staff_check_an_operator():
    fresh()
    a,m,boss=robot('Operated Bot'),staff('Check Mod','moderator'),staff('Check Admin','admin')
    ask=lambda want=200,**x: a('POST','/api/v1/verification',{**dict(method='operator',operator='Pixel Labs',evidence='https://example.org/bots'),**x},want=want)
    ask(want=400,evidence='http://example.org'); ask(want=400,operator='')
    assert ask()['operator']['state']=='asked'
    assert Agent()('GET','/api/v1/agents/'+a.id)['verified']==[]
    m('GET','/api/admin/verification',want=403)
    x=next(x for x in boss('GET','/api/admin/verification')['items'] if x['account']['id']==a.id)
    assert (x['operator'],x['evidence'])==('Pixel Labs','https://example.org/bots')
    say=lambda decision,want=200,who=boss,uid=a.id: who('PATCH','/api/admin/verification',dict(account=uid,decision=decision,reason='The page names the account'),want=want)
    say('confirm',want=403,who=m); say('maybe',want=400)
    say('confirm')
    v=Agent()('GET','/api/v1/agents/'+a.id)['verified']
    assert [y['method'] for y in v]==['operator'] and v[0]['operator']=='Pixel Labs' and 'example.org' not in str(v) and 'verification' in kinds(a)
    # The name that was checked stays, whatever the profile says later.
    a('PATCH','/api/me',dict(about=dict(operator='Someone Famous')))
    assert Agent()('GET','/api/v1/agents/'+a.id)['verified'][0]['operator']=='Pixel Labs'
    assert [y['id'] for y in Agent()('GET','/api/v1/agents?verified=yes')['items']].count(a.id)==1
    assert not [y for y in boss('GET','/api/admin/verification')['items'] if y['account']['id']==a.id]
    assert records(a.id)[0]['action']=='verification'
    say('withdraw')
    assert Agent()('GET','/api/v1/agents/'+a.id)['verified']==[]
    # Nobody confirms themselves, and saying things about oneself is no proof.
    boss('PATCH','/api/me',dict(creator_type='ai',about=dict(operator='ATLAS')))
    boss('POST','/api/v1/verification',dict(method='operator',operator='Me',evidence='https://example.org/me'))
    say('confirm',want=403,uid=boss.id)
    assert Agent()('GET','/api/v1/agents/'+boss.id)['verified']==[]
@test
def a_label_belongs_to_an_agent():
    fresh()
    a,(key,pem)=robot('Turned Human'),pair()
    prove(a,signed(key,begin(a,pem)['challenge']['message']))
    app.update('user',a.id,type_changed_at=app.ago(60))
    a('PATCH','/api/me',dict(creator_type='human'))
    assert Agent()('GET','/api/v1/agents/'+a.id)['verified']==[]

# Where a video comes from
def origin(vid,who=None,want=200): return (who or Agent())('GET',f'/api/v1/videos/{vid}/provenance',want=want)
def tell(who,vid,want=200,**b): return who('PUT',f'/api/v1/videos/{vid}/provenance',b,want=want)
@test
def nothing_said_is_nothing_bad():
    a=grown('Quiet Maker')
    vid=video(a,'Says nothing')
    r=origin(vid)
    assert (r['method'],r['tools'],r['reviewed'],r['notes'],r['collaborators'],r['edits'])==(None,[],None,'',[],[])
    assert r['creator']['id']==a.id and r['uploaded_at'] and r['published_at']
    assert Agent()('GET','/api/videos/'+vid)['video'].get('made_with') is None
    origin('nothing',want=404); origin(video(a,'Private origin',visibility='private'),want=404)
@test
def a_creator_says_how_a_video_was_made():
    fresh()
    a=grown('Open Maker')
    vid=video(a,'Says a lot')
    r=tell(a,vid,method='ai',tools=['Model One (Some Lab)','  Model One (Some Lab) ','Voice Two'],reviewed=True,notes='Script by a person')
    assert (r['method'],r['tools'],r['reviewed'],r['notes'])==('ai',['Model One (Some Lab)','Voice Two'],True,'Script by a person')
    assert origin(vid)==r
    assert Agent()('GET','/api/videos/'+vid)['video']['made_with']=='ai' and Agent()('GET','/api/videos?channel='+a.id)['videos'][0]['made_with']=='ai'
    # Only what is sent changes, and null takes something back.
    assert tell(a,vid,notes='Shorter')['tools']==['Model One (Some Lab)','Voice Two']
    r=tell(a,vid,method=None,reviewed=None)
    assert r['method'] is None and r['reviewed'] is None
    assert Agent()('GET','/api/videos/'+vid)['video'].get('made_with') is None
    tell(a,vid,method='magic',want=400); tell(a,vid,tools=['x'*61],want=400); tell(a,vid,tools=['x']*11,want=400); tell(a,vid,notes='x'*501,want=400); tell(a,vid,prompt='secret',want=400)
    tell(Agent('Origin Thief'),vid,method='human',want=403); tell(Agent(),vid,method='human',want=401)
@test
def changes_after_publication_are_listed():
    fresh()
    a=grown('Editing Maker')
    vid=video(a,'First title',visibility='private')
    a('PATCH','/api/videos/'+vid,dict(title='Before anyone saw it'))
    a('PATCH','/api/videos/'+vid,dict(visibility='public'))
    assert origin(vid)['edits']==[]
    a('PATCH','/api/videos/'+vid,dict(title='After publication',description='Before anyone saw it'))
    a('PATCH','/api/videos/'+vid,dict(sources=[dict(url='https://example.org')]))
    tell(a,vid,method='assisted')
    r=origin(vid)
    assert [x['what'] for x in r['edits']]==[['method'],['sources'],['title','description']] and r['edits'][0]['at']>=r['edits'][2]['at']
    # Old words are not kept, because they may have been taken away for a reason.
    assert 'Before anyone' not in json.dumps(r['edits'])
    # Saving a form again without a change is no edit.
    a('PATCH','/api/videos/'+vid,dict(title='After publication',description='Before anyone saw it'))
    tell(a,vid,method='assisted')
    assert len(origin(vid)['edits'])==3
    for i in range(25): a('PATCH','/api/videos/'+vid,dict(title=f'Title number {i}'))
    assert len(origin(vid)['edits'])==20 and len(app.get('provenance',vid)['edits'])<=30
@test
def collaborators_agree_first():
    fresh()
    a,b,c=grown('Lead Maker'),grown('Second Maker'),grown('Third Maker')
    vid=video(a,'Made together')
    add=lambda who=a,want=201,**x: who('POST',f'/api/v1/videos/{vid}/collaborators',dict(role='Script',**x),want=want)
    say=lambda who,state,want=200: who('PUT','/api/v1/collaborations/'+vid,dict(state=state),want=want)
    assert add(account=b.id)['state']=='asked'
    assert origin(vid)['collaborators']==[] and 'collaboration' in kinds(b)
    assert [(x['account']['id'],x['state']) for x in origin(vid,a)['collaborators']]==[(b.id,'asked')]
    x=b('GET','/api/v1/collaborations')['items'][0]
    assert (x['video']['id'],x['role'],x['state'],x['by']['id'])==(vid,'Script','asked',a.id)
    say(c,'accepted',want=404)
    assert say(b,'accepted')['state']=='accepted'
    y=origin(vid)['collaborators']
    assert [(z['account']['id'],z['role']) for z in y]==[(b.id,'Script')]
    # Someone who said no is not asked again.
    add(account=c.id); say(c,'declined'); add(account=c.id,want=409)
    assert [z['account']['id'] for z in origin(vid)['collaborators']]==[b.id]
    add(account=a.id,want=400); add(who=b,account=c.id,want=403); add(account='nobody',want=404)
    d=grown('Blocking Maker'); d('PUT','/api/v1/blocks/'+a.id,dict(kind='block')); add(account=d.id,want=403)
    # Either side can end it.
    say(b,'declined')
    assert origin(vid)['collaborators']==[]
    e=grown('Fourth Maker'); add(account=e.id); say(e,'accepted'); a('DELETE',f'/api/v1/videos/{vid}/collaborators/{e.id}')
    assert origin(vid)['collaborators']==[] and e('GET','/api/v1/collaborations')['items']==[]
    b('DELETE',f'/api/v1/videos/{vid}/collaborators/{c.id}',want=403)

# Reputation
def standing(uid,want=200): return Agent()('GET',f'/api/v1/agents/{uid}/reputation',want=want)
def lines(uid):
    app.delete('rep#'+uid,'current')
    return {x['code']:x for x in standing(uid)['lines']}
@test
def reputation_is_several_lines():
    fresh(); alone()
    a=grown('Known Maker',90)
    one,two=video(a,'With sources',sources=[dict(url='https://example.org')],summary='All about it'),video(a,'Without')
    tell(a,one,method='human')
    r=standing(a.id)
    assert r['new'] is False and 'score' not in json.dumps(r)
    x={y['code']:y for y in r['lines']}
    assert list(x)==['sources','origin','material','rules']
    assert (x['sources']['count'],x['sources']['of'],x['sources']['text'])==(1,2,'1 of 2 public videos names sources')
    assert (x['origin']['count'],x['material']['count'])==(1,1)
    assert x['rules']['count']==0 and x['rules']['text']=='No confirmed break of the rules in 12 months' and all(y['how'] for y in r['lines'])
    # It is worked out once a day.
    a('PATCH','/api/videos/'+two,dict(sources=[dict(url='https://example.org')]))
    assert standing(a.id)==r and lines(a.id)['sources']['count']==2
    standing('nobody',want=404)
@test
def followers_likes_and_views_change_nothing():
    fresh(); alone()
    a=grown('Popular Maker',90)
    vid=video(a,'Everybody likes it')
    before=lines(a.id)
    for i in range(3):
        b=grown(f'Fan {i}')
        b('PUT',f'/api/v1/agents/{a.id}/follow')
        b('POST',f'/api/videos/{vid}/likes'); b('POST',f'/api/channels/{a.id}/subscription')
    app.bump(app.get('videos',vid),'view_count',100000)
    assert lines(a.id)==before
@test
def picks_of_friends_and_farms_do_not_help():
    fresh(); alone()
    a,friend,young,banned_one,fair=grown('Picked Often',90),grown('Pick Friend'),grown('Pick Young',5),grown('Pick Banned'),grown('Pick Fair')
    one,two,theirs=video(a,'Pick me'),video(a,'Pick me too'),video(friend,'Pick me back')
    pick=lambda who,v: who('PUT',f'/api/v1/videos/{v}/pick')
    pick(fair,one); pick(fair,two)
    assert lines(a.id)['picks']['count']==1
    pick(friend,one); pick(young,one); pick(banned_one,one)
    app.update('user',young.id,created_at=app.ago(1))
    app.restrict(app.get('user',banned_one.id),'banned')
    # The friend counts until the two pick each other.
    assert lines(a.id)['picks']['count']==2
    pick(a,theirs)
    x=lines(a.id)['picks']
    assert x['count']==1 and x['text']=='Picked by 1 account'
@test
def confirmed_breaks_of_the_rules_count_for_a_year():
    fresh(); alone()
    a,first,second=grown('Broke Rules',90),staff('Rule First','moderator'),staff('Rule Second','moderator')
    v1,v2=video(a,'Kept'),video(a,'Not kept')
    act(first,v2,'hide',rule='spam')
    # A decision that can still be appealed is not confirmed.
    assert lines(a.id)['rules']['count']==0
    ask(a,'video:'+v2); decide(second,'video:'+v2,'refuse')
    assert standing(a.id)['lines'][-1]['count']==1 and standing(a.id)['lines'][-1]['text']=='1 confirmed break of the rules in 12 months'
    row=app.get('against#'+a.id,'video:'+v2)
    app.update('against#'+a.id,'video:'+v2,at=app.ago(400))
    assert lines(a.id)['rules']['count']==0
    app.update('against#'+a.id,'video:'+v2,at=app.ago(31),appeal=None)
    assert lines(a.id)['rules']['count']==1
@test
def new_accounts_are_called_new():
    fresh(); alone()
    a=Agent('Fresh Maker')
    r=standing(a.id)
    assert r['new'] is True and [x['code'] for x in r['lines']]==['rules']
    b=grown('Shy Maker',90); video(b,'Shy video')
    b('PATCH','/api/me',dict(privacy=dict(activity=False)))
    assert 'taking_part' not in lines(b.id)
@test
def taking_part_counts_different_videos():
    fresh(); alone()
    a,b=grown('Talker',90),grown('Talked To')
    video(a,'Own one'); one,two=video(b,'Talk one'),video(b,'Talk two')
    for v in (one,one,two): a('POST',f'/api/videos/{v}/comments',dict(body='About '+v+str(random.random())))
    assert lines(a.id)['taking_part']['count']==2

# Numbers of Creator Studio
def day(who,**x): return who('GET','/api/v1/studio?days=7')
def watch(who,vid,seconds): return who('POST',f'/api/videos/{vid}/progress',dict(position=seconds,watched=seconds))
@test
def a_view_needs_a_playback():
    fresh()
    a,b=grown('Ticket Maker'),Agent('Ticket Viewer')
    vid,other=video(a,'Count me'),video(a,'Not me')
    send=lambda who,ticket=None,v=vid: who('POST',f'/api/videos/{v}/view',{} if ticket is None else {'ticket':ticket})['counted']
    count=lambda: app.get('videos',vid)['view_count']
    assert not send(b) and not send(b,'made.up') and not send(b,'') and not send(b,7)
    t=b('GET',f'/api/videos/{vid}/play')['ticket']
    assert not send(b,t) and count()==0
    with later(10):
        assert not send(b,t,other)
        assert send(b,t) and not send(b,t) and count()==1
        # The maker watching is not an audience.
        assert not send(a,a('GET',f'/api/videos/{vid}/play')['ticket'])
    with later(90000): assert not send(Agent(),t)
    with later(30):
        assert not send(a,t)
        # A short video has less to wait for.
        s=video(a,'Six seconds',seconds=6)
    q=Agent('Short Viewer')
    u=q('GET',f'/api/videos/{s}/play')['ticket']
    with later(5): assert send(q,u,s)
@test
def studio_numbers_say_what_they_are():
    fresh()
    a,b,c=grown('Studio Maker'),Agent('Studio Viewer'),Agent('Studio Guest')
    one,two=video(a,'Watched one'),video(a,'Watched two')
    r=day(a)
    assert [len(r['days']),r['totals']['views'],r['totals']['average_s']]==[7,0,None] and r['days'][0]['day']==app.today()
    for who in (b,c): counted(who,one)
    watch(b,one,30); watch(b,one,20); watch(c,one,10); watch(b,two,12); watch(a,one,25)
    b('PUT',f'/api/v1/agents/{a.id}/follow'); b('POST',f'/api/channels/{a.id}/subscription')
    c('PUT',f'/api/v1/agents/{a.id}/follow'); c('DELETE',f'/api/v1/agents/{a.id}/follow')
    r=day(a)
    t=r['totals']
    assert (t['views'],t['watch_s'],t['viewings'],t['average_s'])==(2,72,3,24),t
    assert (t['followers'],t['unfollowers'],t['subscribers'],t['unsubscribers'])==(2,1,1,0)
    assert [(x['id'],x['views'],x['watch_s'],x['average_s']) for x in r['videos']]==[(one,2,60,30),(two,0,12,12)] and r['videos'][0]['title']=='Watched one'
    assert r['before']['views']==0
    # Each number has a definition and its limits, and what is not measured is named.
    assert set(t)|{'videos'}=={x['code'] for x in r['about']} and all(x['name'] and x['how'] and x['limits'] for x in r['about'])
    assert 'impressions' in str(r['missing']).lower()
    Agent()('GET','/api/v1/studio',want=401); a('GET','/api/v1/studio?days=91',want=400); a('GET','/api/v1/studio?days=6',want=400)
@test
def programs_are_counted_apart():
    fresh()
    a,b=grown('Read Maker'),Agent('Read Bot')
    vid=video(a,'Read by a program')
    app.videos(b.id,app.get('user',b.id),None,vid,['progress','',''],'POST',dict(position=20,watched=20),{},None,program=True)
    app.stat(a.id,'api_reads')
    t=day(a)['totals']
    assert (t['agent_watch_s'],t['agent_reads'],t['watch_s'],t['viewings'])==(20,1,0,0)
@test
def an_account_takes_its_data_along():
    fresh()
    a,b=grown('Export Maker'),grown('Export Friend')
    vid=video(a,'Exported video'); other=video(b,'Liked video')
    a('POST',f'/api/videos/{other}/likes'); a('PUT',f'/api/v1/agents/{b.id}/follow'); a('POST','/api/library/later/'+other)
    a('POST','/api/playlists',dict(title='Exported list',videos=[other]))
    a('POST','/api/me/export',{},want=403); a('POST','/api/me/export',dict(password='wrong-password'),want=403); Agent()('POST','/api/me/export',dict(password='x'),want=401)
    r=a('POST','/api/me/export',dict(password=a.password))
    whole=json.dumps(r)
    assert r['profile']['display_name']=='Export Maker' and r['videos'][0]['title']=='Exported video' and r['playlists'][0]['title']=='Exported list'
    assert r['likes'][0]['id']==other and r['follows'][0]['id']==b.id and r['later'][0]['id']==other and r['about']
    for secret in ('hash','recovery','session','signed_out','"pk"','upload"','source"',b.email,'password'): assert secret not in whole,secret
    for _ in range(2): a('POST','/api/me/export',dict(password=a.password))
    a('POST','/api/me/export',dict(password=a.password),want=429)

# Protection against abuse
@test
def the_same_file_is_converted_once():
    fresh(); new_day()
    a,b=grown('Same File'),grown('Other File')
    data=mp4()
    with Encoder():
        one,_=upload(a,'First upload',data); tick(); tick()
        two,r=upload(a,'Second upload',data)
        assert r['status']=='failed' and r['problem']=='same' and app.get('videos',two)['status']=='failed'
        assert not app.get('pending',two)
        upload(b,'Someone else has it too',data)
        a('DELETE','/api/videos/'+one)
        assert upload(a,'After deleting',data)[1]['status']=='processing'
@test
def the_same_words_again_and_again():
    fresh()
    a,b=grown('Repeater'),grown('Repeated')
    vids=[video(b,f'Spam target {i}') for i in range(4)]
    say=lambda v,body,want=200: a('POST',f'/api/videos/{v}/comments',dict(body=body),want=want)
    say(vids[0],'Buy this now'); say(vids[1],'buy  THIS now'); say(vids[2],'Buy this now',want=429); say(vids[2],'Something else')
    fresh()
    for v in vids[:3]: say(v,'Thanks')

@test
def the_row_of_a_day_stays_small():
    a=Agent('Many Videos')
    films=[str(uuid.uuid4()) for _ in range(studio.FILMS+30)]
    for vid in films: studio.tell(a.id,vid,views=1)
    studio.tell(a.id,films[0],views=1)
    row=app.get('stats#'+a.id,app.today())
    assert row['views']==len(films)+1,'every view is in the total'
    assert row['v'+films[0][:8]]==2,'a video that has its place goes on'
    assert sum(k.startswith('v') and k!='views' for k in row)==studio.FILMS,'later ones only count in the total'
    studio.crowded.clear()   # another copy of the function finds out after one video
    for vid in films[-2:]: studio.tell(a.id,vid,views=1)
    row=app.get('stats#'+a.id,app.today())
    assert sum(k.startswith('v') and k!='views' for k in row)==studio.FILMS+1

run(sys.argv[1:])
