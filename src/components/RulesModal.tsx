import React, { useState } from 'react';
import { CALLBREAK_META } from '../../shared/games/callbreak.js';
import { DONKEY_META } from '../../shared/games/donkey.js';
import { FIFTY_SIX_META } from '../../shared/games/fiftySix.js';
import { TWENTY_EIGHT_META } from '../../shared/games/twentyEight.js';
import { TWENTY_NINE_META } from '../../shared/games/twentyNine.js';

interface RulesModalProps {
  initialGameId?: string;
  onClose: () => void;
}

const RULE_GAMES = [
  TWENTY_EIGHT_META,
  TWENTY_NINE_META,
  DONKEY_META,
  CALLBREAK_META,
  FIFTY_SIX_META,
];

export const RulesModal: React.FC<RulesModalProps> = ({
  initialGameId = 'twenty-eight',
  onClose,
}) => {
  const [activeId, setActiveId] = useState(
    RULE_GAMES.some((g) => g.id === initialGameId) ? initialGameId : 'twenty-eight'
  );
  const meta = RULE_GAMES.find((g) => g.id === activeId) ?? TWENTY_EIGHT_META;
  const showPointTable =
    activeId === 'twenty-eight' || activeId === 'twenty-nine' || activeId === 'fifty-six';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>How to Play {meta.name}</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="row-inline" style={{ marginBottom: 12, flexWrap: 'wrap' }}>
          {RULE_GAMES.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`btn btn-sm ${activeId === g.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveId(g.id)}
            >
              {g.shortName}
            </button>
          ))}
        </div>

        {showPointTable && (
          <table className="rules-table">
            <thead>
              <tr>
                <th>Rank (High → Low)</th>
                <th>J</th>
                <th>9</th>
                <th>A</th>
                <th>10</th>
                <th>K</th>
                <th>Q</th>
                {activeId !== 'fifty-six' && (
                  <>
                    <th>8</th>
                    <th>7</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ fontWeight: 700, color: 'var(--kasavu-gold)' }}>Points</td>
                <td><strong>3</strong></td>
                <td><strong>2</strong></td>
                <td><strong>1</strong></td>
                <td><strong>1</strong></td>
                <td>0</td>
                <td>0</td>
                {activeId !== 'fifty-six' && (
                  <>
                    <td>0</td>
                    <td>0</td>
                  </>
                )}
              </tr>
            </tbody>
          </table>
        )}

        <div className="stack">
          {meta.rules.map((section) => (
            <div key={section.title}>
              <div style={{ fontWeight: 700, color: 'var(--kasavu-gold)', marginBottom: 4 }}>
                {section.title}
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
                {section.bullets.map((bullet, idx) => (
                  <li key={idx} className="muted" style={{ color: '#e6dfd0' }}>
                    {bullet}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
