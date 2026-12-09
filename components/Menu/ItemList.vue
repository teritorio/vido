<script setup lang="ts">
import type { FontAwesomeIconProps } from '@fortawesome/vue-fontawesome'
import Category from '~/components/Menu/Category.vue'
import CategoryFiltersCollapsible from '~/components/Menu/CategoryFiltersCollapsible.vue'
import MenuGroup from '~/components/Menu/Group.vue'
import LinkItem from '~/components/Menu/Link.vue'
import type { ApiMenuItem } from '~/types/api/menu'
import type { MenuCategory, MenuGroup as MenuGroupType, MenuItem } from '~/types/local/menu'
import type { FilterValues } from '~/utils/types-filters'

const props = defineProps<{
  menuItems: MenuItem[]
  filters: Record<number, FilterValues>
  categoriesActivesCountByParent: Record<string, number>
  selectedCategoriesIds: MenuCategory['id'][]
  displayModeDefault: 'compact' | 'large'
  size: FontAwesomeIconProps['size']
}>()

const emit = defineEmits<{
  (e: 'menuGroupClick', menuItem: MenuGroupType): void
  (e: 'categoryClick', menuItemId: ApiMenuItem['id']): void
  (e: 'activateFilter', val: boolean): void
}>()

function onMenuGroupClick(menuItem: MenuGroupType) {
  emit('menuGroupClick', menuItem)
}

function onCategoryClick(menuItem: MenuItem) {
  emit('categoryClick', menuItem.id)
}

function isCategorySelected(categoryId: MenuCategory['id']) {
  return props.selectedCategoriesIds.includes(categoryId)
}

function categoryHasFilters(menuItem: MenuItem) {
  return 'category' in menuItem && (menuItem.category.filters?.length ?? 0) > 0
}
</script>

<template>
  <div class="tw-grid tw-items-start tw-grid-cols-4">
    <template v-for="menuItem in menuItems" :key="menuItem.id">
      <MenuGroup
        v-if="'menu_group' in menuItem"
        :menu-group="menuItem"
        :categories-actives-count="categoriesActivesCountByParent[menuItem.id]"
        :size="size"
        :display-mode-default="displayModeDefault"
        :class="
          (menuItem.menu_group.display_mode || displayModeDefault)
            === 'large' && ['tw-col-start-1 tw-col-span-4']
        "
        @click="onMenuGroupClick(menuItem)"
      />
      <LinkItem
        v-else-if="'link' in menuItem"
        :menu-link="menuItem"
        :size="size"
        :display-mode-default="displayModeDefault"
        :class="
          (menuItem.link.display_mode || displayModeDefault) === 'large' && [
            'tw-col-start-1 tw-col-span-4',
          ]
        "
      />
      <Category
        v-else-if="menuItem.category"
        :category="menuItem"
        :selected="isCategorySelected(menuItem.id)"
        :filters="filters[menuItem.id]"
        :size="size"
        :display-mode-default="displayModeDefault"
        :class="
          (menuItem.category.display_mode || displayModeDefault)
            === 'large' && ['tw-col-start-1 tw-col-span-4']
        "
        @click="onCategoryClick(menuItem)"
      />
      <CategoryFiltersCollapsible
        v-if="'category' in menuItem && isCategorySelected(menuItem.id) && categoryHasFilters(menuItem)"
        :id="menuItem.id"
        :filters-values="filters[menuItem.id]"
        class="tw-col-start-1 tw-col-span-4"
        @activate-filter="$emit('activateFilter', $event)"
      />
    </template>
  </div>
</template>
