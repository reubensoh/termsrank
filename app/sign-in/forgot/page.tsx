import { BUSY, RESET } from "@/lib/copy";
import { PendingButton } from "@/app/_ui/pending-button";
import { sendReset } from "../actions";
import { Captcha } from "@/app/_ui/captcha";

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
      <Captcha />
      <div className="row">
        <PendingButton label={RESET.send} busy={BUSY.send} />
      </div>
    </form>
  );
}
