"""Platos del DJ (dos canciones, cuatro carriles, 16 compases) y efectos de interfaz."""
import sys
from pistas import *
ANDA=[(33,[57,60,64,67]),(36,[55,60,64,67]),(31,[55,59,62,67]),(33,[57,60,64,67]),(29,[57,60,64,65]),(36,[55,60,64,67]),(31,[55,59,62,67]),(33,[57,60,64,69])]
def plato(cual):
    p=Pista('plato'+cual,bpm=118 if cual=='a' else 122,compases=16,swing=.1 if cual=='a' else .05); ac=ANDA; grupos={}
    if cual=='a':  # cumbia electrónica lenta: bombo, manos, arpa y flauta
        for b in range(16):
            for q in range(4): p.bombo(p.t(b,q*4),freq=48,amp=.8,len=.26,click=.2,punch=4.4)
            for q in range(16): p.perc('shaker','ShakerHighFaster_Down' if q%2==0 else 'ShakerHighFaster_Up',p.t(b,q),[.75,.2,.6,.5][q%4],-.3)
            for q,pat,v,pn in [(0,'Cabasa1_Rub',.5,.2),(4,'Cabasa1_Rub',.5,.2),(8,'Cabasa1_Rub',.5,.2),(12,'Cabasa1_Rub',.5,.2),(3,'Conga',.55,.35),(6,'Conga',.6,.3),(7,'Conga',.45,.35),(10,'Tumba',.6,.25),(14,'Conga',.6,.3),(4,'HDrumL',.6,-.1),(12,'HDrumL',.65,-.1)]: p.perc('manos',pat,p.t(b,q),v,pn)
            for q,iv,d in [(0,0,4.5),(6,7,1.6),(8,7,3),(12,12,1.5),(14,7,1.5)]: p.sc('bajo','bajo',p.t(b,q),freq=hz(ac[b%8][0]+iv),**{'from':hz(ac[b%8][0]+iv)},amp=.45,dur=d*p.p*.9,cut=320,env=500,glide=.001)
            for q in (2,6,10,14):
                for j,n in enumerate(ac[b%8][1]): toca(p,'acordes','rhodesf',b,q,n,.6,1.1,.15,pan=(j-1.5)*.15)
        arpegio(p,ac,[0,2,1,3,2,1,3,2],'A',0,.6,'cuerdita','arpa2')
        t=[[(0,76,2),(3,74,1),(4,72,2),(6,69,3),(10,72,2),(12,74,3)],[(0,76,6),(8,79,2),(10,76,4)],[(0,74,2),(3,76,1),(4,74,2),(6,71,3),(10,67,4)],[(0,69,9)],[(0,77,2),(3,76,1),(4,72,2),(6,69,3),(10,72,2),(12,77,3)],[(0,79,6),(8,76,4)],[(0,74,2),(3,76,1),(4,74,2),(6,71,3),(10,74,4)],[(0,72,3),(4,69,8)]]
        canta(p,t,[('strumstick',0,.8)],'A'); 
        voz=[[],[(2,72,3),(6,76,7)],[],[(2,72,3),(6,71,2),(8,69,6)],[],[(2,72,3),(6,79,7)],[],[(2,76,3),(6,72,2),(8,69,6)]]; canta(p,voz,[('flauta',0,.8)],'A','voz')
        grupos=dict(drums=['bombo','shaker','manos'],bass=['bajo'],melody=['acordes','cuerdita','tema'],voice=['voz'])
        pl=plan(cuerdita=dict(g=-13,hp=160,sala=-10,bom=.3),voz=dict(g=-8,hp=250,sala=-6,eco=-11))
    else:  # house: palmas, bajo que rueda, piano y voz sintética redonda
        for b in range(16):
            for q in range(4): p.bombo(p.t(b,q*4),freq=49,amp=.8,len=.25,click=.35,punch=5.2)
            for q in (4,12): p.perc('palmas','Clap_rr',p.t(b,q),.8)
            for q in range(16):
                p.perc('shaker','ShakerHighFaster_Down' if q%2==0 else 'ShakerHighFaster_Up',p.t(b,q),[.7,.35,.55,.42][q%4],-.3)
                p.sc('platos','hat',p.t(b,q),amp=.5 if q%4==2 else .14,dec=.15 if q%4==2 else .035,tone=.5,pan=.1)
            for q,iv,d in [(2,0,1.5),(3,0,.7),(6,0,1.4),(7,12,.7),(10,0,1.5),(11,0,.7),(14,12,1.1)]: p.sc('bajo','bajo',p.t(b,q),freq=hz(ac[b%8][0]+(12 if ac[b%8][0]<31 else 0)+iv),**{'from':hz(ac[b%8][0]+(12 if ac[b%8][0]<31 else 0)+iv)},amp=.5,dur=d*p.p*.85,cut=450,env=1200,res=1.1,dec=.14,glide=.001)
        golpea(p,'piano',ac,[(0,1.6,1),(3,1.4,.85),(6,1.8,.95),(10,1.4,.85),(13,1.8,.9)],'A',.85,dsp=.002,rel=.12); colchon(p,ac,partes='A',cut=1500)
        voz=[[(2,81,2),(6,76,3),(10,79,4)],[],[(2,79,2),(6,74,3),(10,79,4)],[],[(2,81,2),(6,77,3),(10,81,4)],[],[(2,83,2),(6,79,3),(10,83,4)],[(0,81,10)]]; canta(p,voz,[('solo',0,1),('vibes',0,.6)],'A','voz')
        grupos=dict(drums=['bombo','palmas','shaker','platos'],bass=['bajo'],melody=['acordes','colchon'],voice=['voz','voz_s'])
        pl=plan(voz=dict(g=-12,hp=250,sala=-7,eco=-10),voz_s=dict(g=-8,hp=220,sala=-8,eco=-9))
    p.sintetiza(); niveles=dict(drums=-17,bass=-19.5,melody=-21,voice=-22)
    for g,ks in grupos.items():
        q=Pista(p.n,p.bpm,16); q.bombos=p.bombos; q.st={k:p.st[k] for k in ks if k in p.st}
        y,_,_=mezcla(q,pl,f'{W}/salida/_tmp_{cual}_{g}.wav',meta=-16); os.remove(f'{W}/salida/_tmp_{cual}_{g}.wav')
        y=y*db(niveles[g])/np.sqrt(np.mean(y**2)); y=p.circular(np.concatenate([y,y[:p.cola]])[:len(y)],lambda z:limita(z,-3)); sf.write(f'{W}/salida/plato-{cual}-{g}.wav',y,SR,subtype='PCM_24'); print(cual,g,f'pico {np.abs(y).max():.2f} rms {20*np.log10(np.sqrt(np.mean(y**2))):.1f}',flush=True)
def efectos():
    """Interfaz: madera, vibráfono, arpa y aire. Todo corto, en Do mayor pentatónico, sin pitidos."""
    S={}
    def hace(n,seg,f,sala_=-13,g=-16):
        p=Pista('fx'+n,120,1); p.L=int(seg*SR); p.cola=int(.5*SR); p.sw=0; f(p); p.sintetiza(); x=sum(p.st.values())[:p.L]; x[-441:]=0; x=x+reverb(filtro(x,'high',250),sala(.9,.01,.6,9))[:p.L]*db(sala_); x=filtro(x,'high',60 if n=='thud' else 140)
        z=int(.12*SR); x[-z:]*=np.cos(np.linspace(0,np.pi/2,z))[:,None]; S[n]=(x/np.abs(x).max()*db(g+10)).astype('float32')
    T=lambda p,i,t,n,v,d,rel=.3,**k:p.toca('a',i,t,n,v,d,rel,capa=CAPAS[i],hum=0,**k)
    hace('tick',.3,lambda p:(p.perc('a','Claves1',.004,.3,tono=-7,largo=.05,hum=0),T(p,'marimba',.004,72,.4,.08,.1,brillo=2200)),g=-19)
    hace('key',.16,lambda p:p.perc('a','Mid_Shaker_Slap',.003,.5,tono=-5,largo=.035,hum=0),g=-24)
    hace('open',.9,lambda p:(T(p,'vibes',.01,67,.5,.3,.4),T(p,'vibes',.08,74,.55,.4,.4),p.sc('a','subida',0,amp=.03,dur=.18,lo=500,hi=3500)),g=-18)
    hace('close',.8,lambda p:(T(p,'vibes',.01,74,.45,.25,.35),T(p,'vibes',.08,67,.5,.3,.4)),g=-19)
    hace('switch',1.1,lambda p:(p.sc('a','subida',0,amp=.05,dur=.24,lo=250,hi=1800),T(p,'arpa',.16,60,.5,.5,.4),T(p,'arpa',.2,67,.5,.5,.4),T(p,'arpa',.25,72,.45,.5,.4)),g=-19)
    hace('good',1.4,lambda p:(T(p,'vibes',.005,72,.55,.5,.5),T(p,'vibes',.09,76,.55,.6,.5),T(p,'vibes',.18,79,.6,.7,.5),T(p,'arpa',.18,67,.4,.7,.5)),g=-17)
    hace('bad',.7,lambda p:(T(p,'marimba',.005,55,.6,.15,.2,brillo=1500),T(p,'marimba',.13,51,.65,.25,.3,brillo=1300)),g=-17)
    hace('thud',.7,lambda p:(p.perc('a','HDrumL',.003,.8,tono=-5,largo=.35,hum=0),p.perc('a','LShaker_Hit',.01,.25,largo=.08,hum=0)),g=-14)
    hace('beep',.7,lambda p:(T(p,'vibes',.005,77,.5,.18,.25),T(p,'vibes',.12,81,.5,.25,.3)),g=-19)
    pos={}; todo=[]; t=0
    for n,x in S.items(): pos[n]=(round(t/SR,4),round(len(x)/SR,3)); y=np.concatenate([x,np.zeros((2205,2),'float32')]); todo.append(y); t+=len(y)
    sf.write(f'{W}/salida/efectos.flac',np.concatenate(todo),SR,subtype='PCM_16'); print(pos)
for a in sys.argv[1:]: efectos() if a=='fx' else plato(a)
