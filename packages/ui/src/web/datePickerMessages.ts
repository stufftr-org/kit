/**
 * User-facing text of <str-date-picker>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations). Month and day names follow the app's locale.
 */
export interface DatePickerMessages {
  /** The calendar button's accessible name without and with a date */
  choose: string;
  change: string;
  previousMonth: string;
  nextMonth: string;
  previousYear: string;
  nextYear: string;
}

export const DEFAULT_DATE_PICKER_MESSAGES: DatePickerMessages = {
  choose: 'Choose Date',
  change: 'Change Date',
  previousMonth: 'Previous Month',
  nextMonth: 'Next Month',
  previousYear: 'Previous Year',
  nextYear: 'Next Year',
};

export const DATE_PICKER_TEXT_KEYS = {
  choose: 'date_picker_choose_date',
  change: 'date_picker_change_date',
  previousMonth: 'calendar_previous_month',
  nextMonth: 'calendar_next_month',
  previousYear: 'calendar_previous_year',
  nextYear: 'calendar_next_year',
} as const;
