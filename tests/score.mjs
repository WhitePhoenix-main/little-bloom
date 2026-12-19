import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { rename } from 'node:fs/promises'
import ffmpeg from '@ffmpeg-installer/ffmpeg'

// Only the recording server substitutes a virtual audio clock. Music, instrument
// envelopes and every play() call still come from the game.
export const score = {
  name: 'capture-score',
  enforce: 'pre',
  transform(source, id) {
    if (!id.endsWith('/src/audio.ts')) return
    const instrument = source.slice(0, source.indexOf('export function soundscape()'))
    return (
      instrument.replace('timer = window.setTimeout(schedule, 220)', '') +
      `
      export function soundscape() {
        let player
        let clock=0
        let lake=false
        let garden=false
        let festival=-1
        const sync=()=>player?.update(true,true,lake,garden,festival)
        window.startScore=(seconds=15)=>{
          const ctx=new OfflineAudioContext(1,Math.round(seconds*48000),48000)
          const virtual=new Proxy(ctx,{get(target,key){
            if(key==='currentTime')return clock
            if(key==='state')return 'running'
            const v=target[key]
            return typeof v==='function'?v.bind(target):v
          },set(target,key,value){target[key]=value;return true}})
          player=instrument(virtual)
          sync()
          window.stepScore=(time)=>{clock=time;ctx.onstatechange?.()}
          window.finishScore=async()=>{
            ctx.onstatechange=null
            const result=await ctx.startRendering()
            const pcm=new Uint8Array(result.getChannelData(0).buffer)
            let raw=''
            for(let i=0;i<pcm.length;i+=16384)raw+=String.fromCharCode(...pcm.subarray(i,i+16384))
            return btoa(raw)
          }
        }
        return {
          play(event){player?.play(event)},
          lake(value,flying=false){lake=value;garden=flying;sync()},
          festival(n){if(festival!==n){festival=n;sync()}},
          unlock(){},mute(){},set(){}
        }
      }`
    )
  },
}

export async function combine(page, output, seconds = 15) {
  const pcm = Buffer.from(await page.evaluate(() => window.finishScore()), 'base64')
  if (pcm.length !== Math.round(seconds * 48000) * 4 || !pcm.some((v) => v)) throw Error('Empty score')
  const temp = output.replace('.mp4', '-mix.mp4')
  const mux = spawn(
    ffmpeg.path,
    [
      '-loglevel',
      'error',
      '-y',
      '-i',
      output,
      '-f',
      'f32le',
      '-ar',
      '48000',
      '-ac',
      '1',
      '-i',
      '-',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-af',
      'afade=t=out:st=' + (seconds - 0.35) + ':d=0.35',
      '-movflags',
      '+faststart',
      temp,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const done = once(mux, 'exit')
  mux.stdin.end(pcm)
  if ((await done)[0] !== 0) throw Error('Failed to combine sound and picture')
  await rename(temp, output)
}
