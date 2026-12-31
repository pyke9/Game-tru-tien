// Bảng loài có bãi thật nhưng chưa có trang sổ quái, và mỗi loài còn thiếu gì. Chạy: npx tsx tools/reference/bestiary-gaps.ts
import { writeFileSync } from 'node:fs';
import { LORE } from '../../client/src/ui/bestiary';
import { PLACES } from '../../client/src/ui/places';
import { LOOT } from '../../shared/data/loot';
import { getMonster, SPAWN_ZONES } from '../../shared/data/monsters';
import { twoPhase } from '../../shared/data/bossFights';
import { COUNTERS } from '../../shared/field';
import { isHealZone } from '../../shared/telegraph';

/** Chiêu đặt trong `server/monsters.ts`, không nằm ở `MonsterDef.special`. */
const HIDDEN: Record<string, string> = { thanh_lang: 'Vồ', moc_linh: 'Hồi sinh lực (tự hồi, không cần né)', hac_phong_vuong: 'Phong Lang Hống, Vồ, Săn Mồi, Hắc Phong Tuyệt Sát' };
const ids = [...new Set(SPAWN_ZONES.map((z) => z.monsterId))];
const rows = ids.filter((id) => !LORE[id]).map((id) => {
  const def = getMonster(id)!, zones = SPAWN_ZONES.filter((z) => z.monsterId === id), fight = twoPhase(id);
  const moves = fight ? [...fight.moves.flat(), fight.shift].map((m) => m.name) : def.special && !isHealZone(id) ? [def.special.name] : [];
  const need = ['lời kể và mẹo'];
  if (HIDDEN[id] || fight) need.push('sổ hiện nhiều chiêu');
  const blind = moves.filter((m) => !COUNTERS[m]);
  if (blind.length) need.push(`lời né cho ${[...new Set(blind)].join(', ')}`);
  if (!moves.length && !HIDDEN[id]) need.push('loài này chỉ đánh thường');
  if (!LOOT[id]) need.push('bảng rơi đồ');
  const where = zones.map((z) => `${PLACES.find((p) => p.id === z.id)?.name ?? `**${z.id} chưa có trên bản đồ**`} (${z.minLevel}–${z.maxLevel})`).join(', ');
  return `| ${def.name} | ${where} | ${HIDDEN[id] ?? ([...new Set(moves)].join(', ') || 'không có') } | ${need.join('; ')} |`;
});
const out = `# T1 · Sổ quái: loài đã có và còn thiếu

Dựng lại bằng \`npx tsx tools/reference/bestiary-gaps.ts\`. Đã có ${Object.keys(LORE).length}/${ids.length} loài có bãi: ${Object.keys(LORE).map((id) => getMonster(id)!.name).join(', ')}. Nơi gặp, cấp, chiêu, thời gian báo và đồ rơi đọc từ dữ liệu máy chủ, nên mỗi loài mới chỉ cần viết phần còn thiếu dưới đây. Bốn boss thế giới xuất hiện theo giờ, chưa tính vào bảng.

| Loài | Bãi (cấp) | Chiêu báo trước | Còn thiếu |
|---|---|---|---|
${rows.join('\n')}
`;
writeFileSync('.kiro/specs/asset-reference-study/so-quai.md', out);
console.log(out);
