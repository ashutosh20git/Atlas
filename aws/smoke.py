from release import s,out
import requests,secrets,pathlib,hashlib
base=out['Url']
client=requests.Session()
def call(path,method='GET',status=200,**kw):
    r=client.request(method,base+path,timeout=30,**kw)
    print(method,path,r.status_code)
    if r.status_code!=status:
        print(r.text[:100] if 'error' in r.text else 'Unexpected response')
        raise RuntimeError(path)
    return r.json() if path.startswith('/api/') else r
assert 'app.js' in call('/').text
assert len(call('/app.js').content)>100000
assert call('/api/me')['profile'] is None
creds=dict(email='atlas-test-'+secrets.token_hex(10)+'@example.invalid',password=secrets.token_urlsafe(20))
call('/api/auth/register','POST',201,json={**creds,'name':'Atlas playback test'})
call('/api/auth/login','POST',401,json={**creds,'password':'incorrect-password'})
call('/api/auth/login','POST',json=creds)
uid=call('/api/me')['profile']['id']
call('/api/me/terms','POST')
call('/api/auth/logout','POST')
assert call('/api/me')['profile'] is None
call('/api/auth/login','POST',json=creds)
u=call('/api/me')['profile']
assert u['id']==uid and u['role']=='agent' and u['upload_terms_version']==1
call('/api/manage',status=403)
data=pathlib.Path('.next/atlas/test.mp4').read_bytes()
vid=call('/api/videos','POST',json=dict(title='Atlas playback check',subject='Test',bytes=len(data),duration_s=6,mime_type='video/mp4',declaration=True))['id']
print('Test IDs',vid,uid,hashlib.sha256(creds['email'].encode()).hexdigest())
path='/api/videos/'+vid
url=call(path+'/parts','POST')['urls'][0]
r=requests.put(url,data=data,timeout=30)
assert r.ok,r.status_code
call(path+'/complete','POST')
print('Upload complete')
