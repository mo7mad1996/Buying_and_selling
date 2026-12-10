<script setup lang="ts">
import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from '@ui-sdk/vue/date-picker'

// The month grid inside a DatePickerContent: one month, or two side by side for ranges.
withDefaults(defineProps<{ months?: 1 | 2 }>(), { months: 1 })
</script>

<template>
  <div class="date-calendar">
    <div class="date-calendar-head">
      <CalendarPrevious :aria-label="$t('dates.previous')" />
      <CalendarHeading />
      <CalendarNext :aria-label="$t('dates.next')" />
    </div>
    <div class="date-calendar-grids">
      <CalendarGrid v-for="offset in months" :key="offset" :offset="offset - 1">
        <CalendarWeekdays v-slot="{ index }">
          <CalendarWeekday :index="index" />
        </CalendarWeekdays>
        <CalendarWeeks v-slot="{ cell }">
          <CalendarDay :value="cell.date" />
        </CalendarWeeks>
      </CalendarGrid>
    </div>
  </div>
</template>
