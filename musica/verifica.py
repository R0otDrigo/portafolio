import sys; from pistas import *
from concurrent.futures import ProcessPoolExecutor
def v(n):
    """La vuelta del bucle no puede saltar más que los demás tiempos fuertes."""
    y,_=sf.read(f'{W}/salida/{n}.wav',dtype='float32'); L=len(y); m=y.mean(1); bar=L/(16 if n[:5]=='plato' else 64)
    s=lambda w:float(np.abs(np.diff(w,2)).max()); c=s(np.concatenate([m[-400:],m[:400]])); o=[s(m[int(b*bar)-400:int(b*bar)+400]) for b in range(1,round(L/bar))]
    q=min(np.sqrt(np.mean(y[i*SR:(i+1)*SR]**2)) for i in range(L//SR))
    return f'{n:15s} {L/SR:.4f} s  vuelta {c:.3f}  otros compases: mediana {np.median(o):.3f} max {max(o):.3f}  {"ok" if c<=max(.02,max(o)*1.1) else "CLIC"}  minimo {20*np.log10(q+1e-9):.0f} dB  pico {np.abs(y).max():.2f}'
def disonancia():
    """Semitonos y tritonos entre el tema y su acorde en notas largas y acentuadas."""
    import inspect
    for n,f in TODAS.items():
        src=inspect.getsource(f); amb={}; cuerpo=src.split("bateria(")[0]; cuerpo='\n'.join(l[4:] for l in cuerpo.split('\n')[2:]); exec(cuerpo,globals(),amb); ac,t=amb['ac'],amb['t']; mal=[]
        for b in range(8):
            r,a=ac[b%len(ac)]; pcs={x%12 for x in a}|{r%12}
            for q,x,d in t[b%len(t)]:
                if d>=4 and x%12 not in pcs and any((x-c)%12==1 for c in pcs): mal.append((b+1,q,x))
        print(n,'revisar' if mal else 'ok',mal)
if __name__=='__main__':
    if len(sys.argv)<2: disonancia()
    with ProcessPoolExecutor(5) as e: print('\n'.join(e.map(v,sys.argv[1:] or TODAS)))
