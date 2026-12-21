<script setup lang="ts">
import type { FitBoundsOptions, GeoJSONFeature, LngLatBounds } from 'maplibre-gl'
import { storeToRefs } from 'pinia'
import type { MultiPolygon, Polygon } from 'geojson'
import { decodeBase32 } from 'geohashing'
import ExplorerOrFavoritesBack from '~/components/Home/ExplorerOrFavoritesBack.vue'
import Menu from '~/components/Home/Menu.vue'
import MenuBlock from '~/components/Home/MenuBlock.vue'
import SelectedCategories from '~/components/Home/SelectedCategories.vue'
import FavoriteMenu from '~/components/MainMap/FavoriteMenu.vue'
import FavoritesOverlay from '~/components/MainMap/FavoritesOverlay.vue'
import MapFeatures from '~/components/MainMap/MapFeatures.vue'
import NavMenu from '~/components/MainMap/NavMenu.vue'
import PoiCard from '~/components/PoisCard/PoiCard.vue'
import SearchResults from '~/components/Search/SearchResults.vue'
import SearchInput from '~/components/Search/SearchInput.vue'
import CookiesConsent from '~/components/UI/CookiesConsent.vue'
import Logo from '~/components/UI/Logo.vue'
import { getPois } from '~/lib/apiPois'
import { FILTER_PARAM_KEY, serializeFilters } from '~/composables/useUrlFilters'
import type { Poi } from '~/types/local/poi'
import { getBBox } from '~/lib/bbox'
import { favoriteStore as useFavoriteStore } from '~/stores/favorite'
import { mapStore as useMapStore } from '~/stores/map'
import { menuStore as useMenuStore } from '~/stores/menu'
import { useSiteStore } from '~/stores/site'
import { useSearchStore } from '~/stores/search'
import { Mode, OriginEnum } from '~/utils/types'
import { getHashPart, setHashParts } from '~/utils/url'
import { INTERNAL_TYPE_ADDRESS, flattenFeatures, formatApiAddressToFeature } from '~/utils/utilities'
import useDevice from '~/composables/useDevice'
import type { ApiAddrSearchResult, ApiSearchResult } from '~/lib/apiSearch'
import IsochroneStatus from '~/components/Isochrone/IsochroneStatus.vue'
import MenuNavbar from '~/components/MenuNavbar.vue'
import Banner from '~/components/Banner.vue'

const props = defineProps<{
  boundaryArea?: Polygon | MultiPolygon
  initialCategoryIds?: number[]
}>()

const { apiAddr } = useRuntimeConfig().public
const apiEndpoint = useState<string>('api-endpoint')
const mapStore = useMapStore()
const { isModeFavorites, isModeExplorer, isModeExplorerOrFavorites, mode, selectedFeature, teritorioCluster, isDepsView } = storeToRefs(mapStore)
const menuStore = useMenuStore()
const { apiMenuCategory, features, selectedCategoryIds, selectedCategories, filters, globalFilters } = storeToRefs(menuStore)
const favoriteStore = useFavoriteStore()
const { favoritesIds, favoriteAddresses, favoriteFeatures, favoriteCount } = storeToRefs(favoriteStore)
const { favoritesModeEnabled, theme, siteName, logoUrl, mainUrl, settings } = storeToRefs(useSiteStore())
const { $tracking } = useNuxtApp()
const route = useRoute()
const router = useRouter()
const device = useDevice()
const { isochroneCurrentFeature } = useIsochrone()
const searchStore = useSearchStore()
const {
  isActive: searchisActive,
  itemsCartocode,
  itemsMenuItems,
  itemsPois,
  itemsAddresses,
  searchSelectedFeature,
  resultsCount,
} = storeToRefs(searchStore)
const poiCompo = usePoi()

const allowRegionBackZoom = ref<boolean>(false)
const initialBbox = ref<LngLatBounds>()
const showFavoritesOverlay = ref<boolean>(false)
const isPoiCardShown = ref<boolean>(false)
const mapFeaturesRef = ref<InstanceType<typeof MapFeatures>>()

onBeforeMount(async () => {
  const favs = getHashPart(router, 'favs')
  if (favs) {
    try {
      const addressHashes: string[] = []

      favs
        .split(',')
        .forEach((id) => {
          if (!Number.isNaN(Number(id)))
            favoriteStore.toggleFavorite(Number(id))

          if (id.startsWith('addr:'))
            addressHashes.push(id.substring(5))
        })

      await Promise.all(addressHashes.map(async (hash) => {
        const address = await fetchAddress(hash)

        if (!address || !address.features.length)
          throw createError({ statusCode: 404, message: `Error while reverse geocoding: ${hash}` })

        favoriteStore.toggleFavoriteAddr(formatApiAddressToFeature(address.features[0]))
      }))
    }
    catch (e) {
      console.error('Vido error:', (e as Error).message)
    }
  }

  favoriteStore.init()

  const modeHash = getHashPart(router, 'mode')
  mode.value = Mode[Object.keys(Mode).find(key => Mode[key as keyof typeof Mode] === modeHash) as keyof typeof Mode] || Mode.BROWSER
})

onMounted(() => {
  $tracking({
    type: 'page',
    title: (route.name && String(route.name)) || undefined,
    location: window.location.href,
    path: route.path,
    origin: OriginEnum[router.currentRoute.value.query.origin as keyof typeof OriginEnum],
  })

  if (props.boundaryArea || settings.value?.bbox_line) {
    const bounds = getBBox({ type: 'Feature', geometry: (props.boundaryArea || settings.value!.bbox_line)!, properties: {} })
    if (bounds)
      initialBbox.value = bounds
  }
})

onBeforeUnmount(() => {
  searchStore.dispose()
})

const fitBoundsPaddingOptions = computed((): FitBoundsOptions['padding'] => {
  if (device.value.smallScreen) {
    return {
      top: 100,
      bottom: 50,
      right: 100,
      left: 50,
    }
  }
  else {
    return {
      top: 100,
      bottom: isPoiCardShown.value ? 400 : 100,
      right: 100,
      left: isModeExplorerOrFavorites.value ? 50 : 500,
    }
  }
})

const target = computed(() => {
  return theme.value?.main_url?.fr ? '_blank' : '_self'
})

const mapFeatures = computed(() => {
  let f: Poi[]

  switch (mode.value as Mode) {
    case Mode.BROWSER:
      f = flattenFeatures(features.value)
      break
    case Mode.FAVORITES:
      if (isDepsView.value) {
        const favoriteIds = new Set(favoriteFeatures.value.map(f => f.properties.metadata.id))
        f = [...favoriteFeatures.value, ...flattenFeatures(features.value).filter(f => !favoriteIds.has(f.properties.metadata.id))]
      }
      else {
        f = favoriteFeatures.value
      }
      break
    case Mode.EXPLORER:
      f = []
      break
  }
  return f
})

const poiFilters = computed(() => {
  return (
    (
      isModeExplorer.value
      && (Object.values(apiMenuCategory.value || {})
        .map(c => c.category?.style_class)
        .filter(s => s !== undefined) as string[][])
    )
    || undefined
  )
})

watch(searchSelectedFeature, (newValue) => {
  if (newValue)
    searchSelectFeature(newValue)
})

watch(selectedFeature, (newFeature, oldFeature) => {
  isPoiCardShown.value = !!newFeature

  if (process.client) {
    routerPushUrl()

    if (newFeature && oldFeature && newFeature.properties.metadata.id === oldFeature.properties.metadata.id)
      return

    if (newFeature) {
      $tracking({
        type: 'popup',
        poiId: newFeature.properties.metadata.id || newFeature.properties?.id,
        title: newFeature.properties?.name?.['fr-FR'],
        location: window.location.href,
        path: route.path,
        categoryIds: newFeature.properties?.metadata?.category_ids || [],
      })
    }
    else if (!isDepsView.value) {
      menuStore.fetchFeatures({
        apiEndpoint: apiEndpoint.value,
        categoryIds: selectedCategoryIds.value,
        clipingPolygonSlug: route.query.clipingPolygonSlug?.toString(),
      })
    }
  }
}, { immediate: true })

watch(selectedCategoryIds, (a, b) => {
  if (a !== b) {
    routerPushUrl()

    if (!isDepsView.value) {
      menuStore.fetchFeatures({
        apiEndpoint: apiEndpoint.value,
        categoryIds: selectedCategoryIds.value,
        clipingPolygonSlug: route.query.clipingPolygonSlug?.toString(),
      })

      allowRegionBackZoom.value = true
    }
  }
})

watch(mode, () => {
  allowRegionBackZoom.value = false

  const hash = {
    mode: mode.value !== Mode.BROWSER ? mode.value : null,
  }

  routerPushUrl(hash)
})

watch(isModeFavorites, async (isEnabled) => {
  if (isEnabled) {
    if (favoriteCount.value !== favoriteFeatures.value.length
      || favoriteFeatures.value.some(f =>
        !favoritesIds.value.includes(f.properties.metadata.id)
        && !favoriteAddresses.value.has(f.properties.metadata.id.toString()),
      )
    ) {
      await handleFavorites()
    }

    initialBbox.value = getBBox({ type: 'FeatureCollection', features: favoriteFeatures.value })
  }
})

async function goToSelectedFeature(feature?: Poi) {
  if (mapFeaturesRef.value) {
    if (feature && selectedFeature.value?.properties.metadata.id !== feature.properties.metadata.id)
      await mapFeaturesRef.value.updateSelectedFeature(feature)

    mapFeaturesRef.value.goToSelectedFeature()
  }
}

async function fetchAddress(hash: string) {
  try {
    const coordinates = decodeBase32(hash)
    return await $fetch<ApiSearchResult<ApiAddrSearchResult>>(`${apiAddr}/reverse?lon=${coordinates.lng}&lat=${coordinates.lat}&limit=1`)
  }
  catch (error: any) {
    console.error(error)
  }
}

async function fetchFavorites(): Promise<Poi[]> {
  if (!favoritesIds.value.length)
    return []

  const query = {
    geometry_as: 'point',
  } as Record<string, any>

  if (route.query.clipingPolygonSlug)
    query.cliping_polygon_slug = route.query.clipingPolygonSlug.toString()

  return await getPois(apiEndpoint.value, favoritesIds.value, query)
    .then(pois => pois.features.map((feature) => {
      const catId = feature.properties.metadata.category_ids?.[0]

      if (!catId)
        throw createError(`Category ID not found for feature ${feature.properties.metadata.id}.`)

      const category = menuStore.getCurrentCategory(catId)

      if (!category)
        throw createError(`Category ${catId} not found.`)

      const poi = poiCompo.formatPoi(feature, category)
      poi.properties.vido_cat = poi.properties.metadata?.category_ids?.[0]

      return poi
    }))
}

async function handleFavorites() {
  favoriteFeatures.value = []

  const favorites = await fetchFavorites()
  const favoriteAddresses = await handleFavoriteAddresses()

  favoriteFeatures.value = [...favoriteFeatures.value, ...favorites, ...favoriteAddresses]
}

async function handleFavoriteAddresses(): Promise<Poi[]> {
  if (!favoriteAddresses.value.size)
    return []

  const promises = Array.from(favoriteAddresses.value.values()).map(async hash => await fetchAddress(hash))
  const responses = await Promise.all(promises)

  return responses
    .filter(Boolean)
    .map(address => formatApiAddressToFeature(address!.features[0]))
    .concat(favoriteFeatures.value)
}

async function onQuitExplorerFavoriteMode() {
  if (mapFeaturesRef.value)
    await mapFeaturesRef.value.updateSelectedFeature()

  mode.value = Mode.BROWSER
}

function toggleFavoriteMode() {
  if (favoriteCount.value) {
    $tracking({ type: 'map_control_event', event: 'favorite' })
    if (!isModeFavorites.value)
      mode.value = Mode.FAVORITES
    else
      mode.value = Mode.BROWSER
  }
  else {
    showFavoritesOverlay.value = true
  }
}

async function toggleNoteBookMode() {
  if (favoriteCount.value !== favoriteFeatures.value.length
    || favoriteFeatures.value.some(f =>
      !favoritesIds.value.includes(f.properties.metadata.id)
      && !favoriteAddresses.value.has(f.properties.metadata.id.toString()),
    )
  ) {
    await handleFavorites()
  }
}

function routerPushUrl(hashUpdate: { [key: string]: string | null } = {}) {
  const categoryIds = selectedCategoryIds.value.join(',')
  const id = selectedFeature.value?.properties?.metadata?.id?.toString()
    || selectedFeature.value?.id?.toString()
    || null

  let hash = router.currentRoute.value.hash
  if (hashUpdate)
    hash = setHashParts(hash, hashUpdate)

  // Derive the filter query param from the store state rather than from the
  // current route URL. This ensures that when a category is deselected (and
  // its filters have been reset in the store), the outgoing navigation does
  // not carry stale filter values that have not yet been flushed to the URL.
  const otherQuery = Object.fromEntries(
    Object.entries(router.currentRoute.value.query).filter(([k]) => k !== FILTER_PARAM_KEY),
  )
  const serialized = serializeFilters(filters.value, globalFilters.value)
  const query = serialized
    ? { ...otherQuery, [FILTER_PARAM_KEY]: serialized }
    : otherQuery

  router.push({
    path: mode.value !== Mode.BROWSER
      ? '/'
      : (categoryIds ? `/${categoryIds}/` : '/') + (id ? `${id}` : ''),
    query,
    hash,
  })
}

function toggleExploreAroundSelectedPoi(feature?: Poi) {
  if (!isModeExplorer.value) {
    mode.value = Mode.EXPLORER
    goToSelectedFeature(feature)

    if (device.value.smallScreen)
      isPoiCardShown.value = false
  }
  else {
    allowRegionBackZoom.value = false
    mode.value = Mode.BROWSER
  }
}

function toggleFavorite(feature: Poi) {
  try {
    if (feature.properties.internalType === INTERNAL_TYPE_ADDRESS)
      favoriteStore.toggleFavoriteAddr(feature)
    else
      favoriteStore.toggleFavorite(feature)
  }
  catch (e) {
    console.error('Vido error:', (e as Error).message)
  }
}

function searchSelectFeature(feature: Poi) {
  goToSelectedFeature(feature)
  teritorioCluster.value?.setSelectedFeature(feature as unknown as GeoJSONFeature)
}

const bottomMenuRef = ref<HTMLDivElement>()
function scrollTop() {
  if (bottomMenuRef.value)
    bottomMenuRef.value.scrollTop = 0

  const header = document.getElementById('header-menu')
  if (header)
    header.scrollTop = 0
}

function handlePoiCardClose() {
  if (mapFeaturesRef.value) {
    mapFeaturesRef.value.updateSelectedFeature()
  }
}

onBeforeUnmount(() => {
  mapStore.setSelectedFeature()
  teritorioCluster.value = undefined
})
</script>

<template>
  <div class="tw-fixed tw-w-full tw-h-full tw-overflow-hidden tw-flex tw-flex-col">
    <h1 class="tw-absolute tw-text-white">
      {{ selectedCategories?.length === 1 && selectedCategories[0]?.category?.name?.fr ? `${selectedCategories[0].category.name.fr} — ${siteName}` : siteName }}
    </h1>

    <ClientOnly>
      <div
        v-if="device.smallScreen && !isModeExplorerOrFavorites"
        class="tw-fixed tw-top-0 tw-left-0 tw-w-full tw-z-50 tw-pointer-events-none"
      >
        <Banner class="tw-pointer-events-auto tw-bg-white" />
      </div>

      <header
        v-if="!device.smallScreen"
        class="tw-pointer-events-none tw-flex tw-flex-row tw-fixed tw-z-10 tw-w-full tw-h-auto tw-p-4 tw-pr-[10px] tw-space-x-4"
        style="height: calc(100vh - 30px)"
      >
        <div class="tw-hidden md:tw-flex md:tw-flex-col tw-flex-none tw-shrink-0 tw-max-w-md tw-h-full tw-gap-2">
          <MenuBlock
            v-if="!isModeExplorerOrFavorites"
            class="tw-shrink-0 tw-mx-1 tw-mt-1.5 tw-pointer-events-auto"
          >
            <div class="tw-flex tw-flex-row tw-items-center">
              <Logo
                v-if="!searchisActive"
                :main-url="mainUrl"
                :site-name="siteName"
                :logo-url="logoUrl"
                :target="target"
                class="tw-flex-none tw-mr-2"
                image-class="tw-max-w-2xl tw-max-h-12 md:tw-max-h-16"
              />
              <SearchInput />
            </div>
            <VDivider
              v-if="resultsCount"
              class="border-opacity-100"
              role="presentation"
              aria-orientation="horizontal"
            />
            <SearchResults
              v-if="resultsCount"
              :items-cartocode="itemsCartocode"
              :items-menu-items="itemsMenuItems"
              :items-pois="itemsPois"
              :items-addresses="itemsAddresses"
              @cartocode-click="searchStore.onCartocodeClick"
              @category-click="searchStore.onCategoryClick"
              @poi-click="searchStore.onPoiClick"
              @address-click="searchStore.onAddressClick"
            />
          </MenuBlock>

          <div class="tw-flex-1 tw-min-h-0 tw-rounded-xl tw-overflow-hidden">
            <transition-group
              id="header-menu"
              ref="headerMenu"
              tag="div"
              name="headers"
              appear
              mode="out-in"
              class="header-menu-scroll tw-overflow-y-scroll tw-overflow-x-clip tw-h-full tw-pt-2 tw-pb-2"
            >
              <MenuBlock
                v-if="isModeExplorerOrFavorites"
                key="ExplorerOrFavoritesBack"
                extra-class-text-background="tw-bg-blue-500 tw-text-white"
              >
                <ExplorerOrFavoritesBack @click="onQuitExplorerFavoriteMode" />
              </MenuBlock>

              <Menu
                v-else
                key="Menu"
                menu-block="MenuBlock"
                :is-on-search="resultsCount > 0"
                class="tw-px-1 tw-pb-1.5"
                @scroll-top="scrollTop"
              />
            </transition-group>
          </div>
          <Banner class="tw-rounded-xl tw-shadow-md tw-bg-white tw-pointer-events-auto tw-mx-1 tw-mb-1.5" />
        </div>
        <SelectedCategories
          v-if="!isModeExplorer && selectedCategories?.length && !isModeFavorites"
          :categories="selectedCategories"
          :show-go-to-map="false"
          class="tw-hidden md:tw-block flex-shrink-1"
        />
        <IsochroneStatus v-if="isochroneCurrentFeature" />
        <div class="tw-grow" style="margin-left: 0" />
        <div class="tw-flex-none tw-flex">
          <FavoriteMenu
            v-if="favoritesModeEnabled"
            @explore-click="toggleExploreAroundSelectedPoi"
            @favorite-click="toggleFavorite"
            @toggle-favorite-mode="toggleFavoriteMode"
            @toggle-note-book-mode="toggleNoteBookMode"
            @zoom-click="goToSelectedFeature"
          />
          <NavMenu data-testid="nav-menu" class="tw-ml-3 sm:tw-ml-4" />
        </div>
      </header>
    </ClientOnly>

    <div v-if="initialBbox" class="tw-w-full tw-h-full">
      <div class="tw-relative tw-flex tw-flex-col tw-w-full tw-h-full md:tw-h-full">
        <MapFeatures
          ref="mapFeaturesRef"
          :default-bounds="initialBbox"
          :fit-bounds-padding-options="fitBoundsPaddingOptions"
          :extra-attributions="settings!.attributions"
          :small="device.smallScreen && isPoiCardShown"
          :categories="apiMenuCategory || []"
          :features="mapFeatures"
          :selected-categories-ids="selectedCategoryIds"
          :style-icon-filter="poiFilters"
          :enable-filter-route-by-categories="!isModeFavorites"
          :enable-filter-route-by-features="true"
          :boundary-area="boundaryArea || settings?.polygon?.data"
        >
          <Logo
            v-if="device.smallScreen && !isModeExplorerOrFavorites"
            :main-url="mainUrl"
            :site-name="siteName"
            :logo-url="logoUrl"
            :target="target"
          />
          <aside
            v-if="device.smallScreen && isModeExplorerOrFavorites"
            :style="{
              color: '#FFF',
              backgroundColor: isModeExplorerOrFavorites ? '#3B82F6' : 'transparent',
              position: 'fixed',
              top: 0,
              left: 0,
              display: 'flex',
              width: '100%',
              padding: '1rem',
            }"
          >
            <ExplorerOrFavoritesBack v-if="isModeExplorerOrFavorites" @click="onQuitExplorerFavoriteMode" />
          </aside>
          <MenuNavbar
            v-if="device.smallScreen && !isPoiCardShown && !isModeExplorerOrFavorites"
            @explore-click="toggleExploreAroundSelectedPoi"
            @favorite-click="toggleFavorite"
            @toggle-favorite-mode="toggleFavoriteMode"
            @toggle-note-book-mode="toggleNoteBookMode"
            @zoom-click="goToSelectedFeature"
          />
        </MapFeatures>
      </div>
    </div>

    <ClientOnly>
      <PoiCard
        v-if="device.smallScreen
          && selectedFeature
          && selectedFeature.properties
          && selectedFeature.properties.metadata
          && isPoiCardShown
        "
        :poi="selectedFeature"
        :style="{
          height: '50vh',
          flexShrink: 0,
        }"
        @explore-click="toggleExploreAroundSelectedPoi(undefined)"
        @favorite-click="toggleFavorite"
        @zoom-click="goToSelectedFeature"
        @on-close="handlePoiCardClose"
      />
    </ClientOnly>

    <FavoritesOverlay
      v-if="showFavoritesOverlay"
      @discard="showFavoritesOverlay = false"
    />

    <ClientOnly>
      <div v-if="!device.smallScreen" class="tw-hidden tw-fixed tw-inset-x-0 tw-bottom-0 md:tw-flex tw-overflow-y-auto tw-h-auto md:tw-left-8 md:tw-right-16 md:tw-bottom-5 tw-pointer-events-none">
        <div class="tw-w-full tw-max-w-md" />
        <div class="tw-grow-[1]" />
        <PoiCard
          v-if="
            selectedFeature
              && selectedFeature.properties
              && selectedFeature.properties.metadata
              && isPoiCardShown
          "
          :poi="selectedFeature"
          class="tw-grow-0"
          @explore-click="toggleExploreAroundSelectedPoi(undefined)"
          @favorite-click="toggleFavorite"
          @zoom-click="goToSelectedFeature"
          @on-close="handlePoiCardClose"
        />
        <div class="tw-grow-[3]" />
      </div>
    </ClientOnly>

    <ClientOnly>
      <footer class="tw-z-20">
        <CookiesConsent />
      </footer>
    </ClientOnly>
  </div>
</template>

<style lang="css" scoped>
.headers-enter-active,
.headers-leave-active {
  transition: opacity 0.1s, transform 0.1s;
}

.headers-enter {
  opacity: 0;
  transform: translateX(10px);
}

.headers-enter-to,
.headers-leave {
  opacity: 1;
  transform: translateY(0);
}

.headers-leave-to {
  opacity: 0;
  transform: translateX(-10px);
}

.menu-navbar {
  position: absolute;
  bottom: 12vh;
  left: 50%;
  transform: translateX(-50%);
}

.right-3 {
  right: 37.5%;
}

.logo {
  opacity: 0.3;
  pointer-events: none;
}

@media (width >= 768px) {
  .logo {
    opacity: 1;
    pointer-events: all;
  }
}

@media (width < 768px) {
  .logo {
    position: absolute;
    top: 1rem;
    left: 1rem;
  }
}

.header-menu-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgb(0 0 0 / 15%) transparent;
}

.header-menu-scroll::-webkit-scrollbar {
  width: 4px;
}

.header-menu-scroll::-webkit-scrollbar-track {
  background: transparent;
}

.header-menu-scroll::-webkit-scrollbar-thumb {
  background: rgb(0 0 0 / 15%);
  border-radius: 2px;
}
</style>
