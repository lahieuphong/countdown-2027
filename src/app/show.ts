/** Bộ vẽ mà trình phát điều khiển: WebGL2 hoặc Canvas 2D dự phòng. */
export interface Show {
  /** Dựng khung hình của giây t, không phụ thuộc khung trước. */
  renderAt(t: number): void;
  /** Nạp dần tư liệu quanh giây t, đủ nhẹ để gọi ở mọi khung hình. Trả về true khi giây t không còn ảnh nào phải chờ. */
  prepare(t: number): boolean;
  /** Chỉ nạp ảnh của riêng giây t, không dọn những cảnh đang giữ. Trả về như `prepare`. */
  loadAt(t: number): boolean;
  resize(cssWidth: number, cssHeight: number, pixelRatio: number, calm: boolean): void;
  /** Nhận số mili giây điển hình của một khung hình để tự hạ chất lượng khi máy không kịp. */
  adapt(frameMs: number): void;
}
