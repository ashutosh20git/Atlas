"""What staff decided about an account and its content, and how the account can ask for a second look.

A decision is one row of the account it is about. The person sees what happened and which rule it was,
never who decided or what staff wrote for each other. Someone else than the first decider looks at an appeal."""
from social import *

RULES={'spam':'Spam or misleading','harmful':'Harmful or dangerous','abuse':'Harassment or abuse','rights':'Uses work of others without permission','private':'Shows private information','fake':'Pretends to be someone else','untrue':'False statement about its origin or sources','other':'Breaks another rule'}
DONE={'suspended':'Your account was suspended','banned':'Your account was closed','cleared':'The words and pictures of your profile were taken away','hidden':'Your video was hidden','removed':'Your video was removed','closed':'Your playlist was closed','deleted':'Your comment was deleted'}
def rule_in(b):
    rule=b.get('rule') or None
    check(rule is None or rule in RULES,'Choose a rule')
    return rule
def row_of(uid,about): return get('against#'+uid,about)

def decided(by,uid,about,action,rule=None,title='',v=None):
    """Note a decision against an account and tell it. A new decision about the same thing can be appealed again."""
    old=row_of(uid,about)
    if old.get('appeal')=='open': delete('appeals',old['ask'])
    ends={'expires':now()+400*86400} if about.split(':')[0] in ('comment','profile') else {}
    put('against#'+uid,about,v=1,action=action,at=date(),by=by,title=title[:120],**({'rule':rule} if rule else {}),**ends)
    delete('rep#'+uid,'current')
    note(uid,'decision',v=v,text=DONE[action]+(f'. Rule: {RULES[rule]}' if rule else ''))
def lifted(by,uid,about):
    """Staff took a decision back. An appeal that waits for an answer is granted by that."""
    old=row_of(uid,about)
    if not old: return
    delete('rep#'+uid,'current')
    if old.get('appeal')=='open': return settle(by,old,uid,about,'granted','The decision was taken back.')
    if old.get('appeal')!='granted': delete('against#'+uid,about)
def settle(by,old,uid,about,state,answer):
    at=date()
    x=get('appeals',old['ask'])
    update('against#'+uid,about,appeal=state,answer=answer,answered_at=at,**({'expires':now()+90*86400} if state=='granted' else {}))
    put('appeals#done',str(time.time_ns())+secrets.token_hex(3),**{k:x[k] for k in x if k not in ('pk','sk')},state=state,answer=answer,decided_by=by,decided_at=at,expires=now()+400*86400)
    delete('appeals',old['ask'])
    delete('rep#'+uid,'current')
    note(uid,'appeal',text=('Your appeal was accepted. ' if state=='granted' else 'Your appeal was not accepted. ')+answer[:300])

def shown(x):
    asked=dict(state=x['appeal'],text=x['text'],at=x['asked_at'],answer=x.get('answer'),answered_at=x.get('answered_at')) if x.get('appeal') else None
    return dict(about=x['sk'],action=x['action'],rule=x.get('rule'),rule_text=RULES.get(x.get('rule')),at=x['at'],title=x['title'],open=x.get('appeal')!='granted',appeal=asked)
def standing_against(uid): return dict(items=sorted((shown(x) for x in rows('against#'+uid,200)),key=lambda x:x['at'],reverse=True),next=None)
def ask_again(uid,b):
    about,said=b['about'],text(b,'text',1000,10,'Your appeal')
    old=row_of(uid,about)
    check(old and old.get('appeal')!='granted','There is no decision to appeal',404)
    check(not old.get('appeal'),'You have appealed this decision already',409)
    limit('appeals'+uid,10,86400)
    ask=str(time.time_ns())+secrets.token_hex(3)
    # Both rows are written or none, so an appeal never waits where staff cannot see it.
    row=dict(key('appeals',ask),v=1,uid=uid,about=about,text=said,at=date(),first=old['by'],action=old['action'],title=old['title'],decision_at=old['at'],**({'rule':old['rule']} if old.get('rule') else {}))
    done=together(('Put',dict(Item=row)),('Update',dict(Key=key('against#'+uid,about),UpdateExpression='SET appeal=:o,#t=:t,asked_at=:at,ask=:ask',ConditionExpression='attribute_not_exists(appeal) AND #a=:when',
        ExpressionAttributeNames={'#t':'text','#a':'at'},ExpressionAttributeValues={':o':'open',':t':said,':at':row['at'],':ask':ask,':when':old['at']})))
    check(done,'You have appealed this decision already',409)
    return shown(row_of(uid,about))

def allowed_to_judge(uid,staff,x):
    """Why someone may not decide an appeal, or None."""
    if x['uid']==uid: return 'You cannot decide about yourself'
    if x['first']==uid: return 'Another member of staff has to decide this, because the first decision was yours'
    if x['about'] in ('account','profile') and staff not in ('owner','admin'): return 'An admin has to decide about accounts'
def queue(uid,staff,q):
    """Open appeals, the longest waiting first, or the ones that were decided, newest first."""
    done=q.get('state')=='decided'
    check(q.get('state') in (None,'','open','decided'),'Unknown state')
    found=rows('appeals#done',51,q.get('before') or None,exact=False) if done else list(scan('appeals',200,forward=True))
    page=found[:50]
    meet({x['uid'] for x in page}|{x['first'] for x in page}|{x['decided_by'] for x in page if done})
    def who(i): return card(i) if person(i) else dict(id=i,name='Unknown')
    return dict(items=[dict(id=x['sk'],about=x['about'],action=x['action'],rule=x.get('rule'),title=x['title'],text=x['text'],at=x['at'],decision_at=x['decision_at'],account=who(x['uid']),first=who(x['first']),
        **(dict(state=x['state'],answer=x['answer'],decided_by=who(x['decided_by']),decided_at=x['decided_at']) if done else dict(refused=allowed_to_judge(uid,staff,x)))) for x in page],
        waiting=None if done else len(found),next=page[-1]['sk'] if done and len(found)>50 else None)
def judge(uid,staff,b,undo):
    """Answer an appeal. undo(x) takes the first decision back."""
    x=get('appeals',str(b.get('id') or '-'))
    check(x,'This appeal was decided already',404)
    why=allowed_to_judge(uid,staff,x)
    check(not why,why,403)
    check(b.get('decision') in ('grant','refuse'),'Grant or refuse the appeal')
    answer=text(b,'answer',500,3,'The answer')
    state='granted' if b['decision']=='grant' else 'refused'
    old=row_of(x['uid'],x['about'])
    check(old.get('ask')==x['sk'],'This appeal was decided already',404)
    kind,_,target=x['about'].partition(':')
    audit(uid,staff,'appeal',target or x['uid'],x['action'],state,answer)
    if state=='granted': undo(x)
    settle(uid,old,x['uid'],x['about'],state,answer)
    return {'state':state}

ACTIONS=('report','account','video','comment','playlist','role','site','topic','inbox','activity','appeal','verification')
def record(q,size):
    """What staff did, newest first, month by month."""
    month=q.get('month') or today()[:7]
    check(re.fullmatch(r'20\d\d-(0[1-9]|1[0-2])',month),'Choose a month')
    action,actor=q.get('action') or None,q.get('actor') or None
    check(action is None or action in ACTIONS,'Unknown action')
    found,at,more=[],None,None
    # With a filter, up to 1000 lines are looked through at a time.
    for n,x in enumerate(scan('audit#'+month,1000 if action or actor else size+1,q.get('before') or None,exact=False)):
        if len(found)==size:
            more=at
            break
        at=x['sk']
        if (not action or x['action']==action) and (not actor or x['actor']==actor): found.append(x)
    else:
        if (action or actor) and at and n==999: more=at
    meet({x['actor'] for x in found}|{x['target'] for x in found if x['action'] in ('account','role','verification')})
    def name(i): return person(i).get('display_name','Unknown')
    return dict(items=[dict(id=x['sk'],at=x['at'],actor=dict(id=x['actor'],name=name(x['actor'])),actor_role=x.get('actor_role'),action=x['action'],target=x['target'],
        target_name=name(x['target']) if x['action'] in ('account','role','verification') else None,before=x.get('before'),after=x.get('after'),reason=x.get('reason'),rule=x.get('rule')) for x in found],next=more)
