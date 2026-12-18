---
theme: default
colorSchema: light
fonts:
  sans: IBM Plex Sans
  weights: '300,400,600,700'
title: Radar sleep sensing
transition: slide-left
routerMode: hash
---

# mmWave Sleep Sensing

Ian Henriques

---
clicks: 4
transition: fade
---

<BreathTrace :height="340" :top="30" />

---
clicks: 9
class: nudge-left
---

<script setup>
const compactTrace = {
  height: 340,
  top: 30,
  breathAt: Infinity,
  beatsAt: Infinity,
  ibiAt: Infinity,
  shrinkTo: 111,
  shrinkWidth: 760,
  shrinkPad: 24,
  undoNudge: 3,
}
const marks = [
  ...[15.5, 31, 46.5, 62, 77.5, 93].map((at) => ({ at, color: '#4aa3e0' })),
  ...[55.5, 111, 166.5, 222].map((at) => ({ at, color: 'rgb(143, 98, 207)' })),
]
</script>

<BreathTrace v-bind="compactTrace" :shrink-at="1" />

<div v-click="5" class="absolute left-4 top-[168px]">
  <SpecColumn :height="358" :marks-at="7" :marks="marks" />
</div>

<Stft3D :show-at="2" :unwind-at="3" :turn-at="4" :hide-at="6" />

<div v-click="8" class="absolute left-[181px] top-[178px]">
  <BandWaves :width="711" :height="370" :scale="15.5" :sum-at="9" :heart-gain="40" />
</div>

---
clicks: 4
---

<NightSpec />

---
clicks: 7
---

<RadarIntro />

---
clicks: 7
---

<IcaInputs />

---
clicks: 4
---

<SpatialClusters />

---
clicks: 3
class: heart-rate-build
---

<V1Build />

---
clicks: 4
---

<HeartNight />

---
clicks: 4
---

<RmssdBuild />

---
clicks: 2
---

<RmssdNight />

---
layout: center
class: text-center
---

# Thanks for listening!
