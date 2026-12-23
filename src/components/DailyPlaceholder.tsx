import { CheckCircle2, Clock, Sparkles, Zap } from 'lucide-react';

export function DailyPlaceholder() {
  return (
    <section className="view-enter" aria-label="Daily 10 preview">
      <div className="empty-state">
        <span className="empty-icon" aria-hidden="true">
          <Zap size={22} strokeWidth={2} />
        </span>
        <h2 className="empty-title">Daily 10 Commute Sprint</h2>
        <p className="empty-copy">
          A calm, timed 10-card morning drill across Current Affairs, Defence, Static GK, Reasoning, and English is arriving next.
        </p>

        <ul className="placeholder-list">
          <li>
            <Clock size={16} strokeWidth={2} aria-hidden="true" />
            <span>3-minute pace built for short rides and chai breaks</span>
          </li>
          <li>
            <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
            <span>Balanced mix tuned for SSC, RRB, and AFCAT</span>
          </li>
          <li>
            <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
            <span>Missed cards flow straight into your Fuzzy Queue</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
