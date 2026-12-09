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

const isOpen = ref(shouldOpenByDefault.value)

// If menuItems loads asynchronously after mount, open the panel once when the config becomes
// available. { once: true } ensures the watcher self-destructs after the first trigger so that
// subsequent user interactions (closing the panel) are not overridden.
watch(shouldOpenByDefault, (newValue) => {
  if (newValue)
    isOpen.value = true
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
  <div class="tw-flex tw-flex-col">
    <div class="tw-flex tw-items-center tw-gap-2">
      <button
        type="button"
        :title="t('headerMenu.filterTitle')"
        class="tw-flex tw-items-center tw-flex-1 tw-h-12 sm:tw-h-8 tw-text-left tw-cursor-pointer tw-rounded-lg tw-outline-none focus:tw-outline-none tw-transition-colors hover:tw-bg-zinc-100"
        :class="[
          isFiltered ? 'tw-text-emerald-500' : 'tw-text-zinc-500',
        ]"
        @click="isOpen = !isOpen"
      >
        <FontAwesomeIcon
          :icon="isOpen ? 'chevron-up' : 'chevron-down'"
          class="tw-transition-transform"
          size="sm"
        />
        <FontAwesomeIcon icon="filter" size="sm" class="tw-ml-2" />
        <span class="tw-ml-2">
          {{ isFiltered ? t('headerMenu.editFilters') : t('headerMenu.filter') }}
        </span>
        <span
          v-if="activeFilterCount > 0 && !isOpen"
          class="tw-ml-2 tw-inline-flex tw-items-center tw-justify-center tw-min-w-5 tw-h-5 tw-px-1.5 tw-text-xs tw-font-medium tw-text-white tw-bg-emerald-500 tw-rounded-full"
        >
          {{ activeFilterCount }}
        </span>
      </button>

      <button
        v-if="isFiltered"
        type="button"
        :title="t('headerMenu.resetFilters')"
        class="tw-flex tw-items-center tw-justify-center tw-h-8 tw-px-3 tw-text-sm tw-text-zinc-500 tw-cursor-pointer tw-rounded-lg tw-outline-none focus:tw-outline-none tw-transition-colors hover:tw-bg-zinc-100 hover:tw-text-zinc-700"
        @click="resetAllFilters"
      >
        <FontAwesomeIcon icon="times" size="sm" class="tw-mr-1.5" />
        {{ t('headerMenu.resetFilters') }}
      </button>
    </div>

    <div v-show="isOpen" class="tw-pt-2">
      <template v-for="entry in filtersMap" :key="`collapsible-${entry.id}`">
        <FilterCompo
          :id="entry.id"
          :filters-values="entry.filtersValues"
          global
          @activate-filter="$emit('activateFilter', $event)"
        />
      </template>
    </div>

    <VDivider
      v-if="isOpen"
      class="tw-mt-2 border-opacity-100"
      role="presentation"
    />
  </div>
</template>
