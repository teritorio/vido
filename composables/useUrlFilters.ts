import { storeToRefs } from 'pinia'
import { menuStore as useMenuStore } from '~/stores/menu'
import type {
  FilterValue,
  FilterValueBoolean,
  FilterValueDate,
  FilterValueList,
  FilterValueNumberRange,
  FilterValues,
} from '~/utils/types-filters'
import { filterValueFactory, isSet } from '~/utils/types-filters'

/**
 * URL filter serialization format:
 * ?f=<segment>|<segment>|...
 *
 * Each segment:
 * - Category filter: c<catId>~<propPath>~<value>
 * - Global filter:   g<groupId>~<propPath>~<value>
 *
 * Where:
 * - <propPath> = dot-joined property path (e.g., "addr.city")
 * - <value> depends on filter type:
 *   - boolean: "1"
 *   - checkboxes_list/multiselection: comma-separated values
 *   - date_range: "begin,end" (ISO dates or empty)
 *   - number_range: "min,max"
 *
 * Values containing ~, |, or , are percent-encoded.
 */

export const FILTER_PARAM_KEY = 'f'
const SEGMENT_SEPARATOR = '|'
const PART_SEPARATOR = '~'
const VALUE_SEPARATOR = ','

function encodeFilterValue(value: string): string {
  // Percent-encode characters that have special meaning in our format
  return value
    .replace(/%/g, '%25')
    .replace(/~/g, '%7E')
    .replace(/\|/g, '%7C')
    .replace(/,/g, '%2C')
}

function decodeFilterValue(value: string): string {
  try {
    return decodeURIComponent(value)
  }
  catch {
    return value
  }
}

function serializeFilterValue(filter: FilterValue): string | null {
  if (!isSet(filter))
    return null

  const propPath = filter.def.property.join('.')

  switch (filter.type) {
    case 'boolean': {
      const f = filter as FilterValueBoolean
      return f.filterValue ? `${propPath}${PART_SEPARATOR}1` : null
    }
    case 'checkboxes_list':
    case 'multiselection': {
      const f = filter as FilterValueList
      if (f.filterValues.length === 0)
        return null
      const encodedValues = f.filterValues.map(v => encodeFilterValue(v)).join(VALUE_SEPARATOR)
      return `${propPath}${PART_SEPARATOR}${encodedValues}`
    }
    case 'date_range': {
      const f = filter as FilterValueDate
      const begin = f.filterValueBegin || ''
      const end = f.filterValueEnd || ''
      if (!begin && !end)
        return null
      return `${propPath}${PART_SEPARATOR}${begin}${VALUE_SEPARATOR}${end}`
    }
    case 'number_range': {
      const f = filter as FilterValueNumberRange
      // Additional guard: if both bounds are null, return null to prevent empty segments
      if (f.filterValueMin === null && f.filterValueMax === null)
        return null
      const min = f.filterValueMin ?? ''
      const max = f.filterValueMax ?? ''
      return `${propPath}${PART_SEPARATOR}${min}${VALUE_SEPARATOR}${max}`
    }
  }
}

/**
 * Serialize filter state to URL query param format.
 * Exported for use by other modules that need to build URLs with filters
 * (e.g., search store navigating to a category with a filter).
 */
export function serializeFilters(
  filters: Record<number, FilterValues>,
  globalFilters: Record<number, FilterValues>,
): string {
  const segments: string[] = []

  // Serialize category filters (sorted by catId for stable output)
  const sortedCatIds = Object.keys(filters).map(Number).sort((a, b) => a - b)
  for (const catId of sortedCatIds) {
    const categoryFilters = filters[catId]
    if (!categoryFilters)
      continue

    // Sort by property path for stable output
    const sortedFilters = [...categoryFilters].sort((a, b) =>
      a.def.property.join('.').localeCompare(b.def.property.join('.')),
    )

    for (const filter of sortedFilters) {
      const serialized = serializeFilterValue(filter)
      if (serialized)
        segments.push(`c${catId}${PART_SEPARATOR}${serialized}`)
    }
  }

  // Serialize global filters (sorted by groupId for stable output)
  const sortedGroupIds = Object.keys(globalFilters).map(Number).sort((a, b) => a - b)
  for (const groupId of sortedGroupIds) {
    const groupFilters = globalFilters[groupId]
    if (!groupFilters)
      continue

    // Sort by property path for stable output
    const sortedFilters = [...groupFilters].sort((a, b) =>
      a.def.property.join('.').localeCompare(b.def.property.join('.')),
    )

    for (const filter of sortedFilters) {
      const serialized = serializeFilterValue(filter)
      if (serialized)
        segments.push(`g${groupId}${PART_SEPARATOR}${serialized}`)
    }
  }

  return segments.join(SEGMENT_SEPARATOR)
}

interface ParsedFilterSegment {
  type: 'category' | 'global'
  id: number
  propPath: string
  rawValue: string
}

function parseFilterParam(param: string): ParsedFilterSegment[] {
  if (!param)
    return []

  const segments = param.split(SEGMENT_SEPARATOR)
  const result: ParsedFilterSegment[] = []

  for (const segment of segments) {
    if (!segment)
      continue

    const prefix = segment[0]
    if (prefix !== 'c' && prefix !== 'g')
      continue

    const parts = segment.slice(1).split(PART_SEPARATOR)
    if (parts.length < 3)
      continue

    const idStr = parts[0]
    const id = Number.parseInt(idStr, 10)
    if (Number.isNaN(id))
      continue

    const propPath = parts[1]
    const rawValue = parts.slice(2).join(PART_SEPARATOR) // Rejoin in case value contained ~

    result.push({
      type: prefix === 'c' ? 'category' : 'global',
      id,
      propPath,
      rawValue,
    })
  }

  return result
}

function applyParsedValueToFilter(filter: FilterValue, rawValue: string): boolean {
  switch (filter.type) {
    case 'boolean': {
      const f = filter as FilterValueBoolean
      if (rawValue === '1') {
        f.filterValue = true
        return true
      }
      return false
    }
    case 'checkboxes_list':
    case 'multiselection': {
      const f = filter as FilterValueList
      const values = rawValue.split(VALUE_SEPARATOR).map(v => decodeFilterValue(v)).filter(Boolean)
      // Validate that values exist in the filter definition
      const validValues = f.def.values.map(v => v.value)
      const filteredValues = values.filter(v => validValues.includes(v))
      if (filteredValues.length > 0) {
        f.filterValues = filteredValues
        return true
      }
      return false
    }
    case 'date_range': {
      const f = filter as FilterValueDate
      const [begin, end] = rawValue.split(VALUE_SEPARATOR)
      // Validate date format (YYYY-MM-DD)
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/
      const validBegin = begin && dateRegex.test(begin) ? begin : null
      const validEnd = end && dateRegex.test(end) ? end : null
      if (validBegin || validEnd) {
        f.filterValueBegin = validBegin
        f.filterValueEnd = validEnd
        return true
      }
      return false
    }
    case 'number_range': {
      const f = filter as FilterValueNumberRange
      const [minStr, maxStr] = rawValue.split(VALUE_SEPARATOR)
      const min = minStr ? Number.parseFloat(minStr) : null
      const max = maxStr ? Number.parseFloat(maxStr) : null
      if ((min !== null && !Number.isNaN(min)) || (max !== null && !Number.isNaN(max))) {
        f.filterValueMin = min !== null && !Number.isNaN(min) ? min : null
        f.filterValueMax = max !== null && !Number.isNaN(max) ? max : null
        return true
      }
      return false
    }
  }
}

export function useUrlFilters() {
  const menuStore = useMenuStore()
  const { filters, globalFilters, menuItems } = storeToRefs(menuStore)
  const route = useRoute()
  const router = useRouter()

  const hasActiveFilters = computed(() => {
    // Check category filters
    for (const catId in filters.value) {
      const categoryFilters = filters.value[catId]
      if (categoryFilters && categoryFilters.some(f => isSet(f)))
        return true
    }
    // Check global filters
    for (const groupId in globalFilters.value) {
      const groupFilters = globalFilters.value[groupId]
      if (groupFilters && groupFilters.some(f => isSet(f)))
        return true
    }
    return false
  })

  /**
   * Sync current filter state to URL query params.
   * - First filter activation (no ?f → has ?f): router.push — adds a history entry so
   *   Back returns to the unfiltered category page.
   * - Filter change while already filtered: router.replace — avoids polluting history.
   * - Reset (has ?f → no ?f): router.replace.
   * Guards against spurious calls when the serialized state matches the current URL param.
   */
  function syncToUrl() {
    const serialized = serializeFilters(filters.value, globalFilters.value)
    const currentF = (route.query[FILTER_PARAM_KEY] as string | undefined) ?? ''

    // Skip if nothing changed — prevents infinite loop with the route watcher
    if (serialized === currentF)
      return

    const newQuery = { ...route.query }
    if (serialized) {
      newQuery[FILTER_PARAM_KEY] = serialized
    }
    else {
      delete newQuery[FILTER_PARAM_KEY]
    }

    // Push only when adding filters for the first time so Back returns to the
    // unfiltered page. All subsequent changes (modify / reset) use replace.
    // Always pass path: route.path explicitly — without it Vue Router regenerates
    // the path from the route definition and may drop the trailing slash, turning
    // /12100/ into /12100 which Nuxt then interprets as a POI ID instead of a
    // category ID.
    const wasFiltered = !!currentF
    if (!wasFiltered && serialized) {
      router.push({ path: route.path, query: newQuery })
    }
    else {
      router.replace({ path: route.path, query: newQuery })
    }
  }

  /**
   * Reset all active filters to their default (unset) state.
   * Used when navigating back to a URL without the `f` param.
   */
  function resetAllFilters() {
    for (const catIdStr in filters.value) {
      const catId = Number(catIdStr)
      const categoryFilters = filters.value[catId]
      if (!categoryFilters)
        continue
      const reset = categoryFilters.map(f => filterValueFactory(f.def))
      menuStore.applyFilters({ categoryId: catId, filterValues: reset })
    }

    for (const groupIdStr in globalFilters.value) {
      const groupId = Number(groupIdStr)
      const groupFilters = globalFilters.value[groupId]
      if (!groupFilters)
        continue
      const reset = groupFilters.map(f => filterValueFactory(f.def))
      menuStore.applyGlobalFilters({ groupId, filterValues: reset })
    }
  }

  /**
   * Restore filter state from URL query params
   * Should be called after menuItems are loaded
   */
  function restoreFromUrl() {
    const param = route.query[FILTER_PARAM_KEY]
    if (!param || typeof param !== 'string')
      return

    if (!menuItems.value)
      return

    const parsed = parseFilterParam(param)
    if (parsed.length === 0)
      return

    // Group by category/global and id
    const categoryUpdates: Record<number, ParsedFilterSegment[]> = {}
    const globalUpdates: Record<number, ParsedFilterSegment[]> = {}

    for (const segment of parsed) {
      if (segment.type === 'category') {
        if (!categoryUpdates[segment.id])
          categoryUpdates[segment.id] = []
        categoryUpdates[segment.id].push(segment)
      }
      else {
        if (!globalUpdates[segment.id])
          globalUpdates[segment.id] = []
        globalUpdates[segment.id].push(segment)
      }
    }

    // Apply category filter updates
    for (const catIdStr in categoryUpdates) {
      const catId = Number(catIdStr)
      const currentFilters = filters.value[catId]
      if (!currentFilters)
        continue // Unknown category, silently ignore

      const updates = categoryUpdates[catId]

      // Create fresh filter objects from their definitions — do NOT mutate in-place.
      // applyFilters uses deepEqual(copy(current), incoming) to decide whether to
      // replace filters.value and recompute feature visibility. If we mutate the
      // existing objects before calling applyFilters, copy() captures the mutation
      // and deepEqual returns true → no-op. Fresh objects start from the default
      // state so the comparison reliably detects changes.
      const freshFilters = currentFilters.map(f => filterValueFactory(f.def))
      let hasChanges = false

      for (const update of updates) {
        const filter = freshFilters.find(f => f.def.property.join('.') === update.propPath)
        if (!filter)
          continue // Unknown filter property, silently ignore

        if (applyParsedValueToFilter(filter, update.rawValue))
          hasChanges = true
      }

      if (hasChanges) {
        menuStore.applyFilters({
          categoryId: catId,
          filterValues: freshFilters,
        })
      }
    }

    // Apply global filter updates
    for (const groupIdStr in globalUpdates) {
      const groupId = Number(groupIdStr)
      const currentGroupFilters = globalFilters.value[groupId]
      if (!currentGroupFilters)
        continue // Unknown group, silently ignore

      const updates = globalUpdates[groupId]

      // Same rationale as above — fresh objects to avoid deepEqual no-op
      const freshFilters = currentGroupFilters.map(f => filterValueFactory(f.def))
      let hasChanges = false

      for (const update of updates) {
        const filter = freshFilters.find(f => f.def.property.join('.') === update.propPath)
        if (!filter)
          continue // Unknown filter property, silently ignore

        if (applyParsedValueToFilter(filter, update.rawValue))
          hasChanges = true
      }

      if (hasChanges) {
        menuStore.applyGlobalFilters({
          groupId,
          filterValues: freshFilters,
        })
      }
    }
  }

  /**
   * Build a canonical URL by stripping filter-related and ephemeral params
   */
  function getCanonicalUrl(baseUrl: string): string {
    const url = new URL(baseUrl)
    const paramsToStrip = [FILTER_PARAM_KEY, 'clipingPolygonSlug', 'boundary', 'showEmbeddedUi', 'menuItemIds']
    for (const param of paramsToStrip) {
      url.searchParams.delete(param)
    }
    return url.toString()
  }

  /**
   * Watch filter changes and sync to URL.
   * Also watches route.query.f to handle browser Back/Forward navigation:
   * - param present → restore filters from URL
   * - param absent  → reset all filters to default
   */
  function watchFilters() {
    watch(
      [filters, globalFilters],
      () => { syncToUrl() },
      { deep: true },
    )

    watch(
      () => route.query[FILTER_PARAM_KEY],
      (newF) => {
        if (newF) {
          restoreFromUrl()
        }
        else {
          resetAllFilters()
        }
      },
    )
  }

  return {
    hasActiveFilters,
    syncToUrl,
    restoreFromUrl,
    getCanonicalUrl,
    watchFilters,
  }
}
