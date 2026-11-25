export const durationMs = 15000;
export const scenes = [
 {start:0,end:3000,id:'headquarters',audio:'original-chime'},
 {start:3000,end:8000,id:'professional-arrival',audio:'footsteps'},
 {start:8000,end:12000,id:'crystal-formation',audio:'transformation-swell'},
 {start:12000,end:13500,id:'wordmark',audio:'classical-bed'},
 {start:13500,end:15000,id:'locked-entrances',audio:'classical-bed'},
] as const;
export function startupState(elapsedMs:number, options:{skip?:boolean; reducedMotion?:boolean; muted?:boolean}={}) {
 const elapsed = Number.isFinite(elapsedMs) ? Math.max(0,elapsedMs) : 0;
 const finished = !!(options.skip || options.reducedMotion || elapsed >= durationMs);
 const scene = finished ? scenes[4] : scenes.find(s=>elapsed>=s.start && elapsed<s.end)!;
 return {scene:scene.id, finished, audio:options.muted || finished ? null : scene.audio,
 entrancesVisible:finished || elapsed>=13500, protectedContentVisible:false,
 entrances:[{role:'professional',side:'left',locked:true},{role:'employer',side:'right',locked:true}] as const};
}
