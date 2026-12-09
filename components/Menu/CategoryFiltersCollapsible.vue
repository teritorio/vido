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

const { t } = useI18n()
const menuStore = useMenuStore()

const expandedPanels = ref<string[]>([])
const isOpen = computed(() => expandedPanels.value.includes('filters'))

const isFiltered = computed(() => filterValuesIsSet(props.filtersValues))

const activeFilterCount = computed(() => countActiveFilters(props.filtersValues))

function resetFilters() {
  menuStore.resetCategoryFilters(props.id)
}
</script>

<template>
  <VExpansionPanels v-model="expandedPanels" multiple rounded="lg" class="tw-mb-3">
    <VExpansionPanel value="filters" rounded="lg" class="tw-border tw-border-zinc-200 tw-bg-zinc-50">
      <VExpansionPanelTitle
        hide-actions
        class="tw-px-3 tw-min-h-10 tw-text-base"
        :class="isFiltered ? 'tw-text-emerald-500' : 'tw-text-zinc-500'"
      >
        <div class="tw-flex tw-items-center tw-flex-1">
          <FontAwesomeIcon
            :icon="isOpen ? 'chevron-up' : 'chevron-down'"
            class="tw-transition-transform"
          />
          <FontAwesomeIcon icon="filter" class="tw-ml-2" />
          <span class="tw-ml-2">
            {{ isFiltered ? t('headerMenu.editFilters') : t('headerMenu.filter') }}
          </span>
          <VBadge
            v-if="activeFilterCount > 0"
            :content="activeFilterCount"
            color="primary"
            inline
            class="tw-ml-2"
          />
        </div>
        <div
          v-if="isFiltered"
          role="button"
          :title="t('headerMenu.resetFilters')"
          class="tw-text-sm tw-text-zinc-500 hover:tw-text-zinc-700 tw-flex tw-items-center tw-cursor-pointer tw-px-2 tw-py-1 tw-rounded"
          @click.stop="resetFilters"
        >
          <FontAwesomeIcon icon="times" class="tw-mr-1.5" />
          {{ t('headerMenu.resetFilters') }}
        </div>
      </VExpansionPanelTitle>
      <VDivider />
      <VExpansionPanelText>
        <FilterCompo
          :id="id"
          :filters-values="filtersValues"
          @activate-filter="$emit('activateFilter', $event)"
        />
      </VExpansionPanelText>
    </VExpansionPanel>
  </VExpansionPanels>
</template>
