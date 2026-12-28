<script setup lang="ts">
import { computed } from 'vue'
import { useSynctrol } from '../../composables/useSynctrol.js'
import type { BookCreditKey } from '../../../shared/types.js'

const CREDIT_ORDER: Array<
  [BookCreditKey, `credit${Capitalize<BookCreditKey>}`]
> = [
  ['catalogNumber', 'creditCatalogNumber'],
  ['illustrator', 'creditIllustrator'],
  ['designer', 'creditDesigner'],
  ['mastering', 'creditMastering'],
  ['mix', 'creditMix'],
  ['webDesign', 'creditWebDesign'],
  ['producer', 'creditProducer'],
  ['specialThanks', 'creditSpecialThanks'],
]

const context = useSynctrol()
const view = computed(() => {
  const current = context.variant.value?.view
  return current?.kind === 'release-detail' ? current : undefined
})
const book = computed(() => view.value?.book)
const credit = computed(() => book.value?.credit)
const copyright = computed(() => book.value?.copyright)
const releaseDate = computed(() => view.value?.date)
const rows = computed(() =>
  credit.value
    ? CREDIT_ORDER.filter(([key]) => credit.value![key] !== undefined)
    : [],
)

function values(key: BookCreditKey): string[] {
  const entry = credit.value?.[key]
  if (entry === undefined) return []
  return Array.isArray(entry) ? entry : [entry]
}
</script>

<template>
  <section
    v-if="rows.length || copyright"
    class="syn-album-section syn-album-credit"
    data-testid="album-credit"
  >
    <h2>{{ context.messages.value.credits }}</h2>
    <dl>
      <div
        v-if="releaseDate"
        class="syn-album-credit__row"
        data-testid="credit-row"
      >
        <dt>{{ context.messages.value.creditReleaseDate }}</dt>
        <dd>
          <span class="syn-album-credit__value" data-testid="credit-value">{{
            releaseDate
          }}</span>
        </dd>
      </div>
      <template v-for="[key, labelKey] in rows" :key="key">
        <div class="syn-album-credit__row" data-testid="credit-row">
          <dt>{{ context.messages.value[labelKey] }}</dt>
          <dd>
            <span
              v-for="(value, index) in values(key)"
              :key="index"
              class="syn-album-credit__value"
              data-testid="credit-value"
            >{{ value }}</span>
          </dd>
        </div>
      </template>
      <div v-if="copyright" class="syn-album-credit__row" data-testid="credit-row">
        <dt>{{ context.messages.value.creditCopyright }}</dt>
        <dd>
          <span class="syn-album-credit__value" data-testid="credit-value">{{
            copyright
          }}</span>
        </dd>
      </div>
    </dl>
  </section>
</template>
