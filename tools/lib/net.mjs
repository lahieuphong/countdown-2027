// Tiện ích mạng dùng chung cho công cụ nhập tư liệu: hết giờ, thử lại có giãn cách, giới hạn đồng thời.
import { setTimeout as sleep } from 'node:timers/promises';

const USER_AGENT = 'asset-importer/1.0 (static site build script; node)';
const MAX_RETRIES = 2;
const MAX_WAIT_MS = 20 * 60_000;
/** Khoảng cách tối thiểu giữa hai lần gọi tới cùng một máy chủ. */
const MIN_GAP_MS = 1_500;

/** Thời điểm sớm nhất được gọi lại từng máy chủ. */
const openAt = new Map();

async function waitForTurn(host) {
  const at = Math.max(openAt.get(host) ?? 0, Date.now());
  openAt.set(host, at + MIN_GAP_MS);
  await sleep(at - Date.now());
}

/**
 * GET có hết giờ và thử lại tối đa hai lần. Khi máy chủ báo Retry-After, mọi luồng cùng chờ
 * đủ thời gian đó rồi mới gọi tiếp.
 */
export async function request(url, { timeoutMs = 60_000 } = {}) {
  const { host } = new URL(url);
  for (let attempt = 0; ; attempt += 1) {
    await waitForTurn(host);
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) return response;
      const error = new Error(`HTTP ${response.status} ${url}`);
      error.permanent = response.status !== 429 && response.status < 500;
      error.waitMs = (Number(response.headers.get('retry-after')) || 0) * 1_000;
      throw error;
    } catch (error) {
      if (error.permanent || attempt >= MAX_RETRIES) throw error;
      const waitMs = Math.max(error.waitMs ?? 0, 2_000 * 2 ** attempt);
      if (waitMs > MAX_WAIT_MS) throw error;
      if (waitMs > 30_000) console.log(`  ${host} yêu cầu chờ ${Math.ceil(waitMs / 60_000)} phút`);
      openAt.set(host, Math.max(openAt.get(host) ?? 0, Date.now() + waitMs));
    }
  }
}

/** Chạy các việc với số luồng giới hạn, trả về kết quả theo đúng thứ tự đầu vào. */
export async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(lanes);
  return results;
}
