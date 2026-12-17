import { annualStats } from "../lib/finance";
import type { Currency, Transaction } from "../lib/types";
import { money, monthLabel } from "../lib/dates";
export function FinanceChart({
  records,
  currency,
  year,
  day,
  selected,
  choose,
}: {
  records: Transaction[];
  currency: Currency;
  year: number;
  day: string;
  selected: string;
  choose: (s: string) => void;
}) {
  const { months, high, low, spending, max } = annualStats(
    records,
    currency,
    year,
    day,
  );
  const name = (i: number) => monthLabel(i, year).split(" ")[0];
  const short = (i: number) => name(i).slice(0, 3);
  function highlight(
    label: string,
    group: typeof months,
    key: "income" | "expense",
  ) {
    const names = group.map((m) => name(m.index)).join(", ");
    return (
      <div title={names}>
        <span>{label}</span>
        <strong>
          {group.length === 1
            ? names
            : group.length <= 3
              ? group.map((m) => short(m.index)).join(" · ")
              : group.length + " meses"}
        </strong>
        <small>{money(group[0][key], currency)}</small>
      </div>
    );
  }
  return (
    <section
      className="annual-chart"
      aria-label={"Comparación mensual " + currency}
    >
      <header>
        <strong>Resumen de {year}</strong>
        <span>
          <i />
          Ingresos
          <i />
          Gastos
        </span>
      </header>
      <div className="chart-columns">
        {months.map((m) => {
          const description =
            monthLabel(m.index, year) +
            " · " +
            (m.count
              ? "Ingresos " +
                money(m.income, currency) +
                " · Gastos " +
                money(m.expense, currency) +
                " · Balance " +
                money(m.balance, currency)
              : "Sin movimientos");
          return (
            <button
              key={m.key}
              type="button"
              aria-label={description}
              title={description}
              aria-pressed={m.key === selected}
              onClick={() => choose(m.period)}
            >
              <span>
                <i
                  style={{
                    height: m.income
                      ? Math.max(2, (m.income / max) * 100) + "%"
                      : 0,
                  }}
                />
                <i
                  style={{
                    height: m.expense
                      ? Math.max(2, (m.expense / max) * 100) + "%"
                      : 0,
                  }}
                />
              </span>
              {short(m.index)}
            </button>
          );
        })}
      </div>
      {high.length ? (
        <div className="chart-summary">
          {highlight("Mayor ingreso", high, "income")}
          {highlight("Menor ingreso", low, "income")}
          {highlight("Mayor gasto", spending, "expense")}
        </div>
      ) : (
        <p>Sin movimientos registrados en {year}.</p>
      )}
      <footer>
        Solo se comparan meses con movimientos hasta hoy. El ahorro es la
        diferencia entre ingresos y gastos.
      </footer>
    </section>
  );
}
