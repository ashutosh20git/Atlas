import boto3, zipfile, io, secrets, hashlib, datetime, pathlib, sys
if __name__=='__main__':
    from check import check
    check()
s=boto3.Session(profile_name='atlas',region_name='ap-south-1')
if s.client('sts').get_caller_identity()['Account']!='387362989463': raise RuntimeError('Unexpected AWS account')
out={o['OutputKey']:o['OutputValue'] for o in s.client('cloudformation').describe_stacks(StackName='atlas-video')['Stacks'][0]['Outputs']}
print(out['Url'],flush=True)
if __name__=='__main__':
    pool=out['Pool']
    auth=s.client('cognito-idp')
    email=next(x.split('=',1)[1].strip().strip('"').lower() for x in pathlib.Path('.env.local').read_text().splitlines() if x.startswith('ALLOWED_EMAILS='))
    assert '@' in email and ',' not in email
    username=hashlib.sha256(email.encode()).hexdigest()
    table=s.resource('dynamodb').Table(out['Table'])
    try:
        u=auth.admin_get_user(UserPoolId=pool,Username=username)
        uid=next(a['Value'] for a in u['UserAttributes'] if a['Name']=='sub')
        assert table.get_item(Key={'pk':'user','sk':uid},ConsistentRead=True)['Item']['role']=='maintainer'
    except auth.exceptions.UserNotFoundException:
        password=secrets.token_urlsafe(28)+'1aA!'
        s.client('ssm').put_parameter(Name='/atlas/moderator/password',Type='SecureString',Value=password)
        user=auth.admin_create_user(UserPoolId=pool,Username=username,MessageAction='SUPPRESS',UserAttributes=[dict(Name='name',Value='Atlas Moderator')])['User']
        uid=next(a['Value'] for a in user['Attributes'] if a['Name']=='sub')
        auth.admin_set_user_password(UserPoolId=pool,Username=username,Password=password,Permanent=True)
        table.put_item(Item=dict(pk='user',sk=uid,id=uid,display_name='Atlas Moderator',role='maintainer',state='active',upload_terms_version=1,created_at=datetime.datetime.now(datetime.timezone.utc).isoformat()))
    print('Moderator configured',flush=True)
    data=io.BytesIO()
    with zipfile.ZipFile(data,'w',zipfile.ZIP_DEFLATED) as z:
        z.write('aws/index.py','index.py')
        for name in ['index.html','app.js','app.css','atlas.svg','atlas-preview.png']: z.write('.next/atlas/'+name,name)
    fn=s.client('lambda')
    fn.update_function_code(FunctionName=out['Function'],ZipFile=data.getvalue(),Publish=True)
    fn.get_waiter('function_updated_v2').wait(FunctionName=out['Function'])
    print('Deployed',flush=True)
