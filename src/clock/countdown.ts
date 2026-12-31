/** Tách thời gian còn lại thành ngày, giờ, phút, giây để hiển thị ở màn chờ. */
export interface Remaining {
  readonly days: number;
  readonly hours: number;
  readonly minutes: number;
  readonly seconds: number;
}

export function splitRemaining(ms: number): Remaining {
  const total = Math.ceil(Math.max(ms, 0) / 1000);
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
  };
}

const pad = (value: number): string => String(value).padStart(2, '0');

export function formatRemaining({ days, hours, minutes, seconds }: Remaining): string {
  const clock = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return days > 0 ? `${days} ngày ${clock}` : clock;
}
