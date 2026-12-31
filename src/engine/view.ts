/** Khung nhìn hiện tại, dùng chung cho mọi cảnh. */
export interface View {
  readonly aspect: number;
  /** Khung dọc dùng bố cục và điểm neo riêng. */
  readonly portrait: boolean;
  /** Người xem yêu cầu giảm chuyển động. */
  readonly calm: boolean;
}

export function createView(width: number, height: number, calm = false): View {
  const aspect = width / height;
  return { aspect, portrait: aspect < 0.85, calm };
}
