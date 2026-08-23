import type { Component } from 'vue'
import { defineComponent, h } from 'vue'
import type { NodeViewRenderer } from '@tiptap/core'
import {
  nodeViewProps,
  VueNodeViewRenderer,
} from '@tiptap/vue-3'
import type { VueNodeViewRendererOptions } from '@tiptap/vue-3'

/**
 * VueNodeViewRenderer extends the passed component and overrides `setup`. For
 * `<script setup>` SFCs that can drop the compiled render, so the mount root is
 * not NodeViewWrapper. A setup-as-render wrapper keeps the SFC as a normal child.
 */
export function createVueNodeViewRenderer(
  component: Component,
  options?: Partial<VueNodeViewRendererOptions>,
): NodeViewRenderer {
  const wrapper = defineComponent({
    name: 'WysiwygVueNodeView',
    props: nodeViewProps,
    setup(props) {
      return () => h(component, props)
    },
  })

  return VueNodeViewRenderer(wrapper, options)
}
