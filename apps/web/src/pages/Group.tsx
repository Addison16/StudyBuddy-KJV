// The group page: one shared goal in chapters, and the people who joined, sorted by name.
// No ranking, no one person's share, no points. A church is not a contest.
import { WritingsLink } from '../components/WritingsLink';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useMe } from '../lib/session';
import { dayLabel, joinGroup, leaveGroup, loadGroup, useGroup } from '../lib/group';
import { BackLink, ErrorBox, Lines, useTitle } from '../components/ui';
import { useGame } from '../components/Game';
import { GroupPrayers } from './Prayers';

export function GroupPage() {
  useTitle('Group');
  const me = useMe();
  const game = useGame();
  const { group, error } = useGroup();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>();
  useEffect(() => {
    if (me.server.together) void loadGroup();
  }, [me.server.together]);

  if (!me.server.together || !game?.serverOn) {
    return (
      <div className="page">
        <BackLink to="/me/progress">Progress</BackLink>
        <h1 className="mt">Group</h1>
        <p className="quiet">The group page is not turned on for this server.</p>
        <WritingsLink group />
      </div>
    );
  }
  if (!group) return <div className="page"><BackLink to="/me/progress">Progress</BackLink>{error ? <ErrorBox error={error} /> : <Lines />}</div>;

  const g = group.goal;
  async function act(f: () => Promise<void>) {
    setBusy(true);
    setErr(undefined);
    try {
      await f();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page">
      <BackLink to="/me/progress">Progress</BackLink>
      <div className="page-head mt"><div><h1>Group</h1><p>Reading together toward one goal. “Let us consider one another to provoke unto love and to good works.” Hebrews 10:24</p></div></div>
      <WritingsLink group />

      {g ? (
        <section className="card together-goal" aria-labelledby="goal-h">
          <p className="eyebrow" style={{ margin: 0 }}>Our goal</p>
          <h2 id="goal-h">{g.name}</h2>
          <div className="level-bar" role="progressbar" aria-valuenow={Math.min(g.total, g.target)} aria-valuemin={0} aria-valuemax={g.target} aria-label="Chapters read together">
            <i style={{ width: `${Math.min(1, g.total / g.target) * 100}%` }} />
          </div>
          <p className="small" style={{ margin: 0 }}>
            <b>{g.total.toLocaleString()}</b> of {g.target.toLocaleString()} chapters read together
          </p>
          <p className="tiny quiet" style={{ margin: 0 }}>
            {g.state === 'reached'
              ? `Reached on ${dayLabel(g.reachedDay)}.`
              : g.state === 'ended'
                ? `This goal ran to ${dayLabel(g.endDay)}. The group read ${g.total.toLocaleString()} chapters together.`
                : `From ${dayLabel(g.startDay)}${g.endDay ? ` to ${dayLabel(g.endDay)}` : ''}. Every chapter read or heard in the app counts, once a day.`}
          </p>
        </section>
      ) : (
        <div className="note-box">No goal is set right now. The list of who has joined still shows here.</div>
      )}

      {!group.joined ? (
        <section className="card mt">
          <h2>Join the group page</h2>
          <p className="small">{group.people === 0 ? 'No one has joined yet.' : `${group.people} ${group.people === 1 ? 'person has' : 'people have'} joined.`}</p>
          <p className="small quiet">
            If you join, others who have joined will see your name, your level and stage, and how many chapters you read in the app this week. Nothing else: not your points, your notes or what you read.
            Your chapters since the goal began are added to the bar. You can leave at any time, and your row goes at once.
          </p>
          <ErrorBox error={err} />
          {game.prefs.mode === 'off' ? (
            <p className="small">Levels and achievements are off for you. <Link to="/settings?tab=levels">Turn them on in Settings</Link> to join.</p>
          ) : (
            <button className="btn primary" disabled={busy} onClick={() => void act(joinGroup)}>Join</button>
          )}
        </section>
      ) : (
        <section className="section" aria-labelledby="who-h">
          <div className="section-head"><h2 id="who-h">Who has joined</h2><span className="small quiet">{group.people}</span></div>
          <ul className="together-list card">
            {group.members?.map((m, i) => (
              <li key={i}>
                <b>{m.name}</b>
                <span>{m.weekChapters} {m.weekChapters === 1 ? 'chapter' : 'chapters'} this week</span>
                <span>Level {m.level}, {m.stage}</span>
              </li>
            ))}
          </ul>
          <p className="tiny quiet">Sorted by name. There is no ranking.</p>
          <GroupPrayers />
          <ErrorBox error={err} />
          <button className="btn ghost danger mt" disabled={busy} onClick={() => void act(leaveGroup)}>Leave the group page</button>
          <p className="tiny quiet">If you leave, what you added stays in the bar without your name.</p>
        </section>
      )}
      <p className="tiny quiet mt"><Link to="/settings?tab=levels">Levels settings</Link></p>
    </div>
  );
}
