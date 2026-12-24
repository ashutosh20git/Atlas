"""The contract of /api/v1, read from openapi.json.

The same file is the documentation, the list of addresses and the check of everything that comes in,
so the three cannot say different things."""
import json, os, re
from urllib.parse import unquote
from core import check, Failure

CONTRACT=json.loads(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'openapi.json'),encoding='utf-8').read())
SCOPES=tuple(CONTRACT['x-scopes'])
def whole(x):
    """A part of the file, also when only its address is given."""
    while '$ref' in x:
        found=CONTRACT
        for step in x['$ref'].split('/')[1:]: found=found[step]
        x=found
    return x
def ways():
    for path,methods in CONTRACT['paths'].items():
        for method,op in methods.items():
            body=op.get('requestBody')
            yield dict(name=op['operationId'],method=method.upper(),steps=path.strip('/').split('/'),params=[whole(x) for x in op.get('parameters',[])],
                body=body['content']['application/json']['schema'] if body else None,security=op['security'],code=int(next(iter(op['responses']))))
CALLS={x['name']:x for x in ways()}
def find(method,steps):
    """The call behind an address, with the names in it."""
    others=[]
    for x in CALLS.values():
        if len(x['steps'])!=len(steps) or not all(b and (a==b or a[0]=='{') for a,b in zip(x['steps'],steps)): continue
        if x['method']==method: return x,{a[1:-1]:unquote(b) for a,b in zip(x['steps'],steps) if a[0]=='{'}
        others.append(x['method'])
    if others: raise Failure(405,'This address does not take '+method,None,{'allow':', '.join(others)})
    raise Failure(404,'Not found')

KINDS={'string':str,'integer':int,'boolean':bool,'array':list,'object':dict,'null':type(None)}
WORDS={'string':'text','integer':'a whole number','boolean':'true or false','array':'a list','object':'an object','null':'null'}
def fits(schema,x,name):
    """Check something from outside, and say in words what is wrong with it."""
    schema=whole(schema)
    kinds=schema['type'] if isinstance(schema['type'],list) else [schema['type']]
    check(any(type(x)==KINDS[k] for k in kinds),f"{name} is {' or '.join(WORDS[k] for k in kinds)}")
    if 'enum' in schema: check(x in schema['enum'],f"{name} is one of: {', '.join(str(y) for y in schema['enum'])}")
    if 'const' in schema: check(x==schema['const'],f"{name} must be {json.dumps(schema['const'])}")
    if isinstance(x,str): between(len(x),schema.get('minLength',0),schema.get('maxLength'),name,'characters')
    if 'pattern' in schema: check(re.search(schema['pattern'],x),f'{name} has characters that are not allowed')
    if type(x)==int: between(x,schema.get('minimum'),schema.get('maximum'),name)
    if isinstance(x,list):
        between(len(x),schema.get('minItems',0),schema.get('maxItems'),name,'entries')
        for y in x: fits(schema['items'],y,name+' entry')
    if isinstance(x,dict):
        known=schema.get('properties',{})
        for y in schema.get('required',()): check(y in x,f'{y} is missing')
        for y in x: check(y in known,f'Unknown field: {y[:40]}')
        for y,z in x.items(): fits(known[y],z,y)
    return x
def between(n,least,most,name,what=''):
    what=what and ' '+what
    if (least is None or n>=least) and (most is None or n<=most): return
    raise Failure(400,f'{name} can have up to {most:,}{what}' if what and not least else f'{name} is from {least:,} to {most:,}{what}' if most is not None else f'{name} needs at least {least:,}{what}')
def given(op,where,values):
    """The parameters of a call that came in the query or the headers. Empty ones count as not sent."""
    out={}
    for x in op['params']:
        if x['in']!=where: continue
        value=values.get(x['name'] if where=='query' else x['name'].lower())
        if value in (None,''):
            check(not x.get('required'),x['name']+' is missing')
            continue
        if x['schema']['type']=='integer':
            check(re.fullmatch('[0-9]{1,10}',value),x['name']+' is a whole number')
            value=int(value)
        out[x['name']]=fits(x['schema'],value,x['name'])
    return out
