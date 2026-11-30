<script setup lang="ts">
const props = defineProps<{
  start?: string
  end?: string
}>()

const { t, d } = useI18n()
</script>

<template>
  <div>
    <slot />
    <span>
      <template v-if="props.start && props.end && props.start === props.end">
        {{
          t('dateRange.on', {
            on: d(new Date(props.start)),
          })
        }}
      </template>
      <template v-else-if="props.start && props.end">
        {{
          t('dateRange.from_to', {
            from: d(new Date(props.start)),
            to: d(new Date(props.end)),
          })
        }}
      </template>
      <template v-else-if="props.start">
        {{ t('dateRange.from', { from: d(new Date(props.start)) }) }}
      </template>
      <template v-else-if="props.end">
        {{ t('dateRange.to', { to: d(new Date(props.end)) }) }}
      </template>
    </span>
  </div>
</template>
