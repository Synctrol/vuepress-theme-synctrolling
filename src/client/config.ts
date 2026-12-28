import { defineClientConfig, useRouter, useSiteData } from 'vuepress/client'
import Layout from './layouts/Layout.vue'
import { installInternalLinkInterception } from './navigation/intercept-internal-links.js'
import './styles/index.js'

export default defineClientConfig({
  layouts: {
    Layout,
    NotFound: Layout,
  },
  setup() {
    if (typeof document !== 'undefined') {
      const router = useRouter()
      const siteData = useSiteData()
      installInternalLinkInterception(router, siteData.value.base)
    }
  },
})
