import { defineStore, storeToRefs } from 'pinia'
import { debounce } from 'lodash'
import copy from 'fast-copy'
import { FILTER_PARAM_KEY, serializeFilters } from '~/composables/useUrlFilters'
import { menuStore as useMenuStore } from '~/stores/menu'
import type { MenuItem } from '~/types/local/menu'
import { getPoiById } from '~/lib/apiPois'
import type { ApiPoi } from '~/types/api/poi'
import type { ApiAddrSearchResult, ApiMenuItemSearchResult, ApiPoisSearchResult, ApiSearchResult, SearchResult } from '~/lib/apiSearch'
import { mapStore as useMapStore } from '~/stores/map'
import type { Poi } from '~/types/local/poi'

export const useSearchStore = defineStore('search', () => {
  const { apiAddr, apiSearch } = useRuntimeConfig().public
  const { $tracking } = useNuxtApp()
  const apiEndpoint = useState<string>('api-endpoint')
  const menuStore = useMenuStore()
  const { filters, globalFilters, apiMenuCategory } = storeToRefs(menuStore)
  const router = useRouter()
  const { center } = storeToRefs(useMapStore())
  const firstVisitCookie = useCookie('first-visit', { default: () => true })
  const projectSlug = useState<string>('project')
  const themeSlug = useState<string>('theme')
  const poiCompo = usePoi()

  const isActive = ref(false)
  const searchText = ref('')
  const searchResultId = ref(0)
  const searchQueryId = ref(0)
  const searchSelectedFeature = ref<Poi | null>(null)

  const searchMenuItemsResults = ref<ApiSearchResult<ApiMenuItemSearchResult> | null>(null)
  const searchPoisResults = ref<ApiSearchResult<ApiPoisSearchResult> | null>(null)
  const searchAddressesResults = ref<ApiSearchResult<ApiAddrSearchResult> | null>(null)
  const searchCartocodeResult = ref<ApiPoi | null>(null)

  const isLoading = computed(() => {
    return searchResultId.value !== searchQueryId.value
  })

  const menuItemsToIcons = computed(() => {
    const resources: Record<MenuItem['id'], string> = {}
    Object.values(apiMenuCategory.value || {}).forEach((sc) => {
      resources[sc.id] = sc.category.icon
    })
    return resources
  })

  const itemsCartocode = computed(() => {
    const v = searchCartocodeResult.value

    if (v) {
      const catId = v?.properties.metadata.category_ids?.[0]

      if (!catId)
        throw createError(`Category ID not found for feature ${v.properties.metadata.id}.`)

      const category = menuStore.getCurrentCategory(catId)

      if (!category)
        throw createError(`Category ${catId} not found.`)

      const poi = poiCompo.formatPoi(v, category)

      const { featureName } = useFeature(toRef(poi), { type: 'popup' })

      if (featureName.value) {
        return [{
          id: poi.properties.metadata.id,
          label: featureName.value,
        }]
      }
    }

    return []
  })

  const itemsMenuItems = computed(() => {
    return (
      searchMenuItemsResults.value?.features?.map(v => ({
        id: v.properties.id,
        label: v.properties.label,
        icon: menuItemsToIcons.value[v.properties.id],
        filter_property: v.properties.filter_property,
        filter_value: v.properties.filter_value,
      })) || []
    )
  })

  const itemsPois = computed(() => {
    return (
      searchPoisResults.value?.features?.map(v => ({
        id: v.properties.id,
        label: v.properties.label,
        icon: v.properties.icon,
        small: v.properties.city,
      })) || []
    )
  })

  const itemsAddresses = computed(() => {
    return (
      searchAddressesResults.value?.features?.map(v => ({
        id: v.properties.id,
        label: v.properties.label,
        icon: v.properties.type === 'municipality' ? 'city' : 'map-marker-alt',
      })) || []
    )
  })

  const resultsCount = computed(() => {
    return (
      itemsCartocode.value.length
      + itemsMenuItems.value.length
      + itemsPois.value.length
      + itemsAddresses.value.length
    )
  })

  function setFirstVisit() {
    firstVisitCookie.value = false
  }

  function reset() {
    searchMenuItemsResults.value = null
    searchPoisResults.value = null
    searchAddressesResults.value = null
    searchCartocodeResult.value = null
    searchText.value = ''
  }

  function openSearch() {
    isActive.value = true
  }

  function closeSearch() {
    isActive.value = false
    reset()
  }

  function submit(value: string): void {
    searchText.value = value

    if (!value || !value.trim().length) {
      searchQueryId.value += 1
      searchResultId.value = searchQueryId.value
      searchMenuItemsResults.value = null
      searchPoisResults.value = null
      searchAddressesResults.value = null
      searchCartocodeResult.value = null
      return
    }

    // Launch search if not already loading + search text length >= 3
    if (!isLoading.value && searchText.value.trim().length >= 3)
      performSearch()
  }

  function onCartocodeClick(searchResult: SearchResult) {
    const cartocodeId = searchCartocodeResult.value?.properties.metadata?.id
    if (cartocodeId === searchResult.id)
      onPoiClick(searchResult)
  }

  function onCategoryClick(category: SearchResult) {
    if (searchMenuItemsResults.value) {
      const filter = searchMenuItemsResults.value.features.find(
        a =>
          a.properties.filter_property === category.filter_property
          && a.properties.filter_value === category.filter_value
          && a.properties.id === category.id,
      )

      if (filter?.properties) {
        const newFilter = filter.properties
        let hasFilterApplied = false

        if (newFilter.filter_property) {
          const newFilters = copy(filters.value[newFilter.id] ?? [])
          const filter = newFilters.find(
            (filter: FilterValue) =>
              (filter.type === 'boolean'
              || filter.type === 'multiselection'
              || filter.type === 'checkboxes_list')
              && filter.def.property.join('.') === newFilter.filter_property,
          )
          if (filter) {
            switch (filter?.type) {
              case 'boolean':
                if (newFilter.filter_value === true)
                  filter.filterValue = newFilter.filter_value

                break
              case 'multiselection':
              case 'checkboxes_list':
                filter.filterValues = [newFilter.filter_value as string]
                break
            }

            menuStore.applyFilters({
              categoryId: newFilter.id,
              filterValues: newFilters,
            })
            hasFilterApplied = true
          }
        }

        // Navigate directly to the category URL with the filter param included.
        // This avoids a race condition where the selectedCategoryIds watcher
        // in Home.vue would navigate before the filter sync watcher runs.
        // The route params watcher in index.vue will update selectedCategoryIds
        // in the store when the navigation completes.
        const currentQuery = router.currentRoute.value.query
        const newQuery = { ...currentQuery }

        if (hasFilterApplied) {
          // Serialize filters after applying them to get the updated filter state
          const serialized = serializeFilters(filters.value, globalFilters.value)
          if (serialized) {
            newQuery[FILTER_PARAM_KEY] = serialized
          }
        }

        router.push({
          path: `/${newFilter.id}/`,
          query: newQuery,
          hash: router.currentRoute.value.hash,
        })

        reset()
      }
    }
  }

  async function onPoiClick(searchResult: SearchResult) {
    const poi = await getPoiById(apiEndpoint.value, searchResult.id)
    const catId = poi.properties.metadata.category_ids?.[0]

    if (!catId)
      throw createError(`Category ID not found for feature ${poi.properties.metadata.id}.`)

    const category = menuStore.getCurrentCategory(catId)

    if (!category)
      throw createError(`Category ${catId} not found.`)

    searchSelectedFeature.value = poiCompo.formatPoi(poi, category)
    reset()
  }

  function onAddressClick(searchResult: SearchResult) {
    const feature = (searchAddressesResults.value?.features || []).find(
      a => a.properties.id === searchResult.id,
    )
    if (feature) {
      const f = formatApiAddressToFeature(feature, true)
      searchSelectedFeature.value = f
    }
    reset()
  }

  const trackSearchQuery = debounce((query: string) => {
    $tracking({ type: 'search_query', query })
  }, 3000)

  async function performSearch() {
    if (!searchText.value.trim())
      return

    trackSearchQuery.cancel()
    trackSearchQuery(searchText.value)

    searchQueryId.value += 1
    const currentSearchQueryId = searchQueryId.value
    const projectTheme = `project_theme=${projectSlug.value}-${themeSlug.value}`
    const searchValue = searchText.value.trim()
    if (searchValue.length === 2) {
      const cartocode = searchText.value
      getPoiById(apiEndpoint.value, `cartocode:${cartocode}`)
        .then((poi) => {
          if (currentSearchQueryId > searchResultId.value) {
            searchResultId.value = currentSearchQueryId
            searchMenuItemsResults.value = null
            searchPoisResults.value = null
            searchAddressesResults.value = null
            searchCartocodeResult.value = poi
          }
        })
        .catch(() => {
          // Deals with 404 and error from API
          if (currentSearchQueryId > searchResultId.value) {
            searchResultId.value = currentSearchQueryId
            searchMenuItemsResults.value = null
            searchPoisResults.value = null
            searchAddressesResults.value = null
            searchCartocodeResult.value = null
          }
        })
    }
    else if (searchValue.length > 2) {
      const query = `q=${searchText.value}&lon=${center.value.lng}&lat=${center.value.lat}`
      const MenuItemsFetch: Promise<ApiSearchResult<ApiMenuItemSearchResult>> = fetch(`${apiSearch}?${projectTheme}&type=menu_item&${query}`)
        .then(data => (data.ok ? data.json() : null))

      const poisFetch: Promise<ApiSearchResult<ApiPoisSearchResult>> = fetch(`${apiSearch}?${projectTheme}&type=poi&${query}&limit=10`)
        .then(data => (data.ok ? data.json() : null))

      const addressesFetch: Promise<ApiSearchResult<ApiAddrSearchResult>> = fetch(`${apiAddr}/search?${query}`)
        .then(data => data.ok ? data.json() : null)

      Promise.all([MenuItemsFetch, poisFetch, addressesFetch])
        .then(
          ([
            menuItems,
            pois,
            addresses,
          ]) => {
            if (currentSearchQueryId > searchResultId.value) {
              searchResultId.value = currentSearchQueryId
              searchMenuItemsResults.value = menuItems
              searchPoisResults.value = pois
              searchAddressesResults.value = addresses
              searchCartocodeResult.value = null
            }
          },
        )
        .catch(() => {
          // Deals with error from API
          if (currentSearchQueryId > searchResultId.value) {
            searchResultId.value = currentSearchQueryId
            searchMenuItemsResults.value = null
            searchPoisResults.value = null
            searchAddressesResults.value = null
            searchCartocodeResult.value = null
          }
        })
    }
  }

  const search = debounce(performSearch, 300)
  function dispose() {
    search.cancel()
    trackSearchQuery.cancel()
  }

  return {
    searchText,
    isLoading,
    isActive,
    itemsCartocode,
    itemsMenuItems,
    itemsPois,
    itemsAddresses,
    searchSelectedFeature,
    resultsCount,
    firstVisitCookie,
    setFirstVisit,
    onCartocodeClick,
    onCategoryClick,
    onPoiClick,
    onAddressClick,
    reset,
    submit,
    dispose,
    openSearch,
    closeSearch,
  }
})
