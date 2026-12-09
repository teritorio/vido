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

const { t } = useI18n()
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

const activeFilterCount = computed(() => {
  return props.filtersMap.reduce((total, entry) => total + countActiveFilters(entry.filtersValues), 0)
})

function resetAllFilters() {
  props.filtersMap.forEach((entry) => {
    menuStore.resetGlobalFilters(entry.id)
  })
}
</script>

<template>
  <VExpansionPanels v-model="expandedPanels" flat>
    <VExpansionPanel value="filters" elevation="0" class="global-filters-panel">
      <VExpansionPanelTitle
        :title="t('headerMenu.filterTitle')"
        class="tw-px-0 tw-min-h-8"
        :class="isFiltered ? 'tw-text-emerald-500' : 'tw-text-zinc-500'"
      >
        <template #default="{ expanded }">
          <div class="tw-flex tw-items-center tw-flex-1">
            <FontAwesomeIcon
              :icon="expanded ? 'chevron-up' : 'chevron-down'"
              class="tw-transition-transform"
              size="sm"
            />
            <FontAwesomeIcon icon="filter" size="sm" class="tw-ml-2" />
            <span class="tw-ml-2">
              {{ isFiltered ? t('headerMenu.editFilters') : t('headerMenu.filter') }}
            </span>
            <VBadge
              v-if="activeFilterCount > 0 && !expanded"
              :content="activeFilterCount"
              color="primary"
              inline
              class="tw-ml-2"
            />
          </div>
        </template>
        <template #actions>
          <VBtn
            v-if="isFiltered"
            variant="text"
            size="small"
            :title="t('headerMenu.resetFilters')"
            class="tw-text-zinc-500 hover:tw-text-zinc-700"
            @click.stop="resetAllFilters"
          >
            <FontAwesomeIcon icon="times" size="sm" class="tw-mr-1.5" />
            {{ t('headerMenu.resetFilters') }}
          </VBtn>
        </template>
      </VExpansionPanelTitle>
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
  <VDivider
    v-if="isOpen"
    class="tw-mt-2 border-opacity-100"
    role="presentation"
  />
</template>
