<script setup lang="ts">
const columns = ref([
  { code: 'todo', title: 'To do' },
  { code: 'done', title: 'Done' },
])
const cards = ref([
  {
    id: 'a',
    status: 'todo',
    rank: 1000,
    title: 'Review',
  },
  {
    id: 'b',
    status: 'done',
    rank: 1000,
    title: 'Draft',
  },
])
</script>

<template>
  <Kanban
    v-model:columns="columns"
    v-model:items="cards"
    column-key="code"
    :columns-config="{ labelKey: 'title' }"
    map-key-or-fnc="status"
    position-key="rank"
  >
    <template #item="{ item }">
      {{ item.title }}
    </template>
  </Kanban>
</template>
