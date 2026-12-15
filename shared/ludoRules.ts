export const standardRules = (quick = false) => ({
  sixToEnter: !quick,
  extraSix: true,
  threeSixes: true,
  extraCapture: true,
  extraHome: false,
  blockades: false,
  mustCapture: false,
  takeover: false,
});
export type LudoRules = ReturnType<typeof standardRules>;
export const ruleLabels: Record<keyof LudoRules, string> = {
  sixToEnter: 'Six to enter',
  extraSix: 'Roll again on six',
  threeSixes: 'Third six ends turn',
  extraCapture: 'Roll again on capture',
  extraHome: 'Roll again on finish',
  blockades: 'Pairs block opponents',
  mustCapture: 'Capture when possible',
  takeover: 'AI after 60s of inactivity',
};
export function validRules(value: unknown): value is LudoRules {
  return (
    !!value &&
    typeof value === 'object' &&
    Object.keys(value).length === Object.keys(ruleLabels).length &&
    Object.keys(ruleLabels).every((k) => typeof (value as Record<string, unknown>)[k] === 'boolean')
  );
}
