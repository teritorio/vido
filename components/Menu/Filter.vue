<script setup lang="ts">
import copy from 'fast-copy'
import DateRange from '~/components/Filters/DateRange.vue'
import { menuStore as useMenuStore } from '~/stores/menu'
import type {
  FilterValueBoolean,
  FilterValueDate,
  FilterValueList,
  FilterValueNumberRange,
  FilterValues,
} from '~/utils/types-filters'

const props = defineProps<{
  id: number
  filtersValues: FilterValues
  global?: boolean
}>()

defineEmits<{
  (e: 'activateFilter', val: boolean): void
}>()

const { locale, t } = useI18n()
const menuStore = useMenuStore()
const filtersSafeCopy = computed(() => copy(props.filtersValues))

function applyChange(filters: FilterValues) {
  if (props.global) {
    menuStore.applyGlobalFilters({
      groupId: props.id,
      filterValues: filters,
    })
  }
  else {
    menuStore.applyFilters({
      categoryId: props.id,
      filterValues: filters,
    })
  }
}

function onBooleanFilterChange(filterIndex: number, checked: boolean) {
  const filters = filtersSafeCopy.value
  const filter = filters[filterIndex] as FilterValueBoolean
  filter.filterValue = checked
  applyChange(filters)
}

function onSelectionFilterChange(filterIndex: number, values: string[] | undefined) {
  const filters = filtersSafeCopy.value
  const filter = filters[filterIndex] as FilterValueList
  filter.filterValues = values || []
  applyChange(filters)
}

function onSelectionFilterDateChange(
  filterIndex: number,
  filterValue: FilterValueDate,
) {
  const filters = filtersSafeCopy.value
  filters[filterIndex] = filterValue
  applyChange(filters)
}

function onNumberRangeFilterChange(
  filterIndex: number,
  value: readonly [number, number],
) {
  const filters = filtersSafeCopy.value
  const filter = filters[filterIndex] as FilterValueNumberRange
  filter.filterValueMin = value[0]
  filter.filterValueMax = value[1]
  applyChange(filters)
}

function ucFirst(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

function onCheckboxesListChange(filterIndex: number, values: string[]) {
  const filters = filtersSafeCopy.value
  const filter = filters[filterIndex] as FilterValueList
  filter.filterValues = values
  applyChange(filters)
}

function normalize(str: string): string {
  return str
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
}

function filterEasy(value: string, query: string): number {
  if (value == null || query == null)
    return -1
  return normalize(value).indexOf(normalize(query))
}

function getAutocompleteItems(filter: FilterValueList): { title: string, value: string }[] {
  return filter.def.values.map(value => ({
    title: String((value.name && value.name.fr) || value.value),
    value: value.value,
  })).sort((a, b) => a.title.localeCompare(b.title, locale.value, { sensitivity: 'base' }))
}

function getNumberRangeValue(filter: FilterValueNumberRange): [number, number] {
  return [
    filter.filterValueMin ?? filter.def.min,
    filter.filterValueMax ?? filter.def.max,
  ]
}

function getNumberRangeStep(filter: FilterValueNumberRange): number {
  const range = filter.def.max - filter.def.min
  return Math.max(Math.round(range / 50), 1)
}
</script>

<template>
  <div :class="global ? 'tw-flex tw-flex-col tw-gap-4 tw-py-2' : 'tw-basis-max tw-shrink tw-flex tw-flex-col tw-gap-4 tw-flex-1 tw-p-4'">
    <template
      v-for="(filter, filterIndex) in filtersSafeCopy"
      :key="'property' in filter.def ? filter.def.property.join('.') : filterIndex"
    >
      <div v-if="filter.type === 'boolean'">
        <VCheckbox
          :model-value="filter.filterValue"
          :label="ucFirst((filter.def.name && filter.def.name.fr) || filter.def.property.join('.'))"
          color="primary"
          hide-details
          density="compact"
          @update:model-value="onBooleanFilterChange(filterIndex, $event as boolean)"
        />
      </div>
      <div v-else-if="filter.type === 'multiselection'">
        <VAutocomplete
          :model-value="filter.filterValues"
          :items="getAutocompleteItems(filter)"
          :label="ucFirst((filter.def.name && filter.def.name.fr) || filter.def.property.join('.'))"
          multiple
          chips
          closable-chips
          clearable
          hide-details="auto"
          density="compact"
          :custom-filter="filterEasy"
          :no-data-text="t('listFilter.noData')"
          @update:model-value="onSelectionFilterChange(filterIndex, $event as string[] | undefined)"
          @click="$emit('activateFilter', true)"
          @blur="$emit('activateFilter', false)"
        />
      </div>
      <div v-else-if="filter.type === 'checkboxes_list'">
        <p class="tw-mb-2 tw-text-zinc-500">
          {{ ucFirst((filter.def.name && filter.def.name.fr) || filter.def.property.join('.')) }}
        </p>
        <VChipGroup
          :model-value="filter.filterValues"
          multiple
          column
          @update:model-value="onCheckboxesListChange(filterIndex, $event as string[])"
        >
          <VChip
            v-for="value in filter.def.values"
            :key="value.value"
            :value="value.value"
            :variant="filter.filterValues.includes(value.value) ? 'flat' : 'outlined'"
            :color="filter.filterValues.includes(value.value) ? 'primary' : undefined"
            filter
          >
            {{ (value.name && value.name.fr) || value.value }}
          </VChip>
        </VChipGroup>
      </div>
      <div v-else-if="filter.type === 'date_range'">
        <DateRange
          :filter="filter"
          @change="onSelectionFilterDateChange(filterIndex, $event)"
        />
      </div>
      <div v-else-if="filter.type === 'number_range'">
        <div class="tw-mb-1 tw-text-zinc-800">
          {{ ucFirst((filter.def.name && filter.def.name.fr) || filter.def.property.join('.')) }}
        </div>
        <VRangeSlider
          :model-value="getNumberRangeValue(filter)"
          :min="filter.def.min"
          :max="filter.def.max"
          :step="getNumberRangeStep(filter)"
          thumb-label="always"
          color="primary"
          hide-details="auto"
          strict
          class="tw-mt-7"
          @update:model-value="onNumberRangeFilterChange(filterIndex, $event as readonly [number, number])"
        />
      </div>
    </template>
  </div>
</template>
