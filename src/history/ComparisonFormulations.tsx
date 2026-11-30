import type { Section } from '../contracts/project';
import { t } from '../i18n';
import { formulationColors } from '../project/writingAids';
import { formulations } from './comparison';

export function ComparisonFormulations({
  left,
  right,
  leftName,
  rightName,
}: {
  left?: Section;
  right?: Section;
  leftName: string;
  rightName: string;
}) {
  const sides = [formulations(left), formulations(right)];
  if (!sides.some((side) => side.length)) return null;
  return (
    <details className="history-formulations" open>
      <summary>{t('Reformulations')}</summary>
      <div>
        {sides.map((items, index) => {
          const groups = new Map<string, string[]>();
          for (const { from, quote, value } of items) {
            const key = `${from}:${quote}`;
            const values = groups.get(key) ?? [quote];
            values.push(value);
            groups.set(key, values);
          }
          const colors = new Map(
            [...groups].map(([key, values]) => [key, formulationColors(values)]),
          );
          return (
            <section key={index}>
              <h3>{index ? rightName : leftName}</h3>
              {items.length ? (
                <ul>
                  {items.map((item) => {
                    const palette = colors.get(`${item.from}:${item.quote}`);
                    return (
                      <li key={item.id}>
                        <q style={{ color: palette?.get(item.quote) }}>{item.quote}</q>
                        <p style={{ color: palette?.get(item.value) }}>{item.value}</p>
                        {item.from === null && <small>{t('Passage à rattacher')}</small>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p>{t('Aucune reformulation')}</p>
              )}
            </section>
          );
        })}
      </div>
    </details>
  );
}
