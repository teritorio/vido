import { storeToRefs } from 'pinia'
import { regexForCategoryIds } from '~/composables/useIdsResolver'
import { menuStore as useMenuStore } from '~/stores/menu'

/**
 * Composable for parsing category IDs and POI ID from route params.
 * Shared between index.vue and embedded.vue.
 *
 * @param poiRouteName - The route name indicating a POI (not a category) when p1 has no trailing slash.
 *                       e.g., 'index-p1' for the main page, 'embedded-p1' for the embedded page.
 */
export function useCategoryRoute(poiRouteName: string) {
  const route = useRoute()
  const menuStore = useMenuStore()
  const { apiMenuCategory } = storeToRefs(menuStore)

  const poiId = ref<string>()

  /**
   * Parses category IDs from route params (p1).
   * Returns parsed category IDs or selected_by_default categories if no p1 param.
   * Updates poiId if p1 represents a single POI instead of a category.
   * Throws a 400 error if p1 is present but does not match a valid category ID format.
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
    if (parsedCategoryIds.length === 1 && route.name === poiRouteName && !route.path.endsWith('/')) {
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

  return { poiId, parseCategoryIdsFromRoute }
}
