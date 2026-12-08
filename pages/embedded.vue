<script setup lang="ts">
import type { GeoJSON, MultiPolygon, Polygon } from 'geojson'
import { storeToRefs } from 'pinia'
import type { GeoJSONFeature } from 'maplibre-gl'
import Embedded from '~/components/Home/Embedded.vue'
import type { ApiPoi } from '~/types/api/poi'
import { type SiteInfosTheme, headerFromSettings } from '~/lib/apiSettings'
import { useSiteStore } from '~/stores/site'
import { mapStore as useMapStore } from '~/stores/map'
import { menuStore as useMenuStore } from '~/stores/menu'
import { regexForCategoryIds } from '~/composables/useIdsResolver'
import { useUrlFilters } from '~/composables/useUrlFilters'
import type { ApiPoiDepsCollection, ApiPoiUnion } from '~/types/api/poi-deps'
import type { PoiUnion } from '~/types/local/poi-deps'

const siteStore = useSiteStore()
const { restoreFromUrl, watchFilters } = useUrlFilters()
const { settings, theme } = storeToRefs(siteStore)
const apiEndpoint = useState('api-endpoint')

const route = useRoute()
const mapStore = useMapStore()
const { $trackingInit } = useNuxtApp()
const menuStore = useMenuStore()
const poiDepsCompo = usePoiDeps()
const { teritorioCluster } = storeToRefs(mapStore)
const { selectedCategoryIds, apiMenuCategory, selectedCategories } = storeToRefs(menuStore)

const mainPoi = ref<ApiPoi>()
const boundaryGeojson = ref<Polygon | MultiPolygon>()
const poiId = ref<string>()
const categoryIds = ref<number[]>([])

// Disable Favorite Mode
siteStore.setFavoritesMode(false)

const { boundary } = route.query
if (boundary && typeof boundary === 'string' && settings.value?.polygons_extra) {
  const boundaryObject = settings.value.polygons_extra[boundary]

  if (boundaryObject) {
    if (typeof boundaryObject.data === 'string') {
      const geojson = (await (await fetch(boundaryObject.data)).json()) as GeoJSON

      if (geojson.type === 'Feature') {
        boundaryGeojson.value = geojson.geometry as Polygon | MultiPolygon
      }
      else if (geojson.type === 'Polygon' || geojson.type === 'MultiPolygon') {
        boundaryGeojson.value = geojson as Polygon | MultiPolygon
      }
    }
    else {
      boundaryGeojson.value = boundaryObject.data as Polygon
    }
  }
}

/**
 * Parses category IDs from route params (p1).
 * Returns parsed category IDs or selected_by_default categories if no p1 param.
 * Updates poiId if p1 represents a single POI instead of a category.
 */
function parseCategoryIdsFromRoute(): number[] {
  let parsedCategoryIds: number[] = []
  poiId.value = undefined

  // Get category IDs from URL
  if (route.params.p1) {
    const match = route.params.p1.toString().match(regexForCategoryIds)

    if (!match || (route.path.endsWith('/') && match.groups && (match.groups.cartocode || match.groups.reference || match.groups.osm)))
      throw createError({ statusCode: 400, message: `No match for category ID: ${route.params.p1}` })

    const catString = match.input?.split(',').map(id => Number.parseInt(id))

    if (catString)
      parsedCategoryIds = catString
  }

  // Get POI ID from URL (single numeric param without trailing slash = POI, not category)
  if (parsedCategoryIds.length === 1 && route.name === 'embedded-p1' && !route.path.endsWith('/')) {
    poiId.value = route.params.p1?.toString()
    parsedCategoryIds = []
  }

  if (route.params.poiId)
    poiId.value = route.params.poiId.toString()

  // Fall back to selected_by_default categories when no category specified
  if (!parsedCategoryIds.length && apiMenuCategory.value) {
    apiMenuCategory.value.forEach((category) => {
      if (category.selected_by_default)
        parsedCategoryIds.push(category.id)
    })
  }

  return parsedCategoryIds
}

// Initial parse on SSR/first load
categoryIds.value = parseCategoryIdsFromRoute()
menuStore.setSelectedCategoryIds(categoryIds.value)

if (settings.value && theme.value) {
  useHead(() => headerFromSettings(
    theme.value as SiteInfosTheme,
    settings.value!.icon_font_css_url,
    {
      title: selectedCategories.value?.length === 1
        ? selectedCategories.value[0]?.category?.name?.fr
        : undefined,
    },
  ))
}

// SEO: embedded pages should never be indexed
useHead({
  meta: [
    { name: 'robots', content: 'noindex,nofollow' },
  ],
})

const { data, error, status, refresh } = await useAsyncData('features', async () => {
  await menuStore.fetchFeatures({
    apiEndpoint: apiEndpoint.value as string,
    categoryIds: categoryIds.value || [],
    clipingPolygonSlug: route.query.clipingPolygonSlug?.toString(),
  })

  let initialFeature: ApiPoiDepsCollection | undefined
  if (poiId.value && !poiId.value.includes('_')) {
    initialFeature = await $fetch<ApiPoiDepsCollection>(`${apiEndpoint.value}/poi/${poiId.value}/deps.geojson`, {
      query: {
        geometry_as: 'point',
        short_description: true,
      },
    })
  }

  return initialFeature
}, {
  transform: data => transformApiPoiDepsCollection(data),
})

if (error.value)
  throw createFetchError(error.value, true)

if (status.value === 'success' && data.value && mainPoi.value) {
  poiDepsCompo.processPoiDeps(data.value, mainPoi.value.properties.metadata.id, selectedCategoryIds.value)
  teritorioCluster.value?.setSelectedFeature(mainPoi.value as unknown as GeoJSONFeature)
}

function getMainPoi(features: ApiPoiUnion[]): ApiPoi {
  let poi: ApiPoiUnion | undefined
  const isRefPoiId = Number.isNaN(Number(poiId.value))

  if (isRefPoiId && poiId.value) {
    const refSplit = poiId.value.split(':')
    const idValue = refSplit.pop()
    const key = refSplit.join(':')
    poi = features.find(f => f.properties[key] === idValue)
  }
  else {
    poi = features.find(f => (f.properties.metadata.id === Number(poiId.value)))
  }

  if (!poi)
    throw createError(`Feature with ID: ${poiId.value} not found.`)

  return poi as ApiPoi
}

function transformApiPoiDepsCollection(data?: ApiPoiDepsCollection): PoiUnion[] | undefined {
  poiDepsCompo.resetWaypointIndex()

  if (!data || !poiId.value)
    return undefined

  mainPoi.value = getMainPoi(data.features)

  return poiDepsCompo.formatPoiDepsCollection(data, mainPoi.value.properties.metadata.id)
}

onBeforeMount(() => {
  $trackingInit()
})

onMounted(() => {
  // Restore filter state from URL after menu is loaded
  restoreFromUrl()
  // Start watching filter changes to sync to URL
  watchFilters()

  // Watch for route param changes (Back/Forward navigation)
  // Re-parse category IDs and update store when p1 changes
  watch(
    () => route.params.p1,
    (newP1, oldP1) => {
      // Skip if the param hasn't actually changed (e.g., initial mount)
      if (newP1 === oldP1)
        return

      const newCategoryIds = parseCategoryIdsFromRoute()
      const hasChanged = JSON.stringify(newCategoryIds) !== JSON.stringify(categoryIds.value)

      if (hasChanged) {
        categoryIds.value = newCategoryIds
        menuStore.setSelectedCategoryIds(newCategoryIds)

        // Re-fetch features if we have new category IDs to load
        if (newCategoryIds.length) {
          menuStore.fetchFeatures({
            apiEndpoint: apiEndpoint.value as string,
            categoryIds: newCategoryIds,
            clipingPolygonSlug: route.query.clipingPolygonSlug?.toString(),
          })
        }

        // Refresh useAsyncData if there's a POI to load
        if (poiId.value)
          refresh()
      }
    },
  )
})
</script>

<template>
  <Embedded
    :boundary-area="boundaryGeojson"
    :initial-category-ids="categoryIds"
  />
</template>

<style scoped>
/* stylelint-disable selector-id-pattern */
body,
#__nuxt,
#__layout {
  @apply tw-h-full tw-w-full tw-overflow-hidden tw-overscroll-none;
}
</style>
