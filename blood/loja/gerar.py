# Converte a saída do renderizador em Blood nos arquivos do app.
import glob, json, math, os
from PIL import Image, ImageChops
BG=(243,244,246); W,H=2400,1920
def ler(n): return Image.frombytes('RGB',(W,H),open(n,'rb').read())
def caixa(im): return ImageChops.difference(im,Image.new('RGB',im.size,BG)).getbbox()
def proj(x,y,z):
    a,b,c=x-3.8,y-2.65,z+1.15
    return (((a-c)/math.sqrt(2)/11.6+1)/2*W, (1-(a+2*b+c)/math.sqrt(6)/(11.6*.8))/2*H)
out='../../public/loja3d'
cena=ler('cena.rgb'); l,t,r,b=caixa(cena); l-=20; t-=20; r+=20; b+=20
k=1200/(r-l); h=round((b-t)*k)
cena.crop((l,t,r,b)).resize((1200,h),Image.LANCZOS).save(out+'/cena.png',optimize=True)
quadros={}
px,py=proj(5.2,0,0.1)
for f in sorted(glob.glob('s*.rgb')):
    im=ler(f); x0,y0,x1,y1=caixa(im); im=im.crop((x0,y0,x1,y1)).convert('RGBA')
    im.putdata([(p[0],p[1],p[2],0) if p[:3]==BG else p for p in im.getdata()])
    n=f[:-4]; w,hh=round((x1-x0)*k),round((y1-y0)*k)
    im.resize((w,hh),Image.LANCZOS).save(f'{out}/{n}.png')
    quadros[n]=[round((px-x0)*k,1),round((py-y0)*k,1)]
o=proj(0,0,0); ex=proj(1,0,0); ez=proj(0,0,1)
json.dump({'w':1200,'h':h,'o':[(o[0]-l)*k,(o[1]-t)*k],'x':[(ex[0]-o[0])*k,(ex[1]-o[1])*k],'z':[(ez[0]-o[0])*k,(ez[1]-o[1])*k],'quadros':quadros},open('../../components/loja/cena3d.json','w'))
for f in glob.glob('*.rgb'): os.remove(f)
