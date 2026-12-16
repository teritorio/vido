<script setup lang="ts">
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import FilterCompo from '~/components/Menu/Filter.vue'
import { menuStore as useMenuStore } from '~/stores/menu'
import type { FilterValues } from '~/utils/types-filters'
import { countActiveFilters, filterValuesIsSet } from '~/utils/types-filters'

const props = defineProps<{
  filtersMap: { id: number, filtersValues: FilterValues }[]
}>()

defineEmits<{
  (e: 'activateFilter', val: boolean): void
}>()

const { t, locale } = useI18n()
const menuStore = useMenuStore()

const shouldOpenByDefault = computed(() => {
  return props.filtersMap.some((entry) => {
    const menuGroup = menuStore.getMenuGroup(entry.id)
    return menuGroup?.menu_group.filter_panel?.open_by_default === true
  })
})

// VExpansionPanels uses an array of panel values for v-model
// Using 'filters' as the panel value
const expandedPanels = ref<string[]>(shouldOpenByDefault.value ? ['filters'] : [])

const isOpen = computed(() => expandedPanels.value.includes('filters'))

// If menuItems loads asynchronously after mount, open the panel once when the config becomes
// available. { once: true } ensures the watcher self-destructs after the first trigger so that
// subsequent user interactions (closing the panel) are not overridden.
watch(shouldOpenByDefault, (newValue) => {
  if (newValue && !expandedPanels.value.includes('filters'))
    expandedPanels.value = ['filters']
}, { once: true })

const isFiltered = computed(() => {
  return props.filtersMap.some(entry => filterValuesIsSet(entry.filtersValues))
})

const hasSelectedCategories = computed(() => menuStore.selectedCategoryIds.length > 0)

const activeFilterCount = computed(() => {
  return props.filtersMap.reduce((total, entry) => total + countActiveFilters(entry.filtersValues), 0)
})

const filtersLabel = computed(() => {
  for (const entry of props.filtersMap) {
    const filtersLabelMap = menuStore.getMenuGroup(entry.id)?.menu_group.filters_label
    if (filtersLabelMap) {
      const lang = locale.value.substring(0, 2)
      const label = filtersLabelMap[lang as keyof typeof filtersLabelMap]
        ?? Object.values(filtersLabelMap).find(v => !!v)
      if (label)
        return label
    }
  }
  return undefined
})

const headerLabel = computed(() => {
  return filtersLabel.value ?? (isFiltered.value ? t('headerMenu.editFilters') : t('headerMenu.filter'))
})

function resetAllFilters() {
  props.filtersMap.forEach((entry) => {
    menuStore.resetGlobalFilters(entry.id)
  })
}
</script>

<template>
  <VExpansionPanels v-model="expandedPanels" multiple rounded="lg" class="tw-mb-3">
    <VExpansionPanel value="filters" rounded="lg" elevation="0" class="global-filters-panel tw-bg-zinc-100">
      <div
        class="tw-flex tw-items-center tw-justify-between tw-px-3 tw-min-h-10 tw-text-base tw-cursor-pointer"
        :class="isFiltered ? 'tw-text-emerald-700' : 'tw-text-zinc-700'"
        @click="expandedPanels = isOpen ? [] : ['filters']"
      >
        <div class="tw-flex tw-items-center tw-flex-1">
          <FontAwesomeIcon
            :icon="isOpen ? 'chevron-up' : 'chevron-down'"
            class="tw-transition-transform"
          />
          <FontAwesomeIcon icon="filter" class="tw-ml-2" />
          <span class="tw-ml-2">
            {{ headerLabel }}
          </span>
          <VBadge
            v-if="activeFilterCount > 0"
            :content="activeFilterCount"
            color="primary"
            inline
            class="tw-ml-2"
          />
          <VTooltip v-if="!hasSelectedCategories" :text="t('headerMenu.filterNoCategorySelected')" location="bottom">
            <template #activator="{ props: tooltipProps }">
              <FontAwesomeIcon
                v-bind="tooltipProps"
                icon="triangle-exclamation"
                class="tw-ml-2 tw-text-amber-500"
              />
            </template>
          </VTooltip>
        </div>
        <div
          v-if="isFiltered"
          role="button"
          tabindex="0"
          :title="t('headerMenu.resetFilters')"
          class="tw-text-sm tw-text-zinc-500 hover:tw-text-zinc-700 tw-flex tw-items-center tw-cursor-pointer tw-px-2 tw-py-1 tw-rounded"
          @click.stop="resetAllFilters"
          @keydown.enter.stop="resetAllFilters"
          @keydown.space.stop.prevent="resetAllFilters"
        >
          <FontAwesomeIcon icon="times" class="tw-mr-1.5" />
          {{ t('headerMenu.resetFilters') }}
        </div>
      </div>
      <VDivider />
      <VExpansionPanelText>
        <template v-for="entry in filtersMap" :key="`collapsible-${entry.id}`">
          <FilterCompo
            :id="entry.id"
            :filters-values="entry.filtersValues"
            global
            @activate-filter="$emit('activateFilter', $event)"
          />
        </template>
      </VExpansionPanelText>
    </VExpansionPanel>
  </VExpansionPanels>
</template>
