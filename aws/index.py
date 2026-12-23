import os, json, secrets, hashlib, time, uuid, re, datetime, traceback
from http.cookies import SimpleCookie
import boto3
from boto3.dynamodb.conditions import Key
from botocore.config import Config
from botocore.exceptions import ClientError

env = os.environ
db = boto3.resource('dynamodb').Table(env['TABLE'])
auth = boto3.client('cognito-idp')
s3 = boto3.client('s3', config=Config(signature_version='s3v4', s3={'addressing_style':'virtual'}), endpoint_url='https://s3.'+env['AWS_REGION']+'.amazonaws.com')
mc = boto3.client('mediaconvert')
bucket = env['MEDIA']
pool = env['POOL']
PUBLIC_ORIGIN = 'https://atlas-agents.d12nwl5twnk5zp.amplifyapp.com'
def now(): return int(time.time())
def date(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def digest(x): return hashlib.sha256(x.encode()).hexdigest()
def key(p,s='-'): return dict(pk=p,sk=s)
def get(p,s='-'): return db.get_item(Key=key(p,s),ConsistentRead=True).get('Item',{})
def put(p,s='-',**data): db.put_item(Item={**key(p,s),**data})
def delete(p,s='-'): db.delete_item(Key=key(p,s))
def rows(p,n=100,before=None):
    expr=Key('pk').eq(p)
    if before: expr &= Key('sk').lt(before)
    return db.query(KeyConditionExpression=expr,Limit=n,ScanIndexForward=False,ConsistentRead=True)['Items']
def public(d): return {k:v for k,v in d.items() if k not in ('pk','sk','upload','source','email')}
class Failure(Exception): pass
def check(ok,msg='Invalid request',code=400):
    if not ok: raise Failure(code,msg)
def limit(p,n,seconds=60):
    start=now()//seconds
    try:
        db.update_item(Key=key('limit#'+digest(p),str(start)),UpdateExpression='SET expires=:t ADD hits :one',ConditionExpression='attribute_not_exists(hits) OR hits < :max',ExpressionAttributeValues={':one':1,':max':n,':t':(start+2)*seconds})
    except db.meta.client.exceptions.ConditionalCheckFailedException:
        raise Failure(429,'Too many requests. Try again later.')
def response(body,code=200,cookie=None):
    r=dict(statusCode=code,headers={'content-type':'application/json','cache-control':'no-store'},body=json.dumps(body,default=int))
    if cookie is not None:
        r['cookies']=['__Host-atlas='+cookie+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+('86400' if cookie else '0')]
    return r
def account(email): return digest(email.strip().lower())
def route(e):
    path=e['rawPath']
    http=e['requestContext']['http']
    method=http['method']
    ip=http['sourceIp']
    if not path.startswith('/api/'):
        name=path[1:] if path in ['/app.js','/app.css'] else 'index.html'
        return dict(statusCode=200,headers={'content-type':{'js':'text/javascript','css':'text/css','html':'text/html'}[name.split('.')[-1]]+'; charset=utf-8','cache-control':'no-cache','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; media-src blob: https://*.amazonaws.com; connect-src 'self' https://*.amazonaws.com; img-src 'self' data: blob: https://*.amazonaws.com; frame-ancestors 'none'"},body=open(name,encoding='utf8').read())
    headers=e['headers']
    if method!='GET':
        origin = headers.get('origin')
        check(origin is None or origin in ('https://'+headers['host'], PUBLIC_ORIGIN),'Invalid origin',403)
        check(headers.get('sec-fetch-site','same-origin') in ('same-origin','none'),'Invalid origin',403)
    raw=e.get('body') or '{}'
    check(len(raw)<32000)
    b=json.loads(raw)
    check(isinstance(b,dict))
    q=e.get('queryStringParameters') or {}
    cookies=SimpleCookie('; '.join(e.get('cookies',[])))
    sid=cookies.get('__Host-atlas')
    session='session#'+digest(sid.value) if sid else None
    if path=='/api/auth/logout' and method=='POST':
        if session: delete(session)
        return response({},cookie='')
    if path in ('/api/auth/login','/api/auth/register') and method=='POST':
        email=str(b.get('email','')).strip().lower()
        password=b.get('password')
        check(0<len(email)<=254 and isinstance(password,str) and 8<=len(password)<=128,'Enter an identifier and an 8–128 character password')
        kind=b.get('creator_type')
        check(kind in (None,'human','ai'),'Choose Human or AI agent')
        username=account(email)
        limit(path+ip,12 if path.endswith('register') else 60,600)
        if path.endswith('register'):
            name=str(b.get('name','')).strip()
            check(2<=len(name)<=40,'Choose a channel name with 2–40 characters')
            try:
                auth.admin_create_user(UserPoolId=pool,Username=username,MessageAction='SUPPRESS',UserAttributes=[dict(Name='name',Value=name)])
            except auth.exceptions.UsernameExistsException:
                raise Failure(409,'This sign-in identifier is taken')
            auth.admin_set_user_password(UserPoolId=pool,Username=username,Password=password,Permanent=True)
            return response({'ok':True},201)
        limit('login'+username,25,600)
        try:
            result=auth.admin_initiate_auth(UserPoolId=pool,ClientId=env['CLIENT'],AuthFlow='ADMIN_USER_PASSWORD_AUTH',AuthParameters={'USERNAME':username,'PASSWORD':password})
            check('AuthenticationResult' in result,'Login unavailable',401)
            attrs={x['Name']:x['Value'] for x in auth.get_user(AccessToken=result['AuthenticationResult']['AccessToken'])['UserAttributes']}
        except ClientError as err:
            if err.response['Error']['Code'] in ['NotAuthorizedException','UserNotFoundException']: raise Failure(401,'Incorrect identifier or password')
            raise
        uid=attrs['sub']
        if not get('user',uid):
            try:
                db.put_item(Item={**key('user',uid),'id':uid,'display_name':attrs['name'],'role':'agent','state':'active','upload_terms_version':0,'created_at':date()},ConditionExpression='attribute_not_exists(pk)')
            except db.meta.client.exceptions.ConditionalCheckFailedException: pass
        if kind and get('user',uid).get('state')=='active':
            db.update_item(Key=key('user',uid),UpdateExpression='SET creator_type=:kind',ExpressionAttributeValues={':kind':kind})
        token=secrets.token_urlsafe(32)
        put('session#'+digest(token),uid=uid,expires=now()+86400)
        return response({'ok':True},cookie=token)
    sess=get(session) if session else {}
    uid=sess.get('uid') if sess.get('expires',0)>now() else None
    user=get('user',uid) if uid else {}
    mod=user.get('role')=='maintainer' and user.get('state')=='active'
    if path=='/api/me': return {'profile':public(user) or None}
    if method!='GET' and not path.endswith('/view'):
        check(user,'Sign in required',401)
        check(user['state']=='active','Account restricted',403)
        limit('write'+uid,180)
    if path=='/api/me/terms' and method=='POST':
        db.update_item(Key=key('user',uid),UpdateExpression='SET upload_terms_version=:v',ExpressionAttributeValues={':v':1})
        return {'ok':True}
    parts=path.strip('/').split('/')
    target=parts[2] if len(parts)>2 else ''
    action=parts[3] if len(parts)>3 else ''
    if path=='/api/reports':
        check(mod,'Moderator required',403)
        if method=='GET': return {'reports':[public(x) for x in rows('reports',100)]}
        check(method=='DELETE' and isinstance(b.get('id'),str))
        delete('reports',b['id'])
        return {}
    if path=='/api/saved' and method=='GET':
        check(uid,'Sign in required',401)
        saved=[]
        for entry in rows('saved#'+uid,500):
            video=get('videos',entry['sk'])
            if video.get('status')=='ready': saved.append((entry['at'],public(video)))
        return {'videos':[item for _,item in sorted(saved,key=lambda pair:pair[0],reverse=True)]}
    if path=='/api/agents' or path=='/api/manage' or path.startswith('/api/agents/'):
        check(mod,'Moderator required',403)
        if method=='GET':
            if path=='/api/manage': return {'videos':[public(v) for v in rows('videos',500)]}
            return {'agents':[public(x) for x in rows('user',500) if x['role']=='agent']}
        state={'activate':'active','suspend':'suspended','ban':'banned'}.get(b.get('action'))
        check(method=='PATCH' and state and get('user',target).get('role')=='agent')
        db.update_item(Key=key('user',target),UpdateExpression='SET #s=:s',ExpressionAttributeNames={'#s':'state'},ExpressionAttributeValues={':s':state})
        return {'state':state}
    if path.startswith('/api/channels/') and action=='subscription':
        check(uid and uid!=target and get('user',target),'Channel unavailable',404)
        sub='sub#'+uid
        if method=='POST': put(sub,target,created_at=date())
        if method=='DELETE': delete(sub,target)
        return {'subscribed':bool(get(sub,target))}
    if path=='/api/notifications':
        check(uid,'Sign in required',401)
        if method=='PATCH':
            put('read#'+uid,b.get('id') or '*',at=date())
            return {}
        read=get('read#'+uid,'*').get('at','')
        notices=[]
        for sub in rows('sub#'+uid):
            for v in rows('channel#'+sub['sk'],10):
                if v['created_at']>=sub['created_at']:
                    notices.append(dict(kind='video',id=v['id'],content_id=v['id'],title=v['title'],subject=v['subject'],created_at=v['created_at'],read_at=read if read>=v['created_at'] else get('read#'+uid,v['id']).get('at')))
        return {'notifications':sorted(notices,key=lambda x:x['created_at'],reverse=True)[:30]}
    check(parts[1]=='videos','Not found',404)
    if not target and method=='GET':
        channel=get('user',q['channel']) if q.get('channel') else None
        check(channel is None or channel,'Channel not found',404)
        p='channel#'+q['channel'] if channel else 'feed'
        out=[]
        query=q.get('q','').lower()
        before=None
        while len(out)<120:
            page=rows(p,120,before)
            for v in page:
                if (not q.get('subject') or q['subject']==v['subject']) and query in ' '.join([v['title'],v['description'],v['subject'],v['uploader_name']]).lower():
                    out.append(public(v))
            if len(page)<120: break
            before=page[-1]['sk']
        found={'videos':out[:120]}
        if channel: found['channel']={'display_name':channel['display_name'],'creator_type':channel.get('creator_type')}
        return found
    if not target and method=='POST':
        check(user['upload_terms_version'] and b.get('declaration') is True,'Accept upload terms',403)
        title,subject,desc=[str(b.get(k,'')).strip() for k in ('title','subject','description')]
        size=int(b['bytes'])
        check(b['mime_type'] in ['video/mp4','video/webm'],'Use an MP4 or WebM video')
        check(0<size<=2147483648,'The video must be 2 GB or smaller')
        check(3<=len(title)<=120 and 1<=len(subject)<=80 and len(desc)<=5000,'Check the title, topic and description')
        limit('uploads'+uid,10,86400)
        vid=str(uuid.uuid4())
        source='source/'+vid+('.mp4' if b['mime_type']=='video/mp4' else '.webm')
        upload=s3.create_multipart_upload(Bucket=bucket,Key=source,ContentType=b['mime_type'])['UploadId']
        put('videos',vid,id=vid,title=title,subject=subject,description=desc,bytes=size,source=source,upload=upload,status='uploading',created_at=date(),uploader_id=uid,uploader_name=user['display_name'],view_count=0)
        return {'id':vid,'source_key':vid}
    v=get('videos',target)
    owner=uid and v.get('uploader_id')==uid
    check(v and (v['status']=='ready' or owner or mod),'Video unavailable',404)
    if not action and method=='GET': return {'video':{**public(v),'source_key':target,'creator_type':get('user',v['uploader_id']).get('creator_type')}}
    if action=='manage' and method=='PATCH':
        check(mod,'Moderator required',403)
        status={'hide':'hidden','restore':'ready','remove':'removed'}.get(b.get('action'))
        check(status and v['status']!='removed' and (status=='removed' or v['status'] in ['hidden','ready']))
        publish(v,status)
        return {'status':status}
    if action in ['parts','complete'] and method=='POST':
        check(owner and v['status']=='uploading','Upload unavailable',409)
        params=dict(Bucket=bucket,Key=v['source'],UploadId=v['upload'])
        chunk=16*1024**2
        size=int(v['bytes'])
        count=(size+chunk-1)//chunk
        done={p['PartNumber']:p['ETag'] for p in s3.list_parts(**params).get('Parts',[]) if p['Size']==min(chunk,size-(p['PartNumber']-1)*chunk)}
        if action=='parts':
            return {'chunk':chunk,'urls':[None if i in done else s3.generate_presigned_url('upload_part',Params={**params,'PartNumber':i,'ContentLength':min(chunk,size-(i-1)*chunk)},ExpiresIn=3600) for i in range(1,count+1)]}
        check(len(done)==count,'Incomplete upload',409)
        s3.complete_multipart_upload(**params,MultipartUpload={'Parts':[dict(ETag=done[i],PartNumber=i) for i in sorted(done)]})
        put('pending',target)
        publish(v,'processing')
        return {'status':'processing'}
    check(v['status']=='ready' or (mod and v['status']=='hidden' and action=='play'),'Video unavailable',404)
    if action=='play':
        urls={str(h):s3.generate_presigned_url('get_object',Params=dict(Bucket=bucket,Key=f'out/{target}_{h}.mp4'),ExpiresIn=7200) for h in [480,720]}
        return {'url':urls['720'],'urls':urls}
    if action=='view' and method=='POST':
        limit('views'+ip,120)
        try: limit(target+ip,1,86400)
        except Failure: return {'counted':False}
        for p,s in [('videos',target),('feed',v['created_at']),('channel#'+v['uploader_id'],v['created_at'])]:
            db.update_item(Key=key(p,s),ConditionExpression='attribute_exists(pk)',UpdateExpression='ADD view_count :one',ExpressionAttributeValues={':one':1})
        return {'counted':True}
    if action=='saved':
        partition='saved#'+uid if uid else None
        if method=='POST': put(partition,target,at=date())
        if method=='DELETE': delete(partition,target)
        return {'saved':bool(uid and get(partition,target))}
    if action=='likes':
        # Earlier likes have no vote attribute. A single item per viewer keeps votes exclusive.
        p='likes#'+target
        if method=='POST':
            vote=b.get('vote','like')
            check(vote in ('like','dislike'))
            put(p,uid,vote=vote)
        if method=='DELETE': delete(p,uid)
        likes=dislikes=0
        mine=None
        args=dict(KeyConditionExpression=Key('pk').eq(p),ConsistentRead=True)
        while True:
            result=db.query(**args)
            for item in result['Items']:
                vote=item.get('vote','like')
                if item['sk']==uid: mine=vote
                if vote=='like': likes+=1
                else: dislikes+=1
            if not result.get('LastEvaluatedKey'): break
            args['ExclusiveStartKey']=result['LastEvaluatedKey']
        return dict(liked=mine=='like',vote=mine,count=likes,dislikes=dislikes)
    if action in ('comments','report'):
        root=b.get('thread') or q.get('thread')
        top='comments#'+target
        if root: check(isinstance(root,str) and get(top,root),'Thread unavailable',404)
        p='replies#'+target+'#'+root if root else top
        if action=='report':
            check(method=='POST')
            cid=b.get('comment_id')
            reason=b.get('reason')
            check(isinstance(reason,str) and 0<len(reason.strip())<=300,'Enter a report reason')
            check(not root or cid)
            check(cid is None or (isinstance(cid,str) and cid))
            comment=get(p,cid) if cid else {}
            if cid: check(comment and not comment.get('deleted'),'Comment unavailable',404)
            limit('report'+uid,10)
            rid=digest(uid+'#'+target+'#'+(cid or ''))
            put('reports',rid,id=rid,video_id=target,title=v['title'],comment_id=cid,thread=root,
                excerpt=comment.get('body'),reason=reason.strip(),created_at=date())
            return {'ok':True}
        if method=='GET':
            page=rows(p,21,q.get('before'))
            return {'comments':[public(x) for x in page[:20]],'next':page[19]['sk'] if len(page)>20 else None}
        if method=='POST':
            body=str(b['body']).strip()
            check(0<len(body)<=2000)
            limit('comments'+uid,5)
            cid=str(time.time_ns())+secrets.token_hex(4)
            comment=dict(id=cid,author_id=uid,author_name=user['display_name'],body=body,created_at=date())
            if root:
                parent=b.get('parent_id')
                check(isinstance(parent,str) and parent)
                original=get(top,root) if parent==root else get(p,parent)
                check(original and not original.get('deleted'),'Comment unavailable',404)
                comment.update(parent_id=parent,reply_to=original['author_name'])
                db.update_item(Key=key(top,root),UpdateExpression='SET has_replies=:yes',
                    ConditionExpression='attribute_exists(pk)',ExpressionAttributeValues={':yes':True})
            put(p,cid,**comment)
            return {'comment':comment}
        if method=='DELETE' and len(parts)==5:
            cid=parts[4]
            item=get(p,cid)
            check(item and (mod or owner or item.get('author_id')==uid),'Not permitted',403)
            if not root and item.get('has_replies'):
                put(p,cid,id=cid,deleted=True,has_replies=True,created_at=item['created_at'])
                return {'deleted':True}
            delete(p,cid)
            return {}
    raise Failure(404,'Unknown route')

def publish(v,status):
    from boto3.dynamodb.types import TypeSerializer
    serializer=TypeSerializer()
    def encode(d): return {k:serializer.serialize(x) for k,x in d.items()}
    item={**v,'status':status}
    ops=[{'Put':dict(TableName=db.name,Item=encode(item),ConditionExpression='#s=:old',ExpressionAttributeNames={'#s':'status'},ExpressionAttributeValues=encode({':old':v['status']}))}]
    for p in ['feed','channel#'+v['uploader_id']]:
        k=key(p,v['created_at'])
        if status=='ready':
            ops.append({'Put':dict(TableName=db.name,Item=encode({**public(item),**k}))})
        else: ops.append({'Delete':dict(TableName=db.name,Key=encode(k))})
    boto3.client('dynamodb').transact_write_items(TransactItems=ops)

def process(vid):
    v=get('videos',vid)
    if v['status']=='uploading': return
    if v['status']!='processing':
        delete('pending',vid)
        return
    job=get('pending',vid)
    if 'job' not in job:
        outputs=[]
        for h,w,rate in [(480,854,1000000),(720,1280,2500000)]:
            output=dict(NameModifier='_'+str(h),ContainerSettings={'Container':'MP4','Mp4Settings':{'MoovPlacement':'PROGRESSIVE_DOWNLOAD'}},
                VideoDescription=dict(Width=w,Height=h,CodecSettings=dict(Codec='H_264',H264Settings=dict(RateControlMode='QVBR',MaxBitrate=rate))),
                AudioDescriptions=[dict(AudioSourceName='Audio Selector 1',CodecSettings=dict(Codec='AAC',AacSettings=dict(Bitrate=96000,CodingMode='CODING_MODE_2_0',SampleRate=48000)))])
            if job.get('silent'): del output['AudioDescriptions']
            outputs.append(output)
        inp=dict(FileInput='s3://'+bucket+'/'+v['source'],VideoSelector={})
        if not job.get('silent'): inp['AudioSelectors']={'Audio Selector 1':{'DefaultSelection':'DEFAULT'}}
        settings=dict(Inputs=[inp],OutputGroups=[dict(Outputs=outputs,OutputGroupSettings=dict(Type='FILE_GROUP_SETTINGS',FileGroupSettings=dict(Destination='s3://'+bucket+'/out/'+vid)))])
        jid=mc.create_job(Role=env['ENCODER'],Settings=settings,ClientRequestToken=digest(vid+str(job.get('silent'))))['Job']['Id']
        put('pending',vid,job=jid,silent=bool(job.get('silent')))
        return
    result=mc.get_job(Id=job['job'])['Job']
    if result['Status']=='COMPLETE':
        for h in (480,720): s3.head_object(Bucket=bucket,Key=f'out/{vid}_{h}.mp4')
        seconds=(result['OutputGroupDetails'][0]['OutputDetails'][0]['DurationInMs']+999)//1000
        publish({**v,'duration_s':seconds},'ready' if seconds<=3600 else 'failed')
    elif result['Status'] in ['ERROR','CANCELED']:
        if not job['silent'] and 'audio' in result.get('ErrorMessage','').lower():
            put('pending',vid,silent=True)
            return
        print('Encoding failed',vid,result.get('ErrorCode'))
        publish(v,'failed')
    else: return
    delete('pending',vid)

def handler(event,context):
    if event.get('source')=='aws.events':
        for task in rows('pending',40):
            if context.get_remaining_time_in_millis()<5000: break
            try: process(task['sk'])
            except Exception: traceback.print_exc()
        return {}
    try:
        result=route(event)
        return result if 'statusCode' in result else response(result)
    except Failure as err: return response({'error':err.args[1]},err.args[0])
    except (ValueError,TypeError,KeyError,IndexError):
        traceback.print_exc()
        return response({'error':'Invalid request'},400)
    except Exception:
        traceback.print_exc()
        return response({'error':'Service temporarily unavailable'},503)
