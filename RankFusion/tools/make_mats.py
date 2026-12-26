# ルーンショップのバトルマット（images/mats/）とタイトルの絵（images/titles/）を、元データから作る：RankFusion で python tools/make_mats.py [名前,名前…]
# キャラのマット：顔が、まん中の2枚のカードの間（横の中央・上から2割）に来るように置く。はみ出た所は鏡うつしでのばす。下（手札の所）は暗くする
import glob,re,sys,os
import numpy as np
from multiprocessing import Pool
from PIL import Image
W,H=1600,900
CH={"sp_dragon": "炎翼を纏う紅髪の魔竜騎士", "sp_saint": "聖堂に舞う光の聖女", "sp_mage": "星空魔法陣の勝利の魔女", "sp_assn": "月夜を駆ける影の暗殺者", "sp_sage": "時を操る銀髪の魔導士", "sp_dual": "紅青双剣、夕映えの闘技場", "sp_hunt": "森の狙撃手、翠光の矢", "sp_curse": "月夜の森のいたずら魔女", "sp_alch": "黄金の錬金術師と魔法工房", "sp_bard": "夕暮れの町で奏でる小さな吟遊詩人", "atk_08": "A-８ 英雄", "atk_09": "剣帝new", "atk_10": "A-10 覇王", "bal_08": "B-8 闘王", "bal_09": "B-9 武神", "bal_10": "B-10 戦神", "tuf_08": "C-8 守護騎士", "tuf_09": "C-9 不動王", "tuf_10": "C-10 守護神"}
ZOOM={'bal_10':1.0}   # 絵の幅（画面の幅を1とする）。書いていないものは 1.1
FC={'bal_10':(.655,.27),'sp_sage':(.54,.29),'sp_dragon':(.51,.245)}   # 顔の場所を直すもの
SC={'forest':'苔むした','ice':'氷晶洞窟','lava':'溶岩が流れる','star':'天空に浮かぶ','palace':'星明かりの'}
TT={'tea':'月明かりの','dragon':'天空城と白竜'}
def faces():
    s=open('index.html',encoding='utf8').read();s=s[s.index('const FACE={'):];s=s[:s.index('};')]
    return {m[0]:(float(m[1]),float(m[2])) for m in re.findall(r'(\w+):\[([\d.]+),([\d.]+)\]',s)}
src=lambda k:f'images/元データ/{CH[k]}.png'
def thumb(im,p,box): im.crop(box).resize((560,315),Image.LANCZOS).save(p,quality=80,method=6)
def go(j):
    t,k=j
    if t=='ch':
        fx,fy=FC.get(k) or faces()[k];w=round(W*ZOOM.get(k,1.1));h=w*3//4;a=np.asarray(Image.open(src(k)).convert('RGB').resize((w,h),Image.LANCZOS)).astype(float)
        x0=round(W/2-fx*w);y0=min(0,round(H*.215-fy*h));l,r=max(0,x0),max(0,W-x0-w);a=np.pad(a,((0,max(0,H-y0-h)),(l,r),(0,0)),'reflect')
        a=a[-y0:-y0+H,max(0,-x0):max(0,-x0)+W]
        X=np.arange(W)[None,:,None];Y=np.arange(H)[:,None,None]/H
        b=a[:int(H*.6)]/255;g=max(1,np.log(.42)/np.log(b.mean()))**.38   # 明るい絵は、カードと文字が読めるところまで下げる。半分は濃く、半分はそのまま暗く（肌の色を変えないため）
        a=255*np.clip(a/255,0,1)**g;a=a*min(1,.45/(a[:int(H*.6)].mean()/255));m=a.mean(-1,keepdims=True);a=np.clip(m+(a-m)*(1+.08*(g>1.01)),0,255);edge=np.clip(np.minimum(X-l,W-r-X)/60+1,0,1) if l or r else 1;a=a*(.55+.45*edge)
    else:
        a=np.asarray(Image.open(glob.glob(f'images/元データ/{SC[k]}*.png')[0]).convert('RGB').resize((W,H),Image.LANCZOS)).astype(float);Y=np.arange(H)[:,None,None]/H
    full=a.copy();d=np.clip((Y-.58)/.10,0,1);a=a*(1-.84*d)+np.array([15,14,19])*.8*d
    Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(f'images/mats/{k}.webp',quality=80,method=6)
    thumb(Image.fromarray(np.clip(full*1.12,0,255).astype(np.uint8)),f'images/mats/t/{k}.webp',(250,0,1350,619) if t=='ch' else (0,0,W,H))
if __name__=='__main__':
    for d in('mats/t','titles/t'): os.makedirs('images/'+d,exist_ok=True)
    on=sys.argv[1].split(',') if len(sys.argv)>1 else None
    with Pool(3) as p:p.map(go,[j for j in [('ch',k) for k in CH]+[('sc',k) for k in SC] if not on or j[1] in on],chunksize=1)
    if not on:
        thumb(Image.open('images/ui/arena.webp').convert('RGB'),'images/mats/t/arena.webp',(0,0,1920,1080))
        for k,n in TT.items():
            im=Image.open(glob.glob(f'images/元データ/{n}*.png')[0]).convert('RGB').resize((W,H),Image.LANCZOS);im.save(f'images/titles/{k}.webp',quality=84,method=6);thumb(im,f'images/titles/t/{k}.webp',(0,0,W,H))
