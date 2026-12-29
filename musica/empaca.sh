# Agrega 0,2 s de margen a cada lado del bucle y codifica.
cd /w/salida; mkdir -p web; rm -f web/*
ls inicio.wav perfil.wav solcito.wav aula.wav kchimbos.wav plaza.wav reverde.wav ghostshell.wav contacto.wav plato-*.wav | xargs -P 8 -I{} sh -c 'n=$(basename {} .wav); d=$(ffprobe -v error -show_entries stream=duration_ts -of csv=p=0 {}); ffmpeg -v error -y -i {} -filter_complex "[0]asplit=3[a][b][c];[a]atrim=start_sample=$((d-8820))[x];[b]anull[y];[c]atrim=end_sample=8820[z];[x]asetpts=N/SR/TB[x1];[z]asetpts=N/SR/TB[z1];[x1][y][z1]concat=n=3:v=0:a=1" -c:a libmp3lame -q:a 2 -map_metadata -1 web/$n.mp3'
cp efectos.flac web/
