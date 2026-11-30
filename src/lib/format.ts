// Indonesian formatting in WIB (PRD §7.2, §15.8).

const timeFmt = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

/** "08.42" */
export function formatTime(value: string | Date): string {
  return timeFmt.format(new Date(value));
}

/** "Sen, 30 Nov 08.42" */
export function formatDateTime(value: string | Date): string {
  return dateTimeFmt.format(new Date(value));
}
