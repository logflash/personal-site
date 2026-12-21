---
theme: default
colorSchema: light
fonts:
  sans: IBM Plex Sans
  weights: '300,400,600,700'
title: LLM Architecture Basics
transition: slide-left
routerMode: hash
---

# LLM Architecture Basics

Ian Henriques

---
clicks: 1
transition: fade
---

<ClassifierScene question />

---
layout: center
class: text-center
---

# Part 1: Deep Learning Classifiers

---
clicks: 3
transition: fade
---

<ClassifierScene />

---
clicks: 3
---

<ClassifierScene network />

---
layout: center
class: text-center
---

# Part 2: Residual Streams

---
clicks: 5
---

<ResidualStream />

---
layout: center
class: text-center
---

# Part 3: Tokenization

---
clicks: 2
transition: fade
---

<TokenExample />

---
clicks: 1
transition: fade
---

<ImageTokens :revealed="$clicks >= 1" />

---

<TokenFlow embedding />

---
layout: center
class: text-center
---

# Part 4: Token Mixing

---
clicks: 2
transition:
  name: token-mix
  duration: 600
---

<TokenFlow />

---
clicks: 2
---

<AttentionMap />

---
layout: center
class: text-center
---

# Part 5: Transformers

---
clicks: 3
---

<TokenFlow transformer />

---
layout: center
class: text-center
---

# Part 6: Parameter Counts

---
clicks: 5
---

<ParameterCount />

---
layout: center
class: text-center
---

# Review

---
clicks: 4
class: conclusion
---

# Summary

<ul>
  <li>Framed LLMs as a next-token classification problem with <strong :class="{ 'font-normal': $clicks > 0 }">MLPs</strong></li>
  <li v-click="1">Explained how text can be split into <strong :class="{ 'font-normal': $clicks > 1 }">tokens</strong>, which are then <strong :class="{ 'font-normal': $clicks > 1 }">embedded</strong></li>
  <li v-click="2">Motivated <strong :class="{ 'font-normal': $clicks > 2 }">self-attention</strong>, which mixes neighboring tokens’ embeddings according to how related they are</li>
  <li v-click="3">Formalized the <strong :class="{ 'font-normal': $clicks > 3 }">transformer block</strong> actually used in LLMs</li>
  <li v-click="4">Calculated the <strong>number of parameters</strong> in a real LLM</li>
</ul>

---
src: ../../shared/closing.md
---
