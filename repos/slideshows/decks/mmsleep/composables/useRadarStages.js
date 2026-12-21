import { computed, onMounted, ref, watch } from 'vue'
import { useTweens } from '../../../shared/useTweens.js'

export function useRadarStages(props, $clicks) {
  // one progress value per stage, clock-timed
  const st = {
    time: ref(0),
    bins: ref(0),
    shell: ref(0),
    vox: ref(0),
    phasor: ref(0),
    psf: ref(0),
    p2: ref(0),
  }
  const MS = {
    time: 2400,
    bins: 900,
    shell: 1600,
    vox: 600,
    phasor: 600,
    psf: 1600,
    p2: 900,
  }
  const AT = computed(() => ({
    time: props.timeAt,
    bins: props.binsAt,
    shell: props.shellAt,
    vox: props.voxAt,
    phasor: props.phasorAt,
    psf: props.psfAt,
    p2: props.p2At,
  }))
  const tween = useTweens()
  function go(key, to, instant) {
    const value = st[key]
    tween(value, to, MS[key] * Math.abs(to - value.value), instant)
  }
  let last = -1
  function set(c, instant) {
    for (const k of Object.keys(st)) {
      const on = c >= AT.value[k]
      // animate only the stage just reached (or just left); everything else jumps
      go(
        k,
        on ? 1 : 0,
        instant || Math.abs(c - last) !== 1 || (c !== AT.value[k] && last !== AT.value[k]),
      )
    }
    last = c
  }
  // on load/refresh the clicks get restored (possibly a step at a time): jump, don't replay the animations
  let born = performance.now()
  set($clicks.value, true) // before the first paint, so it never shows frame 0
  watch($clicks, (c) => set(c, props.frozen >= 0 || performance.now() - born < 800))
  onMounted(() => {
    born = performance.now()
    set($clicks.value, true)
  })

  return st
}
