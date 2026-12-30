import { onModelHealth, retryModels } from '../entities/modelLibrary';

/** Dòng báo khi còn thiếu file hình. Tự ẩn khi tải đủ; hết lượt tự thử thì có nút để người chơi thử lại. */
export function showModelNotice(ui: HTMLElement): void {
  const box = document.createElement('div');
  box.className = 'model-notice';
  box.setAttribute('role', 'status');
  const text = document.createElement('span');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Thử lại';
  button.onclick = () => {
    // Trả bàn phím cho game, không để phím cách bấm lại nút.
    button.blur();
    retryModels();
  };
  box.append(text, button);
  ui.append(box);
  onModelHealth(({ missing, retrying }) => {
    box.style.display = missing ? '' : 'none';
    button.style.display = retrying ? 'none' : '';
    text.textContent = `Thiếu ${missing} file hình, đang dùng hình tạm. ${retrying ? 'Game đang tải lại.' : 'Hãy kiểm tra mạng.'}`;
  });
}
