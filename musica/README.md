# Cómo se hace la música

`pistas.py` escribe las nueve piezas, `dj.py` los platos y los efectos, y `motor.py` toca, mezcla y masteriza. Las muestras no están en el repo: `muestras.txt` lista de dónde sale cada una y dónde va.

```sh
mkdir -p taller/sintes taller/salida && cp *.py *.sh *.scd taller/
sed 's#/w/#taller/#' muestras.txt | while IFS="$(printf '\t')" read -r url ruta; do
  mkdir -p "$(dirname "$ruta")" && curl -sfL "$url" -o "$ruta"
done
podman build -t portafolio-audio -f Containerfile .
podman run -d --init --name portafolio-audio -v "$PWD/taller:/w" -w /w portafolio-audio sleep infinity
podman exec -e QT_QPA_PLATFORM=offscreen -e QTWEBENGINE_DISABLE_SANDBOX=1 portafolio-audio sclang sintes.scd
podman exec portafolio-audio sh todo.sh
podman exec portafolio-audio python3 verifica.py
podman exec portafolio-audio sh empaca.sh
```

El resultado queda en `taller/salida/web` y se copia a `src/audio/pistas`. `todo.sh` tarda unos cuatro minutos con seis procesos. Si cambian los efectos, `dj.py fx` imprime dónde empieza cada uno; esos números van en `SPOTS`, en `src/audio/player.ts`.
