<script setup>
// Closing slide: the user's conclusion bullets and thanks.
</script>

<template>
  <svg class="w-full h-full" viewBox="0 0 980 552" style="font-family: 'IBM Plex Sans', sans-serif">
    <text x="490" y="40" text-anchor="middle" style="font-size: 26px; font-weight: 600" fill="#222">
      Conclusion
    </text>
    <foreignObject x="20" y="80" width="940" height="400">
      <ul
        style="
          font-size: 20px;
          color: #222;
          line-height: 1.5;
          margin: 0;
          padding-left: 22px;
          list-style: disc;
        "
      >
        <li v-click style="margin-bottom: 14px">
          Our device costs $240 total ($120 for radar, $120 for Pi), allowing for more scalable
          deployment
        </li>
        <li v-click style="margin-bottom: 14px">
          We can reliably measure breathing, heart rate, and RMSSD for
          <b>multiple people at once</b>
        </li>
        <li v-click style="margin-bottom: 14px">
          My data processing pipeline can run end-to-end on 24 hours of data, in just 10 minutes
        </li>
        <li v-click style="margin-bottom: 14px">
          My firmware streams <b>losslessly compressed</b> radar data at 32 fps, with traces using
          no more than 200 MB per hour, allowing for efficient long-term storage
        </li>
        <li v-click style="margin-bottom: 14px">
          With some adjustments, this project may open the door to real-time radar processing
        </li>
        <li v-click style="margin-bottom: 14px">
          With accurate heart rate, we might be able to translate breathing to ECG and PPG
        </li>
      </ul>
    </foreignObject>
  </svg>
</template>
