"""Motor de producción: partitura en Python, síntesis en scsynth, instrumentos grabados, efectos y máster."""
import pickle, glob, os, re, struct, subprocess, functools
import numpy as np, soundfile as sf
from scipy import signal, ndimage
SR=44100; W='/w'; rng=np.random.default_rng(7)
db=lambda x:10**(x/20)
hz=lambda m:440*2**((m-69)/12)
NOTA={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def midi(s):
    m=re.match(r'([A-G])(#|b)?(-?\d)$',s); return NOTA[m[1]]+{'#':1,'b':-1,None:0}[m[2]]+12*(int(m[3])+1)

# ---------- instrumentos grabados ----------
def tono(x,esperado):
    """Octava y desafinación reales de una muestra, por suma de armónicos."""
    x=x.mean(1) if x.ndim>1 else x
    i=int(np.argmax(np.abs(x)>np.abs(x).max()*.25))+int(.08*SR); y=x[i:i+int(1.2*SR)]
    if len(y)<4096: return esperado
    n=2**18; S=np.abs(np.fft.rfft(y*np.hanning(len(y)),n)); S=np.sqrt(S/S.max()+1e-9)
    mejor=(-1,esperado)
    for o in (-12,0,12):
        for c in np.arange(-0.6,0.61,0.02):
            f=hz(esperado+o+c); k=[1,2,3,4]
            v=sum(S[int(round(f*h*n/SR))]*w for h,w in zip(k,(1,.6,.45,.3)) if f*h<SR/2)-.35*S[int(round(f*.5*n/SR))]-.35*S[int(round(f*1.5*n/SR))]
            if v>mejor[0]: mejor=(v,esperado+o+c)
    return mejor[1]
@functools.lru_cache(None)
def banco(inst,capa=None):
    cp=f'{W}/salida/_b_{inst}_{re.sub(chr(92)+"W","",capa or "")}.pkl'
    if os.path.exists(cp): return pickle.load(open(cp,'rb'))
    tabla={}
    for f in sorted(glob.glob(f'{W}/muestras/{inst}/*[vc]')):
        b=os.path.basename(f)
        if capa and not re.search(capa,b): continue
        m=re.search(r'_([A-G]#?-?\d)(?=[_.])',b)
        if not m: continue
        x,r=sf.read(f,dtype='float32',always_2d=True)
        if x.shape[1]==1: x=np.repeat(x,2,1)
        if r!=SR: x=signal.resample_poly(x,SR//100,r//100,axis=0).astype('float32')
        x=x[:int(9*SR)]; a=np.abs(x).max(1); i=int(np.argmax(a>a.max()*.02)); x=x[max(0,i-60):]
        n=tono(x,midi(m[1])); k=round(n)
        if k in tabla: continue
        rms=np.sqrt(np.mean(x[:int(.6*SR)]**2))+1e-9
        tabla[k]=(x/rms*.1,n)
    pickle.dump(tabla,open(cp+str(os.getpid()),'wb')); os.replace(cp+str(os.getpid()),cp)
    return tabla
@functools.lru_cache(None)
def golpe(patron):
    out=[]
    for f in sorted(glob.glob(f'{W}/muestras/perc/*.wav')):
        if re.search(patron,os.path.basename(f)):
            x,r=sf.read(f,dtype='float32',always_2d=True)
            if x.shape[1]==1: x=np.repeat(x,2,1)
            if r!=SR: x=signal.resample_poly(x,SR//100,r//100,axis=0).astype('float32')
            a=np.abs(x).max(1); i=int(np.argmax(a>a.max()*.05)); x=x[max(0,i-40):]
            out.append(x/np.abs(x).max()*.8)
    assert out,patron
    return out

# ---------- pista ----------
class Pista:
    def __init__(s,nombre,bpm=120,compases=64,swing=.06):
        s.n=nombre; s.bpm=bpm; s.c=compases; s.sw=swing; s.p=15/bpm
        s.L=int(round(compases*16*s.p*SR)); s.cola=int(9*SR)
        s.st={}; s.ev=[]; s.bombos=[]; s.canales=[]
        s.rng=np.random.default_rng(abs(hash(nombre))%2**32 if False else sum(map(ord,nombre)))
    def t(s,compas,paso):
        k=int(np.floor(paso)); return (compas*16+paso+(s.sw*2 if k%2 else 0))*s.p
    def pista(s,k):
        if k not in s.st: s.st[k]=np.zeros((s.L+s.cola,2),'float32')
        return s.st[k]
    def pon(s,k,t,x,g=1,pan=0):
        b=s.pista(k); i=int(t*SR); x=x[:max(0,len(b)-i)]
        l,r=np.cos((pan+1)*np.pi/4)*1.414,np.sin((pan+1)*np.pi/4)*1.414
        b[i:i+len(x)]+=x*np.array([g*l,g*r],'float32')
    def toca(s,k,inst,t,n,vel=.8,dur=.5,rel=.25,pan=0,capa=None,brillo=None,att=0,hum=.006):
        b=banco(inst,capa); c=min(b,key=lambda q:(abs(q-n),q)); x,real=b[c]
        r=2**((n-real)/12); m=int((dur+rel)*SR); q=np.arange(m)*r; q=q[q<len(x)-2]
        i=q.astype(int); f=(q-i)[:,None].astype('float32'); y=x[i]*(1-f)+x[i+1]*f
        e=np.ones(len(y),'float32'); d=int(dur*SR); 
        if len(y)>d: e[d:]=np.exp(-np.arange(len(y)-d)/(rel*SR/5))
        if att: a=min(len(y),int(att*SR)); e[:a]*=np.sin(np.linspace(0,np.pi/2,a))**2
        z=min(400,len(y)); e[-z:]*=np.linspace(1,0,z); y=y*e[:,None]
        fc=brillo if brillo else 1800+14000*vel**1.5
        if fc<15000: y=signal.sosfilt(signal.butter(1,fc,fs=SR,output='sos'),y,axis=0)
        s.pon(k,max(0,t+s.rng.normal(0,hum)),y.astype('float32'),vel**1.4*(1+s.rng.normal(0,.05)),pan)
    def perc(s,k,patron,t,vel=.8,pan=0,tono=0,largo=None,hum=.004):
        l=golpe(patron); x=l[s.rng.integers(len(l))]
        if tono:
            r=2**(tono/12); q=np.arange(int((len(x)-2)/r))*r; i=q.astype(int); f=(q-i)[:,None]; x=(x[i]*(1-f)+x[i+1]*f).astype('float32')
        if largo: x=x[:int(largo*SR)]*np.exp(-np.arange(min(len(x),int(largo*SR)))/(largo*SR/4))[:,None].astype('float32')
        s.pon(k,max(0,t+s.rng.normal(0,hum)),x,vel**1.5*(1+s.rng.normal(0,.08)),pan)
    def sc(s,k,defn,t,hum=0,**kw):
        if k not in s.canales: s.canales.append(k)
        s.ev.append((max(0,t+(s.rng.normal(0,hum) if hum else 0)),defn,s.canales.index(k)*2,kw))
    def bombo(s,t,**kw):
        s.bombos.append(t); s.sc('bombo','kick',t,**kw)
    def sintetiza(s):
        if not s.ev: return
        def st(x): b=x.encode()+b'\0'; return b+b'\0'*(-len(b)%4)
        def msg(a,*v):
            tg=','; d=b''
            for q in v:
                if isinstance(q,str): tg+='s'; d+=st(q)
                elif isinstance(q,(int,np.integer)): tg+='i'; d+=struct.pack('>i',q)
                else: tg+='f'; d+=struct.pack('>f',q)
            return st(a)+st(tg)+d
        def bun(t,ms):
            b=b'#bundle\0'+struct.pack('>II',int(t),int((t%1)*2**32))+b''.join(struct.pack('>i',len(m))+m for m in ms)
            return struct.pack('>i',len(b))+b
        o=bun(0,[msg('/d_loadDir',f'{W}/sintes')])
        for i,(t,d,b,kw) in enumerate(sorted(s.ev,key=lambda e:e[0])):
            o+=bun(t+.01,[msg('/s_new',d,2000+i,0,0,'out',b,*[z for q,v in kw.items() for z in (q,float(v))])])
        fin=(s.L+s.cola)/SR+.05; o+=bun(fin,[msg('/c_set',0,0)])
        base=f'{W}/salida/_{s.n}'; open(base+'.osc','wb').write(o); ch=len(s.canales)*2
        r=subprocess.run(['scsynth','-N',base+'.osc','_',base+'.wav',str(SR),'WAV','float','-o',str(ch),'-i','0','-m','262144','-n','8192','-w','128','-a','1024'],capture_output=True,text=True,env={**os.environ,'QT_QPA_PLATFORM':'offscreen'})
        mal=[l for l in (r.stdout+r.stderr).splitlines() if 'open directory' not in l and ('FAIL' in l or 'ERROR' in l or 'exceed' in l)]
        if mal: print(s.n,mal[:5])
        x,_=sf.read(base+'.wav',dtype='float32'); pre=int(.01*SR); ini,x=x[:pre],x[pre:]  # scsynth adelanta cada nota al inicio de su bloque
        for i,k in enumerate(s.canales): b=s.pista(k); m=min(len(b),len(x)); b[:m]+=x[:m,i*2:i*2+2]; b[s.L-pre:s.L]+=ini[:,i*2:i*2+2]
        os.remove(base+'.osc'); os.remove(base+'.wav'); s.ev=[]
    def cierra(s,x):
        """Lo que sobra al final vuelve al principio: el bucle no tiene costura."""
        y=x[:s.L].copy(); c=x[s.L:s.L+s.L]; y[:len(c)]+=c; return y
    def circular(s,x,f):
        """Aplica un proceso con memoria como si la pista ya viniera sonando."""
        m=min(int(6*SR),s.L); return f(np.concatenate([x[-m:],x,x[:SR]]))[m:m+s.L]

# ---------- efectos ----------
def filtro(x,tipo,f,orden=2): return signal.sosfilt(signal.butter(orden,f,tipo,fs=SR,output='sos'),x,axis=0).astype('float32')
def campana(x,f,g,q=.8):
    A=10**(g/40); w=2*np.pi*f/SR; a=np.sin(w)/(2*q); c=np.cos(w)
    return signal.lfilter(np.array([1+a*A,-2*c,1-a*A])/(1+a/A),np.array([1+a/A,-2*c,1-a/A])/(1+a/A),x,axis=0).astype('float32')
def repisa(x,f,g,alta=True):
    A=10**(g/40); w=2*np.pi*f/SR; c=np.cos(w); a=np.sin(w)/2*np.sqrt(2); r=2*np.sqrt(A)*a; s=1 if alta else -1
    b=np.array([A*((A+1)+s*(A-1)*c+r),-2*s*A*((A-1)+s*(A+1)*c),A*((A+1)+s*(A-1)*c-r)]); d=np.array([(A+1)-s*(A-1)*c+r,2*s*((A-1)-s*(A+1)*c),(A+1)-s*(A-1)*c-r])
    return signal.lfilter(b/d[0],d/d[0],x,axis=0).astype('float32')
@functools.lru_cache(None)
def sala(rt=2.6,pre=.022,oscura=.5,semilla=3):
    """Respuesta de sala por bandas: los agudos mueren antes que los medios, como en un espacio real."""
    r=np.random.default_rng(semilla); n=int((rt*1.15+pre)*SR); t=np.arange(n)/SR; out=np.zeros((n,2),'float32')
    bandas=[(90,250,.95),(250,700,1.05),(700,2000,1),(2000,5000,.72-.2*oscura),(5000,12000,.42-.18*oscura)]
    for lo,hi,k in bandas:
        for c in (0,1):
            y=signal.sosfilt(signal.butter(2,[lo,hi],'band',fs=SR,output='sos'),r.standard_normal(n)); out[:,c]+=(y/np.std(y)*np.exp(-6.9*t/(rt*k))*(.5 if hi>5000 else 1)).astype('float32')
    out*=np.minimum(1,t/.03)[:,None]**.7
    for i in range(14):
        q=int(r.uniform(.004,.07)*SR); out[q,r.integers(2)]+=r.choice([-1,1])*6*np.exp(-i/9)
    out=np.concatenate([np.zeros((int(pre*SR),2),'float32'),out]); return out/np.sqrt((out**2).sum(0).mean())
def reverb(x,ir):
    return np.stack([signal.oaconvolve(x[:,c],ir[:,c]) for c in (0,1)],1).astype('float32')
def eco(x,seg,n=7,fb=.55,lp=3800,hp=250):
    """Eco ping-pong; cada repetición vuelve más opaca."""
    d=int(seg*SR); out=np.zeros((len(x)+d*n,2),'float32'); y=x.mean(1,keepdims=True)*np.array([1,1],'float32')
    for i in range(1,n+1):
        y=filtro(filtro(y,'low',lp,1),'high',hp,1)*(fb if i>1 else 1); g=np.array([1,.25]) if i%2 else np.array([.25,1])
        out[d*i:d*i+len(y)]+=(y*g).astype('float32')
    return out
def coro(x,prof=.0035,vel=.35,mez=.5):
    t=np.arange(len(x)); out=x.copy()
    for c in (0,1):
        d=(.012+prof*np.sin(2*np.pi*vel*t/SR+c*np.pi/2))*SR; q=np.clip(t-d,0,len(x)-2); i=q.astype(int); f=q-i
        out[:,c]=x[:,c]*(1-mez*.5)+mez*(x[i,c]*(1-f)+x[i+1,c]*f)
    return out.astype('float32')
def barrido(x,curva,L):
    """Paso bajo que se mueve: `curva` son cortes en Hz repartidos a lo largo de la pista."""
    fs=np.geomspace(150,16000,14); c=np.interp(np.arange(L),np.linspace(0,L,len(curva)),np.log(curva)); c=ndimage.uniform_filter1d(c,2000)
    p=np.clip((c-np.log(fs[0]))/(np.log(fs[-1])-np.log(fs[0]))*13,0,12.999); out=np.zeros((L,2),'float32'); i=p.astype(int)
    for k in range(14):
        w=np.maximum(0,1-np.abs(p-k)).astype('float32')
        if w.any(): out+=filtro(x[:L],'low',fs[k],2)*w[:,None]
    return out
def bombea(L,golpes,prof,rec=.24,at=.004):
    """Curva de sidechain dibujada: baja con el bombo y vuelve redonda."""
    g=np.ones(L+SR,'float32'); n=int(rec*SR); u=np.arange(n)/n; a=int(at*SR)
    c=1-prof*(1-u**1.6*(3-2*u**1.6)) if False else 1-prof*(np.cos(np.pi*u**.8)*.5+.5); c[:a]=np.linspace(1,c[a],a)
    for t in golpes: i=int(t*SR); g[i:i+n]=np.minimum(g[i:i+n],c[:len(g[i:i+n])])
    return g[:L,None]
def compresor(x,umbral,ratio,at=.02,rel=.18,lado=None,mez=1):
    b=32; s=x if lado is None else lado; e=np.sqrt(np.mean(s[:len(s)//b*b].reshape(-1,b,2)**2,axis=(1,2)))+1e-9
    d=np.maximum(0,20*np.log10(e)-umbral)*(1-1/ratio); g=np.zeros(len(d)); y=0; ka=np.exp(-b/(at*SR)); kr=np.exp(-b/(rel*SR))
    for i,v in enumerate(d): k=ka if v>y else kr; y=k*y+(1-k)*v; g[i]=y
    q=np.interp(np.arange(len(x)),np.arange(len(g))*b+b/2,g); return (x*(1-mez)+x*mez*db(-q)[:,None]).astype('float32')
def satura(x,k=1.4,sesgo=.06):
    y=signal.resample_poly(x,4,1,axis=0); y=np.tanh(y*k+sesgo)-np.tanh(sesgo); return signal.resample_poly(y/k,1,4,axis=0)[:len(x)].astype('float32')
def ancho(x,g,corte=140):
    m=x.mean(1); s=(x[:,0]-x[:,1])/2; s=signal.sosfilt(signal.butter(2,corte,'high',fs=SR,output='sos'),s)*g; return np.stack([m+s,m-s],1).astype('float32')
def limita(x,techo=-1.2):
    c=db(techo); os4=np.abs(signal.resample_poly(x,4,1,axis=0)).max(1); p=os4[:len(os4)//4*4].reshape(-1,4).max(1); p=np.pad(p,(0,len(x)-len(p)))[:len(x)]
    g=np.minimum(1,c/np.maximum(p,1e-9)); n=int(.005*SR); g=ndimage.minimum_filter1d(g,2*n+1)
    s=ndimage.uniform_filter1d(g,n)
    lento=ndimage.minimum_filter1d(g,int(.05*SR)); lento=ndimage.gaussian_filter1d(lento,int(.03*SR)); return (x*np.minimum(s,(lento+s)/2 if False else s)[:,None]).astype('float32')
def lufs(f):
    r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',f,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    g=lambda p:float(re.findall(p,r)[-1]); return g(r'I:\s+(-?[\d.]+) LUFS'),g(r'LRA:\s+([\d.]+) LU'),g(r'Peak:\s+(-?[\d.]+) dBFS')

# ---------- mezcla y máster ----------
def mezcla(p,plan,ruta,meta=-14,oct_=None):
    """plan[k] = dict(g=dB, hp, lp, eq=[(f,dB,q)], bom=0..1, sala=dB, corta=dB, eco=dB, ancho, coro, barrido, vol=[...])."""
    p.sintetiza(); L=p.L; seco=np.zeros((L,2),'float32'); env={k:np.zeros((L+p.cola,2),'float32') for k in ('sala','corta','eco')}; medidas={}
    for k,x in p.st.items():
        c=plan.get(k,{}); y=x
        if c.get('hp'): y=filtro(y,'high',c['hp'])
        if c.get('lp'): y=filtro(y,'low',c['lp'])
        for f,g,q in c.get('eq',[]): y=campana(y,f,g,q)
        if c.get('sat'): y=satura(y,c['sat'])
        if c.get('coro'): y=coro(y,mez=c['coro'])
        if c.get('ancho',1)!=1: y=ancho(y,c['ancho'])
        a=p.cierra(y)
        r=np.sqrt(np.mean(a**2,1)); r=r[r>r.max()*.03]; a=a/(np.sqrt(np.mean(r**2))+1e-9)*.1  # mismo punto de partida para todo
        if c.get('barrido'): a=barrido(a,c['barrido'],L)
        if c.get('vol'): a=a*ndimage.uniform_filter1d(np.interp(np.arange(L),np.linspace(0,L,len(c['vol'])),c['vol']),3000)[:,None].astype('float32')
        a=a*db(c.get('g',0)); medidas[k]=a
        b=a*bombea(L,p.bombos,c['bom']) if c.get('bom') else a
        seco+=b
        for e in env:
            if e in c: env[e][:L]+=a*db(c[e])
    ec=p.cierra(eco(env['eco'][:L],p.p*3)); env['sala'][:L]+=ec*.35
    hum=p.cierra(reverb(filtro(env['sala'][:L],'high',220),sala(2.8,.025)))+p.cierra(reverb(filtro(env['corta'][:L],'high',180),sala(.7,.008,.3,5)))*1.0
    hum=ancho(repisa(hum,6000,-1.5),.8,260)+ec*.9
    x=seco+hum*bombea(L,p.bombos,.45)
    x=x-x.mean(0)
    def cadena(y):
        y=filtro(y,'high',27); y=ancho(y,.95)
        y=compresor(y,20*np.log10(np.sqrt(np.mean(y**2)))+1.5,1.8,.03,.16); y=campana(y,4200,2.4,.6); y=repisa(y,120,.4,False)
        n=.16/np.sqrt(np.mean(y**2)); return satura(y*n,1.15,.03)
    x=p.circular(x,cadena); g=0; tmp=f'{W}/salida/_m_{os.path.basename(ruta)}'
    for _ in range(3):
        y=p.circular(x*db(g),limita); sf.write(tmp,y,SR,subtype='FLOAT'); i,lra,pk=lufs(tmp); g+=meta-i
        if abs(meta-i)<.15: break
    os.remove(tmp); sf.write(ruta,y,SR,subtype='PCM_24'); return y,(i,lra,pk),medidas
def informe(n,y,m):
    f,P=signal.welch(y.mean(1),SR,nperseg=16384); o=[31,63,125,250,500,1000,2000,4000,8000,16000]; b=[10*np.log10(P[(f>c/1.414)&(f<c*1.414)].sum()+1e-15) for c in o]; r=b[2]
    cor=np.corrcoef(y.T)[0,1]; print(f"{n:11s} LUFS {m[0]:.1f} LRA {m[1]:.1f} pico {m[2]:.1f} corr {cor:.2f} | "+' '.join(f'{c}:{v-r:+.0f}' for c,v in zip(o,b)),flush=True)
