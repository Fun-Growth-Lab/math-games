# ルーンショップのカードの裏（images/backs/）を作る：RankFusion で python tools/make_backs.py
import sys
from multiprocessing import Pool
src=open(__file__.replace('make_backs','stone'),encoding='utf8').read();src=src[:src.index('# ---- 闘技場')]
_a=sys.argv;sys.argv=['x','.','']
exec(src);sys.argv=_a
w,h=360,512
class D:   # 線と形の下書き（中心 0,0）
    def __init__(s,d,k): s.d=d;s.k=k;s.x=w/2*k;s.y=h/2*k
    def P(s,p): return [(s.x+a*s.k,s.y+b*s.k) for a,b in p]
    def line(s,p,wd,f=255,close=False):
        q=s.P(p);q=q+q[:2] if close else q;s.d.line(q,fill=f,width=max(1,int(wd*s.k)),joint='curve')
    def poly(s,p,f=255): s.d.polygon(s.P(p),fill=f)
    def ring(s,r,wd,cx=0,cy=0): s.d.ellipse(s.P([(cx-r,cy-r),(cx+r,cy+r)]),outline=255,width=max(1,int(wd*s.k)))
    def disc(s,r,cx=0,cy=0,f=255): s.d.ellipse(s.P([(cx-r,cy-r),(cx+r,cy+r)]),fill=f)
    def rr(s,m,r,wd): s.d.rounded_rectangle((m*s.k,m*s.k,(w-m)*s.k,(h-m)*s.k),radius=r*s.k,outline=255,width=int(wd*s.k))
def pol(a,r): return (np.cos(a)*r,np.sin(a)*r)
def bez(ps,n=26):
    o=[];ps=[np.array(p,float) for p in ps]
    for i in range(0,len(ps)-1,3):
        a,b,c,e=ps[i:i+4]
        for t in np.linspace(0,1,n): o.append(tuple((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*e))
    return o
mir=lambda p:[(-x,y) for x,y in p]
def frame(o):
    o.rr(9,18,8);o.rr(26,10,2)
def corner(o,f):
    for sx in(-1,1):
        for sy in(-1,1): f(sx*(w/2-54),sy*(h/2-54),sx,sy)
def fire(d,k):
    o=D(d,k);frame(o);o.rr(34,7,1.4)
    F=bez([(0,-150),(12,-96),(74,-66),(66,10),(62,62),(30,92),(0,92)]);L=bez([(0,92),(-34,92),(-70,58),(-66,4),(-62,-34),(-34,-44),(-30,-84),(-14,-70),(-12,-52),(-16,-34),(4,-62),(8,-104),(0,-150)])
    o.poly(F+L);G=bez([(4,-52),(10,-20),(40,-4),(34,36),(30,62),(14,74),(0,74),(-20,74),(-38,58),(-34,30),(-31,10),(-14,8),(-14,-14),(-4,-10),(2,-24),(4,-52)]);o.poly(G,0)
    o.poly(bez([(2,4),(6,22),(20,30),(16,50),(14,62),(6,66),(0,66),(-10,66),(-19,58),(-16,42),(-12,28),(0,24),(2,4)]))
    o.ring(128,4,0,-20);o.ring(119,1.5,0,-20)
    for i in range(24):
        a=i*np.pi/12;r=139 if i%2 else 150;x,y=pol(a,r);e=.05;o.poly([(x,y-20),(pol(a-e,130)[0],pol(a-e,130)[1]-20),(pol(a+e,130)[0],pol(a+e,130)[1]-20)])
    for sx in(-1,1):
        p=bez([(0,212),(sx*30,212),(sx*52,196),(sx*96,204),(sx*78,190),(sx*50,182),(sx*24,196)]);o.line(p,3)
    corner(o,lambda x,y,a,b:o.poly([(px+x,py+y) for px,py in bez([(0,-15),(4,-4),(12,0),(8,9),(4,14),(-4,14),(-8,9),(-12,0),(-4,-4),(0,-15)])]))
def ice(d,k):
    o=D(d,k);frame(o);o.rr(34,7,1.4)
    for i in range(6):
        a=i*np.pi/3-np.pi/2;q=lambda r,t=0:tuple(np.array(pol(a,r))+np.array(pol(a+np.pi/2,t)))
        o.line([q(16),q(122)],6);
        for r,l in((44,20),(70,30),(94,20)): o.line([q(r+l*.7,l),q(r),q(r+l*.7,-l)],4)
        o.poly([q(118,-8),q(140),q(118,8),q(108)]);b=a+np.pi/6;x=pol(b,62);o.poly([pol(b,46),tuple(np.array(x)+pol(b+np.pi/2,6)),pol(b,84),tuple(np.array(x)-pol(b+np.pi/2,6))])
    H=[pol(i*np.pi/3-np.pi/2,20) for i in range(6)];o.poly(H);o.poly([(x*.5,y*.5) for x,y in H],0)
    for r,wd in((152,3.5),(144,1.4)): o.line([pol(i*np.pi/3,r) for i in range(6)],wd,close=True)
    for s in(-1,1):
        for x,l in((-44,20),(-22,32),(0,48),(22,32),(44,20)): o.poly([(x-7,s*216),(x+7,s*216),(x,s*(216-l))])
    corner(o,lambda x,y,a,b:[o.line([(x-pol(t,13)[0],y-pol(t,13)[1]),(x+pol(t,13)[0],y+pol(t,13)[1])],3) for t in(0,np.pi/3,2*np.pi/3)])
def forest(d,k):
    o=D(d,k);frame(o);o.rr(34,7,1.4);rng=np.random.default_rng(3)
    def leaf(x,y,a,l,wd=.34,f=255):
        c,s=np.cos(a),np.sin(a);R=lambda u,v:(x+u*c-v*s,y+u*s+v*c)
        p=bez([(0,0),(l*.3,-l*wd),(l*.7,-l*wd),(l,0),(l*.7,l*wd),(l*.3,l*wd),(0,0)]);o.poly([R(u,v) for u,v in p],f)
        if f: o.line([R(l*.12,0),R(l*.8,0)],1.6,0)
    o.line([(0,104),(0,-60)],9);o.poly([(-5,60),(5,60),(20,108),(-20,108)])
    for sx in(-1,1):
        for y0,x1,y1,wd in((50,58,2,6),(22,74,-46,5),(-10,44,-86,4.5),(-34,20,-112,3.5)):
            p=bez([(0,y0),(sx*x1*.4,y0-6),(sx*x1*.8,y1+26),(sx*x1,y1)]);o.line(p,wd);
            for t in(9,15,20,25):
                x,y=p[t];a=np.arctan2(y1-y0,sx*x1);leaf(x,y,a-.75,24);leaf(x,y,a+.75,24)
        for t in(0,1,2): o.line(bez([(0,104),(sx*(10+14*t),118),(sx*(24+20*t),112),(sx*(34+24*t),124-6*t)]),4-t*.6)
    leaf(0,-56,-np.pi/2,30)
    o.ring(134,4);o.ring(126,1.4)
    for sx in(-1,1):
        for sy in(-1,1):
            p=bez([(0,sy*212),(sx*46,sy*212),(sx*70,sy*188),(sx*104,sy*196)]);o.line(p,3)
            for t in(6,12,18,24): x,y=p[t];leaf(x,y,(0 if sx>0 else np.pi)+sy*sx*-.8,17)
def moon(d,k):
    o=D(d,k);frame(o);o.rr(34,7,1.4)
    def star(x,y,r,n=4,q=.3): o.poly([(x+pol(i*np.pi/n-np.pi/2,r if i%2==0 else r*q)[0],y+pol(i*np.pi/n-np.pi/2,r if i%2==0 else r*q)[1]) for i in range(2*n)])
    o.disc(88);o.disc(74,30,-12,0);star(34,-10,38,4,.24);o.ring(116,4);o.ring(106,1.4)
    for i in range(8):
        a=i*np.pi/4-np.pi/2;x,y=pol(a,132);
        if i==0 or i==4:o.disc(11,x,y);
        else:
            f=[0,.35,0,-.35,9,.35,0,-.35][i];o.disc(11,x,y);o.disc(9.5,x+(7 if i<4 else -7),y,0)
    for x,y,r in((-92,-168,15),(96,-150,10),(0,-194,20),(-64,-196,7),(70,-194,8),(92,168,15),(-96,150,10),(0,194,20),(64,196,7),(-70,194,8)): star(x,y,r,4,.22)
    corner(o,lambda x,y,a,b:o.disc(3.4,x+a*6,y+b*6))
def dragon(d,k):
    o=D(d,k);frame(o)
    # うろこの地
    for r in range(-9,10):
        for c in range(-5,6):
            x,y=c*32+(16 if r%2 else 0),r*25
            if abs(x)<148 and abs(y)<222 and (x/132)**2+(y/98)**2>1: o.line(bez([(x-16,y-10),(x-15,y+6),(x-6,y+12),(x,y+16),(x+6,y+12),(x+15,y+6),(x+16,y-10)]),1.7)
    E=bez([(-128,8),(-76,-66),(40,-84),(128,-14),(72,58),(-50,72),(-128,8)]);o.poly(E,0);o.line(E,7);
    o.disc(56,2,-4);o.disc(49,2,-4,0)
    for i in range(36):
        a=i*np.pi/18;o.line([(2+pol(a,22)[0],-4+pol(a,22)[1]),(2+pol(a,46)[0],-4+pol(a,46)[1])],1.8)
    o.poly(bez([(2,-54),(14,-24),(14,16),(2,46),(-10,16),(-10,-24),(2,-54)]));o.line(bez([(-138,-22),(-80,-106),(50,-116),(140,-42)]),6)
    for i in range(7):
        t=i/6;x=-84+t*180;y=-84-34*np.sin(np.pi*(t*.8+.12));o.poly([(x-10,y+10),(x+11,y+10),(x+7,y-20)])
def sun(d,k):
    o=D(d,k);frame(o);o.rr(34,7,1.4)
    for i in range(16):
        a=i*np.pi/8-np.pi/2
        if i%2==0: o.poly([pol(a-.12,66),pol(a,134),pol(a+.12,66)])
        else: o.poly(bez([pol(a-.1,66),pol(a-.16,84),pol(a+.12,92),pol(a,114),pol(a+.2,96),pol(a+.02,84),pol(a+.1,66)]))
    o.ring(62,6);o.ring(52,1.6)
    for i in range(8):
        a=i*np.pi/4;b=a+np.pi/8;o.poly([(0,0),pol(b-.2,22),pol(b,46),pol(b+.2,22)])
    o.disc(10);o.disc(6,0,0,0)
    o.ring(146,3.5);o.ring(139,1.3)
    for s in(-1,1):
        for sx in(-1,1):
            o.line(bez([(0,s*174),(sx*40,s*174),(sx*60,s*214),(sx*106,s*208),(sx*128,s*204),(sx*126,s*178),(sx*108,s*182)]),4);o.line(bez([(0,s*212),(sx*22,s*212),(sx*34,s*198),(sx*30,s*190)]),3)
        o.poly([(0,s*184),(8,s*196),(0,s*208),(-8,s*196)])
# 名前：下書き・石の色・金属の色・種
B={'fire':(fire,(1.45,.52,.42),(1.05,.62,.34),7),'ice':(ice,(.62,1.02,1.5),(.98,1.28,2.6),8),'forest':(forest,(.55,1.08,.62),(1.05,1.05,.8),9),
 'moon':(moon,(.55,.62,1.5),(1.06,1.3,2.7),10),'dragon':(dragon,(.62,.6,.66),(1.12,1.0,.72),12),'sun':(sun,(2.7,2.6,2.45),(1.12,.98,.62),13)}
def go(n):
    f,st,mt,sd=B[n];st=np.array(st);mt=np.array(mt)
    def lit(c,X,Y): return c*(.62+.9*g2(X,Y,.5,.42,.55,.5))
    # 石と金属を別々に色づけ：同じ種で、金属なし・ありを作って差から分ける
    im=Image.new('L',(w*2,h*2));f(ImageDraw.Draw(im),2);G=(np.asarray(im.resize((w,h),Image.LANCZOS))/255.)[...,None]
    a=render(w,h,1,1,sd,f,glow=lit,nc=0,gold=1.7,wr=.05)
    save(a*(st*(1-G)+mt*G),f'{OUTD}/{n}.webp',88)
OUTD='images/backs'
if __name__=='__main__':
    with Pool(3) as p:p.map(go,B)
