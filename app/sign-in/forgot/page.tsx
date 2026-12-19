import { RESET } from "@/lib/copy";
import { sendReset } from "../actions";

export const metadata = { title: RESET.title };

export default async function Page({ searchParams }: PageProps<"/sign-in/forgot">) {
  const { sent, problem } = await searchParams;
  return (
    <form className="form" action={sendReset}>
      <h1>{RESET.title}</h1>
      {sent === "1" ? (
        <p className="problem" role="status">
          {RESET.sent}
        </p>
      ) : (
        <p>{RESET.how}</p>
      )}
      {problem === "expired" && (
        <p className="problem" role="alert">
          {RESET.expired}
        </p>
      )}
      <label htmlFor="email">Email</label>
      <input id="email" name="email" type="email" required autoComplete="email" />
      <div className="row">
        <button className="btn">{RESET.send}</button>
      </div>
    </form>
  );
}
