<script setup lang="ts">
import { storeToRefs } from 'pinia'
import type { Settings } from '~/lib/apiSettings'
import type { PropertyTranslations } from '~/lib/apiPropertyTranslations'
import { getSlugFromURL } from '~/lib/apiArticle'
import type { Article } from '~/lib/apiArticle'
import { useSiteStore } from '~/stores/site'
import { menuStore as useMenuStore } from '~/stores/menu'
import { headerFromSettings } from '~/lib/apiSettings'
import '~/assets/tailwind.scss'
import type { ApiMenuCollection } from '~/types/api/menu'

const { detectHost } = useHostDetection()

const { data: context, error: configError } = await useFetch('/api/config', {
  headers: {
    'x-client-host': detectHost(),
  },
})

if (configError.value) {
  throw createFetchError(configError.value, true)
}

const apiEndpoint = useState('api-endpoint', () => context.value?.api)
useState('project', () => context.value?.project)
useState('theme', () => context.value?.theme)
const siteStore = useSiteStore()
const menuStore = useMenuStore()
const { settings, theme, translations, articles } = storeToRefs(siteStore)

const { data, error, status } = await useAsyncData('parallel', async () => {
  const [settings, menu, translations, articles] = await Promise.all([
    $fetch<Settings>(`${apiEndpoint.value}/settings.json`),
    $fetch<ApiMenuCollection>(`${apiEndpoint.value}/menu.json`),
    $fetch<PropertyTranslations>(`${apiEndpoint.value}/attribute_translations/fr.json`),
    // Graceful degradation: articles are optional, don't crash SSR if the endpoint fails
    $fetch<Article[]>(`${apiEndpoint.value}/articles.json`).catch((e) => {
      console.warn(`[vido] articles.json fetch failed, rendering without articles: ${e}`)
      return []
    }),
  ])

  menuStore.fetchConfig(menu)

  return {
    articles,
    settings: Object.assign(
      {
        id: 0,
        slug: '',
        name: '',
        attribution: [],
        icon_font_css_url: '',
        bbox_line: {
          type: 'LineString',
          coordinates: [
            [1.43862, 42.41845],
            [1.68279, 42.6775],
          ],
        },
        themes: {},
      },
      settings,
    ),
    translations,
  }
})

if (error.value) {
  throw createFetchError(error.value, true)
}

if (status.value === 'success' && data.value) {
  settings.value = data.value.settings
  translations.value = data.value.translations
  articles.value = data.value.articles.map(article => ({
    ...article,
    url: `${apiEndpoint.value}/article/${getSlugFromURL(article.url)}.html`,
  }))

  if (settings.value && theme.value) {
    useHead(
      headerFromSettings(
        theme.value,
        settings.value.icon_font_css_url,
      ),
    )
  }
}
</script>

<template>
  <div class="v-locale--is-ltr">
    <slot />
  </div>
</template>

<style lang="css">
.v-tooltip > .v-overlay__content {
  font-size: 1rem;
}
</style>
