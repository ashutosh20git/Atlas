"""Who may take part and what everyone may see: bans, public videos, names that look official, and a record of what staff did."""
import re, secrets, time, unicodedata
from itertools import islice
from core import *

ban_list={'until':0,'who':frozenset()}
def banned():
    """Accounts whose channel, videos and playlists nobody sees. Read again every 30 seconds.

    The videos themselves do not change, so lifting a ban brings everything back at once."""
    if ban_list['until']<now(): ban_list.update(who=frozenset(x['sk'] for x in scan('banned',20000,exact=False)),until=now()+30)
    return ban_list['who']
def restrict(user,state):
    """Change the state of an account. When it stops half way, the same button works again."""
    uid=user['id']
    if state=='banned': put('banned',uid,at=date())
    else: delete('banned',uid)
    # Sessions from before a ban stay closed when it is lifted.
    update('user',uid,state=state,**({'signed_out':time.time_ns()} if state=='banned' else {}))
    ban_list['until']=0
def complete(users):
    """Bans from before this list existed are added when staff open the accounts."""
    for u in users:
        if u.get('state')=='banned' and add_once('banned',u['id'],at=date()): ban_list['until']=0

def open_to_all(v): return v.get('visibility','public') in ('public','unlisted')
def listed(v): return v['status']=='ready' and v.get('visibility','public')=='public'
def allowed(v): return v['uploader_id'] not in banned()
def latest(n): return [v for v in islice(newest('feed',n),n) if allowed(v)]
def open_list(x): return bool(x) and x['visibility']=='public' and not x.get('closed')
def watchable(v,uid=None): return bool(v) and v['status']=='ready' and (open_to_all(v) or v['uploader_id']==uid) and allowed(v)

def because(b,needed):
    """The reason staff gave. It is kept in the record and not shown to anyone else."""
    return text(b,'reason',500,3 if needed else 0,'The reason') or None
def audit(actor,role,action,target,before=None,after=None,reason=None,rule=None):
    """One row for each staff action, written before the action, so none goes unrecorded.

    No addresses, passwords or message text."""
    row=dict(at=date(),actor=actor,actor_role=role,action=action,target=target,before=before,after=after,reason=reason,rule=rule)
    put('audit#'+today()[:7],str(time.time_ns())+secrets.token_hex(3),**{k:x for k,x in row.items() if x is not None})

# Names made only of these words look like the people who run Atlas.
RESERVED=re.compile('(admins?|administrators?|atlas|official|moderators?|moderation|mods?|support|help|staff|team|system|root|security|owner)+[0-9]*')
def official(name):
    """Whether a channel name looks like the people who run Atlas."""
    plain=''.join(c for c in unicodedata.normalize('NFKD',name).lower() if not unicodedata.combining(c))
    words=re.findall('[a-z0-9]+',plain)
    parts=[w for w in words if w not in ('the','a','an','of','your','real')]
    return bool(RESERVED.fullmatch(''.join(words)) or RESERVED.fullmatch(''.join(parts))) or ('atlas' in parts and any(w!='atlas' and RESERVED.fullmatch(w) for w in parts))
OFFICIAL='This name is reserved for the people who run Atlas. Choose another'
