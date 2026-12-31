<script setup lang="ts">
import { computed } from 'vue'

import type { MovieDetail, MovieSummary } from '@/types'
import { deriveMovieMood } from '@/lib/movieMood'
import { getTmdbImageUrl } from '@/lib/tmdb'
import ArtworkImage from './ArtworkImage.vue'

const props = defineProps<{
  movie?: MovieDetail | MovieSummary | null
  fallbackMovieId?: number
}>()

const title = computed(
  () =>
    props.movie?.title ||
    (props.fallbackMovieId ? `Film #${props.fallbackMovieId}` : 'Untitled Film'),
)
const mood = computed(() => deriveMovieMood(props.movie))
const artUrl = computed(
  () =>
    getTmdbImageUrl(props.movie?.backdropPath, 'w1280') ||
    getTmdbImageUrl(props.movie?.posterPath, 'w780'),
)
const titleClass = computed(() => {
  const len = title.value.trim().length
  if (len <= 14) return 'text-[38px] leading-[0.88]'
  if (len <= 26) return 'text-[30px] leading-[0.92]'
  if (len <= 42) return 'text-[23px] leading-[0.98]'
  return 'text-[18px] leading-[1.05]'
})
</script>

<template>
  <div
    class="relative w-full aspect-[9/16] overflow-hidden rounded-2xl select-none shadow-[0_22px_50px_rgba(0,0,0,0.55)]"
    :style="{ backgroundColor: mood.surfaceDeep }"
  >
    <ArtworkImage
      :src="artUrl"
      :alt="title"
      :accent-color="mood.bandColor"
      loading="eager"
      class="absolute inset-0 w-full h-full object-cover object-center"
    />
    <div
      class="absolute inset-0 bg-gradient-to-t from-[#0D0C0B] via-[#0D0C0B]/35 to-transparent"
      aria-hidden="true"
    />
    <div
      class="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/35 to-transparent"
      aria-hidden="true"
    />
    <div class="relative z-10 h-full flex items-end p-5">
      <h3
        class="font-display font-extrabold tracking-[-0.015em] uppercase text-[#F8F7F4] break-words"
        :class="titleClass"
        :style="{
          textWrap: 'balance',
          textShadow: '0 2px 18px rgba(0, 0, 0, 0.55)',
        }"
      >
        {{ title }}
      </h3>
    </div>
  </div>
</template>
