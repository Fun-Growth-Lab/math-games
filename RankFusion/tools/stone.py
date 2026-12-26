# 闘技場・広間・カードの裏（images/ui/）を、石の凹凸に光を当てて作る：python tools/stone.py images/ui ahb
import numpy as np,sys
from PIL import Image,ImageDraw,ImageFilter
OUT=sys.argv[1]
def blur(a,r): 
    lo,hi=a.min(),a.max();im=Image.fromarray(((a-lo)/(hi-lo+1e-9)*65535).astype(np.float32),'F')
    # Fは GaussianBlur 不可なので、箱ぼかし3回
    x=np.asarray(im)/65535*(hi-lo)+lo;k=max(1,int(r))
    for _ in range(3):
        for ax in(0,1):
            p=np.pad(x,[(k+1,k) if i==ax else (0,0) for i in(0,1)],mode='edge');c=np.cumsum(p,axis=ax)
            x=(np.take(c,range(2*k+1,c.shape[ax]),ax)-np.take(c,range(0,c.shape[ax]-2*k-1),ax))/(2*k+1)
    return x
def fbm(h,w,rng,base=4,octs=7,g=.55):
    o=np.zeros((h,w));a=1
    for i in range(octs):
        n=base*2**i;s=rng.random((max(2,n*h//w+2),n+2)).astype(np.float32)
        o+=a*np.asarray(Image.fromarray(s,'F').resize((w,h),Image.BICUBIC));a*=g
    return (o-o.min())/(o.max()-o.min())
def slabs(h,w,rng,rows,cols,gap):
    H=np.zeros((h,w));T=np.zeros((h,w));ys=np.linspace(0,h,rows+1)
    Y,X=np.mgrid[0:h,0:w].astype(float)
    wob=(fbm(h,w,rng,10,4)-.5)*10
    for r in range(rows):
        cw=w/cols;off=-cw/2*(r%2);xs=[off+cw*i+rng.uniform(-.13,.13)*cw for i in range(cols+2)]
        for a,b in zip(xs,xs[1:]):
            m=(Y>=ys[r])&(Y<ys[r+1])&(X>=a)&(X<b)
            d=np.minimum(np.minimum(X-a,b-X),np.minimum(Y-ys[r],ys[r+1]-Y))+wob
            H[m]=np.clip((d[m]-gap)/9,0,1);T[m]=rng.uniform(-1,1)
    return H,T
def flags(h,w,rng,cell,gap,jit=.1):
    # 大小の石板：升目を 1x1・2x1・1x2・2x2 で埋める
    H=np.zeros((h,w));T=np.zeros((h,w));Y,X=np.mgrid[0:h,0:w].astype(float);wob=(fbm(h,w,rng,10,4)-.5)*11
    R_,C_=int(np.ceil(h/cell))+1,int(np.ceil(w/cell))+1;u=np.zeros((R_,C_),bool);oy,ox=-(R_*cell-h)/2,-(C_*cell-w)/2
    for r in range(R_):
        for c in range(C_):
            if u[r,c]:continue
            o=[(2,2)]*3+[(1,2)]*4+[(2,1)]*4+[(1,1)]*3;rng.shuffle(o)
            for a,b in list(map(tuple,o))+[(1,1)]:
                if r+a<=R_ and c+b<=C_ and not u[r:r+a,c:c+b].any():break
            u[r:r+a,c:c+b]=1;y0,y1,x0,x1=oy+r*cell,oy+(r+a)*cell,ox+c*cell,ox+(c+b)*cell
            m=(Y>=y0)&(Y<y1)&(X>=x0)&(X<x1);d=np.minimum(np.minimum(X-x0,x1-X),np.minimum(Y-y0,y1-Y))+wob
            H[m]=np.clip((d[m]-gap)/8,0,1);T[m]=rng.uniform(-1,1)
    return H,T
def light(H,L=(-.35,-.75,.62),z=1.):
    gy,gx=np.gradient(H*z);n=np.sqrt(gx**2+gy**2+1);L=np.array(L)/np.linalg.norm(L)
    return (gx*-L[0]+gy*-L[1]+L[2])/n,(np.clip((gx*-L[0]+gy*-L[1]+(L[2]+1))/n/np.sqrt(2*(1+L[2])),0,1))
def cracks(h,w,rng,n,ss=1):
    im=Image.new('L',(w,h));d=ImageDraw.Draw(im)
    for _ in range(n):
        x,y=rng.uniform(0,w),rng.uniform(0,h);a=rng.uniform(0,6.28);W=rng.uniform(1.2,2.6)
        for i in range(rng.integers(12,38)):
            a+=rng.normal(0,.42);l=rng.uniform(7,20);X,Y=x+np.cos(a)*l,y+np.sin(a)*l
            d.line((x,y,X,Y),fill=255,width=max(1,int(W)));x,y=X,Y;W=max(1,W*.97)
            if rng.random()<.06:a+=rng.choice([-1,1])*.9
    return np.asarray(im.filter(ImageFilter.GaussianBlur(.8)))/255.
def render(w,h,rows,cols,seed,draw=None,tint=None,glow=None,amb=.9,nc=26,gold=1.,wr=.27):
    rng=np.random.default_rng(seed)
    H,T=flags(h,w,rng,rows,2.) if cols==0 else slabs(h,w,rng,rows,cols,2.2);N=fbm(h,w,rng,5,8,.62);F=fbm(h,w,rng,60,4,.7);C=cracks(h,w,rng,nc)
    hh=H*(5 if cols==0 else 7)+N*16+F*3.2-C*4.5
    G=None
    if draw:
        ss=2;im=Image.new('L',(w*ss,h*ss));draw(ImageDraw.Draw(im),ss);im=im.resize((w,h),Image.LANCZOS);G=np.asarray(im)/255.
        hh=hh-blur(G,2)*5+G*2.5
    dif,sp=light(hh,z=.55)
    ao=np.clip(1-(blur(hh,9)-hh)/9,.35,1.15)
    base=np.stack([.235+N*.09,.225+N*.085,.235+N*.08],-1)*(1+T[...,None]*.13)
    col=base*(np.clip(dif,0,1.4)[...,None]*1.25+.12)*ao[...,None]+(sp**26)[...,None]*.035
    if G is not None:
        wear=np.clip((fbm(h,w,rng,24,5,.7)-wr)*4.5,0,1);g=np.clip(G*wear*gold,0,1)[...,None]
        gc=np.array([.80,.60,.27])*(np.clip(dif,0,1.3)[...,None]*1.0+.1)+np.array([1,.86,.55])*(sp**14)[...,None]*.38
        col=col*(1-g)+gc*g
    Y,X=np.mgrid[0:h,0:w].astype(float)
    if glow: col=glow(col,X/w,Y/h)
    return np.clip(col*amb,0,1)
def save(a,p,q=82):
    rng=np.random.default_rng(1);a=a+rng.normal(0,.004,a.shape[:2])[...,None]
    Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(p,quality=q,method=6)
def g2(X,Y,cx,cy,sx,sy): return np.exp(-(((X-cx)/sx)**2+((Y-cy)/sy)**2))[...,None]
# ---- 闘技場：まん中に金の円と、ひび割れた菱形の紋
W,H=1920,1080;K=1.5
def arena(d,s):
    k=K*s;cx,cy=640*k,236*k
    def ring(r,w): d.ellipse((cx-r*k,cy-r*k,cx+r*k,cy+r*k),outline=255,width=max(1,int(w*k)))
    for r,wd in((206,5),(196,1.8),(151,1.8),(143,3.6)): ring(r,wd)
    for i in range(48):
        a=i*np.pi/24;r0,r1=(154,193) if i%4==0 else (180,193)
        d.line((cx+np.cos(a)*r0*k,cy+np.sin(a)*r0*k,cx+np.cos(a)*r1*k,cy+np.sin(a)*r1*k),fill=255,width=int((3.4 if i%4==0 else 1.7)*k))
    for i in range(12):
        a=(i+.5)*np.pi/6;x,y=cx+np.cos(a)*167*k,cy+np.sin(a)*167*k;r=7.5*k;d.polygon([(x,y-r),(x+r*.7,y),(x,y+r),(x-r*.7,y)],fill=255)
    for q,wd in((128,4.4),(115,1.6)): 
        p=[(cx,cy-q*k),(cx+q*.62*k,cy),(cx,cy+q*k),(cx-q*.62*k,cy)];d.line(p+[p[0],p[1]],fill=255,width=int(wd*k),joint='curve')
    zz=[(0,-108),(-9,-62),(11,-34),(-13,6),(9,38),(-6,70),(0,108)];d.line([(cx+x*k,cy+y*k) for x,y in zz],fill=255,width=int(4.6*k),joint='curve')
    for sg in(-1,1):   # 横にのびる線と、ふちの飾り
        d.line((cx+sg*206*k,cy,cx+sg*606*k,cy),fill=255,width=int(2.2*k))
        for t in(214,600): d.ellipse((cx+sg*t*k-5*k,cy-5*k,cx+sg*t*k+5*k,cy+5*k),fill=255)
    d.rounded_rectangle((22*k,20*k,1258*k,448*k),radius=20*k,outline=255,width=int(3*k));d.rounded_rectangle((29*k,27*k,1251*k,441*k),radius=15*k,outline=255,width=int(1.5*k))
def ag(c,X,Y):
    c=c*(.34+1.0*g2(X,Y,.5,.30,.42,.40)+.0)
    c=c*(1+g2(X,Y,.18,.3,.3,.42)*np.array([-.17,.0,.27])+g2(X,Y,.82,.3,.3,.42)*np.array([.30,-.09,-.12]))
    c=c+g2(X,Y,.5,.32,.10,.42)*np.array([.05,.037,.016])
    lo=np.clip((Y-.62)/.05,0,1)[...,None];return c*(1-.45*lo)
if 'a' in sys.argv[2]:save(render(W,H,132,0,11,arena,glow=ag,nc=22),OUT+'/arena.webp',80)
# ---- 広間：タイトル以外の画面の地
def hg(c,X,Y): return c*(.20+.62*g2(X,Y,.5,.08,.62,.62))*(1+g2(X,Y,.5,0,.5,.5)*np.array([.22,.08,-.12]))
if 'h' in sys.argv[2]:save(render(W,H,200,0,4,None,glow=hg,nc=14),OUT+'/hall.webp',78)
# ---- カードの裏
w,h=360,512
def back(d,s):
    k=s
    def rr(m,r,wd): d.rounded_rectangle((m*k,m*k,(w-m)*k,(h-m)*k),radius=r*k,outline=255,width=int(wd*k))
    rr(9,18,8);rr(26,10,2);rr(34,7,1.4)
    cx,cy=w/2*k,h/2*k
    for r,wd in((118,4),(108,1.5),(78,1.5)): d.ellipse((cx-r*k,cy-r*k,cx+r*k,cy+r*k),outline=255,width=int(wd*k))
    for i in range(32):
        a=i*np.pi/16;r0=84 if i%4==0 else 97;d.line((cx+np.cos(a)*r0*k,cy+np.sin(a)*r0*k,cx+np.cos(a)*105*k,cy+np.sin(a)*105*k),fill=255,width=int((3 if i%4==0 else 1.4)*k))
    for q,wd in((172,3.5),(160,1.4)):
        p=[(cx,cy-q*k),(cx+q*.62*k,cy),(cx,cy+q*k),(cx-q*.62*k,cy)];d.line(p+[p[0],p[1]],fill=255,width=int(wd*k),joint='curve')
    d.polygon([(cx,cy-66*k),(cx+41*k,cy),(cx,cy+66*k),(cx-41*k,cy)],fill=255)
    d.line([(cx+x*k,cy+y*k) for x,y in((3,-70),(-8,-36),(10,-14),(-11,12),(8,34),(-3,70))],fill=0,width=int(7*k),joint='curve')
    for sx in(-1,1):
        for sy in(-1,1):
            x,y=cx+sx*(w/2-54)*k,cy+sy*(h/2-54)*k;r=11*k;d.polygon([(x,y-r),(x+r,y),(x,y+r),(x-r,y)],fill=255)
            for t in(20,30): d.line((x-sx*0,y-sy*t*k,x-sx*t*k,y),fill=255,width=int(2*k))
def bg_(c,X,Y): return c*(.62+.9*g2(X,Y,.5,.42,.55,.5))*np.array([1.0,.86,.92])
if 'b' in sys.argv[2]:save(render(w,h,1,1,5,back,glow=bg_,nc=0,gold=1.7,wr=.05),OUT+'/back.webp',88)
