import { fmtWhen } from "../../lib/format";
import { signInText } from "../../lib/account";
import type { AppModel } from "../../hooks/useRelayOps";

export function PasscodeDialog({ m }: { m: AppModel }) {
  const { issued, ping, setIssued } = m;
  return (
    <>
      {issued && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIssued(null);
          }}
        >
          <section className="modal">
            <h3>{issued.kind === "created" ? `${issued.name} can now sign in` : `New passcode for ${issued.name}`}</h3>
            <p>
              Give them these sign-in details. <strong>The passcode is shown only once</strong> and RelayOps does not
              keep it. They are asked to choose their own password the first time they sign in.
            </p>
            <dl className="kv signin-details">
              <dt>Organization</dt>
              <dd>{issued.organization}</dd>
              <dt>E-mail</dt>
              <dd>{issued.email}</dd>
              <dt>Temporary passcode</dt>
              <dd className="passcode">{issued.passcode}</dd>
              <dt>Valid until</dt>
              <dd>{fmtWhen(issued.expires_at)}</dd>
            </dl>
            {issued.emailed && <div className="notice">The details were also e-mailed to {issued.email}.</div>}
            {issued.email_error && (
              <div className="warning">
                The e-mail could not be sent ({issued.email_error}). Copy the details and send them yourself.
              </div>
            )}
            <div className="modalactions">
              <button
                type="button"
                className="btn"
                onClick={() =>
                  navigator.clipboard.writeText(signInText(issued)).then(() => ping("Sign-in details copied"))
                }
              >
                Copy sign-in details
              </button>
              <button type="button" className="btn primary" onClick={() => setIssued(null)}>
                Done
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
