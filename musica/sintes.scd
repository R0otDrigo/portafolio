// Sintetizadores de las pistas. Se compilan una vez; Python escribe la partitura y scsynth la renderiza.
var dir = "/w/sintes";
[
// Bombo: cuerpo con caída de tono en dos etapas, golpe corto y saturación suave
SynthDef(\kick, { |out=0, freq=46, amp=0.8, len=0.26, click=0.3, punch=5|
	var p = EnvGen.ar(Env([freq*punch, freq*1.9, freq], [0.012, 0.055], [-5, -4]));
	var env = EnvGen.ar(Env([0, 1, 0.85, 0], [0.0008, 0.07, len], [0, 0, -3.2]), doneAction: 2);
	var body = (SinOsc.ar(p, 0.25pi) * env * 1.5).tanh;
	var top = BPF.ar(WhiteNoise.ar, 3200, 0.9) * EnvGen.ar(Env.perc(0.0003, 0.011, 1, -6)) * click;
	var knock = SinOsc.ar(p * 2.02) * EnvGen.ar(Env.perc(0.001, 0.045, 0.25, -5));
	Out.ar(out, (LPF.ar(body + knock, 6500) + top) * amp ! 2);
}),
// Bajo cálido: seno + sierras tras un filtro de escalera
SynthDef(\bajo, { |out=0, freq=55, from=55, amp=0.5, dur=0.3, cut=500, env=900, res=0.9, dec=0.18, drive=1.3, sub=0.9, glide=0.03|
	var f = XLine.kr(from, freq, glide);
	var e = EnvGen.ar(Env([0, 1, 0.8, 0], [0.004, 0.09, dur], [0, -3, 0]) ) ;
	var g = EnvGen.ar(Env([0, 1, 1, 0], [0.004, dur, 0.05], [0, 0, -3]), doneAction: 2);
	var saw = Mix(Saw.ar(f * [0.9985, 1.0017])) * 0.32 + (Pulse.ar(f * 1.0005, 0.42) * 0.14);
	var fc = (cut + (env * EnvGen.ar(Env.perc(0.003, dec, 1, -4)))).clip(60, 9000);
	var s = MoogFF.ar(saw, fc, res) * 1.6;
	s = ((s + (SinOsc.ar(f) * sub * 0.6)) * drive).tanh / drive;
	Out.ar(out, LeakDC.ar(s) * g * (0.75 + (0.25 * e)) * amp ! 2);
}),
// Capa ancha y sucia para el bajo de club; no lleva graves
SynthDef(\reese, { |out=0, freq=55, amp=0.3, dur=0.3, cut=900, env=2200, res=1.4, dec=0.14, drive=2.2|
	var g = EnvGen.ar(Env([0, 1, 1, 0], [0.003, dur, 0.04], [0, 0, -3]), doneAction: 2);
	var fc = (cut + (env * EnvGen.ar(Env.perc(0.002, dec, 1, -4)))).clip(80, 11000);
	var l = Mix(Saw.ar(freq * [0.991, 1.0, 1.0072, 2.004], [1, 0.8, 1, 0.4])) * 0.25;
	var r = Mix(Saw.ar(freq * [1.0088, 0.9995, 0.9936, 1.997], [1, 0.8, 1, 0.4])) * 0.25;
	var s = MoogFF.ar([l, r], fc, res) * 1.5;
	s = HPF.ar((s * drive).tanh / drive, 130);
	Out.ar(out, s * g * amp);
}),
// Colchón: siete sierras por nota abiertas en estéreo, filtro que respira
SynthDef(\pad, { |out=0, freq=220, amp=0.1, dur=2, att=0.6, rel=1.4, cut=1400, mov=0.25, pan=0|
	var g = EnvGen.ar(Env([0, 1, 0.9, 0], [att, (dur - att).max(0.05), rel], [2, 0, -3]), doneAction: 2);
	var det = [-0.11, -0.063, -0.021, 0, 0.019, 0.062, 0.108];
	var s = Splay.ar(det.collect { |d| Saw.ar(freq * (d + LFNoise2.kr(0.4, 0.02)).midiratio * LFNoise2.kr(0.3).range(0.9995, 1.0005)) }, 0.85) ;
	var fc = (cut * LFNoise2.kr(0.35).range(1 - mov, 1 + mov)).clip(100, 14000);
	s = LPF.ar(RLPF.ar(s, fc, 0.8), fc * 1.6);
	s = s + (SinOsc.ar(freq, 0, 0.12));
	Out.ar(out, Balance2.ar(s[0], s[1], pan) * g * amp);
}),
// Pulso: el sonido corto del melodic house, con filtro rápido
SynthDef(\pulso, { |out=0, freq=440, amp=0.2, dur=0.12, cut=600, env=3200, dec=0.16, res=1.1, rel=0.18, pan=0|
	var g = EnvGen.ar(Env([0, 1, 0.55, 0], [0.002, dur, rel], [0, -3, -4]), doneAction: 2);
	var fc = (cut + (env * EnvGen.ar(Env.perc(0.002, dec, 1, -4)))).clip(80, 12000);
	var s = [Saw.ar(freq * 0.9965) + (Pulse.ar(freq * 1.0012, 0.3) * 0.5), Saw.ar(freq * 1.0035) + (Pulse.ar(freq * 0.9989, 0.34) * 0.5)] * 0.3;
	s = s + (SinOsc.ar(freq * 0.5) * 0.12);
	s = MoogFF.ar(s, fc, res) * 1.5;
	Out.ar(out, Balance2.ar(s[0], s[1], pan) * g * amp);
}),
// Voz solista: redonda, con portamento y vibrato que llega tarde
SynthDef(\solo, { |out=0, freq=440, from=440, amp=0.2, dur=0.5, cut=2600, glide=0.05, rel=0.25, vib=0.12|
	var v = SinOsc.kr(5.1) * EnvGen.kr(Env([0, 0, vib], [0.22, 0.5]));
	var f = XLine.kr(from, freq, glide) * v.midiratio;
	var g = EnvGen.ar(Env([0, 1, 0.8, 0], [0.018, dur, rel], [0, 0, -3]), doneAction: 2);
	var s = (VarSaw.ar(f * [0.9982, 1.0018], 0, 0.22) * 0.5) + (SinOsc.ar(f) * 0.35) + (Saw.ar(f * [1.004, 0.996]) * 0.14);
	s = s + (BPF.ar(PinkNoise.ar, f * 2, 0.3) * 0.18);
	s = LPF.ar(LPF.ar(s, cut), cut * 2);
	Out.ar(out, s * g * amp);
}),
// Platillos de máquina clásica: seis cuadradas tras un paso alto empinado, más aire
SynthDef(\hat, { |out=0, amp=0.2, dec=0.05, tone=0.5, pan=0|
	var cut = 7000 + (tone * 2200);
	var m = Mix(Pulse.ar([205.3, 304.4, 369.6, 522.7, 540, 800] * (1 + (tone * 0.2)))) / 6;
	var n = WhiteNoise.ar(0.35);
	var s = HPF.ar(HPF.ar(m + n, cut), cut) + (BPF.ar(n, 10500, 0.5) * 0.5);
	Out.ar(out, Pan2.ar(LPF.ar(s, 15500) * EnvGen.ar(Env.perc(0.0008, dec, 1, -5), doneAction: 2) * amp, pan));
}),
SynthDef(\subida, { |out=0, amp=0.2, dur=8, lo=400, hi=9000|
	var g = EnvGen.ar(Env([0.0001, 1, 0], [dur, 0.03], [3, 0]), doneAction: 2);
	var s = BPF.ar(PinkNoise.ar ! 2, XLine.kr(lo, hi, dur), Line.kr(1.2, 0.5, dur)) * 3;
	Out.ar(out, s * g * amp);
}),
SynthDef(\caida, { |out=0, amp=0.3, dur=4|
	var g = EnvGen.ar(Env.perc(0.004, dur, 1, -4), doneAction: 2);
	var s = LPF.ar(HPF.ar(PinkNoise.ar ! 2, 250), XLine.kr(9000, 500, dur)) * 1.4;
	var b = SinOsc.ar(XLine.kr(70, 34, 0.7)) * EnvGen.ar(Env.perc(0.003, 1.4, 0.7, -4));
	Out.ar(out, ((s * 0.7) + b) * g * amp);
})
].do { |d| d.writeDefFile(dir) };
"COMPILADO".postln; 0.exit;
