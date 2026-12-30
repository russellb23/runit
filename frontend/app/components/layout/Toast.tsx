import type { AppModel } from "../../hooks/useRelayOps";

export function Toast({ m }: { m: AppModel }) {
  const { setToast, toast } = m;
  return (
    <>
      {toast && (
        <div className="toast" role="status" title="Click to dismiss" onClick={() => setToast("")}>
          {toast}
        </div>
      )}
    </>
  );
}
