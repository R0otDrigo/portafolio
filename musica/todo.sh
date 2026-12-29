export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
rm -f salida/fin; (for a in fx a b; do echo "dj.py $a"; done; for n in inicio ghostshell aula kchimbos reverde perfil solcito plaza contacto; do echo "pistas.py $n"; done) | xargs -P 6 -L1 sh -c 'python3 $0 $1 > salida/$1.txt 2>&1'
echo FIN > salida/fin
