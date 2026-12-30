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
import { installRouteProgress } from './navigation/route-progress.js'
import './styles/index.js'

installSynctrolHeadResolvers()

export default defineClientConfig({
  layouts: {
    Layout,
    NotFound: Layout,
  },
  enhance({ router }) {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return
    }
    // Install before Vue Router's initial navigation and before its history
    // listener is registered. The navigation state machine's history listener
    // must run before Vue Router resolves a browser history target.
    installPageScrollBehavior(router)
    installRouteProgress(router, { historyMode: 'web' })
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
      const base = siteData.value.base
      const isKnownRoute = (routePath: string) => {
        if (routePath === '/404.html') return false
        return Object.hasOwn(routes.value, routePath)
      }
      const uninstall = installInternalLinkInterception(router, base, {
        isKnownRoute,
      })
      onBeforeUnmount(uninstall)
    }
  },
})
