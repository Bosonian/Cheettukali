import React from 'react';
import { TWENTY_EIGHT_META } from '../../shared/games/twentyEight.js';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>How to Play {TWENTY_EIGHT_META.name}</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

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
              <th>8</th>
              <th>7</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ fontWeight: 700, color: 'var(--gold)' }}>Points</td>
              <td><strong>3</strong></td>
              <td><strong>2</strong></td>
              <td><strong>1</strong></td>
              <td><strong>1</strong></td>
              <td>0</td>
              <td>0</td>
              <td>0</td>
              <td>0</td>
            </tr>
          </tbody>
        </table>

        <div className="stack">
          {TWENTY_EIGHT_META.rules.map((section) => (
            <div key={section.title}>
              <div style={{ fontWeight: 700, color: 'var(--gold)', marginBottom: 4 }}>
                {section.title}
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5 }}>
                {section.bullets.map((bullet, idx) => (
                  <li key={idx} className="muted" style={{ color: '#d7e7e0' }}>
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
