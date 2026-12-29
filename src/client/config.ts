import { useSSRContext } from 'vue'
import { defineClientConfig, useRouter, useSiteData } from 'vuepress/client'
import { escapeSsrHead, type HeadEntryLike } from '../shared/html-head.js'
import { installSynctrolHeadResolvers } from './i18n/head-resolvers.js'
import Layout from './layouts/Layout.vue'
import { installInternalLinkInterception } from './navigation/intercept-internal-links.js'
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
      const siteData = useSiteData()
      installInternalLinkInterception(router, siteData.value.base)
    }
  },
})
