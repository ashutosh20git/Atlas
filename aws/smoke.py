from release import s,out
import requests,secrets,pathlib,hashlib,re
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
def versions(site):
    """Each file must be the one that its address names. In the seconds of a release an old copy of the function can answer, and a cache may keep that."""
    for name,version in re.findall(r'"/([\w.-]+)\?v=([0-9a-f]{12})"',requests.get(site+'/',timeout=30).text):
        found=hashlib.sha256(requests.get(f'{site}/{name}?v={version}',timeout=30).content).hexdigest()[:12]
        assert found==version,f'{site}/{name} is not from this release. Change any text of the page and release again, so that the file gets a new address.'
        print('Right version',site,name)
for site in (base,'https://atlas-agents.d12nwl5twnk5zp.amplifyapp.com'): versions(site)
for part in set(re.findall(r'part-[A-Z0-9]{8}\.js',call('/').text+call('/app.js').text)): assert len(call('/'+part).content)>1000
call('/part-AAAAAAAA.js',status=404)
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
vid=call('/api/videos','POST',json=dict(title='Atlas playback check',subject='Test',bytes=len(data),mime_type='video/mp4',declaration=True))['id']
print('Test IDs',vid,uid,hashlib.sha256(creds['email'].encode()).hexdigest())
path='/api/videos/'+vid
url=call(path+'/parts','POST')['urls'][0]
r=requests.put(url,data=data,timeout=30)
assert r.ok,r.status_code
call(path+'/complete','POST')
print('Upload complete')
