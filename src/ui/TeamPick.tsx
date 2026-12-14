import type { Team } from "../data/types";

export function TeamPick({ teams, onPick, onCancel }: { teams: Team[]; onPick: (slug: string) => void; onCancel: () => void }) {
  return (
    <main className="landing">
      <header className="bar">
        <span className="mark">Unwrapped</span>
        <button className="link" onClick={onCancel}>
          Cancel
        </button>
      </header>
      <section className="landing-copy">
        <h1>Which team's year?</h1>
        <ul className="teams">
          {teams.map((t) => (
            <li key={t.slug}>
              <button className="team" onClick={() => onPick(t.slug)}>
                {t.name}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
