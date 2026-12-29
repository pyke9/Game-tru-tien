export const GROUP_NAMES = {
  wolf:'Hạ Hắc Phong Lang Vương và trả nhiệm vụ',
  level:'Cấp nhân vật', kills:'Quái đã hạ', enhance:'Cường hóa', guild:'Tham gia bang',
  worldboss:'Boss thế giới', quest:'Nhiệm vụ', daily:'Nhiệm vụ ngày', vow:'Chí nguyện viên mãn',
};
export type AchGroup = keyof typeof GROUP_NAMES;
export interface AchievementDef {
  id: string; group: AchGroup; threshold: number; reward: { gold?: number; items?: {id:string;n:number}[] };
  titleId: string;
}
export interface AchievementView {
  earned: string[]; progress: Partial<Record<AchGroup,number>>; title: string | null;
}
export const TITLES = new Map<string,string>();
function series(group: AchGroup, thresholds: number[], names: string[]): AchievementDef[] {
  return thresholds.map((threshold,i) => {
    const id = group+'_'+threshold;
    const titleId = 'title_'+id;
    TITLES.set(titleId,names[i]);
    const reward = group === 'worldboss' || (i === thresholds.length-1 && group !== 'guild' && group !== 'wolf')
      ? {items:[{id:'mat_luyen_thach',n:i+1}]} : i === 0 ? {} : {gold:100*(i+1)};
    return {id,group,threshold,titleId,reward};
  });
}
export const WOLF_CLUE = 'Manh mối bí cảnh · Sau thác nước, tìm vết móng sói khắc trên đá.';
export const ACHIEVEMENTS = [
  ...series('wolf',[1],['Diệt Lang']),
  ...series('level',[10,16,31,46,60,61,75],['Sơ Nhập Tiên Môn','Trúc Cơ Đạo Sĩ','Kim Đan Chân Nhân','Nguyên Anh Tôn Giả','Đỉnh Cao Tiên Đạo','Hóa Thần Đại Năng','Quy Khư Vấn Đạo']),
  ...series('kills',[10,100,500,1000,5000],['Thợ Săn','Trừ Yêu','Hàng Ma','Thiên Sát','Vạn Thú Kinh']),
  ...series('enhance',[1,3,5,7,9],['Học Đồ','Thợ Rèn','Luyện Khí Sư','Thần Công','Thiên Công']),
  ...series('guild',[1],['Đồng Môn']),
  ...series('worldboss',[1,3,10,30,100],['Phá Trận','Tiên Phong','Dũng Tướng','Trấn Sơn','Bình Thiên']),
  ...series('quest',[1,5,10,20,30],['Lữ Khách','Hành Hiệp','Tín Sứ','Nghĩa Sĩ','Hiệp Danh']),
  ...series('daily',[1,5,25,100,365],['Chuyên Cần','Trọn Ngày','Kiên Tâm','Bền Chí','Đạo Tâm Bất Diệt']),
  ...series('vow',[1,3,7,15,40],['Lập Chí','Giữ Lời','Thệ Hải','Chí Như Sơn','Nhất Nguyện Thông Thiên']),
];
