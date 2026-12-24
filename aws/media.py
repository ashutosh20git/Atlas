"""Reads a few bytes of a video file to learn how long it plays, before anything is paid for. Makes no AWS calls."""
import struct

class Unusable(Exception):
    """args[0] is 'file' for something that is not a video, 'cut' for an incomplete one or 'sound' when it has no picture."""

HEAD=64*1024
INDEX=32*1024**2
TAIL=16*1024**2

def length(read,size):
    """Seconds a file plays, or None when it does not say. read(start,length) gives its bytes."""
    head=read(0,min(size,HEAD))
    if head[:4]==b'\x1a\x45\xdf\xa3': return webm(read,size,head)
    if head[4:8] in (b'ftyp',b'moov',b'mdat',b'free',b'skip',b'wide'): return mp4(read,size,head)
    raise Unusable('file')

def boxes(data,at,end):
    """The name, start and end of each box in a part of an MP4."""
    while at+8<=end:
        size,name=struct.unpack_from('>I4s',data,at)
        first=at+8
        if size==1 and at+16<=end: size,first=struct.unpack_from('>Q',data,at+8)[0],at+16
        elif size==0: size=end-at
        if size<first-at: return
        yield name,first,min(at+size,end)
        at+=size
def inside(data,at,end,*names):
    """The content of the first box with this path of names."""
    for name in names:
        found=next(((a,b) for n,a,b in boxes(data,at,end) if n==name),None)
        if not found: return None
        at,end=found
    return data[at:end]
def times(box):
    """The scale and length in an mvhd or mdhd box."""
    if not box or len(box)<20: return 0,0
    if box[0]==1: return struct.unpack_from('>IQ',box,20) if len(box)>=32 else (0,0)
    scale,length=struct.unpack_from('>II',box,12)
    return scale,0 if length==0xffffffff else length
def table(box,row):
    """The rows of a counted table, as many as are really there."""
    if not box or len(box)<8: return []
    count=min(struct.unpack_from('>I',box,4)[0],(len(box)-8)//struct.calcsize(row))
    return struct.iter_unpack(row,box[8:8+count*struct.calcsize(row)])

def mp4(read,size,head):
    at=0
    for _ in range(40):
        if at+16>size: break
        start=head[at:at+16] if at+16<=len(head) else read(at,16)
        n,name=struct.unpack_from('>I4s',start)
        if n==1: n=struct.unpack_from('>Q',start,8)[0]
        elif n==0: n=size-at
        if n<8: break
        if name==b'moov':
            if at+n>size: raise Unusable('cut')
            return movie(read,size,read(at,n)) if n<=INDEX else None
        at+=n
    raise Unusable('cut')
def movie(read,size,data):
    """The longest track. Frame times decide, because a file can claim any length."""
    at,end=8,len(data)
    if struct.unpack_from('>I',data)[0]==1: at=16
    whole,claimed=times(inside(data,at,end,b'mvhd'))
    longest,claims,scales,kinds=0,[claimed/whole if whole else 0],{},set()
    for name,a,b in boxes(data,at,end):
        if name!=b'trak': continue
        kind=(inside(data,a,b,b'mdia',b'hdlr') or b'')[8:12]
        kinds.add(kind)
        if kind not in (b'vide',b'soun'): continue
        scale,claimed=times(inside(data,a,b,b'mdia',b'mdhd'))
        about=inside(data,a,b,b'tkhd') or b''
        if len(about)>=24 and scale: scales[struct.unpack_from('>I',about,20 if about[0]==1 else 12)[0]]=scale
        if scale:
            claims.append(claimed/scale)
            longest=max(longest,sum(n*each for n,each in table(inside(data,a,b,b'mdia',b'minf',b'stbl',b'stts'),'>II'))/scale)
        edits=inside(data,a,b,b'edts',b'elst')
        if edits and whole: longest=max(longest,sum(x[0] for x in table(edits,'>QqI' if edits[0]==1 else '>III'))/whole)
    if b'vide' not in kinds: raise Unusable('sound' if b'soun' in kinds else 'cut')
    if inside(data,at,end,b'mvex') is not None:
        usual=dict(struct.unpack_from('>I4xI',data,a+4) for n,x,y in boxes(data,at,end) if n==b'mvex' for m,a,b in boxes(data,x,y) if m==b'trex' and b-a>=16)
        return max(longest,last_piece(read,size,scales,usual)) or None
    return longest or max(claims) or None
def last_piece(read,size,scales,usual):
    """A file made in pieces has the time of each piece. The last ones are enough."""
    first=max(0,size-TAIL)
    data=read(first,size-first)
    latest,at=0,data.find(b'moof')
    while at>=4:
        n=struct.unpack_from('>I',data,at-4)[0]
        for name,a,b in boxes(data,at+4,min(len(data),at-4+n)):
            if name!=b'traf': continue
            about,when,run=[inside(data,a,b,x) or b'' for x in (b'tfhd',b'tfdt',b'trun')]
            if len(about)<8 or len(when)<(12 if when[:1]==b'\1' else 8): continue
            flags,track=struct.unpack_from('>II',about)
            if track not in scales: continue
            ends=struct.unpack_from('>Q' if when[0]==1 else '>I',when,4)[0]
            each=usual.get(track,0)
            skip=8+8*(flags&1)+4*(flags>>1&1)
            if flags&8 and len(about)>=skip+4: each=struct.unpack_from('>I',about,skip)[0]
            if len(run)>=8:
                has,count=struct.unpack_from('>II',run)
                if has&0x100:
                    step=4*bin(has&0xf00).count('1')
                    frames=run[8+4*(has&1)+4*(has>>2&1):]
                    ends+=sum(struct.unpack_from('>I',frames,i*step)[0] for i in range(min(count,len(frames)//step)))
                else: ends+=min(count,10**6)*each
            latest=max(latest,ends/scales[track])
        at=data.find(b'moof',at+4)
    return latest

def number(data,at,keep=False):
    """A WebM number and the place after it. With keep, the marker bits stay, as ids are written."""
    if at>=len(data) or not data[at]: return None,at
    n=9-data[at].bit_length()
    if at+n>len(data): return None,at
    value=int.from_bytes(data[at:at+n])
    return value if keep else value&(1<<7*n)-1 if value&(1<<7*n)-1!=(1<<7*n)-1 else -1,at+n
def elements(data,at,end):
    """The id, start and end of each element in a part of a WebM. An unknown size reaches the end."""
    while at<end:
        name,first=number(data,at,True)
        size,first=number(data,first)
        if name is None or size is None: return
        yield name,first,min(first+size,end) if size>=0 else end
        if size<0: return
        at=first+size
def whole(data,a,b): return int.from_bytes(data[a:min(b,a+8)])

def webm(read,size,head):
    top=list(elements(head,0,len(head)))
    if not any(n==0x4282 and head[a:b].rstrip(b'\0') in (b'webm',b'matroska') for name,x,y in top if name==0x1a45dfa3 for n,a,b in elements(head,x,y)): raise Unusable('file')
    scale,claimed,kinds=1000000,0,set()
    for name,a,b in next((list(elements(head,a,b)) for n,a,b in top if n==0x18538067),[]):
        if name==0x1549a966:
            for n,x,y in elements(head,a,b):
                if n==0x2ad7b1: scale=whole(head,x,y) or scale
                if n==0x4489 and y-x in (4,8): claimed=struct.unpack('>f' if y-x==4 else '>d',head[x:y])[0]
        if name==0x1654ae6b: kinds|={whole(head,x,y) for n,p,q in elements(head,a,b) if n==0xae for m,x,y in elements(head,p,q) if m==0x83}
    if kinds and 1 not in kinds: raise Unusable('sound')
    # The last pictures show how long it really is. Recordings often have no length at the start.
    first=max(0,size-TAIL)
    data=read(first,size-first)
    latest=None
    at=data.find(b'\x1f\x43\xb6\x75')
    while at>=0:
        n,inner=number(data,at+4)
        if n is not None:
            for name,a,b in elements(data,inner,min(len(data),inner+64)):
                if name==0xe7 and 0<b-a<=8: latest=max(latest or 0,whole(data,a,b))
                if name not in (0xbf,0xa7,0xab): break
        at=data.find(b'\x1f\x43\xb6\x75',at+4)
    if latest is None:
        if first: return None
        raise Unusable('cut')
    claimed=claimed if 0<claimed<1e15 else 0
    return max(claimed,latest)*scale/1e9 or None
