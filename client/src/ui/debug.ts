/** Bảng debug (F3): FPS, ping, đối chiếu dự đoán, băng thông, và lệnh dev khi server bật --dev. */
export class DebugPanel {
  visible = false;
  private el: HTMLElement;
  private table: HTMLElement;
  private devBox: HTMLElement;

  constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'panel debug';
    this.el.style.display = 'none';
    this.el.innerHTML = `<div class="debug-title">Debug (F3)</div><table></table><div class="dev"></div>`;
    root.appendChild(this.el);
    this.table = this.el.querySelector('table')!;
    this.devBox = this.el.querySelector('.dev')!;
    if (new URLSearchParams(location.search).has('debug')) this.toggle();
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.style.display = this.visible ? '' : 'none';
  }

  setDev(enabled: boolean, send: (cmd: string) => void): void {
    if (!enabled) {
      this.devBox.innerHTML = '';
      return;
    }
    this.devBox.innerHTML = `
      <div class="debug-title">Lệnh dev</div>
      <div class="dev-row">
        <button data-cmd="level 1">Cấp 1</button>
        <button data-cmd="level 20">Cấp 20</button>
        <button data-cmd="level 60">Cấp 60</button>
        <button data-cmd="level 75">Cấp 75</button>
        <button data-cmd="path gauge">Đầy khí thế</button>
        <button data-cmd="path vow">Giữ chí một ngày</button>
        <button data-cmd="tp 0 0">Về quảng trường</button>
        <button data-cmd="boss">Mở boss thế giới</button>
        <button data-cmd="unlock">Mở khóa tất cả</button>
        <button data-cmd="cult ready">Tu vi viên mãn</button>
        <button data-cmd="cult mind 100">Tâm cảnh 100</button>
        <button data-cmd="cult heal">Lành thương</button>
        <button data-cmd="kin fate">Gặp kỳ ngộ</button>
        <button data-cmd="kin later">Kỳ ngộ tới hạn</button>
        <button data-cmd="journey done">Xong ngoại truyện</button>
        <button data-cmd="journey reset">Làm lại ngoại truyện</button>
      </div>
      <form class="dev-row"><input placeholder="level 35 | item pot_hp_1 5 | gold 500" /><button>Gửi</button></form>`;
    this.devBox.querySelectorAll<HTMLButtonElement>('button[data-cmd]').forEach((b) =>
      b.addEventListener('click', () => send(b.dataset.cmd!)),
    );
    const form = this.devBox.querySelector('form')!;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = form.querySelector('input')!;
      if (input.value.trim()) send(input.value.trim());
      input.value = '';
      input.blur();
    });
  }

  update(rows: Record<string, string>): void {
    this.table.replaceChildren(
      ...Object.entries(rows).map(([key, value]) => {
        const row = document.createElement('tr');
        const k = document.createElement('td');
        const v = document.createElement('td');
        k.textContent = key;
        v.textContent = value;
        row.append(k, v);
        return row;
      }),
    );
  }
}
