import { defineStore } from 'pinia'
import type { MenuItem } from '~/types/local/menu'

export const useNavigationStore = defineStore('navigation', () => {
  const navigationStack = ref<MenuItem[]>([])

  const currentParent = computed(() => navigationStack.value[navigationStack.value.length - 1])
  const isRootMenu = computed(() => navigationStack.value.length === 0)

  function goBack() {
    navigationStack.value.pop()
  }

  function navigateTo(item: MenuItem) {
    const hasItemIndex = navigationStack.value.findIndex(i => i.id === item.id)
    if (hasItemIndex > -1) {
      navigationStack.value.splice(hasItemIndex + 1)
    }
    else {
      navigationStack.value.push(item)
    }
  }

  function resetNavigation() {
    navigationStack.value = []
  }

  return {
    navigationStack,
    currentParent,
    isRootMenu,
    goBack,
    navigateTo,
    resetNavigation,
  }
})
