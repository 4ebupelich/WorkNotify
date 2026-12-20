from struct import pack
import hashlib,zlib,zipfile
def p(*v):return pack('<'+'I'*len(v),*v)
def h(*v):return pack('<'+'H'*len(v),*v)
def leb(n):return bytes([n]) if n<128 else bytes([128+(n&127)])+leb(n>>7)
def pad(s):return s+b'\0'*(-len(s)%4)
A='Landroid/app/Activity;'
M='Lru/study/worknotify/MainActivity;'
B='Landroid/os/Bundle;'
W='Landroid/webkit/WebView;'
C='Landroid/webkit/WebViewClient;'
S='Landroid/webkit/WebSettings;'
url='http://10.0.2.2:4255/'
methods=[(A,'<init>','V'),(A,'onCreate','V',B),(A,'setContentView','V','Landroid/view/View;'),(M,'<init>','V'),(M,'onCreate','V',B),(W,'<init>','V','Landroid/content/Context;'),(W,'getSettings',S),(S,'setJavaScriptEnabled','V','Z'),(C,'<init>','V'),(W,'setWebViewClient','V',C),(W,'loadUrl','V','Ljava/lang/String;')]
T=sorted({x for m in methods for x in (m[0],*m[2:])})
t=T.index
def short(proto):return ''.join(x[0] for x in proto)
P=sorted(set(m[2:] for m in methods))
strings=sorted(set(T+[url]+[short(q) for q in P]+[m[1] for m in methods]))
s=strings.index
ms=sorted(methods,key=lambda m:(t(m[0]),s(m[1]),P.index(m[2:])))
def mid(i):return ms.index(methods[i])
st=112;ty=st+4*len(strings);pr=ty+4*len(T);me=pr+12*len(P);cl=me+8*len(ms);data=cl+32
raw=bytearray(data)
def add(b):
 pos=len(raw);raw.extend(b);return pos
def align():raw.extend(b'\0'*(-len(raw)%4))
for i,x in enumerate(strings):raw[st+i*4:st+i*4+4]=p(add(leb(len(x))+x.encode()+b'\0'))
raw[ty:pr]=p(*map(s,T))
align();tl=len(raw);params={}
for q in P:
 if len(q)>1:params[q[1:]]=add(p(1)+h(t(q[1]),0))
raw[pr:me]=b''.join(p(s(short(q)),t(q[0]),params.get(q[1:],0)) for q in P)
raw[me:cl]=b''.join(h(t(m[0]),P.index(m[2:]))+p(s(m[1])) for m in ms)
def inv(op,i,*r):return h(op+len(r)*4096,mid(i),sum(x<<(4*j) for j,x in enumerate(r)))
def code(n,k,b):return add(h(n,k,2,0)+p(0,len(b)//2)+b)
ctor=code(1,1,inv(0x70,0,0)+h(14))
align()
on=code(5,2,inv(0x6f,1,3,4)+h(0x22,t(W))+inv(0x70,5,0,3)+inv(0x6e,6,0)+h(0x10c,0x1212)+inv(0x6e,7,1,2)+h(0x222,t(C))+inv(0x70,8,2)+inv(0x6e,9,0,2)+inv(0x6e,2,3,0)+h(0x11a,s(url))+inv(0x6e,10,0,1)+h(14))
cd=add(b''.join(map(leb,[0,0,1,1,mid(3),65537,ctor,mid(4),4,on])))
raw[cl:data]=p(t(M),1,t(A),0,0xffffffff,0,cd,0)
align();mp=len(raw)
maps=[(0,1,0),(1,len(strings),st),(2,len(T),ty),(3,len(P),pr),(5,len(ms),me),(6,1,cl),(0x2002,len(strings),data),(0x1001,len(params),tl),(0x2001,2,ctor),(0x2000,1,cd),(0x1000,1,mp)]
add(p(len(maps))+b''.join(p(*x) for x in maps))
raw[:8]=b'dex\n035\0'
raw[32:112]=p(len(raw),112,0x12345678,0,0,mp,len(strings),st,len(T),ty,len(P),pr,0,0,len(ms),me,1,cl,len(raw)-data,data)
raw[12:32]=hashlib.sha1(raw[32:]).digest()
raw[8:12]=p(zlib.adler32(raw[12:]))
# Binary Android XML
attrs={'theme':0x1010000,'label':0x1010001,'name':0x1010003,'exported':0x1010010,'minSdkVersion':0x101020c,'versionCode':0x101021b,'versionName':0x101021c,'targetSdkVersion':0x1010270,'usesCleartextTraffic':0x10104ec}
pool=list(attrs)
def idx(x):
 if x not in pool:pool.append(x)
 return pool.index(x)
N=0xffffffff
ns=idx('http://schemas.android.com/apk/res/android')
prefix=idx('android')
def event(kind,b):return h(kind,16)+p(16+len(b),1,N)+b
def tag(name,att={},children=b''):
 name=idx(name)
 a=b''
 for k,v in sorted(att.items(),key=lambda z:attrs.get(z[0],0xffffffff)):
  if type(v)==str:kind,val=3,idx(v)
  elif type(v)==bool:kind,val=18,N if v else 0
  elif type(v)==tuple:kind,val=v
  else:kind,val=16,v
  a+=p(ns if k in attrs else N,idx(k),val if kind==3 else N,8+(kind<<24),val)
 return event(0x102,p(N,name)+h(20,20,len(att),0,0,0)+a)+children+event(0x103,p(N,name))
f=tag('intent-filter',{},tag('action',{'name':'android.intent.action.MAIN'})+tag('category',{'name':'android.intent.category.LAUNCHER'}))
act=tag('activity',{'name':'ru.study.worknotify.MainActivity','exported':True},f)
app=tag('application',{'label':'WorkNotify','usesCleartextTraffic':True,'theme':(1,0x01030006)},act)
root=tag('manifest',{'package':'ru.study.worknotify','versionCode':1,'versionName':'1.0'},tag('uses-sdk',{'minSdkVersion':24,'targetSdkVersion':28})+tag('uses-permission',{'name':'android.permission.INTERNET'})+app)
buf=b'';offsets=[]
for x in pool:
 offsets.append(len(buf));buf+=h(len(x))+x.encode('utf-16le')+h(0)
buf=pad(buf);start=28+len(pool)*4
xml=h(1,28)+p(start+len(buf),len(pool),0,0,start,0,*offsets)+buf+h(0x180,8)+p(8+4*len(attrs),*attrs.values())+event(0x100,p(prefix,ns))+root+event(0x101,p(prefix,ns))
with zipfile.ZipFile('work/client.apk','w',zipfile.ZIP_DEFLATED) as z:
 z.writestr('AndroidManifest.xml',h(3,8)+p(8+len(xml))+xml)
 z.writestr('classes.dex',raw)
print(len(raw),len(xml))
