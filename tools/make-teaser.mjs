// Original teaser film for the fictional game "VESSA" — visuals from the procedural posters + synthesised sound bed.
// Usage (from a folder that contains georgia*.ttf & consola.ttf):  node make-teaser.mjs <filmDir> <out.mp4>
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [film, out] = process.argv.slice(2);
const W = 1920, H = 1080, FPS = 25, X = 0.6;
const font = (f) => `fontfile=${f}`;

// scene: { type:'card'|'poster'|'title'|'end', dur, ... }
const scenes = [
  { type: 'card', dur: 3.6, kick: 'DAY 000', l1: 'In the Republic of Vessa,', l2: 'the election was never going to be clean.' },
  { type: 'poster', dur: 4.0, img: 'p1.png', dir: 'in' },
  { type: 'poster', dur: 3.4, img: 'p2.png', dir: 'left' },
  { type: 'card', dur: 3.0, kick: 'THE PARTIES', l1: 'Four parties.', l2: 'One fractured parliament.' },
  { type: 'poster', dur: 3.4, img: 'p3.png', dir: 'right' },
  { type: 'poster', dur: 3.4, img: 'p4.png', dir: 'in' },
  { type: 'card', dur: 3.0, kick: 'YOUR MANDATE', l1: 'You have ninety days', l2: 'to hold it together.' },
  { type: 'poster', dur: 3.2, img: 'p5.png', dir: 'left' },
  { type: 'title', dur: 5.0 },
  { type: 'end', dur: 3.2 },
];
const trans = ['fadeblack', 'wipeleft', 'circleopen', 'fadeblack', 'pixelize', 'radial', 'fadeblack', 'dissolve', 'fadeblack'];

const inputs = [], parts = [], labels = [];
const bg = `color=c=0x0d0b0a:s=${W}x${H}:r=${FPS}`;
let t = 0, titleAt = 0;

scenes.forEach((s, i) => {
  const L = `v${i}`;
  if (s.type === 'poster') {
    inputs.push('-loop', '1', '-framerate', String(FPS), '-t', String(s.dur), '-i', `${film}/${s.img}`);
    const idx = inputs.filter((a) => a === '-i').length - 1;
    const x = s.dir === 'left' ? `(iw-${W})*(1-t/${s.dur})` : s.dir === 'right' ? `(iw-${W})*t/${s.dur}` : `(iw-${W})/2`;
    const sc = s.dir === 'in' ? `scale='2000+160*t/${s.dur}':-2:eval=frame` : 'scale=2112:-2';
    parts.push(
      `[${idx}:v]${sc},crop=${W}:${H}:'${x}':'(ih-${H})/2',setsar=1,` +
      `eq=saturation=0.9:contrast=1.05,chromashift=crh=3:cbh=-3:edge=smear,vignette=PI/5,noise=alls=10:allf=t,format=yuv420p[${L}]`
    );
  } else {
    inputs.push('-f', 'lavfi', '-t', String(s.dur), '-i', bg);
    const idx = inputs.filter((a) => a === '-i').length - 1;
    if (s.type === 'card') {
      writeFileSync(`c${i}k.txt`, s.kick); writeFileSync(`c${i}a.txt`, s.l1); writeFileSync(`c${i}b.txt`, s.l2);
      parts.push(
        `[${idx}:v]format=yuv420p,drawbox=x=${W / 2 - 50}:y=390:w=100:h=2:color=0xb9462e:t=fill,` +
        `drawtext=${font('consola.ttf')}:textfile=c${i}k.txt:fontsize=24:fontcolor=0xc9a45c:x=(w-tw)/2:y=345:alpha='min(1,t/0.5)',` +
        `drawtext=${font('georgiab.ttf')}:textfile=c${i}a.txt:fontsize=76:fontcolor=0xf0e6d2:x=(w-tw)/2:y=440:alpha='min(1,max(0,(t-0.3)/0.6))',` +
        `drawtext=${font('georgiai.ttf')}:textfile=c${i}b.txt:fontsize=58:fontcolor=0xc9a45c:x=(w-tw)/2:y=545:alpha='min(1,max(0,(t-1.0)/0.6))',` +
        `noise=alls=8:allf=t,format=yuv420p[${L}]`
      );
    } else if (s.type === 'title') {
      titleAt = t;
      writeFileSync('t_a.txt', 'VESSA'); writeFileSync('t_b.txt', 'A NARRATIVE POLITICAL RPG  ·  CONCEPT TEASER'); writeFileSync('t_c.txt', 'Ninety days. Four parties. One decree.');
      parts.push(
        `[${idx}:v]format=yuv420p,` +
        `drawbox=x=0:y=0:w=${W}:h=${H}:color=0xf0e6d2@0.9:t=fill:enable='lt(t,0.1)',` +
        `drawtext=${font('georgiab.ttf')}:textfile=t_a.txt:fontsize=300:fontcolor=0xf0e6d2:x=(w-tw)/2:y=300:alpha='min(1,max(0,(t-0.05)/0.5))',` +
        `drawbox=x=${W / 2 - 360}:y=640:w=720:h=3:color=0xb9462e:t=fill,` +
        `drawtext=${font('consola.ttf')}:textfile=t_b.txt:fontsize=28:fontcolor=0xc9a45c:x=(w-tw)/2:y=680:alpha='min(1,max(0,(t-0.9)/0.6))',` +
        `drawtext=${font('georgiai.ttf')}:textfile=t_c.txt:fontsize=40:fontcolor=0xa89f8e:x=(w-tw)/2:y=760:alpha='min(1,max(0,(t-1.6)/0.8))',` +
        `noise=alls=9:allf=t,format=yuv420p[${L}]`
      );
    } else {
      writeFileSync('e_a.txt', 'A concept pitch by Yankee.'); writeFileSync('e_b.txt', 'Not a shipped game. Art, film and sound made for this portfolio.');
      parts.push(
        `[${idx}:v]format=yuv420p,` +
        `drawtext=${font('georgiab.ttf')}:textfile=e_a.txt:fontsize=64:fontcolor=0xf0e6d2:x=(w-tw)/2:y=470:alpha='min(1,t/0.6)',` +
        `drawtext=${font('consola.ttf')}:textfile=e_b.txt:fontsize=24:fontcolor=0xa89f8e:x=(w-tw)/2:y=570:alpha='min(1,max(0,(t-0.5)/0.6))'[${L}]`
      );
    }
  }
  labels.push({ L, dur: s.dur });
  t += s.dur - X;
});

let acc = labels[0].L, accDur = labels[0].dur;
for (let i = 1; i < labels.length; i++) {
  parts.push(`[${acc}][${labels[i].L}]xfade=transition=${trans[i - 1]}:duration=${X}:offset=${(accDur - X).toFixed(2)}[x${i}]`);
  accDur += labels[i].dur - X; acc = `x${i}`;
}
parts.push(`[${acc}]fade=t=in:st=0:d=0.8,fade=t=out:st=${(accDur - 1).toFixed(2)}:d=1[outv]`);

// ----- sound bed (all synthesised) -----
const D = accDur.toFixed(2), T = titleAt.toFixed(2);
const aparts = [
  `aevalsrc='0.20*sin(2*PI*55*t)+0.13*sin(2*PI*82.41*t+0.8*sin(2*PI*0.11*t))+0.08*sin(2*PI*110.3*t)+0.06*sin(2*PI*164.8*t)*(0.5+0.5*sin(2*PI*0.07*t))+0.04*sin(2*PI*220.5*t)*(0.5+0.5*sin(2*PI*0.13*t))':d=${D}:s=44100[pad]`,
  `aevalsrc='(0.55*sin(2*PI*46*t)*exp(-16*mod(t,1.1))*lt(mod(t,1.1),0.35))+(0.38*sin(2*PI*52*t)*exp(-18*(mod(t,1.1)-0.3))*gt(mod(t,1.1),0.3)*lt(mod(t,1.1),0.65))':d=${D}:s=44100[hb]`,
  `anoisesrc=d=${D}:c=pink:a=0.05:r=44100,lowpass=f=900,highpass=f=120,volume='0.4+0.3*sin(2*PI*0.05*t)':eval=frame[ns]`,
  `aevalsrc='0.95*sin(2*PI*38*(t-${T})-6*exp(-3*(t-${T})))*exp(-2.2*(t-${T}))*gte(t,${T})':d=${D}:s=44100[hit]`,
  `anoisesrc=d=${D}:c=brown:a=0.9:r=44100,lowpass=f=500,volume='exp(-6*(t-${T}))*gte(t,${T})':eval=frame[hitn]`,
  `aevalsrc='0.22*sin(2*PI*1400*t)*exp(-90*mod(t,1))*lt(mod(t,1),0.05)':d=${D}:s=44100[tick]`,
  `[pad][hb][ns][hit][hitn][tick]amix=inputs=6:normalize=0,lowpass=f=1800,aecho=0.8:0.55:620|1100:0.3|0.18,alimiter=limit=0.9,afade=t=in:st=0:d=2,afade=t=out:st=${(accDur - 2.5).toFixed(2)}:d=2.5[outa]`,
];

const args = ['-v', 'error', '-stats', '-y', ...inputs, '-filter_complex', [...parts, ...aparts].join(';'), '-map', '[outv]', '-map', '[outa]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-maxrate', '5000k', '-bufsize', '10000k', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-r', String(FPS), out];
console.log('duration ~', D, 's; title at', T);
const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
