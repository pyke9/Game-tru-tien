import type { MonsterSpecial } from './monsters';
import { NEW_FIGHTS } from './newBeasts';
import { ROCK_KING } from './rockKing';
import { SERPENT_KING } from './serpentKing';

/** Trận boss hai pha: máu tụt tới `breakAt` thì ra chiêu `shift`, đổi thế đứng và đổi bộ chiêu. */
export interface TwoPhaseFight {
  readonly id: string;
  readonly breakAt: number;
  readonly label: string;
  readonly rest: number;
  readonly shift: MonsterSpecial;
  readonly moves: readonly (readonly MonsterSpecial[])[];
}

const FIGHTS: ReadonlyMap<string, TwoPhaseFight> = new Map([ROCK_KING, SERPENT_KING, ...NEW_FIGHTS].map((f) => [f.id, f]));
export const twoPhase = (id: string): TwoPhaseFight | undefined => FIGHTS.get(id);
