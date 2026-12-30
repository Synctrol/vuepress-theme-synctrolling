import { nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import RouteLoader from '../../../src/client/components/RouteLoader.vue'
import {
  clearRouteClickOrigin,
  rememberRouteClickOrigin,
} from '../../../src/client/navigation/route-click-origin'
import {
  resetRouteProgress,
  routeProgress,
} from '../../../src/client/navigation/route-progress'
import { makeContext, provideContext } from '../helpers/context'

const defaultViewportWidth = window.innerWidth
const defaultViewportHeight = window.innerHeight

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: width,
  })
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: height,
  })
}

afterEach(() => {
  resetRouteProgress()
  clearRouteClickOrigin()
  vi.useRealTimers()
  setViewport(defaultViewportWidth, defaultViewportHeight)
})

describe('RouteLoader', () => {
  it('renders a spinning ring while loading and fades it after success', async () => {
    routeProgress.phase = 'loading'
    routeProgress.navigationId = 1
    const wrapper = mount(RouteLoader, provideContext(makeContext()))

    expect(wrapper.find('.syn-route-loader').exists()).toBe(true)
    expect(wrapper.find('.syn-route-loader').classes()).toContain('is-loading')
    expect(wrapper.find('.syn-route-loader').attributes('aria-hidden')).toBe(
      'true',
    )
    const ringElement = wrapper.find('.syn-route-loader')
      .element as HTMLElement
    expect(ringElement.style.left).toBe('16px')
    expect(ringElement.style.top).toBe('16px')
    expect(wrapper.find('.syn-route-loader__ring').exists()).toBe(true)
    expect(wrapper.find('.syn-route-loader__track').exists()).toBe(true)
    expect(wrapper.find('.syn-route-loader__arc').exists()).toBe(true)
    expect(
      wrapper.find('.syn-route-loader__arc').element.getAttribute('pathLength') ??
        wrapper.find('.syn-route-loader__arc').element.getAttribute('pathlength'),
    ).toBe('100')
    const status = wrapper.find('[role="status"]')
    expect(status.text()).toBe('正在切换页面')
    expect(status.attributes('aria-live')).toBe('polite')

    routeProgress.phase = 'success'
    await nextTick()
    expect(wrapper.find('.syn-route-loader').classes()).toContain('is-success')
    expect(wrapper.find('[role="status"]').text()).toBe('')

    routeProgress.phase = 'idle'
    await nextTick()
    expect(wrapper.find('.syn-route-loader').exists()).toBe(false)
    expect(wrapper.find('[role="status"]').text()).toBe('')
    wrapper.unmount()
  })

  it('marks failures as an error alert and fades the old ring out for a new navigation id', async () => {
    vi.useFakeTimers()
    routeProgress.phase = 'loading'
    routeProgress.navigationId = 2
    const wrapper = mount(RouteLoader, provideContext(makeContext()))
    const first = wrapper.find('.syn-route-loader').element

    routeProgress.phase = 'error'
    await nextTick()
    expect(wrapper.find('.syn-route-loader').classes()).toContain('is-error')
    expect(wrapper.find('[role="status"]').text()).toBe('页面加载失败')
    expect(wrapper.find('.syn-route-loader').element).toBe(first)

    routeProgress.navigationId = 3
    routeProgress.phase = 'loading'
    await nextTick()
    const rings = wrapper.findAll('.syn-route-loader')
    expect(rings).toHaveLength(2)
    expect(rings[0].element).toBe(first)
    expect(rings[0].classes()).toContain('is-error')
    expect(rings[0].classes()).toContain('is-leaving')
    const active = wrapper.find('.syn-route-loader:not(.is-leaving)')
    expect(active.classes()).toContain('is-loading')
    expect(active.element).not.toBe(first)
    expect(wrapper.find('[role="status"]').text()).toBe('正在切换页面')

    await vi.advanceTimersByTimeAsync(219)
    await nextTick()
    expect(wrapper.findAll('.syn-route-loader')).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1)
    await nextTick()
    expect(wrapper.findAll('.syn-route-loader')).toHaveLength(1)
    expect(wrapper.find('.syn-route-loader').element).toBe(active.element)
    wrapper.unmount()
  })

  it('fades the old ring out while fading the new click ring in at its click point', async () => {
    vi.useFakeTimers()
    rememberRouteClickOrigin({ x: 120, y: 100 })
    routeProgress.phase = 'loading'
    routeProgress.navigationId = 21
    const wrapper = mount(RouteLoader, provideContext(makeContext()))
    const first = wrapper.find('.syn-route-loader').element as HTMLElement
    expect(first.style.left).toBe('66px')
    expect(first.style.top).toBe('46px')

    rememberRouteClickOrigin({ x: 320, y: 240 })
    routeProgress.navigationId = 22
    routeProgress.phase = 'loading'
    await nextTick()
    const rings = wrapper.findAll('.syn-route-loader')
    expect(rings).toHaveLength(2)
    expect(rings[0].classes()).toContain('is-loading')
    expect(rings[0].classes()).toContain('is-leaving')
    expect(rings[1].classes()).toContain('is-loading')
    expect(rings[1].classes()).not.toContain('is-leaving')
    const second = rings[1].element as HTMLElement
    expect(second.style.left).toBe('266px')
    expect(second.style.top).toBe('186px')

    await vi.advanceTimersByTimeAsync(220)
    await nextTick()
    const remaining = wrapper.findAll('.syn-route-loader')
    expect(remaining).toHaveLength(1)
    expect(remaining[0].element).toBe(second)
    expect(remaining[0].classes()).not.toContain('is-leaving')
    wrapper.unmount()
  })

  it('clamps the ring at least 1rem from every viewport edge and tracks resizes', async () => {
    setViewport(800, 600)
    routeProgress.phase = 'loading'
    routeProgress.navigationId = 30
    const wrapper = mount(RouteLoader, provideContext(makeContext()))

    routeProgress.phase = 'idle'
    await nextTick()
    rememberRouteClickOrigin({ x: 240, y: 180 })
    routeProgress.navigationId = 31
    routeProgress.phase = 'loading'
    await nextTick()
    let active = wrapper.find('.syn-route-loader')
      .element as HTMLElement
    expect(active.style.left).toBe('186px')
    expect(active.style.top).toBe('126px')

    routeProgress.phase = 'idle'
    await nextTick()
    rememberRouteClickOrigin({ x: 2, y: 3 })
    routeProgress.navigationId = 32
    routeProgress.phase = 'loading'
    await nextTick()
    active = wrapper.find('.syn-route-loader').element as HTMLElement
    expect(active.style.left).toBe('26px')
    expect(active.style.top).toBe('27px')

    routeProgress.phase = 'idle'
    await nextTick()
    rememberRouteClickOrigin({ x: 799, y: 599 })
    routeProgress.navigationId = 33
    routeProgress.phase = 'loading'
    await nextTick()
    active = wrapper.find('.syn-route-loader').element as HTMLElement
    expect(active.style.left).toBe('745px')
    expect(active.style.top).toBe('545px')

    setViewport(500, 400)
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(active.style.left).toBe('454px')
    expect(active.style.top).toBe('354px')
    wrapper.unmount()
  })

  it('places the ring top-left, bottom-left, top-right, then bottom-right when space requires it', async () => {
    setViewport(800, 600)
    routeProgress.phase = 'loading'
    routeProgress.navigationId = 50
    const wrapper = mount(RouteLoader, provideContext(makeContext()))
    const cases = [
      { click: { x: 400, y: 300 }, left: 346, top: 246 },
      { click: { x: 400, y: 20 }, left: 346, top: 44 },
      { click: { x: 20, y: 300 }, left: 44, top: 246 },
      { click: { x: 2, y: 3 }, left: 26, top: 27 },
    ]
    for (let index = 0; index < cases.length; index += 1) {
      routeProgress.phase = 'idle'
      await nextTick()
      const entry = cases[index]!
      rememberRouteClickOrigin(entry.click)
      routeProgress.navigationId = 51 + index
      routeProgress.phase = 'loading'
      await nextTick()
      const ring = wrapper.find('.syn-route-loader')
        .element as HTMLElement
      expect(ring.style.left).toBe(`${entry.left}px`)
      expect(ring.style.top).toBe(`${entry.top}px`)
      const ringLeft = Number.parseFloat(ring.style.left)
      const ringTop = Number.parseFloat(ring.style.top)
      expect(ringLeft).toBeGreaterThanOrEqual(16)
      expect(ringTop).toBeGreaterThanOrEqual(16)
      expect(ringLeft + 30).toBeLessThanOrEqual(800 - 16)
      expect(ringTop + 30).toBeLessThanOrEqual(600 - 16)
      const coversClick =
        entry.click.x >= ringLeft &&
        entry.click.x <= ringLeft + 30 &&
        entry.click.y >= ringTop &&
        entry.click.y <= ringTop + 30
      expect(coversClick).toBe(false)
    }
    wrapper.unmount()
  })

  it('clears an in-flight ring with a fade when a new click stays on the same page', async () => {
    vi.useFakeTimers()
    routeProgress.phase = 'loading'
    routeProgress.navigationId = 40
    const wrapper = mount(RouteLoader, provideContext(makeContext()))
    const first = wrapper.find('.syn-route-loader').element

    rememberRouteClickOrigin({ x: 200, y: 150 })
    routeProgress.phase = 'idle'
    routeProgress.navigationId = 41
    await nextTick()
    const rings = wrapper.findAll('.syn-route-loader')
    expect(rings).toHaveLength(1)
    expect(rings[0].element).toBe(first)
    expect(rings[0].classes()).toContain('is-leaving')
    expect(wrapper.find('[role="status"]').text()).toBe('')

    await vi.advanceTimersByTimeAsync(220)
    await nextTick()
    expect(wrapper.findAll('.syn-route-loader')).toHaveLength(0)
    wrapper.unmount()
  })
})
