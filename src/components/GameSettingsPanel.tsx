import { standardRules, ruleLabels, type LudoRules } from '../../shared/ludoRules.js';
import type { GameSettings } from '../../shared/tableSettings.js';
import type { Difficulty } from '../../shared/engine.js';
export function GameSettingsPanel({
  id,
  options,
  change,
  locked = false,
  online = false,
}: {
  id: string;
  options: GameSettings;
  change: (o: GameSettings) => void;
  locked?: boolean;
  online?: boolean;
}) {
  if (id === 'snakes') return <p>Any roll starts · six moves again · land exactly on 100</p>;
  if (!id.endsWith('ludo') && id !== 'bluff' && id !== 'four-in-a-row') return null;
  const rules = options.rules ?? standardRules(id === 'quick-ludo');
  return (
    <fieldset className="house" disabled={locked}>
      <legend>Table rules</legend>
      <label>
        AI{' '}
        <select
          value={options.difficulty ?? 'normal'}
          onChange={(e) => change({ difficulty: e.target.value as Difficulty })}
        >
          <option value="easy">Easy</option>
          <option value="normal">Normal</option>
          <option value="hard">Hard</option>
        </select>
      </label>
      {id === 'four-in-a-row' ? (
        <p>Line up four · first player alternates on rematches</p>
      ) : id === 'bluff' ? (
        <p>
          Fixed rank · 1–4 cards · pass until the next pile · 5.5 seconds to challenge online. On one phone
          your neighbour decides.
        </p>
      ) : (
        <>
          <p>{id === 'ludo' ? 4 : 2} pieces · stars and starts are safe · exact finish · first home wins</p>
          {(Object.keys(ruleLabels) as (keyof LudoRules)[])
            .filter((k) => online || k !== 'takeover')
            .map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={rules[k]}
                  onChange={(e) => change({ rules: { ...rules, [k]: e.target.checked } })}
                />
                {ruleLabels[k]}
              </label>
            ))}
        </>
      )}
    </fieldset>
  );
}
