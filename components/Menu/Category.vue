<script setup lang="ts">
import type { FontAwesomeIconProps } from '@fortawesome/vue-fontawesome'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'
import Item from '~/components/Menu/Item.vue'
import type { ApiMenuItem } from '~/types/api/menu'
import type { MenuCategory } from '~/types/local/menu'

const props = defineProps<{
  category: MenuCategory
  selected: boolean
  size: FontAwesomeIconProps['size']
  displayModeDefault: 'compact' | 'large'
}>()

const emit = defineEmits<{
  (e: 'click', category_id: ApiMenuItem['id']): true
}>()

const { $tracking } = useNuxtApp()
const { colorFill, colorText } = useContrastedColors(props.category.category.color_fill)

const menuItemProps = computed(() => {
  return {
    id: `MenuItem-${props.category.id}`,
    href: `/${props.category.id}`,
    displayMode: props.category.category.display_mode || props.displayModeDefault,
    colorFill: colorFill.value,
    colorText: colorText.value,
    icon: props.category.category.icon,
    size: props.size,
    name: props.category.category.name,
  }
})

function onClick() {
  $tracking({
    type: 'category_event',
    event: 'enable',
    categoryId: props.category.id,
    title: props.category.category.name.fr || '',
  })

  emit('click', props.category.id)
}
</script>

<template>
  <Item
    v-bind="menuItemProps"
    badge-class="tw-bg-white tw-text-zinc-700 tw-rounded-full tw-border-solid tw-border-2 tw-border-white"
    @click.prevent="onClick"
  >
    <template v-if="category.category.display_mode === 'compact'" #badge>
      <FontAwesomeIcon
        v-if="!selected"
        class="tw-text-zinc-300"
        :icon="['far', 'circle']"
        :size="size"
      />
      <FontAwesomeIcon
        v-else
        class="tw-text-emerald-500"
        icon="check-circle"
        :size="size"
      />
    </template>

    <template #end-line-large>
      <FontAwesomeIcon
        v-if="!selected"
        class="tw-text-zinc-300"
        :icon="['far', 'circle']"
        :size="size"
      />
      <FontAwesomeIcon
        v-else
        class="tw-text-emerald-500"
        icon="check-circle"
        :size="size"
      />
    </template>
  </Item>
</template>
