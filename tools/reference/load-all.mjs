import {holdModel,startModels} from '../../client/src/entities/modelLibrary';

/** Tải trọn bộ model trước khi đo hoặc chụp. Game thật chỉ tải theo nhu cầu. */
export async function preloadModels(list){
  const q=startModels(list);
  for(const k of q.keys)holdModel(k);
  while(q.active)await new Promise(r=>setTimeout(r,30));
}
