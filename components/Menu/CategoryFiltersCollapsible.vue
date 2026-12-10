<script setup lang="ts">
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import FilterCompo from '~/components/Menu/Filter.vue'
import { menuStore as useMenuStore } from '~/stores/menu'
import type { FilterValues } from '~/utils/types-filters'
import { countActiveFilters, filterValuesIsSet } from '~/utils/types-filters'

const props = defineProps<{
  id: number
  filtersValues: FilterValues
}>()

defineEmits<{
  (e: 'activateFilter', val: boolean): void
}>()

const { t, locale } = useI18n()
const menuStore = useMenuStore()

const expandedPanels = ref<string[]>([])
const isOpen = computed(() => expandedPanels.value.includes('filters'))

const isFiltered = computed(() => filterValuesIsSet(props.filtersValues))

const activeFilterCount = computed(() => countActiveFilters(props.filtersValues))

const filtersLabel = computed(() => {
  const menuItem = menuStore.menuItems?.[props.id]
  if (menuItem && 'category' in menuItem) {
    const filtersLabelMap = menuItem.category.filters_label
    if (filtersLabelMap) {
      const lang = locale.value.substring(0, 2)
      return filtersLabelMap[lang as keyof typeof filtersLabelMap]
        ?? Object.values(filtersLabelMap).find(v => !!v)
    }
  }
  return undefined
})

const headerLabel = computed(() => {
  return filtersLabel.value ?? (isFiltered.value ? t('headerMenu.editFilters') : t('headerMenu.filter'))
})

function resetFilters() {
  menuStore.resetCategoryFilters(props.id)
}
</script>

<template>
  <div class="tw-border-l-2 tw-border-zinc-300 tw-pl-3 tw-mb-2">
    <div
      class="tw-flex tw-items-center tw-justify-between tw-py-1 tw-cursor-pointer tw-text-sm"
      :class="isFiltered ? 'tw-text-emerald-500' : 'tw-text-zinc-400'"
      @click="expandedPanels = isOpen ? [] : ['filters']"
    >
      <div class="tw-flex tw-items-center tw-gap-1.5">
        <FontAwesomeIcon :icon="isOpen ? 'chevron-up' : 'chevron-down'" size="xs" />
        <FontAwesomeIcon icon="filter" size="xs" />
        <span>{{ headerLabel }}</span>
        <VBadge
          v-if="activeFilterCount > 0"
          :content="activeFilterCount"
          color="primary"
          inline
        />
      </div>
      <div
        v-if="isFiltered"
        role="button"
        tabindex="0"
        :title="t('headerMenu.resetFilters')"
        class="tw-text-xs tw-text-zinc-400 hover:tw-text-zinc-600 tw-flex tw-items-center tw-gap-1 tw-px-1"
        @click.stop="resetFilters"
        @keydown.enter.stop="resetFilters"
        @keydown.space.stop.prevent="resetFilters"
      >
        <FontAwesomeIcon icon="times" size="xs" />
        {{ t('headerMenu.resetFilters') }}
      </div>
    </div>
    <div v-if="isOpen" class="tw-pt-1">
      <FilterCompo
        :id="id"
        :filters-values="filtersValues"
        @activate-filter="$emit('activateFilter', $event)"
      />
    </div>
  </div>
</template>
