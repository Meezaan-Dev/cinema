<script setup lang="ts">
import { computed, type Component } from 'vue'

import type { TicketTemplate } from '@/types'
import ClassicStubTicket from './ClassicStubTicket.vue'
import PremiereTicket from './PremiereTicket.vue'
import VhsEditionTicket from './VhsEditionTicket.vue'
import CinematicTicket from './CinematicTicket.vue'
import type { TicketRenderData } from './types'

const props = defineProps<
  TicketRenderData & {
    template: TicketTemplate
  }
>()

const ticketComponent = computed<Component>(() => {
  switch (props.template) {
    case 'premiere':
      return PremiereTicket
    case 'vhs_edition':
      return VhsEditionTicket
    case 'cinematic':
      return CinematicTicket
    case 'classic_stub':
    default:
      return ClassicStubTicket
  }
})
</script>

<template>
  <component
    :is="ticketComponent"
    :movie="movie"
    :fallback-movie-id="fallbackMovieId"
    :cinema-name="cinemaName"
    :cinema-location="cinemaLocation"
    :watched-at="watchedAt"
    :viewing-format="viewingFormat"
    :occasion="occasion"
    :notch-bg="notchBg"
    :for-export="forExport"
  />
</template>
