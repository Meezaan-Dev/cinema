<script setup lang="ts">
import { inject, ref, type Ref } from 'vue'
import { useRouter } from 'vue-router'

import LegalScreen from '@/components/LegalScreen.vue'

const router = useRouter()
const legalBackTo = inject<Ref<string>>(
  'lobbyLegalBack',
  ref('/lobby'),
)

function handleBack() {
  void router.push(legalBackTo.value || '/')
}
</script>

<template>
  <LegalScreen @back="handleBack" />
</template>
