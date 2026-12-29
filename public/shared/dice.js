export function rollDie(sides = 20) {
  return Math.floor(Math.random() * sides) + 1;
}

export function rollDice(count = 1, sides = 6) {
  const rolls = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const r = rollDie(sides);
    rolls.push(r);
    total += r;
  }
  return { count, sides, rolls, total };
}

/**
 * 1d20 向下檢定（Paranoia 2009 版核心規則）
 */
export function rollUnderD20(target, modifier = 0) {
  const finalTarget = target + modifier;
  const roll = rollDie(20);
  const ok = roll <= finalTarget;
  const margin = finalTarget - roll;

  let verdict = ok ? '成功！' : '失敗！';
  let tier = ok ? 'ok' : 'fail';
  if (roll === 1) {
    verdict = '驚人大成功！';
    tier = 'crit';
  } else if (roll === 20) {
    verdict = '災難性反噬！';
    tier = 'crit-fail';
  }

  return { roll, target, modifier, finalTarget, ok, margin, verdict, tier };
}