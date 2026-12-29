<script setup lang="ts">
import { ArrowLeft } from 'lucide-vue-next'

import TmdbAttribution from './TmdbAttribution.vue'

const emit = defineEmits<{
  (e: 'back'): void
}>()

const SECTIONS = [
  {
    title: 'Terms of Use',
    paragraphs: [
      'LOBBY. is a personal cinema journal designed to help you collect and remember the movies you watch on the big screen. By using the app, you agree to use it for personal, lawful, and non-commercial purposes only.',
      'Please do not attempt to scrape, disrupt, or misuse the service or its movie metadata endpoints. You are responsible for keeping your Google account credentials secure.',
    ],
  },
  {
    title: 'Privacy & Your Data',
    paragraphs: [
      'When you sign in with Google, LOBBY. stores only the information needed to run your personal collection: your account identifier, display name, optional username, optional compressed profile photo, default ticket style, favourite theatres, and the films, cinemas, dates, formats, occasions, and personal notes you choose to save.',
      'Your email address is never displayed publicly inside the app. All saved collection data is scoped to your authenticated account in Firebase Firestore, and you can edit or delete any saved film at any time. Local browser storage is used only to cache movie catalog responses and cut down unnecessary network requests.',
    ],
  },
  {
    title: 'Third-Party Services & Copyright',
    paragraphs: [
      'LOBBY. relies on Firebase for authentication and data storage, and on The Movie Database (TMDB) for film search, descriptions, posters, and backdrop artwork.',
      'All film titles, posters, backdrops, logos, and related metadata remain the property of their respective studios, distributors, and copyright holders. LOBBY. claims no ownership over third-party film artwork displayed within your collection or The Marquee.',
    ],
  },
  {
    title: 'Disclaimer',
    paragraphs: [
      'LOBBY. is provided "as is" without warranties of any kind. Movie metadata, release dates, and availability may change or occasionally contain inaccuracies sourced from upstream catalogs.',
    ],
  },
]
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-8 pb-8">
    <div class="space-y-4">
      <button
        type="button"
        class="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-full bg-[#1F1E1C] border border-[#36332F] text-xs font-semibold text-[#F8F7F4] hover:border-[#FD3C15] active:scale-[0.98] transition-all cursor-pointer"
        @click="emit('back')"
      >
        <ArrowLeft class="w-4 h-4 text-[#FD3C15]" />
        Back
      </button>

      <div class="space-y-1.5">
        <p
          class="font-mono-archival text-[11px] tracking-[0.16em] uppercase text-[#FD3C15]"
        >
          LOBBY. · Saw it? Save it.
        </p>
        <h1
          class="font-display font-extrabold text-[40px] sm:text-[50px] leading-[0.96] text-[#F8F7F4]"
        >
          Legal &amp; Credits
        </h1>
        <p class="text-sm text-[#C2BAB0] leading-relaxed pt-1">
          Last updated December 2026. Plain-language notes on how LOBBY. handles
          your collection, privacy, and third-party film data.
        </p>
      </div>
    </div>

    <section class="space-y-3">
      <h2 class="font-display font-extrabold text-2xl text-[#F8F7F4]">
        TMDB Attribution
      </h2>
      <TmdbAttribution variant="card" />
    </section>

    <div class="space-y-4">
      <section
        v-for="section in SECTIONS"
        :key="section.title"
        class="rounded-2xl bg-[#1F1E1C] border border-[#36332F] p-5 sm:p-6 space-y-2.5"
      >
        <h2 class="font-display font-extrabold text-2xl text-[#F8F7F4]">
          {{ section.title }}
        </h2>
        <p
          v-for="(text, idx) in section.paragraphs"
          :key="idx"
          class="text-sm text-[#C2BAB0] leading-relaxed"
        >
          {{ text }}
        </p>
      </section>
    </div>
  </div>
</template>
