"""Tests for media.py with small files made here. Run: python aws/test_media.py"""
import random, struct, sys, time
tests=[]
def test(f): tests.append(f)

# MP4 files are boxes: a size, a name and the content.
def box(name,*content): data=b''.join(content); return struct.pack('>I4s',len(data)+8,name)+data
def full(name,*content,version=0): return box(name,bytes([version,0,0,0]),*content)
def words(*n): return struct.pack(f'>{len(n)}I',*n)
def track(kind=b'vide',seconds=10,scale=1000,number=1,says=None,edits=(),samples=None):
    frames=samples if samples is not None else [(seconds,scale)]
    return box(b'trak',full(b'tkhd',words(0,0,number,0,(says or seconds)*1000)),
        *([box(b'edts',full(b'elst',words(len(edits)),*[words(int(e*1000),0,0x10000) for e in edits]))] if edits else []),
        box(b'mdia',full(b'mdhd',words(0,0,scale,(says or seconds)*scale,0)),full(b'hdlr',bytes(4),kind,bytes(13)),
            box(b'minf',box(b'stbl',full(b'stts',words(len(frames)),*[words(*f) for f in frames])))))
def movie(*tracks,says=10,more=b''): return box(b'moov',full(b'mvhd',words(0,0,1000,says*1000)),*tracks,more)
START=box(b'ftyp',b'isom',bytes(4),b'isommp42')
def mp4(seconds=10,sound=False): return START+movie(track(seconds=seconds),*([track(b'soun',seconds,48000,2)] if sound else []),says=seconds)+box(b'mdat',b'frames')

# WebM files are elements: an id, a size and the content.
def part(name,content=b'',size=None): return bytes.fromhex(name)+(size or (0x0100000000000000|len(content)).to_bytes(8,'big'))+content
def number(n,most=8): return n.to_bytes(most,'big')
def cluster(ms,content=b'frames',size=None): return part('1f43b675',part('e7',number(ms))+part('a3',content),size)
def webm(clusters,duration=None,kind=1,doc=b'webm'):
    info=part('2ad7b1',number(1000000))+(part('4489',struct.pack('>d',duration*1000.0)) if duration is not None else b'')
    return part('1a45dfa3',part('4282',doc))+part('18538067',part('1549a966',info)+part('1654ae6b',part('ae',part('83',bytes([kind]))))+clusters,b'\x01'+b'\xff'*7)

class File:
    """A file that counts what is read from it. Missing middles need no memory."""
    def __init__(self,start,end=b'',size=None):
        self.start,self.end,self.size,self.reads,self.bytes=start,end,size or len(start)+len(end),0,0
    def read(self,at,length):
        self.reads+=1; self.bytes+=length
        assert 0<=at<self.size and 0<length and at+length<=self.size,(at,length,self.size)
        out=bytearray(length)
        for data,first in ((self.start,0),(self.end,self.size-len(self.end))):
            a,b=max(at,first),min(at+length,first+len(data))
            if a<b: out[a-at:b-at]=data[a-first:b-first]
        return bytes(out)
def seconds(*file,**more):
    import media
    f=File(*file,**more)
    return media.length(f.read,f.size)
def refused(*file):
    import media
    try: found=seconds(*file)
    except media.Unusable as err: return err.args[0]
    raise AssertionError(f'accepted with length {found}')

@test
def an_mp4_says_how_long_it_plays():
    assert seconds(mp4(75))==75
    assert seconds(mp4(75,sound=True))==75
@test
def the_index_at_the_end_of_a_large_file_needs_few_reads():
    import media
    big=2*1024**3
    end=movie(track(seconds=3000))
    f=File(START+struct.pack('>I4sQ',1,b'mdat',big-len(START)-len(end)),end,big)
    assert media.length(f.read,f.size)==3000 and f.reads<=4 and f.bytes<100_000,(f.reads,f.bytes)
@test
def frames_count_more_than_the_length_a_file_claims():
    assert seconds(START+movie(track(seconds=170000,says=10),says=10)+box(b'mdat',b''))==170000
    assert seconds(START+movie(track(seconds=10),track(b'soun',9000,48000,2,says=10)))==9000
    assert seconds(START+movie(track(seconds=10,edits=[10]*600)))==6000
@test
def different_frame_lengths_are_added():
    assert seconds(START+movie(track(samples=[(10,500),(3,2000),(1,4000)],seconds=1)))==15
@test
def a_fragmented_mp4_is_read_at_its_end():
    def piece(at): return box(b'moof',full(b'mfhd',words(1)),box(b'traf',full(b'tfhd',words(1)),full(b'tfdt',struct.pack('>Q',at*1000),version=1)))+box(b'mdat',b'frames')
    start=START+movie(track(seconds=0,samples=[]),says=0,more=box(b'mvex',full(b'trex',words(1,1,0,0,0))))
    assert seconds(start+piece(0)+piece(2)+piece(4000))==4000
    assert seconds(start+box(b'mdat',b'frames'))is None,'nothing in the file tells its length'
@test
def frames_in_the_last_piece_count():
    start=START+movie(track(seconds=0,samples=[]),says=0,more=box(b'mvex',full(b'trex',words(1,1,40,0,0))))
    def piece(at,about,run): return box(b'moof',full(b'mfhd',words(1)),box(b'traf',box(b'tfhd',about),full(b'tfdt',words(at*1000)),box(b'trun',run)))+box(b'mdat',b'frames')
    assert seconds(start+piece(5,words(0,1),words(0,50)))==7,'length of a frame from the start of the file'
    assert seconds(start+piece(5,words(8,1,100),words(0,50)))==10,'from the piece'
    assert seconds(start+piece(5,words(0,1),words(0x101,3,0,500,1000,1500)))==8,'from each frame'
@test
def a_webm_says_how_long_it_plays():
    assert seconds(webm(cluster(0)+cluster(58000),duration=61.5))==61.5
@test
def a_webm_recording_without_a_length_is_read_at_its_end():
    assert seconds(webm(cluster(0)+cluster(30000)+cluster(95000)))==95
    assert seconds(webm(cluster(0)+cluster(95000,size=b'\x01'+b'\xff'*7)))==95
@test
def a_webm_cannot_claim_to_be_short():
    assert seconds(webm(cluster(0)+cluster(170000000),duration=10))==170000
@test
def a_webm_with_large_last_pictures_has_no_known_length():
    assert seconds(webm(cluster(0,bytes(100))),bytes(100),100*1024**2) is None
    assert seconds(webm(cluster(0,bytes(100)),duration=10),bytes(100),100*1024**2) is None,'a claim that nothing confirms'
@test
def other_files_are_refused():
    for data in (b'hello, this is text '*50,b'\x89PNG\r\n\x1a\n'+bytes(200),b'PK\x03\x04'+bytes(200),b'%PDF-1.7 '+bytes(200),b'<html><video></video></html>',b'12345',b'\0'*500,b'RIFF\0\0\0\0AVI '+bytes(100)):
        assert refused(data)=='file',data[:10]
    assert refused(webm(cluster(0),doc=b'other'))=='file'
@test
def cut_files_are_refused():
    whole=START+box(b'mdat',bytes(5000))+movie(track())
    assert seconds(whole)==10
    assert refused(whole[:3000])=='cut' and refused(whole[:-20])=='cut' and refused(START)=='cut'
    assert refused(webm(b''))=='cut'
@test
def sound_alone_is_refused():
    assert refused(START+movie(track(b'soun')))=='sound'
    assert refused(webm(cluster(0),duration=9,kind=2))=='sound'
@test
def broken_numbers_never_stop_the_reader():
    import media
    endless=START+struct.pack('>I4s',4,b'free')+bytes(50)
    assert refused(endless)=='cut'
    # The table claims four billion rows, and the file has one.
    table=full(b'stts',words(4294967295),words(10,1000))
    one=box(b'trak',box(b'mdia',full(b'mdhd',words(0,0,1000,0,0)),full(b'hdlr',bytes(4),b'vide',bytes(13)),box(b'minf',box(b'stbl',table))))
    assert seconds(START+movie(one))==10
    assert seconds(START+box(b'moov',box(b'trak',box(b'mdia',full(b'mdhd',words(0,0,0,10,0)),full(b'hdlr',bytes(4),b'vide',bytes(13))))))is None
    dice=random.Random(7)
    begin=time.time()
    for good in (mp4(20,True),webm(cluster(0)+cluster(5000),duration=6)):
        for _ in range(3000):
            data=bytearray(good)
            for _ in range(dice.randint(1,12)): data[dice.randrange(len(data))]=dice.randrange(256)
            data=bytes(data[:dice.randint(5,len(data))])
            try: found=seconds(data)
            except media.Unusable as err: assert err.args[0] in ('file','cut','sound')
            else: assert found is None or found>=0
    assert time.time()-begin<20

def run():
    failed=0
    for t in tests:
        try: t(); print('PASS',t.__name__)
        except Exception as err: failed+=1; print('FAIL',t.__name__,type(err).__name__,err)
    print(f'{len(tests)-failed}/{len(tests)} passed')
    return failed
if __name__=='__main__': sys.exit(bool(run()))
