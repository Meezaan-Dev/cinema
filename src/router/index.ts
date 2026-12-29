import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior() {
    return { top: 0 }
  },
  routes: [
    {
      path: '/',
      component: () => import('@/components/LobbyLayout.vue'),
      children: [
        {
          path: '',
          name: 'lobby-gallery',
          component: () => import('@/components/GalleryScreen.vue'),
        },
        {
          path: 'discover',
          name: 'lobby-discover',
          component: () => import('@/components/DiscoverScreen.vue'),
        },
        {
          path: 'profile',
          name: 'lobby-profile',
          component: () => import('@/components/ProfileScreen.vue'),
        },
        {
          path: 'legal',
          name: 'lobby-legal',
          component: () => import('@/pages/LegalPage.vue'),
        },
        {
          path: 'memory/:memoryId',
          name: 'lobby-memory',
          component: () => import('@/pages/MemoryDetailPage.vue'),
        },
      ],
    },
    {
      path: '/images/:pathMatch(.*)*',
      redirect: (to) => {
        const subPath = to.path.replace(/^\/lobby\/?/, '')
        return {
          path: subPath ? `/${subPath}` : '/',
          query: to.query,
          hash: to.hash,
        }
      },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})
