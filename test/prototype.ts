import html from '../reference/prototype-v3.html?raw';
import type * as clouds from '../src/core/clouds';
import type * as ranking from '../src/core/ranking';
import type * as scoring from '../src/core/scoring';
import type * as world from '../src/core/world';

type Core = Pick<typeof clouds, 'body' | 'spots'> &
  Pick<typeof scoring, 'judge' | 'revealPlan'> &
  Pick<typeof ranking, 'ranking'> &
  Pick<typeof world, 'World' | 'guideWorld' | 'GUIDE'>;

/** The core of the approved prototype, loaded the same way as reference/check-v3.mjs does. */
export function loadPrototypeCore(): Core {
  const source = html.split('/*CORE-START*/')[1]?.split('/*CORE-END*/')[0];
  if (!source) throw new Error('core block not found in the prototype');
  return new Function(
    `${source};return{World,guideWorld,GUIDE,body,spots,judge,revealPlan,ranking}`,
  )() as Core;
}
