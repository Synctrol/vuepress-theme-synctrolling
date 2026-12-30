import { onBeforeUnmount, useSSRContext } from 'vue'
import {
  defineClientConfig,
  useRouter,
  useRoutes,
  useSiteData,
} from 'vuepress/client'
import { escapeSsrHead, type HeadEntryLike } from '../shared/html-head.js'
import { installSynctrolHeadResolvers } from './i18n/head-resolvers.js'
import Layout from './layouts/Layout.vue'
import { installInternalLinkInterception } from './navigation/intercept-internal-links.js'
import { installPageScrollBehavior } from './navigation/page-transition.js'
import './styles/index.js'

installSynctrolHeadResolvers()

export default defineClientConfig({
  layouts: {
    Layout,
    NotFound: Layout,
  },
  setup() {
    if (typeof document === 'undefined') {
      const ssrContext = useSSRContext() as
        | { head?: HeadEntryLike[] }
        | undefined
      if (ssrContext !== undefined && Array.isArray(ssrContext.head)) {
        ssrContext.head = escapeSsrHead(ssrContext.head)
      }
    } else {
      const router = useRouter()
      const routes = useRoutes()
      const siteData = useSiteData()
      installPageScrollBehavior(router)
      const uninstall = installInternalLinkInterception(
        router,
        siteData.value.base,
        {
          isKnownRoute: (routePath) => {
            if (routePath === '/404.html') return false
            return Object.hasOwn(routes.value, routePath)
          },
        },
      )
      onBeforeUnmount(uninstall)
    }
  },
})
