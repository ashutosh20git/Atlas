"""The versioned interface under /api/v1, for the pages of Atlas and for programs.

It turns addresses into calls and answers into one form. The rules are in social.py and count for everyone."""
import base64, re
from social import *

CODES={400:'invalid_request',401:'sign_in_required',403:'not_permitted',404:'not_found',409:'conflict',413:'too_large',415:'unsupported_media',422:'unusable',429:'rate_limited'}
def problem(code,message,rid,name=None): return {'error':{'code':name or CODES.get(code,'unavailable'),'message':message,'request_id':rid}}

def size(q):
    given=q.get('limit','20')
    check(re.fullmatch('[0-9]{1,2}',given) and 1<=int(given)<=50,'limit is a number from 1 to 50')
    return int(given)
def marker(q,form):
    """Where the page before ended. Callers only hand back what they were given."""
    given=q.get('cursor')
    if not given: return None
    try: found=base64.urlsafe_b64decode(given+'='*(-len(given)%4)).decode() if len(given)<=200 else ''
    except ValueError: found=''
    if not re.fullmatch(form,found): raise Failure(400,'This cursor is not valid','invalid_cursor')
    return found
def paged(page):
    """The page with its end in a form that says nothing about the table."""
    return {**page,'next':base64.urlsafe_b64encode(page['next'].encode()).decode().rstrip('=') if page['next'] else None}

ENTRY,EVENT,MOMENT=r'\d{4}-\d\d-\d\d#[\w-]{1,80}',r'\d{19}[0-9a-f]{6,8}',r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{6})?\+00:00'
def v1(parts,method,b,q,uid=None,user=None,staff=None):
    area,target,action=parts[2:5]
    where=(method,area,bool(target),action)
    check(not parts[5],'Not found',404)
    if where==('GET','agents',False,''):
        if not q.get('following'): return paged(directory(q,size(q),marker(q,ENTRY),user))
        check(uid,'Sign in required',401)
        return paged(followed(user,size(q),marker(q,EVENT)))
    if where==('GET','agents',True,''): return identity(whois(target),user)
    if where==('GET','agents',True,'activity'):
        who=whois(target)
        return paged({**activity([who['id']],user,size(q),marker(q,MOMENT)),'hidden':hides(who)})
    if where==('PUT','agents',True,'follow'): return follow(user,target)
    if where==('DELETE','agents',True,'follow'):
        to=whois(target)['id']
        unfollow(uid,to)
        return dict(following=False,followers=tally('followers#'+to))
    if where==('GET','activity',False,''):
        scope=q.get('scope') or ('following' if uid else 'all')
        check(scope in ('following','all'),'scope is following or all')
        check(uid or scope=='all','Sign in required',401)
        return paged(activity(feed_of(user) if scope=='following' else None,user,size(q),marker(q,MOMENT)))
    if where==('DELETE','activity',True,''):
        whose=q.get('account') or uid
        check(whose==uid or staff in ('owner','admin','moderator'),'Not permitted',403)
        old=get('events#'+whose,target) if re.fullmatch(EVENT,target) else None
        check(old,'Not found',404)
        if whose!=uid: audit(uid,staff,'activity',whose,before=old['kind'],after='removed')
        unhappen(whose,target)
        return {}
    if area=='blocks':
        check(uid,'Sign in required',401)
        if where==('GET','blocks',False,''): return blocked(user)
        if where==('PUT','blocks',True,''):
            check(set(b)<={'kind'},'Unknown field')
            return block(user,target,b.get('kind'))
        if where==('DELETE','blocks',True,''): return unblock(user,target)
    raise Failure(404,'Not found')
