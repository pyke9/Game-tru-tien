import { startModels } from './entities/modelLibrary';
import { DEFAULT_PORT } from '../../shared/constants';
import { audio } from './audio/audio';
import { Game } from './game';
import { DebugPanel } from './ui/debug';
import { Hud } from './ui/hud';
import { showLobby } from './ui/login';
import { showModelNotice } from './ui/modelNotice';
import './style.css';

const ui = document.getElementById('ui')!;
const serverUrl =
  new URLSearchParams(location.search).get('server') ?? `ws://${location.hostname || 'localhost'}:${DEFAULT_PORT}`;

startModels();
showModelNotice(ui);

// Sảnh (đăng nhập, chọn nhân vật) giữ kết nối và trao lại cho Game khi vào thế giới.
// "Về chọn nhân vật": Game rời thế giới, main gỡ mọi DOM giao diện game rồi trả kết nối cho sảnh.
const lobby = showLobby(ui, serverUrl, (conn, welcome) => {
  const before = new Set(ui.children);
  const game = new Game(conn, welcome, new Hud(ui), new DebugPanel(ui), ui);
  game.onLeave = (chars) => {
    for (const el of [...ui.children]) if (!before.has(el)) el.remove();
    if (import.meta.env.DEV) delete (window as unknown as { __game?: Game }).__game;
    lobby.resume(ui, chars);
  };
  game.start();
  // Chỉ khi chạy dev: mở console gõ __game để xem trạng thái game.
  if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game;
});

// Dev: __audio để kiểm tra âm thanh từ console (audio.settings, audio.play('hit')...).
if (import.meta.env.DEV) (window as unknown as { __audio: typeof audio }).__audio = audio;
