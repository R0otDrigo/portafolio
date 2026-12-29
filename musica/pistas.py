"""Las nueve pistas de la web. 64 compases a 120 BPM que se repiten sin costura."""
import sys
from motor import *
# Forma: A groove (0-16) · B entra el tema (16-32) · C respiro sin bombo (32-44) · U subida (44-48) · D todo (48-64)
def parte(b): return 'A' if b<16 else 'B' if b<32 else 'C' if b<44 else 'U' if b<48 else 'D'
CAPAS=dict(piano='vl3',suave='vl2',rhodes='_2-',rhodesf='_4-',cello=None,viola=None,violin=None,spic='v2',flauta=None,contrabajo='v3_rr1',arpa='mf',arpa2='v2',strumstick='vl2',marimba='med',vibes='v1',vibarco=None,kalimba=None)
def toca(p,k,i,b,paso,n,v=.8,largo=2,rel=.25,**kw): p.toca(k,'piano' if i=='suave' else i.replace('rhodesf','rhodes'),p.t(b,paso),n,v,largo*p.p,rel,capa=CAPAS[i],**kw)

# ---------- batería ----------
def bateria(p,tono=47,clap=True,platos=1,shaker=1,congas=None,ride=False,duro=.3,punch=5,largo=.26):
    for b in range(p.c):
        s=parte(b); fin=b in (15,31,63); ligero=s=='A' and b<8
        for q in range(4):
            if s in 'ABD' and not(fin and q==3): p.bombo(p.t(b,q*4),freq=tono,amp=.8,len=largo,click=duro,punch=punch)
        if s in 'ABD' and clap:
            for q in (4,12):
                if ligero and b<4: continue
                p.perc('palmas','Clap_rr',p.t(b,q)+.003,.8,hum=.002); p.perc('palmas','SoloClap_vl3',p.t(b,q)-.004,.45,pan=.25,hum=.003)
                p.perc('palmas','Mid_Shaker_Slap',p.t(b,q),.35,hum=.002)
            if fin: p.perc('palmas','Clap_rr',p.t(b,14),.4); p.perc('palmas','Clap_rr',p.t(b,15),.55)
        for q in range(16):
            if platos and q%4==2 and s in 'ABD' and not ligero: p.sc('platos','hat',p.t(b,q),hum=.002,amp=.5*platos*(1 if s=='D' else .8),dec=.15 if s=='D' else .11,tone=.4,pan=.12)
            if platos and s in 'BD' and q%4!=2 and p.rng.random()<(.95 if q%2==0 else .55): p.sc('platos','hat',p.t(b,q),hum=.003,amp=(.17 if q%2 else .12)*p.rng.uniform(.7,1.1),dec=.035,tone=.8,pan=-.2)
            if ride and s=='D' and q%4==0 or ride and s=='D' and q%4==2 and b%2: p.perc('ride','HiHat_HitLoose',p.t(b,q),.4,pan=.3,largo=.5)
            if shaker and (s!='C' or b>=40):
                v=[.75,.35,.55,.42][q%4]*(.6 if ligero or s=='C' else 1)*shaker
                p.perc('shaker','ShakerHighFaster_Down' if q%2==0 else 'ShakerHighFaster_Up',p.t(b,q),v,pan=-.3,hum=.003)
        if congas and s in 'BD' or congas and s=='A' and b>=8 or congas and s=='C' and b>=36:
            for q,pat,v,pn in congas[b%len(congas)]: p.perc('manos',pat,p.t(b,q),v*(.7 if s=='C' else 1),pn)
        if b in (16,48): p.sc('aire','caida',p.t(b,0),amp=.5 if b==48 else .3,dur=5)
        if b in (12,28): p.sc('aire','subida',p.t(b,0),amp=.12,dur=16*4*p.p*.98)
        if b==40: p.sc('aire','subida',p.t(b,0),amp=.3,dur=8*16*p.p*.985)
        if s=='U':
            for q in range(0,16,4 if b<46 else 2):
                if b==47 and q>=12: continue
                p.perc('palmas','Clap_rr',p.t(b,q),.25+.12*(b-44)+.01*q,hum=.002)
CONGA='Conga.*(Open|open|Hit|HitN|Norm).*'
def graves(p,ac,pat,k='bajo',o=0,partes='ABD',cut=420,env=900,dec=.18,res=.8,drive=1.4,suave=False,liga=False):
    ant=None
    for b in range(p.c):
        s=parte(b)
        if s not in partes: continue
        r=ac[b%len(ac)][0]+o; lista=pat[b%len(pat)] if isinstance(pat[0],list) else pat
        for q,iv,d,v in lista:
            if b in (15,31,63) and q>=12: continue
            f=hz(r+iv); ab=1.35 if s=='D' else 1
            p.sc(k,'bajo',p.t(b,q)+.002,freq=f,**{'from':ant if liga and ant else f},amp=.5*v,dur=d*p.p*.92,cut=cut*ab,env=env*ab*v,dec=dec,res=res,drive=drive,glide=.05 if liga else .001); ant=f
def colchon(p,ac,k='colchon',partes='BCUD',cut=1300,amp=.1,att=.5,o=0,d=1):
    b=0
    while b<p.c:
        s=parte(b)
        if s in partes:
            sube=1+(b-32)/12*1.6 if s in 'CU' else 1.5 if s=='D' else 1
            for i,n in enumerate(ac[b//1%len(ac)][1]): p.sc(k,'pad',p.t(b,0),freq=hz(n+o),amp=amp,dur=16*d*p.p,att=att,rel=.9,cut=cut*sube,pan=(i-1.5)*.18)
        b+=d
def cuerdas(p,ac,partes='CU',v=.6,k='cuerdas',alta=True):
    for b in range(p.c):
        s=parte(b)
        if s not in partes: continue
        w=v*(.75 if s=='C' and b<36 else 1); r,a=ac[b%len(ac)][:2]; g=r+12 if r<36 else r
        toca(p,k,'cello',b,0,g,w,16.6,.9,att=.22,pan=.3,brillo=3800); toca(p,k,'cello',b,0,g+7 if g<50 else g,w*.7,16.6,.9,att=.3,pan=.35,brillo=3800)
        for i,n in enumerate(a[:3]): toca(p,k,'viola',b,0,n,w*.8,16.6,.9,att=.25,pan=.1-.1*i,brillo=4500)
        if alta: toca(p,k,'violin',b,0,a[-1]+12 if a[-1]<76 else a[-1],w*.7,16.6,1,att=.35,pan=-.35,brillo=5500)
def golpea(p,i,ac,ritmo,partes,v=.7,k='acordes',o=0,dsp=.004,rel=.22,bri=None):
    for b in range(p.c):
        s=parte(b)
        if s not in partes: continue
        for q,d,w in (ritmo[b%len(ritmo)] if isinstance(ritmo[0],list) else ritmo):
            if b in (15,31,63) and q>=13: continue
            for j,n in enumerate(ac[b%len(ac)][1]): p.toca(k,'piano' if i=='suave' else i.replace('rhodesf','rhodes'),p.t(b,q)+j*dsp,n+o,v*w,d*p.p,rel,pan=(j-1.5)*.16,capa=CAPAS[i],brillo=bri,hum=.003)
def linea(tema,b): return tema[b%len(tema)]
def canta(p,tema,voces,partes,k='tema'):
    """voces: lista de (instrumento o 'solo'/'pulso', octavas, volumen)."""
    ant=None
    for b in range(p.c):
        if parte(b) not in partes: continue
        for q,n,d in linea(tema,b):
            for i,o,v in voces:
                if i=='solo': f=hz(n+o); p.sc(k+'_s','solo',p.t(b,q),hum=.003,freq=f,**{'from':ant or f},amp=.2*v,dur=d*p.p*.95,cut=2600,glide=.045); ant=f
                elif i=='pulso': p.sc(k+'_p','pulso',p.t(b,q),hum=.002,freq=hz(n+o),amp=.2*v,dur=min(d,2)*p.p*.8,cut=500,env=2600,dec=.2,rel=.3)
                else: toca(p,k,i,b,q,n+o,v*p.rng.uniform(.88,1.05)*(1.08 if q%4==0 else 1),d,.5,pan=.08)
def arpegio(p,ac,orden,partes,o=12,v=.7,k='arpegio',inst=None,paso=1,env=(900,2800),pat=None):
    for b in range(p.c):
        s=parte(b)
        if s not in partes: continue
        a=ac[b%len(ac)][1]; x=(b-32)/16 if s in 'CU' else (b%16)/16
        for j,q in enumerate(range(0,16,paso)):
            if pat and q not in pat: continue
            z=orden[(j+(b%2)*0)%len(orden)]
            if z is None: continue
            n=a[z%len(a)]+12*(z//len(a))+o; w=v*(1 if q%4==0 else .72)*p.rng.uniform(.85,1.05); pn=.45*np.sin(j*1.7)
            if inst: toca(p,k,inst,b,q,n,w,paso*1.4,.35,pan=pn)
            else: p.sc(k,'pulso',p.t(b,q),hum=.002,freq=hz(n),amp=.2*w,dur=.06,cut=350+350*x,env=env[0]+env[1]*x,dec=.13+.08*x,rel=.16,pan=pn)

BASE=dict(bombo=dict(g=0,eq=[(300,-2,1)]),palmas=dict(g=-6,hp=320,corta=-9,sala=-19,eq=[(1100,1.5,.8)]),platos=dict(g=-11.5,hp=5000,lp=10500,corta=-20),shaker=dict(g=-13.5,hp=2200,lp=11000,corta=-14),
  ride=dict(g=-15,hp=3000,lp=10000,corta=-14),manos=dict(g=-10,hp=130,corta=-8,sala=-20,eq=[(420,-2,1)]),aire=dict(g=-14,hp=30,sala=-10),
  bajo=dict(g=-3.5,hp=28,bom=.75),colchon=dict(g=-14,hp=190,bom=.6,sala=-8,ancho=.95),cuerdas=dict(g=-9,hp=110,bom=.4,sala=-7,ancho=.9,eq=[(300,-2,.8)]),
  acordes=dict(g=-8.5,hp=150,bom=.45,sala=-13,corta=-12,eco=-17,eq=[(320,-2.5,.9)]),tema=dict(g=-8,hp=200,bom=.25,sala=-8,eco=-11),tema_s=dict(g=-11,hp=200,bom=.3,sala=-9,eco=-10),tema_p=dict(g=-12,hp=200,bom=.4,sala=-10,eco=-9),
  arpegio=dict(g=-13,hp=240,bom=.4,sala=-10,eco=-10,ancho=1.0))
def plan(**c): return {k:{**BASE.get(k,{}),**c.get(k,{})} for k in {**BASE,**c}}
def rampa(a=.0,b=1): return None

# ---------- piezas ----------
def inicio():
    """Melodic house en La menor: Rhodes, cuerdas y un tema de tres notas que se queda."""
    p=Pista('inicio'); ac=[(33,[60,64,67,71]),(41,[57,60,64,67]),(36,[59,62,64,67]),(43,[57,59,62,67]),(33,[60,64,67,71]),(41,[57,60,64,67]),(38,[57,60,64,65]),(43,[57,60,62,67])]
    t=[[(0,76,3),(3,74,3),(6,71,7)],[(0,72,3),(3,71,3),(6,67,6),(14,69,2)],[(0,71,3),(3,67,3),(6,64,7),(14,67,2)],[(0,69,5),(6,67,3),(10,62,6)],[(0,76,3),(3,74,3),(6,79,8)],[(0,76,3),(3,74,3),(6,72,7)],[(0,69,3),(3,72,3),(6,74,5),(12,76,4)],[(0,74,11)]]
    bateria(p,49,congas=[[(3,'Conga',.4,.3),(6,'Conga',.6,.35),(11,'Conga',.5,.25),(14,'Conga',.55,.35)]])
    graves(p,ac,[(2,0,1.6,.9),(5,0,.8,.6),(6,0,1.5,.9),(10,0,1.6,.95),(13,12,.7,.6),(14,0,1.6,.85)])
    golpea(p,'rhodesf',ac,[(0,2.4,.9),(3,1.6,.65),(6,3,.85),(11,1.4,.6),(14,1.6,.7)],'AB',.72); golpea(p,'rhodesf',ac,[(0,15,.75)],'C',.7); golpea(p,'rhodesf',ac,[(0,2.4,.95),(3,1.6,.7),(6,3,.9),(11,1.4,.7),(14,1.6,.75)],'D',.8)
    colchon(p,ac); cuerdas(p,ac,'CUD',.65); arpegio(p,ac,[0,2,1,3,2,4,1,3],'AUD')
    canta(p,t,[('piano',0,.72)],'BC'); canta(p,t,[('piano',0,.85),('piano',12,.5),('solo',0,.8)],'D')
    return p,plan(arpegio=dict(g=-16))
def perfil():
    """Deep house nocturno en Re menor: contrabajo, Rhodes y vibráfono."""
    p=Pista('perfil',swing=.1); ac=[(38,[53,57,60,64]),(43,[53,57,59,64]),(36,[52,55,59,62]),(33,[55,60,61,65])]; ac[3]=(33,[55,59,60,64])
    t=[[(2,77,2),(5,76,1),(6,74,3),(10,72,2),(13,69,3)],[(2,71,2),(6,74,6)],[(2,76,2),(5,74,1),(6,71,3),(10,67,5)],[(3,69,2),(6,72,2),(9,71,2),(12,67,4)]]
    bateria(p,46,platos=.8,duro=.18,punch=4,congas=[[(3,'Bongo',.4,.4),(7,'Bongo',.35,.45),(10,'Conga',.55,.3),(15,'Conga',.4,.3)],[(3,'Bongo',.4,.4),(6,'Conga',.5,.3),(11,'Conga',.5,.3),(14,'Bongo',.4,.45)]])
    pb=[[(0,0,2.6,.9),(3,7,1,.6),(6,12,1.6,.7),(8,0,1.5,.8),(11,7,1.4,.65),(14,10,1.6,.6)],[(0,0,2.6,.9),(6,0,1.6,.7),(10,7,1.5,.7),(13,12,1,.6),(14,11,1.4,.6)]]
    graves(p,ac,pb,cut=240,env=350,drive=1.1)
    for b in range(64):
        for q,iv,d,v in pb[b%2]: 
            if parte(b)!='U': toca(p,'madera','contrabajo',b,q,ac[b%4][0]+iv,.85*v+.1,d,.12,brillo=2600)
    golpea(p,'rhodes',ac,[[(0,5,.8),(7,2,.6),(10,4,.75)],[(3,3,.75),(7,1.5,.55),(10,5,.8)]],'ABCUD',.75,dsp=.009,rel=.35)
    colchon(p,ac,partes='CUD',cut=900,o=12); cuerdas(p,ac,'CU',.5); canta(p,t,[('vibes',0,.7)],'BD'); canta(p,t,[('suave',0,.6)],'C')
    return p,plan(madera=dict(g=-9,hp=70,bom=.3,corta=-14),acordes=dict(g=-6.5,coro=.35,sala=-11),tema=dict(g=-10),bajo=dict(g=-5))
def solcito():
    """House orgánico en Mi menor con cuerdas pulsadas: raíz andina, sonido de pista."""
    p=Pista('solcito',swing=.08); ac=[(40,[59,64,67,71]),(36,[60,64,67,71]),(43,[59,62,67,71]),(38,[57,62,66,69]),(40,[59,64,67,71]),(36,[60,64,67,71]),(33,[60,64,67,69]),(35,[59,63,66,71])]; ac[7]=(35,[59,62,66,71])
    t=[[(0,71,2),(2,74,1),(3,76,3),(6,74,2),(8,71,2),(10,67,2),(12,69,2),(14,71,2)],[(0,67,5),(6,64,2),(8,67,6)],[(0,74,2),(2,76,1),(3,79,3),(6,76,2),(8,74,2),(10,71,2),(12,74,4)],[(0,69,6),(8,66,2),(10,69,4)],[(0,71,2),(2,74,1),(3,76,3),(6,79,2),(8,81,2),(10,79,2),(12,76,4)],[(0,79,3),(3,76,3),(6,74,2),(8,76,6)],[(0,72,2),(2,74,1),(3,76,3),(6,74,2),(8,72,2),(10,69,4)],[(0,71,3),(3,69,3),(6,71,8)]]
    bateria(p,48,platos=.7,congas=[[(0,'HDrumL',.7,-.1),(3,'HDrumS',.35,.2),(6,'HDrumS',.5,.1),(10,'Conga',.5,.35),(11,'Conga',.35,.35),(14,'HDrumS',.55,-.1)]])
    graves(p,ac,[(2,0,1.8,.9),(6,0,1.8,.9),(10,0,1.8,.95),(14,0,1.0,.8),(15,7,.8,.5)],cut=360,env=700)
    arpegio(p,ac,[0,2,1,3,2,1,3,2],'ABD',0,.6,'cuerdita','arpa2'); arpegio(p,ac,[0,2,1,3],'CU',0,.5,'cuerdita','arpa',2)
    golpea(p,'strumstick',ac,[(2,1.2,.7),(6,1.2,.8),(10,1.2,.7),(14,1.2,.85)],'BD',.55,k='rasgueo',dsp=.012); colchon(p,ac,cut=1100); cuerdas(p,ac,'CU',.6)
    canta(p,t,[('strumstick',0,.8)],'B'); canta(p,t,[('flauta',0,.65)],'C'); canta(p,t,[('strumstick',0,.85),('flauta',0,.6)],'D')
    return p,plan(cuerdita=dict(g=-11.5,hp=160,sala=-10,eco=-15,bom=.3,ancho=1.2),rasgueo=dict(g=-15,hp=250,corta=-10,ancho=1.2),tema=dict(g=-7.5,sala=-7))
def aula():
    """French house elegante en Fa: cuerdas y Rhodes detrás de un filtro que se abre."""
    p=Pista('aula',swing=.08); ac=[(34,[57,60,62,65]),(36,[58,62,64,67]),(33,[55,60,64,67]),(38,[57,60,64,65]),(34,[57,60,62,65]),(36,[58,62,64,67]),(41,[57,60,64,67]),(41,[55,57,60,65])]
    t=[[(0,77,2),(3,76,2),(6,74,2),(8,72,5)],[(2,74,2),(5,72,2),(8,70,2),(10,72,5)],[(0,76,2),(3,74,2),(6,72,2),(8,67,5)],[(2,69,2),(5,72,2),(8,74,7)],[(0,77,2),(3,76,2),(6,77,2),(8,81,5)],[(2,79,2),(5,77,2),(8,76,2),(10,74,5)],[(0,72,3),(4,69,3),(8,72,6)],[]]
    bateria(p,47,congas=[[(2,'Conga',.35,.3),(7,'Conga',.5,.3),(10,'Conga',.4,.35),(15,'Conga',.5,.3)]])
    graves(p,ac,[[(0,0,1.6,.95),(3,12,.8,.65),(6,0,1.4,.85),(8,0,.8,.7),(10,12,.8,.7),(11,10,.8,.55),(14,7,1.4,.75)],[(0,0,1.6,.95),(3,0,.8,.6),(6,12,1,.8),(9,0,.9,.7),(11,12,.8,.65),(14,0,.8,.8),(15,2,.8,.6)]],cut=520,env=1400,res=1.4,dec=.12)
    R=[(0,1.5,.95),(3,1.2,.8),(6,1.6,.9),(10,1.2,.8),(13,1.8,.85)]
    golpea(p,'rhodesf',ac,R,'ABCUD',.8)
    for b in range(64):
        for q,d,v in R:
            for j,n in enumerate(ac[b%8][1]): p.sc('disco','pad',p.t(b,q),freq=hz(n+12),amp=.1*v,dur=d*p.p,att=.012,rel=.12,cut=6000,mov=.05,pan=(j-1.5)*.2)
            if parte(b) in 'D': 
                for n in ac[b%8][1][1:]: toca(p,'arcos','spic',b,q,n+12,.7*v,1.5,.2,pan=-.2)
    cuerdas(p,ac,'CU',.55); canta(p,t,[('vibes',0,.6),('piano',0,.5)],'BC'); canta(p,t,[('piano',0,.8),('piano',12,.6)],'D')
    return p,plan(disco=dict(g=-11,hp=220,bom=.7,corta=-16,sala=-18,ancho=1.3,barrido=[450,700,1100,1900,1500,3200,700,900,1400,3500,9000,1200,3500,6500,9000,7000,450]),arcos=dict(g=-13,hp=300,sala=-9),acordes=dict(g=-11))
def kchimbos():
    """Piano house luminoso en Do: Steinway al frente, bajo que rebota."""
    p=Pista('kchimbos'); ac=[(33,[60,64,67,72]),(41,[60,65,69,72]),(36,[60,64,67,76]),(43,[59,62,67,74]),(33,[60,64,67,72]),(41,[60,65,69,72]),(38,[60,65,69,74]),(43,[60,62,67,74])]
    t=[[(0,79,2),(3,76,2),(6,72,3),(12,74,2),(14,76,2)],[(0,77,3),(4,76,2),(6,72,6)],[(0,79,2),(3,76,2),(6,72,3),(12,76,2),(14,79,2)],[(0,74,8)],[(0,79,2),(3,76,2),(6,84,4),(12,83,2),(14,79,2)],[(0,81,3),(4,79,2),(6,77,6)],[(0,77,3),(3,76,3),(6,74,4),(12,72,2),(14,74,2)],[(0,74,10)]]
    bateria(p,49,ride=True,congas=[[(3,'Conga',.4,.3),(7,'Conga',.45,.3),(12,'Bongo',.35,.4),(14,'Conga',.5,.3)]])
    graves(p,ac,[(2,0,1.4,.95),(3,0,.7,.55),(6,0,1.4,.95),(7,12,.7,.6),(10,0,1.4,.95),(11,0,.7,.55),(14,12,1.2,.8)],cut=480,env=1300,res=1.1,dec=.14)
    golpea(p,'piano',ac,[[(0,1.6,1),(3,1.4,.85),(6,1.8,.95),(10,1.4,.85),(12,1.4,.7),(14,1.6,.9)],[(0,1.6,1),(3,1.4,.85),(6,2.6,.95),(11,1.4,.8),(14,1.6,.9)]],'BD',.86,dsp=.002,rel=.12); golpea(p,'suave',ac,[(0,14,.8)],'AC',.6,dsp=.02,rel=.8); golpea(p,'piano',ac,[(0,3,.9),(6,3,.85),(12,3,.85)],'U',.8)
    colchon(p,ac,partes='ABCUD',cut=1000); cuerdas(p,ac,'CUD',.55); arpegio(p,ac,[0,1,2,3,2,1],'AD',12,.6)
    canta(p,t,[('solo',0,.8)],'D'); canta(p,t,[('vibes',0,.6)],'BC')
    return p,plan(acordes=dict(g=-6.5,eq=[(300,-3,.9),(2800,1.5,.9)],corta=-14),arpegio=dict(g=-17),tema=dict(g=-11))
def plaza():
    """Tropical sobrio en Si bemol: marimba, arpa y piano."""
    p=Pista('plaza',swing=.08); ac=[(34,[58,62,65,69]),(41,[57,60,65,69]),(43,[58,62,65,67]),(39,[58,62,63,67]),(34,[58,62,65,69]),(41,[57,60,65,69]),(36,[58,60,63,67]),(41,[57,60,63,65])]
    t=[[(0,74,3),(3,77,3),(6,74,4),(12,72,2),(14,70,2)],[(0,72,6),(8,69,2),(10,72,5)],[(0,74,3),(3,77,3),(6,81,4),(12,79,2),(14,77,2)],[(0,74,10)],[(0,77,3),(3,74,3),(6,70,4),(12,72,2),(14,74,2)],[(0,72,3),(3,69,3),(6,65,8)],[(0,67,3),(3,70,3),(6,72,4),(12,75,4)],[(0,74,3),(3,72,9)]]
    bateria(p,48,platos=.75,punch=4.2,congas=[[(3,'Bongo',.45,.4),(6,'Conga',.55,.3),(8,'Claves1',.25,-.4),(11,'Conga',.5,.3),(14,'Bongo',.4,.4)]])
    graves(p,ac,[(0,0,2.2,.95),(3,0,1.4,.75),(6,0,1.6,.85),(8,0,2,.85),(11,0,1.4,.75),(14,7,1.4,.7)],cut=300,env=500)
    arpegio(p,ac,[0,None,None,2,None,None,1,None,3,None,None,2,None,None,1,3],'ABCUD',0,.85,'maderas','marimba'); arpegio(p,ac,[4,None,3,None,2,None,3,None],'BD',0,.5,'maderas2','marimba')
    golpea(p,'arpa',ac,[(0,14,.8)],'CU',.6,k='arpas',dsp=.045,rel=1); colchon(p,ac,cut=1200); cuerdas(p,ac,'CUD',.5)
    canta(p,t,[('suave',0,.75)],'BC'); canta(p,t,[('piano',0,.85),('piano',12,.5),('flauta',0,.45)],'D')
    return p,plan(maderas=dict(g=-9,hp=140,sala=-11,eco=-17,bom=.2),maderas2=dict(g=-15,hp=300,sala=-9,ancho=1.3),arpas=dict(g=-13,hp=120,sala=-7))
def reverde():
    """Afro house en Sol menor: kalimba, tambores de mano y vibráfono con arco."""
    p=Pista('reverde',swing=.1); ac=[(43,[58,62,65,69]),(43,[58,62,65,69]),(39,[58,62,67,70]),(39,[58,62,67,70]),(36,[58,60,63,67]),(36,[58,60,63,67]),(38,[57,60,65,69]),(38,[57,60,65,69])]; ac=[(r-12 if r>41 else r,a) for r,a in ac]
    t=[[(3,74,3),(6,77,2),(8,74,2),(10,70,5)],[(6,72,2),(8,74,6)],[(3,74,3),(6,79,2),(8,77,2),(10,74,5)],[],[(3,75,3),(6,74,2),(8,72,2),(10,67,5)],[(6,70,2),(8,72,6)],[(3,72,3),(6,74,2),(8,77,2),(10,74,5)],[]]
    m=[[(0,'Darb',.55,-.2),(3,'Conga',.6,.35),(4,'Conga',.3,.3),(6,'Bongo',.5,.5),(7,'Conga',.45,.3),(10,'Conga',.65,.35),(11,'Darb',.35,-.25),(13,'Bongo',.4,.5),(14,'Conga',.55,.3)],[(2,'Darb',.45,-.2),(3,'Conga',.6,.35),(6,'Conga',.5,.3),(8,'HDrumS',.55,-.1),(10,'Conga',.6,.35),(12,'Bongo',.4,.5),(13,'Bongo',.35,.45),(14,'Conga',.6,.3),(15,'Darb',.35,-.25)]]
    bateria(p,47,clap=False,platos=.6,shaker=1.05,duro=.15,punch=4,largo=.3,congas=m)
    for b in range(64):
        if parte(b) in 'ABD': p.perc('palmas','Claves1_|SoloClap_vl2',p.t(b,12),.55); p.perc('palmas','SoloClap_vl2',p.t(b,4),.5)
    graves(p,ac,[[(0,0,2.4,.95),(3,0,1,.65),(6,0,2,.85),(10,0,1,.7),(11,7,1,.6),(14,10,1.4,.65)],[(0,0,2.4,.95),(6,0,1.6,.8),(9,0,1,.6),(11,12,1,.6),(14,7,1.5,.65)]],cut=280,env=520,drive=1.6)
    arpegio(p,ac,[0,None,2,1,None,3,None,2,4,None,3,None,1,2,None,3],'ABCUD',12,.7,'pulgares','kalimba')
    for b in range(0,64,2):
        for n in ac[b%8][1][1:]: toca(p,'arco','vibarco',b,0,n+12,.5,30,1.2,att=.5)
    colchon(p,ac,partes='BCUD',cut=800); cuerdas(p,ac,'CU',.55); canta(p,t,[('flauta',0,.7)],'BD'); canta(p,t,[('vibes',0,.6)],'C')
    return p,plan(manos=dict(g=-6),pulgares=dict(g=-9.5,hp=200,sala=-9,eco=-12,ancho=1.2),arco=dict(g=-17,hp=300,sala=-5),tema=dict(g=-9,sala=-6),palmas=dict(g=-11))
def ghostshell():
    """La oscura: melodic techno en Mi menor, bajo que empuja y arcos cortos."""
    p=Pista('ghostshell',swing=.03); ac=[(40,[55,59,64,66]),(40,[55,59,64,66]),(36,[55,60,64,67]),(36,[55,60,64,67]),(33,[57,60,64,71]),(33,[57,60,64,71]),(35,[57,59,62,66]),(35,[57,59,63,66])]; ac[:2]=[(28+12,[55,59,64,66])]*2
    ac=[(r-12 if r==40 else r,a) for r,a in ac]; ac=[(r+12 if r<30 else r,a) for r,a in ac]
    t=[[(0,71,6),(6,67,6),(12,66,4)],[(0,64,12)],[(0,71,6),(6,67,6),(12,72,4)],[(0,71,12)],[(0,76,6),(6,72,6),(12,71,4)],[(0,69,12)],[(0,71,6),(6,69,6),(12,66,4)],[(0,63,14)]]
    bateria(p,49,ride=True,duro=.45,punch=6,largo=.24,congas=[[(3,'LShaker_Hit|Bongo',.35,.4),(11,'Conga',.4,.3)]])
    B=[(1,0,.7,.6),(2,0,.8,.95),(3,0,.7,.7),(5,0,.7,.6),(6,0,.8,.95),(7,0,.7,.7),(9,0,.7,.6),(10,0,.8,.95),(11,12,.7,.7),(13,0,.7,.6),(14,0,.8,.95),(15,7,.7,.65)]
    graves(p,ac,B,cut=300,env=650,dec=.1,res=1.2,drive=1.8)
    for b in range(64):
        s=parte(b)
        if s in 'ABD':
            for q,iv,d,v in B: p.sc('filo','reese',p.t(b,q),freq=hz(ac[b%8][0]+12+iv),amp=.3*v,dur=d*p.p*.8,cut=500,env=(700 if s=='A' else 1500 if s=='B' else 3200),dec=.09,res=1.6,drive=2.4)
        if s in 'BD' or s=='U':
            for q in (0,3,6,8,11,14):
                for n in ac[b%8][1][:3]: toca(p,'arcos','spic',b,q,n,.8 if q%4==0 else .6,1.6,.2,pan=.2)
                toca(p,'arcos','spic',b,q,ac[b%8][1][3]+12,.6,1.6,.2,pan=-.3)
    arpegio(p,ac,[0,2,3,1,4,2,3,5],'CUD',12,.75,env=(700,4200)); colchon(p,ac,partes='BCUD',cut=850,amp=.1); cuerdas(p,ac,'CUD',.7)
    canta(p,t,[('suave',0,.75),('suave',12,.45)],'C'); canta(p,t,[('solo',0,.9),('solo',-12,.6)],'D')
    return p,plan(filo=dict(g=-14,bom=.6,corta=-18,sala=-24,ancho=1.2),arcos=dict(g=-11.5,hp=140,sala=-9,corta=-10),bajo=dict(g=-3),arpegio=dict(g=-14))
def contacto():
    """Cierre cálido en Do: piano, chelos y la misma cadencia que por fin descansa."""
    p=Pista('contacto'); ac=[(41,[57,60,64,67]),(43,[55,59,62,69]),(33,[60,64,67,71]),(40,[59,62,64,67]),(41,[57,60,64,67]),(43,[59,62,67,69]),(36,[55,60,64,67]),(36,[55,59,62,64])]
    t=[[(0,69,3),(3,72,3),(6,76,8)],[(0,74,3),(3,71,3),(6,67,7)],[(0,72,3),(3,76,3),(6,79,8)],[(0,79,3),(3,76,3),(6,74,7)],[(0,81,3),(3,79,3),(6,76,5),(12,72,4)],[(0,74,6),(6,71,3),(10,74,5)],[(0,76,3),(3,74,3),(6,72,9)],[]]
    bateria(p,49,platos=.8,duro=.2,punch=4.4,congas=[[(6,'Conga',.4,.3),(14,'Conga',.45,.3)]])
    graves(p,ac,[(0,0,2.8,.9),(6,0,2.4,.8),(10,0,2,.8),(14,0,1.6,.75)],cut=320,env=480)
    golpea(p,'suave',ac,[(0,3,.9),(3,3,.7),(6,4,.85),(10,3,.7),(13,3,.7)],'ABD',.72,dsp=.004,rel=.4); golpea(p,'suave',ac,[(0,15,.9)],'CU',.62,dsp=.03,rel=1)
    arpegio(p,ac,[0,1,2,3,4,3,2,1],'BCUD',0,.45,'arpas','arpa',2); colchon(p,ac,cut=1100); cuerdas(p,ac,'BCUD',.65)
    canta(p,t,[('piano',0,.75)],'BC'); canta(p,t,[('piano',0,.85),('piano',12,.55),('solo',0,.55)],'D')
    return p,plan(arpas=dict(g=-15,hp=180,sala=-8,ancho=.95),cuerdas=dict(g=-8),tema=dict(g=-7))
TODAS=dict(inicio=inicio,perfil=perfil,solcito=solcito,aula=aula,kchimbos=kchimbos,plaza=plaza,reverde=reverde,ghostshell=ghostshell,contacto=contacto)
if __name__=='__main__':
    for n in sys.argv[1:]:
        p,pl=TODAS[n](); y,m,st=mezcla(p,pl,f'{W}/salida/{n}.wav'); informe(n,y,m)
        for a,b,c in ((0,16,'A'),(16,32,'B'),(32,44,'C'),(44,48,'U'),(48,64,'D')): z=y[int(a*2*SR):int(b*2*SR)]; print(f'  {c} {20*np.log10(np.sqrt(np.mean(z**2))):.1f}',end='')
        print('\n  ',' '.join(f'{k}:{20*np.log10(np.sqrt(np.mean(v**2))+1e-9):.0f}' for k,v in st.items()),flush=True)
