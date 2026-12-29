import Link from "next/link";
import { redirect } from "next/navigation";
import { ADMIN_CONTENT, ADMIN_NUMBERS as N, leagueHeading } from "@/lib/copy";
import { longDate } from "@/lib/dates";
import { kindWords } from "@/lib/league";
import type { GroupStat } from "@/lib/group-stats";
import { loadNumbers, singaporeDay, type Groups, type Move, type Named, type Window } from "@/lib/numbers";
import type { SeenBy } from "@/lib/places";
import type { DocType } from "@/lib/questions";
import { getViewer } from "@/lib/supabase/server";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

// Admins only, and read only: nothing here starts a reading or changes a document.
export default async function Page() {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect("/");
  const n = await loadNumbers(new Date(), leagueHeading);

  const row = (label: string, w: Window) => (
    <tr key={label}>
      <td>{label}</td>
      <td className="num">{w.day}</td>
      <td className="num">{w.week}</td>
      <td className="num">{w.all}</td>
    </tr>
  );

  return (
    <div className="wide">
      <header className="doc-head">
        <div className="co">Admin</div>
        <h1>{N.title}</h1>
      </header>
      <p>
        <Link href="/admin">Read documents</Link>
        {" · "}
        <Link href="/admin/content">{ADMIN_CONTENT.link}</Link>
      </p>
      <p>{N.lede}</p>

      <table className="mtable numbers">
        <thead>
          <tr>
            <th>{N.cols.what}</th>
            <th className="num">{N.cols.day}</th>
            <th className="num">{N.cols.week}</th>
            <th className="num">{N.cols.all}</th>
          </tr>
        </thead>
        <tbody>
          {row(N.rows.read, n.read)}
          {row(N.rows.adult, n.readAdult)}
          {row(N.rows.runs, n.runs)}
          {row(N.rows.members, n.members)}
          {row(N.rows.over18, n.over18)}
          <tr>
            <td>{N.rows.views}</td>
            <td className="num">{n.views.today}</td>
            <td className="num">{n.views.week}</td>
            <td className="num" />
          </tr>
        </tbody>
      </table>
      <p>{N.ranked(n.ranked.all, n.ranked.public)}</p>
      {n.busiest && <p>{N.busiest(n.busiest.count, longDate(n.busiest.day))}</p>}
      {n.nextRead && <p>{N.next(n.nextRead, N.nextWhat.read, n.nextRead - n.read.all)}</p>}
      {n.nextMembers && <p>{N.next(n.nextMembers, N.nextWhat.members, n.nextMembers - n.members.all)}</p>}
      <p className="hint">
        {N.notes.runs} {N.notes.members} {N.notes.views}
      </p>

      <section className="sec" id="spend">
        <h2>{N.spend}</h2>
        <table className="mtable numbers">
          <thead>
            <tr>
              <th>{N.spendCols.what}</th>
              <th className="num">{N.spendCols.today}</th>
              <th className="num">{N.spendCols.month}</th>
            </tr>
          </thead>
          <tbody>
            {(["live", "trials"] as const).map((k) => (
              <tr key={k}>
                <td>{N.spendRows[k]}</td>
                <td className="num">{N.spendCell(n.spend[k].today.readings, n.spend[k].today.usd)}</td>
                <td className="num">{N.spendCell(n.spend[k].month.readings, n.spend[k].month.usd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">{N.spendNote}</p>
      </section>

      <section className="sec" id="moves">
        <h2>
          {N.moves}
          {n.placesOn && <span>{N.movesOn(longDate(n.placesOn.then), longDate(n.placesOn.now))}</span>}
        </h2>
        {!n.placesOn ? (
          <p>{N.movesWait}</p>
        ) : (
          (["public", "all"] as SeenBy[]).map((set) => <Moves key={set} set={set} list={n.moves[set]} docs={n.docs} />)
        )}
      </section>

      <section className="sec" id="groups">
        <h2>
          {N.groups}
          {n.groups && <span>{N.groupsOn(longDate(n.groups.now), n.groups.then && longDate(n.groups.then))}</span>}
        </h2>
        {!n.groups ? <p>{N.groupsWait}</p> : <GroupTables g={n.groups} />}
      </section>

      <section className="sec" id="viewed">
        <h2>{N.viewed}</h2>
        {n.viewed.length === 0 ? (
          <p>{N.none}</p>
        ) : (
          <table className="mtable">
            <thead>
              <tr>
                <th>{N.viewedCols.doc}</th>
                <th>{N.viewedCols.industry}</th>
                <th className="num">{N.viewedCols.views}</th>
              </tr>
            </thead>
            <tbody>
              {n.viewed.map((d) => (
                <tr key={d.id}>
                  <td>
                    <Name d={d} />
                  </td>
                  <td>{d.industry ?? N.noIndustry}</td>
                  <td className="num">{d.views}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="sec" id="fresh">
        <h2>{N.fresh}</h2>
        {n.fresh.length === 0 ? (
          <p>{N.none}</p>
        ) : (
          <table className="mtable">
            <thead>
              <tr>
                <th>{N.freshCols.doc}</th>
                <th>{N.freshCols.industry}</th>
                <th>{N.freshCols.added}</th>
              </tr>
            </thead>
            <tbody>
              {n.fresh.map((d) => (
                <tr key={d.id}>
                  <td>
                    <Name d={d} />
                  </td>
                  <td>{d.industry ?? N.noIndustry}</td>
                  <td>{longDate(singaporeDay(d.created_at))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Name({ d }: { d: Named }) {
  return (
    <Link href={`/d/${d.slug}`}>
      {d.company}, {kindWords(d.doc_type as DocType)}
    </Link>
  );
}

const place = (p: { place: number; shared: boolean }) => `${p.shared ? "=" : ""}${p.place}`;

function Moves({ set, list, docs }: { set: SeenBy; list: Move[]; docs: Map<string, Named> }) {
  return (
    <>
      <h3>{N.sets[set]}</h3>
      {list.length === 0 ? (
        <p>{N.movesNone}</p>
      ) : (
        <table className="mtable">
          <thead>
            <tr>
              <th>{N.moveCols.doc}</th>
              <th>{N.moveCols.table}</th>
              <th className="num">{N.moveCols.then}</th>
              <th className="num">{N.moveCols.now}</th>
              <th className="num">{N.moveCols.move}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => {
              const d = docs.get(m.document_id);
              return (
                <tr key={m.document_id}>
                  <td>{d ? <Name d={d} /> : m.document_id}</td>
                  <td>{leagueHeading(m.league)}</td>
                  <td className="num">{place(m.then)}</td>
                  <td className="num">{place(m.now)}</td>
                  <td className="num">{m.up > 0 ? `▲ ${m.up}` : `▼ ${-m.up}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

const one = (x: number) => x.toFixed(1);

function GroupTables({ g }: { g: Groups }) {
  return (
    <>
      <p className="hint">{N.groupsHow.join(" ")}</p>
      {(["tables", "countries", "industries"] as const).map((set) => (
        <GroupTable key={set} title={N.groupSets[set]} list={g[set]} compared={!!g.then} />
      ))}
    </>
  );
}

function GroupTable({ title, list, compared }: { title: string; list: GroupStat[]; compared: boolean }) {
  return (
    <>
      <h3>{title}</h3>
      <table className="mtable">
        <thead>
          <tr>
            <th>{N.groupCols.name}</th>
            <th className="num">{N.groupCols.n}</th>
            <th className="num">{N.groupCols.split}</th>
            <th className="num">{N.groupCols.median}</th>
            <th className="num">{N.groupCols.average}</th>
            <th className="num">{N.groupCols.range}</th>
            {compared && <th className="num">{N.groupCols.change}</th>}
          </tr>
        </thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.name}>
              <td>{s.name}</td>
              <td className="num">{s.n}</td>
              <td className="num">
                {s.terms}, {s.privacy}
              </td>
              <td className="num">{s.median == null ? "" : one(s.median)}</td>
              <td className="num">{s.average == null ? "" : one(s.average)}</td>
              <td className="num">{s.range ? `${one(s.range[0])} to ${one(s.range[1])}` : ""}</td>
              {compared && (
                <td className="num">
                  {s.methodChanged ? N.methodChanged : s.change == null ? "" : s.change > 0 ? `▲ ${one(s.change)}` : s.change < 0 ? `▼ ${one(-s.change)}` : "0.0"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
