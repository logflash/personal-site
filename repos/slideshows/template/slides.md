---
theme: default
colorSchema: light
fonts:
  sans: IBM Plex Sans
  weights: '300,400,600,700'
title: How long is a typical wait?
transition: slide-left
routerMode: hash
---

# How long is a typical wait?

Ian Henriques

---
clicks: 2
transition: fade
---

# Five people in line

Imagine the last person waits an extra 20 minutes. What happens to the average?

<WaitTimes :minutes="[2, 3, 4, 5, $clicks >= 1 ? 26 : 6]" />

<p v-click="2">The mean doubles from 4 to 8 minutes. The median stays at 4.</p>

---
layout: two-cols
---

# Median

How long did the person in the middle wait?

The third shortest wait was **4 minutes**.

::right::

# Mean

How long would each person wait if they split the total evenly?

The five people waited 40 minutes in total, or **8 minutes each**.

---
src: ../shared/closing.md
---
