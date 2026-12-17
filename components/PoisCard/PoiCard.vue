<script setup lang="ts">
import PoiCardContent from '~/components/PoisCard/PoiCardContent.vue'
import TeritorioIcon from '~/components/UI/TeritorioIcon.vue'
import UIButton from '~/components/UI/UIButton.vue'
import UIPicture from '~/components/UI/UIPicture.vue'
import type { Poi } from '~/types/local/poi'

const props = withDefaults(defineProps<{
  canClose?: boolean
  fullHeight?: boolean
  poi: Poi
  showImage?: boolean
}>(), {
  canClose: true,
  fullHeight: false,
  showImage: true,
})

const emit = defineEmits<{
  (e: 'exploreClick', poi: Poi): void
  (e: 'favoriteClick', poi: Poi): void
  (e: 'onClose'): void
  (e: 'zoomClick', poi: Poi): void
}>()

const device = useDevice()

const closeBtnStyles = reactive({
  backgroundColor: 'rgb(0 0 0 / 55%)',
  borderRadius: device.value.smallScreen ? '0 0 0 8px' : '0 0 8px 0',
  right: device.value.smallScreen ? 0 : 'unset',
  left: device.value.smallScreen ? 'unset' : 0,
})

const hasImage = computed(() => props.poi.properties.image && props.poi.properties.image.length > 0)
const logoColor = computed(() => hasImage.value ? '#AAA' : props.poi.properties.display.color_fill)
</script>

<template>
  <div
    :id="`PoiCard-${poi.properties.metadata.id}`"
    class="poiDescription tw-z-10 tw-flex tw-flex-col tw-w-full md:tw-max-w-xl tw-mx-0 tw-shadow-md tw-pointer-events-auto md:tw-flex-row md:tw-w-auto md:tw-mx-auto md:tw-rounded-xl tw-bg-white"
    :class="[
      !fullHeight && 'tw-overflow-y-auto',
      fullHeight && 'poiDescription--full-height',
    ]"
  >
    <UIButton
      v-show="canClose"
      id="close-poi-card"
      color="#ffffff"
      :style="closeBtnStyles"
      :title="$t('ui.close')"
      icon="times"
      @click="emit('onClose')"
    />
    <div
      v-if="showImage"
      class=" tw-bg-gray-100 tw-text-gray-100 tw-flex tw-relative tw-items-center tw-align-middle tw-justify-center tw-h-44 md:tw-w-48 md:tw-h-auto md:tw-max-h-full min-icon-height"
    >
      <TeritorioIcon
        v-if="poi.properties.display.icon"
        :picto="poi.properties.display.icon"
        :use-native-alignment="false"
        class="tw-text-8xl tw-align-middle tw-absolute tw-z-0"
        :color-text="logoColor"
      />
      <UIPicture
        v-if="poi.properties.image && poi.properties.image.length > 0"
        class="tw-object-cover tw-h-full tw-w-full tw-z-10"
        :src="poi.properties.image[0]"
        :alt="$t('poiCard.thumbnail')"
        sizes="320px xs:640px sm:748px md:640px"
      />
    </div>

    <PoiCardContent
      :poi="poi"
      class="tw-px-4 tw-py-5 tw-flex tw-flex-col tw-flex-grow md:tw-max-h-full tw-box-border tw-w-full md:tw-w-96"
      :class="[
        !fullHeight && 'md:tw-overflow-y-auto md:tw-h-80',
      ]"
      @explore-click="emit('exploreClick', $event)"
      @favorite-click="emit('favoriteClick', $event)"
      @zoom-click="emit('zoomClick', $event)"
    />
  </div>
</template>

<style lang="css" scoped>
.poiDescription {
  position: relative;
}

@media (width >= 768px) {
  .poiDescription {
    max-height: 320px;
  }

  .poiDescription--full-height {
    max-height: none;
  }
}

:deep(img) {
  @apply tw-object-cover tw-w-full tw-h-full;
}

#close-poi-card {
  border: 0;
  position: absolute;
  top: 0;
  z-index: 15;
}

#close-poi-card :deep(svg) {
  width: 24px;
  height: 24px;
}

.min-icon-height {
  min-height: 11rem;
}
</style>
